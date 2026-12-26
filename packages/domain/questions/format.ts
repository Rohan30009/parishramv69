/**
 * Turns a question's text into the parts to lay out: intro, lists, statements and closing line.
 * Ported from js/quiz-ui-functions.js; tests/format.test.cjs holds the two to the same result for every question.
 */
type Kind = 'num' | 'roman' | 'alpha';
interface Token { start: number; end: number; label: string }
export interface Entry { label: string; text: string }
export interface Parsed { type: string; text?: string; intro?: string; items?: Entry[]; tail?: string; headers?: string[]; columns?: Entry[][] }

export function cleanText(value: unknown): string {
  let text = String(value ?? "");
  // Decode known entities without interpreting arbitrary markup; limit recursive encoding.
  for (let i=0;i<2;i++) text=text.replace(/&(?:amp|nbsp|quot|apos|lt|gt|#\d{1,7}|#x[0-9a-fA-F]{1,6});/gi, token=>{
    const name=token.slice(1,-1).toLowerCase();
    const map:Record<string,string>={amp:"&",nbsp:" ",quot:'"',apos:"'",lt:"<",gt:">"};
    if (Object.prototype.hasOwnProperty.call(map,name)) return map[name];
    const code=name.startsWith("#x")?parseInt(name.slice(2),16):parseInt(name.slice(1),10);
    return code>0&&code<=0x10ffff&&!(code>=0xd800&&code<=0xdfff)?String.fromCodePoint(code):token;
  });
  return text.replace(/\r\n?/g,"\n").replace(/\u00a0/g," ").replace(/\u200b/g,"").trim();
}

function qMarkers(text: string, pattern: RegExp) { return [...text.matchAll(pattern)]; }

function qListTokens(text: string, kind: Kind) {
  const ps={
    num: /(?:^|[\s;|])(?:\((\d{1,2})\)|([1-9]\d?)[.)]|([1-9])\s*,)(?=\s*[^\d\s])\s*/g,
    roman: /(?:^|[\s;|])(?:\(([ivxlcdm]{1,5})\)|([IVXLCDM]{1,5})[.)])(?=\s*\S)\s*/gi,
    alpha: /(?:^|[\s;|])(?:\(([a-hA-H])\)|([a-hA-H])[.)])(?=\s*\S)\s*/g,
  };
  const matches=qMarkers(text,ps[kind]).map(m=>({start:m.index,end:m.index+m[0].length,label:m[1]||m[2]||m[3]}));
  return matches;
}

function qRoman(label: string) {
  const values=["i","ii","iii","iv","v","vi","vii","viii","ix","x","xi","xii"];
  return values.indexOf(label.toLowerCase())+1;
}

function qOrdinal(label: string,kind: Kind) {
  return kind==="num"?Number(label):kind==="alpha"?label.toLowerCase().charCodeAt(0)-96:qRoman(label);
}

function qSequence(text: string,kind: Kind,min=2): Token[] | null {
  const all=qListTokens(text,kind);
  for(let start=0;start<all.length;start++){
    if(qOrdinal(all[start].label,kind)!==1)continue;
    const out=[all[start]];
    for(let i=start+1;i<all.length;i++){
      const n=qOrdinal(all[i].label,kind);
      if(n===out.length+1){out.push(all[i]);}
      else if(n===1||n>out.length+1){break;}
    }
    if(out.length>=min)return out;
  }
  return null;
}

function qSplitTail(text: string): [string, string] {
  // Only separate explicit concluding clauses; leave original wording intact.
  const m=/(?:\s+|\s*[;|]\s*)(?=(?:Which (?:one )?of the (?:above|given|following) (?:statements?|pairs?|assertions?)\b|Which of (?:these|them|the statements|the pairs)\b|Who among (?:them|the following)\b|Select the correct (?:answer|statement|option|code|match)|Choose the correct (?:answer|statement|option|alternative)|How many of the (?:above|given)\b|Which of the statements given above\b|The correct statement\(s\)|The correct statements? (?:is|are)\b|Code\s*:|Codes\s*:))/i.exec(text);
  return m&&m.index>0?[text.slice(0,m.index).trim(),text.slice(m.index).replace(/^[\s;|]+/,"").trim()]:[text.trim(),""];
}

