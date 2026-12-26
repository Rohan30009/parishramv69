#!/usr/bin/env node
'use strict';
/**
 * Adds a question paper in nine steps. Each step reads and writes content/inbox/<paper>/ and is safe to repeat.
 *   npm run paper -- <step> <paperId> [file or option]
 * Steps: new, extract, normalise, key, identify, map, enrich, check, publish.  See docs/ADDING_PAPERS.md.
 */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os'),{execFileSync}=require('node:child_process');
const L=require('./lib.cjs');

const args=process.argv.slice(2),rootAt=args.indexOf('--root');
const root=rootAt>=0?path.resolve(args.splice(rootAt,2)[1]):path.resolve(__dirname,'../../..');
const flag=name=>{const i=args.indexOf(name);return i>=0?args.splice(i,2)[1]:undefined;};
const approve=flag('--approve');
const [step,paperId,extra]=args;
const stop=(message)=>{console.error('STOP: '+message);process.exit(1);};
if(!step||!paperId||!/^[a-z0-9-]+$/.test(paperId))stop('usage: npm run paper -- <new|extract|normalise|key|identify|map|enrich|check|publish> <paper-id>');

const dir=path.join(root,'content/inbox',paperId),at=f=>path.join(dir,f),has=f=>fs.existsSync(at(f));
const read=f=>JSON.parse(fs.readFileSync(at(f),'utf8')),text=x=>JSON.stringify(x,null,1)+'\n';
/** Writes only when the content differs, so a repeated run changes nothing. */
function write(f,value){const out=typeof value==='string'?value:text(value);if(has(f)&&fs.readFileSync(at(f),'utf8')===out)return false;fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(at(f),out);return true;}
const need=(f,from)=>{if(!has(f))stop(`${f} is missing. Run "${from}" first.`);return read(f);};
const sha=buf=>crypto.createHash('sha256').update(buf).digest('hex');
const rj=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const bank=()=>rj('data/questions/prelims.json');
const published=()=>{const entry=rj('data/papers/index.json').papers.find(p=>p.paperId===paperId);return entry?{entry,paper:rj(entry.path)}:null;};

