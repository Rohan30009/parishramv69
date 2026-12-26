'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const run=(cmd,args)=>{try{return execFileSync(cmd,args,{encoding:'utf8',maxBuffer:64*1024*1024,stdio:['ignore','pipe','pipe']});}catch(e){if(e.code==='ENOENT')throw Error(cmd+' is not installed (needed to read a PDF). Or supply source.txt.');throw e;}};

/** The text layer if there is one; otherwise each half of each page is read with OCR, left column first. */
function pdfText(file,tmp){
  const layer=run('pdftotext',['-layout',file,'-']);
  if(layer.replace(/\s/g,'').length>2000)return layer;
  const info=run('pdfinfo',[file]),pages=+/Pages:\s+(\d+)/.exec(info)[1],[w,h]=/Page size:\s+([\d.]+) x ([\d.]+)/.exec(info).slice(1).map(Number);
  const dir=fs.mkdtempSync(path.join(tmp,'ocr-')),dpi=220,W=Math.round(w*dpi/72),H=Math.round(h*dpi/72);
  let out='';
  try{
    for(let p=1;p<=pages;p++)for(const [x,width] of [[0,Math.round(W*.495)],[Math.round(W*.495),W-Math.round(W*.495)]]){
      const stem=path.join(dir,'c');
      run('pdftoppm',['-r',String(dpi),'-f',String(p),'-l',String(p),'-gray','-png','-singlefile','-x',String(x),'-y','0','-W',String(width),'-H',String(H),file,stem]);
      out+=`\n=== page ${p} ===\n`+run('tesseract',[stem+'.png','-','--psm','4','-l','eng']);
    }
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
  return out;
}
function pdfKeyText(file){
  const layer=run('pdftotext',['-layout',file,'-']);
  return layer.trim()?layer:'';   // A scanned key table is typed by hand: OCR of single letters is not trustworthy enough.
}

/** A question starts "12." at the beginning of a line. Numbers must run 1..total; statements inside a question are skipped. */
function splitQuestions(raw,total){
  const lines=raw.split(/\r?\n/).filter(l=>!/^=== page|^\s*[A-Z]{4}-[A-Z]-[A-Z]{4}|^\s*\(\s*\d+\s*[-–]\s*[A-D]\s*\)/.test(l));
  const starts=[];let want=1;
  // Scans put marks before the number, so a few stray characters are allowed there.
  const number=l=>{const m=/^[^0-9]{0,5}?(\d{1,3})\s?[.,]\s*(.*)$/.exec(l);return m?{n:+m[1],rest:m[2].trim()}:null;};
  const opener=/^\W{0,3}(Consider|With reference|Which|In |What|Who|One of|Among|Under|According|As |If |How|On |Recently|Operations|Regarding)/;
  let done=false;   // The options of the current question have been passed.
  for(let i=0;i<lines.length&&want<=total;i++){
    const m=number(lines[i]),start=(n,rest,guessed=false)=>{starts.push({n,i,rest,guessed});want=n+1;done=false;};
    if(starts.length&&/\(\s*d[a]?\s*\)/i.test(lines[i]))done=true;
    if(m&&m.n===want&&(opener.test(m.rest)||done||(want>8&&m.rest.length>25))){start(m.n,m.rest);continue;}
    // A number that was not read is stepped over, and reported as missing.
    if(m&&m.n>want&&m.n<=want+8&&opener.test(m.rest)){start(m.n,m.rest);continue;}
    // After option (d), a sentence that opens like a question is the next one even if its number was lost to a mark.
    const bare=lines[i].replace(/^[^A-Z]{0,6}/,'');
    if(done&&/^(Consider|With reference|Which one|Who |Under |As per|According to|In the context)/.test(bare))start(want,bare,true);
  }
  const questions=starts.map((s,k)=>({number:s.n,...(s.guessed?{guessed:true}:{}),text:[s.rest,...lines.slice(s.i+1,starts[k+1]?.i??lines.length)].join('\n').trim()}));
  // A number that had to be assumed is not a number that was read.
  const found=new Set(questions.filter(q=>!q.guessed).map(q=>q.number)),missing=[];for(let n=1;n<=total;n++)if(!found.has(n))missing.push(n);
  return {questions,missing,repeated:[]};
}
const tidy=s=>s.replace(/[|_~]+/g,' ').replace(/[ \t]+/g,' ').replace(/\s*\n\s*/g,' ').trim();
/** Splits "(a) … (b) … (c) … (d) …" off the stem. */
function parts(t){
  const found=[];let from=0;
  for(const k of 'abcd'){const m=new RegExp(`\\(\\s*${k}\\s*\\)`,'i').exec(t.slice(from));if(!m)return {stem:tidy(t),options:{}};found.push({k:k.toUpperCase(),at:from+m.index,end:from+m.index+m[0].length});from=found.at(-1).end;}
  return {stem:tidy(t.slice(0,found[0].at)),options:Object.fromEntries(found.map((f,i)=>[f.k,tidy(t.slice(f.end,found[i+1]?.at??t.length))]))};
}
function damage(q){
  if(q.stem.length<15)return 'the question text is too short';
  const missing='ABCD'.split('').filter(k=>!q.options?.[k]);if(missing.length)return 'option '+missing.join(', ')+' is missing';
  const all=q.stem+Object.values(q.options).join(' ');
  if((all.match(/[^\x20-\x7E\u2013\u2014\u2018\u2019\u201C\u201D\u00B0\u20B9\u0900-\u09FF]/g)??[]).length>3||/[{}<>\\]{2,}/.test(all))return 'the text looks damaged';
  return '';
}
const words=s=>(s.toLowerCase().normalize('NFKD').match(/[a-z0-9]+/g)??[]);
const whole=q=>[q.stem,...'ABCD'.split('').map(k=>q.options?.[k]??'')].join(' ');
/** Share of one question's distinct words found in the other, weighted both ways. */
function overlap(a,b){if(!a.size||!b.size)return 0;let n=0;for(const w of a)if(b.has(w))n++;return 2*n/(a.size+b.size);}
const score=(a,b)=>b?+overlap(new Set(words(whole(a))),new Set(words(whole(b)))).toFixed(3):0;
/** Exact means the same words in the same order, options included: a reordered option or one changed word is not exact. */
const same=(a,b)=>!!b&&words(whole(a)).join(' ')===words(whole(b)).join(' ');
function matcher(records){
  const sets=records.map(r=>({id:r.id,set:new Set(words(whole(r)))})),byWord=new Map();
  sets.forEach((s,i)=>s.set.forEach(w=>{if(!byWord.has(w))byWord.set(w,[]);byWord.get(w).push(i);}));
  return q=>{
    const set=new Set(words(whole(q))),seen=new Set();
    for(const w of set){const list=byWord.get(w);if(list&&list.length<400)list.forEach(i=>seen.add(i));}
    return [...seen].map(i=>({id:sets[i].id,score:+overlap(set,sets[i].set).toFixed(3)})).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,5);
  };
}
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const show=q=>q?`<p>${esc(q.stem)}</p><ol type="A">${'ABCD'.split('').map(k=>`<li>${esc(q.options?.[k])}</li>`).join('')}</ol>`:'';
function reviewPage(id,identified,questions,byId){
  const q=new Map(questions.map(x=>[x.number,x]));
  const rows=identified.filter(i=>i.status==='review'||i.textAgrees===false);
  return `<!doctype html><meta charset="utf-8"><title>Review ${esc(id)}</title><style>body{font:15px/1.5 system-ui;margin:24px}article{border-top:1px solid #ccc;display:grid;grid-template-columns:1fr 1fr;gap:24px}h2{grid-column:1/-1}</style>
<h1>${esc(id)}: ${rows.length} to look at</h1><p>Left: read from the paper. Right: the closest record in the bank.</p>${rows.map(i=>{const best=i.questionId??i.candidates?.[0]?.id;return `<article><h2>Question ${i.number} — ${esc(i.status==='review'?'undecided near match':q.get(i.number)?.damaged?'damaged: '+q.get(i.number).damaged:'text differs from the linked record')}</h2><div>${show(q.get(i.number))}</div><div><code>${esc(best)}</code>${show(byId.get(best))}</div></article>`;}).join('')}\n`;
}
const GROUP={UPSC:'upsc',APSC:'cce'};
function record(paper,id,q,m,answer){
  return {id,exam:`${paper.authority} ${paper.exam} ${paper.year}`,isCce:paper.authority==='APSC'&&paper.exam==='CCE',isUpsc:paper.authority==='UPSC',year:String(paper.year),qnum:q.number,
    topic:m.topic,topicShort:m.topicShort,topicFull:m.topicFull,topicSub:'',assam:false,answer:answer==='X'?'X':answer,stem:q.stem,options:q.options,expl:'',
    examGroup:GROUP[paper.authority]??'allied',answerStatus:paper.key.ownerVerified?'official_verified':'unverified',qaStatus:'needs_source_review',subjectMapping:{method:'ai_proposed',review:'pending',basedOn:m.basedOn}};
}
/** Adds the new records and the paper, and writes what was added so that the release can be undone. */
function publish(root,paperId,r){
  const p=x=>path.join(root,x),releases=p('data/releases');fs.mkdirSync(releases,{recursive:true});
  const number=fs.readdirSync(releases).filter(f=>/^\d+\.json$/.test(f)).length+1;
  const bankPath=p('data/questions/prelims.json'),raw=fs.readFileSync(bankPath,'utf8');
  if(r.newRecords.length){
    // Append to the array so that no existing line of the bank changes.
    const end=raw.lastIndexOf(']');
    fs.writeFileSync(bankPath,raw.slice(0,end).replace(/\s*$/,'')+',\n'+r.newRecords.map(x=>JSON.stringify(x,null,2).replace(/^/gm,'  ')).join(',\n')+'\n'+raw.slice(end));
  }
  const paper=r.paper,rel=`data/papers/${paper.authority.toLowerCase()}/${paper.exam.toLowerCase().replace(/\W+/g,'-')}/${paperId}.json`;
  const entry={paperId,authority:paper.authority,exam:paper.exam,year:paper.year,paper:paper.paper,series:paper.series,session:paper.session,durationSec:paper.durationSec,totalQuestions:paper.totalQuestions,maximumMarks:paper.maximumMarks,positiveMarks:paper.positiveMarks,negativeMarks:paper.negativeMarks,source:paper.source,
    status:'review',answerKeyStatus:paper.key.ownerVerified?'owner_verified':'not_independently_verified',matchedCount:r.refs.length-r.newRecords.length,candidateCount:r.refs.length,mode:paper.authority==='UPSC'?'upsc_mode':'apsc_mode',path:rel};
  fs.mkdirSync(path.dirname(p(rel)),{recursive:true});
  fs.writeFileSync(p(rel),JSON.stringify({...entry,questions:r.refs,keyDisagreements:r.conflicts},null,1)+'\n');
  const indexPath=p('data/papers/index.json'),index=JSON.parse(fs.readFileSync(indexPath,'utf8'));index.papers.push(entry);
  fs.writeFileSync(indexPath,JSON.stringify(index,null,2)+'\n');
  fs.writeFileSync(path.join(releases,number+'.json'),JSON.stringify({release:number,paperId,addedQuestionIds:r.newRecords.map(x=>x.id),addedPaper:rel,reportSha:r.hash},null,1)+'\n');
  return number;
}
module.exports={pdfText,pdfKeyText,splitQuestions,parts,damage,score,same,matcher,reviewPage,record,publish,
  parseKey(raw){
    const answers={};
    for(const m of raw.matchAll(/(?:^|[\s|,;])(\d{1,3})\s*[,.):|\s]\s*([ABCDX])(?=$|[\s|,;])/gim))answers[+m[1]]=m[2].toUpperCase();
    return {answers,series:/series\W*([A-D])\b/i.exec(raw)?.[1]?.toUpperCase()??null};
  }};