function qSequenceBlocks(text: string, seq: Token[]) {
  const items=seq.map((m,i)=>({label:text.slice(m.start,m.end).trim().replace(/[;|]\s*$/,"").trim(),text:text.slice(m.end,i+1<seq.length?seq[i+1].start:text.length).trim().replace(/[;|]\s*$/,"")}));
  const [last,tail]=qSplitTail(items[items.length-1].text);
  items[items.length-1].text=last;
  if(items.some(x=>!x.text))return null;
  return {intro:text.slice(0,seq[0].start).trim(),items,tail};
}

function qFindList(text: string,kind: Kind) {
  const seq=qSequence(text,kind);
  if(!seq)return null;
  return qSequenceBlocks(text,seq);
}

function qParseMatch(text: string): Parsed | null {
  // Explicit source lists first. Last two headings avoid matching references in instructions.
  const listRE=/\bList\s*[-–—]?\s*(II|I|2|1)\b/gi;
  const headers=[...text.matchAll(listRE)].map(m=>({start:m.index,end:m.index+m[0].length,label:m[0],which:/^(II|2)$/i.test(m[1])?2:1}));
  let one: (typeof headers)[number] | null=null,two: (typeof headers)[number] | null=null;
  for(let i=headers.length-2;i>=0;i--) if(headers[i].which===1){
    const next=headers.slice(i+1).find(x=>x.which===2);
    if(next){one=headers[i];two=next;break;}
  }
  const kinds: Kind[]=["alpha","num","roman"];
  if(one&&two){
    const a=text.slice(one.end,two.start).trim().replace(/^:\s*/,"");
    const b=text.slice(two.end).trim().replace(/^:\s*/,"");
    // Sequential lists; interleaved row extraction uses a separate branch below.
    for(const ak of kinds)for(const bk of kinds){
      if(ak===bk)continue;
      const left=qFindList(a,ak),right=qFindList(b,bk);
      if(left&&right&&left.items.length>=2&&right.items.length>=2&&!left.tail&&
         !qSequence(a,bk)&&!qSequence(b,ak)){
        return {type:"matching",intro:text.slice(0,one.start).trim(),headers:[one.label+(left.intro?" "+left.intro:""),two.label+(right.intro?" "+right.intro:"")],columns:[left.items,right.items],tail:right.tail};
      }
    }
    // Headings side by side, rows alternating labels. Validate ordinal sequences before splitting.
    if(a.length<160&&!kinds.some(k=>qSequence(a,k))){
      for(const ak of kinds)for(const bk of kinds){
        if(ak===bk)continue;
        let aa=qSequence(b,ak),bb=qSequence(b,bk);
        if(!aa||!bb)continue;
        let all=aa.map(x=>({...x,col:0})).concat(bb.map(x=>({...x,col:1}))).sort((x,y)=>x.start-y.start);
        if(all[0].col!==0||all.some((x,i)=>i&&all[i-1].start===x.start))continue;
        // Require alternating rows, allowing unequal length only at end.
        if(all.slice(0,Math.min(aa.length,bb.length)*2).some((x,i)=>x.col!==i%2))continue;
        const columns: Entry[][]=[[],[]]; let tail="";
        all.forEach((m,i)=>{
          let item=b.slice(m.end,i+1<all.length?all[i+1].start:b.length).trim().replace(/[;|]\s*$/,"");
          if(i===all.length-1)[item,tail]=qSplitTail(item);
          columns[m.col].push({label:b.slice(m.start,m.end).trim(),text:item});
        });
        if(columns.some(col=>col.some(x=>!x.text)))continue;
        const lead=b.slice(0,all[0].start).trim(), h=lead.match(/^(\([^)]*\))\s*(\([^)]*\))$/);
        return {type:"matching",intro:text.slice(0,one.start).trim(),headers:[one.label+(h?" "+h[1]:(a?" "+a:"")),two.label+(h?" "+h[2]:(lead?" "+lead:""))],columns,tail};
      }
    }
  }
  // Match prompts with a pipe-delimited first list and dash-separated second list.
  if(/\bmatch\b/i.test(text)){
    const sep=/\s+[—–]\s+(?=\(?1[.)])/g;
    const m=sep.exec(text);
    if(m){const a=text.slice(0,m.index),b=text.slice(m.index+m[0].length);const left=qFindList(a,"alpha"),right=qFindList(b,"num");
      if(left&&right&&!left.tail)return {type:"matching",intro:left.intro,headers:["List I","List II"],columns:[left.items,right.items],tail:right.tail};
    }
  }
  return null;
}