const FIELDS=['authority','exam','year','paper','series','durationSec','totalQuestions','maximumMarks','positiveMarks','negativeMarks','source'];
const steps={
  new(){
    if(!has('paper.json')){
      const old=published()?.paper;
      write('paper.json',{paperId,...Object.fromEntries(FIELDS.map(k=>[k,old?.[k]??null])),session:old?.session??null,key:{ownerVerified:false,source:old?.answerKeySource??null}});
    }
    if(extra){fs.mkdirSync(dir,{recursive:true});const to=at('source'+path.extname(extra).toLowerCase());if(!fs.existsSync(to))fs.copyFileSync(path.resolve(extra),to);}
    const p=read('paper.json'),missing=FIELDS.filter(k=>p[k]===null&&k!=='negativeMarks'&&k!=='series');
    if(missing.length)stop(`fill in ${missing.join(', ')} in ${path.relative(root,at('paper.json'))}`);
    console.log('Registered '+paperId);
  },
  extract(){
    need('paper.json','new');
    const source=['source.pdf','source.txt'].find(has);if(!source)stop('put source.pdf or source.txt in '+path.relative(root,dir));
    const mark=sha(fs.readFileSync(at(source))),done=has('extract.json')?read('extract.json'):null;
    let raw;
    // A corrected extracted.txt is kept until the source file itself changes.
    if(done?.sourceSha256===mark&&has('extracted.txt'))raw=fs.readFileSync(at('extracted.txt'),'utf8');
    else{
      raw=source==='source.txt'?fs.readFileSync(at(source),'utf8'):L.pdfText(at(source),os.tmpdir());
      write('extracted.txt',raw);
    }
    const {questions,missing,repeated}=L.splitQuestions(raw,read('paper.json').totalQuestions);
    write('extract.json',{sourceSha256:mark,found:questions.length,missing,repeated});write('questions.json',questions);
    console.log(`${questions.length} question numbers found.`);
    // Positions of an already published paper are known, so an unreadable number there is only a warning.
    if(missing.length&&published()){console.log(`Not read from the file: ${missing.join(', ')}. These positions are already published.`);return;}
    if(missing.length||repeated.length)stop(`missing: ${missing.join(', ')||'none'}; repeated: ${repeated.join(', ')||'none'}. Correct extracted.txt (each question starts "12." on its own line) and run extract again.`);
  },
  normalise(){
    const questions=need('questions.json','extract'),fixes=has('fixes.json')?read('fixes.json'):{},known=new Set((published()?.paper.questions??[]).map(q=>q.position));
    const read_=new Set(questions.map(q=>q.number)),unread=[...known].filter(n=>!read_.has(n)).map(n=>({number:n,text:''}));
    const out=[...questions,...unread].sort((a,b)=>a.number-b.number).map(q=>{const n={number:q.number,...L.parts(q.text),...fixes[q.number]};const why=L.damage(n);return why?{...n,damaged:why}:n;});
    write('normalised.json',out);
    const bad=out.filter(q=>q.damaged),blocking=bad.filter(q=>!known.has(q.number));
    console.log(`${out.length-bad.length} clean, ${bad.length} damaged (${bad.length-blocking.length} of those are already published under this paper).`);
    if(blocking.length)stop(`damaged new questions: ${blocking.map(q=>`${q.number} (${q.damaged})`).join('; ')}. Add the printed text to fixes.json and run normalise again.`);
  },
  key(){
    const paper=need('paper.json','new');
    if(extra){const to=at('key'+path.extname(extra).toLowerCase());fs.mkdirSync(dir,{recursive:true});fs.copyFileSync(path.resolve(extra),to);}
    const file=['key.csv','key.txt','key.pdf'].find(has);if(!file)stop('give a key: npm run paper -- key <paper> <file.csv|.txt|.pdf>');
    let raw=file==='key.pdf'?L.pdfKeyText(at(file)):fs.readFileSync(at(file),'utf8');
    const {answers,series}=L.parseKey(raw);
    write('key.json',{file,sha256:sha(fs.readFileSync(at(file))),series,answers});
    if(series&&paper.series&&series!==paper.series)stop(`the key is series ${series} and the paper is series ${paper.series}`);
    const n=Object.keys(answers).length;
    if(n!==paper.totalQuestions)stop(`the key has ${n} answers and the paper has ${paper.totalQuestions}. Type key.csv (number,answer; X for dropped) beside ${file} and run key again.`);
    console.log(`${n} answers linked.`);
  },
  identify(){
    const questions=need('normalised.json','normalise'),decisions=has('decisions.json')?read('decisions.json'):{},existing=published()?.paper;
    const at_=new Map((existing?.questions??[]).map(q=>[q.position,q.questionId])),records=bank(),index=L.matcher(records),byId=new Map(records.map(r=>[r.id,r]));
    const out=questions.map(q=>{
      const found=index(q),best=found[0],decided=decisions[q.number],known=at_.get(q.number);
      // A question is identified by its paper and position, so a published paper never gains a second copy.
      // The scan's numbering can be wrong, so the text check looks for the record anywhere in the file.
      if(known){const textScore=Math.max(0,...questions.map(x=>L.score(x,byId.get(known))));return {number:q.number,status:'linked',how:'same paper and position',questionId:known,textScore:+textScore,textAgrees:textScore>=0.6};}
      if(decided?.use)return byId.has(decided.use)?{number:q.number,status:'linked',how:'your decision',questionId:decided.use}:stop(`decisions.json: ${decided.use} does not exist`);
      if(decided?.new)return {number:q.number,status:'new',how:'your decision'};
      if(best&&L.same(q,byId.get(best.id)))return {number:q.number,status:'linked',how:'exact duplicate',questionId:best.id};
      if(best&&best.score>=0.45)return {number:q.number,status:'review',candidates:found.slice(0,3)};
      return {number:q.number,status:'new',how:'nothing similar'};
    });
    write('identified.json',out);
    const review=out.filter(q=>q.status==='review');
    write('review.html',L.reviewPage(paperId,out,questions,byId));
    const count=s=>out.filter(q=>q.status===s).length;
    console.log(`${count('linked')} linked, ${count('new')} new, ${review.length} to decide.`);
    if(existing){const differ=out.filter(q=>q.textAgrees===false).map(q=>q.number);console.log(`Text check: ${out.length-differ.length} of ${out.length} published records were found in the source file${differ.length?'; not found: '+differ.join(', '):''}.`);}
    if(review.length)stop(`open review.html, then record each in decisions.json as {"7":{"use":"id"}} or {"7":{"new":true}}: ${review.map(q=>q.number).join(', ')}`);
  },
  map(){
    const ids=need('identified.json','identify'),questions=new Map(need('normalised.json','normalise').map(q=>[q.number,q])),records=bank(),index=L.matcher(records),byId=new Map(records.map(r=>[r.id,r]));
    const out=ids.filter(i=>i.status==='new').map(i=>{const near=index(questions.get(i.number)).filter(c=>c.score>=0.15).map(c=>byId.get(c.id));const top=near[0];
      return top?{number:i.number,topic:top.topic,topicFull:top.topicFull,topicShort:top.topicShort,basedOn:top.id,method:'ai_proposed',review:'pending'}:{number:i.number,topic:null};});
    write('mapped.json',out);
    console.log(`${out.filter(m=>m.topic).length} new questions given a proposed subject, ${out.filter(m=>!m.topic).length} unmapped.`);
  },
  enrich(){
    const ids=need('identified.json','identify'),byId=new Map(bank().map(r=>[r.id,r]));
    const noExpl=ids.filter(i=>i.status!=='linked'||!byId.get(i.questionId)?.expl).map(i=>i.number);
    write('enriched.json',{withoutExplanation:noExpl,note:'Explanations and cards are written by people; nothing is generated here.'});
    console.log(`${ids.length-noExpl.length} have an explanation; ${noExpl.length} do not${noExpl.length?': '+noExpl.join(', '):''}.`);
  },
  check(){
    const r=report();write('report.md',r.text);
    console.log(r.text);
    if(r.problems.length)stop(r.problems.length+' rules failed');
    console.log(`Approve with: npm run paper -- publish ${paperId} --approve ${r.hash}`);
  },
  publish(){
    const r=report();if(r.problems.length)stop('check fails: '+r.problems[0]);
    if(!r.newRecords.length&&r.existing){console.log('Nothing to change: every question is already published under this paper.');return;}
    if(approve!==r.hash)stop(`the report has not been approved. Read report.md, then add --approve ${r.hash}`);
    if(r.existing)stop('this paper is already published; corrections are made as a new version with a ledger, not by ingestion');
    const release=L.publish(root,paperId,r);
    console.log(`Release ${release}: ${r.newRecords.length} new questions. Now run: python3 scripts/refresh-academic-locks.py "release ${release}: ${paperId}" && npm run content && npm run check`);
  },
};

function report(){
  const paper=need('paper.json','new'),ids=need('identified.json','identify'),questions=new Map(need('normalised.json','normalise').map(q=>[q.number,q])),key=need('key.json','key'),mapped=new Map(need('mapped.json','map').map(m=>[m.number,m]));
  need('enriched.json','enrich');
  const records=bank(),byId=new Map(records.map(r=>[r.id,r])),existing=published(),problems=[],conflicts=[],newRecords=[],refs=[];
  if(ids.length!==paper.totalQuestions)problems.push(`${ids.length} questions identified, ${paper.totalQuestions} expected`);
  if(ids.some(i=>i.status==='review'))problems.push('some near matches are undecided');
  for(const i of ids){
    const printed=key.answers[i.number];
    if(!printed)problems.push(`no answer for ${i.number}`);
    let id=i.questionId;
    if(i.status==='new'){
      const q=questions.get(i.number),m=mapped.get(i.number);id=`${paperId}-q${i.number}`;
      if(q.damaged)problems.push(`question ${i.number} is damaged: ${q.damaged}`);
      if(byId.has(id))problems.push(`ID ${id} already exists`);
      if(!m?.topic)problems.push(`question ${i.number} has no subject; set it in mapped.json`);
      newRecords.push(L.record(paper,id,q,m??{},printed));
    }else if(byId.has(id)&&printed&&printed!=='X'&&byId.get(id).answer!==printed)conflicts.push(`Q${i.number} ${id}: key says ${printed}, bank says ${byId.get(id).answer}`);
    else if(!byId.has(id))problems.push(`linked question ${id} is not in the bank`);
    refs.push({position:i.number,questionId:id,optionOrder:['A','B','C','D'],printedKey:printed??null,unscored:printed==='X',answerReviewStatus:paper.key.ownerVerified?'owner_verified_key':'key_not_independently_verified'});
  }
  if(new Set(refs.map(r=>r.questionId)).size!==refs.length)problems.push('one question is used at two positions');
  const text_=[`# ${paperId}`,'',`Questions: ${ids.length}. Already in the bank: ${ids.length-newRecords.length}. New: ${newRecords.length}.`,`Key: ${key.file}${paper.key.ownerVerified?' (owner-verified)':' (not owner-verified)'}.`,
    `Paper already published: ${existing?'yes':'no'}.`,'',`## Key disagreements (recorded, never applied): ${conflicts.length}`,...conflicts.map(c=>'- '+c),'',`## Rules failed: ${problems.length}`,...problems.map(c=>'- '+c),''].join('\n');
  return {text:text_,hash:sha(text_+JSON.stringify([newRecords,refs])).slice(0,12),problems,conflicts,newRecords,refs,paper,key,existing:!!existing};
}

if(!steps[step])stop('unknown step '+step);
try{steps[step]();}catch(e){stop(e.message);}