export function parseStem(stem: unknown): Parsed {
  const text=cleanText(stem);
  if(!text)return {type:"empty",text};
  if(/\bmatch\b|\bList\s*[-–—]?\s*I\b/i.test(text)){const m=qParseMatch(text);if(m)return m;}
  const ar=/\bAssertion\s*(?:\(A\))?\s*[:.\-]\s*/i.exec(text),rr=/\bReason\s*(?:\(R\))?\s*[:.\-]\s*/i.exec(text);
  if(ar&&rr&&rr.index>ar.index){let [reason,tail]=qSplitTail(text.slice(rr.index+rr[0].length));return {type:"assertion_reason",intro:text.slice(0,ar.index).trim(),items:[{label:text.slice(ar.index,ar.index+ar[0].length).trim(),text:text.slice(ar.index+ar[0].length,rr.index).trim()},{label:text.slice(rr.index,rr.index+rr[0].length).trim(),text:reason}],tail};}
  const st=[...text.matchAll(/\bStatement\s*[-–— ]?\s*(III|II|IV|I|[1-4])\s*[:.\-]\s*/gi)];
  if(st.length>=2){
    const items=st.map((m,i)=>({label:m[0].trim(),text:text.slice(m.index+m[0].length,i+1<st.length?st[i+1].index:text.length).trim()}));
    const [last,tail]=qSplitTail(items[items.length-1].text);items[items.length-1].text=last;
    if(items.every(i=>i.text))return {type:"statements",intro:text.slice(0,st[0].index).trim(),items,tail};
  }
  // Require a contiguous ordered sequence plus contextual evidence or a question/instruction boundary.
  for(const k of ["num","roman","alpha"] as Kind[]){
    const seq=qSequence(text,k);
    if(!seq)continue;
    const intro=text.slice(0,seq[0].start).trim();
    const ctx=/\b(?:statements?|pairs?|following|arrange|consider|correct|chronolog|match|given|select|choose)\b/i.test(intro)||/[?:]$/.test(intro)||seq[0].start===0||/\n/.test(intro);
    if(!ctx)continue;
    const block=qSequenceBlocks(text,seq);
    if(block)return {...block,type:k==="num"?"numbered_statements":k==="roman"?"roman_statements":"lettered_statements"};
  }
  if(/\b(?:read the following passage|passage given below|comprehension|read the passage)\b/i.test(text))return {type:"passage",text};
  if(/\b(?:following figure|figure below|following diagram|diagram below|following graph|graph below|following chart|table below|given diagram)\b/i.test(text))return {type:"figure_or_table",text};
  if(/\bmatch\b.*\b(?:list|following)\b/i.test(text)&&/\blist\b/i.test(text))return {type:"matching_fallback",text};
  return {type:"plain",text};
}

export interface Notes { quarantined: boolean; reason?: string; notes: string[] }
export function notesFor(q: { qaStatus?: string; qaReason?: string; answerStatus?: string }): Notes {
  const quarantined = q.qaStatus === 'needs_source_review';
  const notes: string[] = [];
  if (!quarantined) {
    if (q.qaStatus === 'reconstructed_secondary') notes.push('Transcription recovered from a published reproduction; original official scan not independently verified. Historical attempts are retained as saved.');
    else if (q.qaStatus === 'reconstructed_source' || q.qaStatus === 'source_corrected_demo') notes.push('Source transcription updated. Historical attempts are retained as saved.');
  }
  return { quarantined, reason: quarantined ? q.qaReason || 'This question requires source verification.' : undefined, notes };
}
