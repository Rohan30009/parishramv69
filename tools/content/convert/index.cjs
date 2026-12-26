'use strict';
// Writes content/ from data/. data/ is only read. Run with: npm run content
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{isDeepStrictEqual:same}=require('node:util');
const {load,root}=require('../../../tests/support/load-ts.cjs');
const H=load('packages/domain/assessment/history.ts');
const C=load('packages/contracts/src/index.ts'),L=load('packages/domain/questions/legacy.ts'),{ALIASES}=load('packages/domain/questions/aliases.ts');
const json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const files=d=>fs.readdirSync(path.join(root,d),{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(`${d}/${e.name}`):[`${d}/${e.name}`]).sort();
const rules={};rules.window=rules;vm.createContext(rules);vm.runInContext(fs.readFileSync(path.join(root,'js/eligibility.js'),'utf8'),rules);
const eligible=rules.SukaphaEligibility.eligible;

// One record per line keeps later changes easy to read.
const lines=x=>Array.isArray(x)?'[\n'+x.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n':'{\n'+Object.entries(x).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')+'\n}\n';
function valid(schema,record,label){const e=C.problems(schema,record,label);if(e.length)throw Error(e.slice(0,5).join('; '));return record;}

/** How each old field is rebuilt from the new record. Any field this cannot rebuild exactly is kept beside it. */
const rebuild={
  id:q=>q.id, stem:q=>q.stem, options:q=>Object.fromEntries(q.options.map(o=>[o.key,o.text])), answer:q=>q.answer?.[0],
  qaStatus:q=>q.qaStatus, answerSource:q=>q.answerSource, expl:q=>q.explanation?.text, assam:q=>q.regions.includes('assam'),
  qnum:q=>q.legacySerial, figure:q=>q.figure,
};
function split(old,record){
  const kept={};
  for(const [k,v] of Object.entries(old))if(!(rebuild[k]&&same(rebuild[k](record),v)))kept[k]=v;
  return kept;
}
function restore(old,record,kept){
  return Object.fromEntries(Object.keys(old).map(k=>[k,Object.hasOwn(kept,k)?kept[k]:rebuild[k](record)]));
}

function convert(){
  const out={},report={fields:{},counts:{}};
  const bank=json('data/questions/prelims.json');
  const index=json('data/papers/index.json').papers;
  const papers=index.map(p=>({entry:p,paper:json(p.path)}));
  const inPaper=new Set(papers.filter(p=>['ready','pilot'].includes(p.entry.status)).flatMap(p=>p.paper.questions.map(q=>q.questionId)));
  const aliases={};for(const [dup,keep] of Object.entries(ALIASES))(aliases[keep]??=[]).push(dup);

  const bySubject={},legacy={},rows=[],appRecords={},survivor=ALIASES;let differences=0;
  for(const old of bank){
    const q=L.toQuestion(old,{pyq:inPaper.has(old.id)||/^official/.test(old.answerStatus??''),withheld:!eligible(old)});
    if(aliases[q.id])q.aliases=aliases[q.id];
    valid(C.Question,q,q.id);
    (bySubject[q.subjectId]??=[]).push(q);
    // What the Question bank and the mock generator need, without the question text.
    (appRecords[q.subjectId]??=[]).push(old);
    rows.push({id:q.id,examId:q.primaryExamId,group:old.examGroup,family:['cce','allied'].includes(old.examGroup)?'apsc':'upsc',year:Number(old.year)||null,origin:q.origin,
      regions:q.regions,subjectId:q.subjectId,topic:old.stdTopic||'',module:q.legacyMicrotopicId||'',verification:q.verification,
      difficulty:q.difficulty??{level:H.difficultyOf(old).toLowerCase(),method:'heuristic'},eligible:!q.withheld,
      scored:rules.SukaphaEligibility.scored(old),...(survivor[q.id]?{survivor:survivor[q.id]}:{})});
    const kept=split(old,q);legacy[q.id]=kept;
    if(!same(restore(old,q,kept),old))differences++;
    for(const k of Object.keys(old)){const f=report.fields[k]??={present:0,rebuilt:0,kept:0};f.present++;f[Object.hasOwn(kept,k)?'kept':'rebuilt']++;}
  }
  for(const [s,list] of Object.entries(bySubject))out[`questions/${s}.json`]=lines(list);
  out['legacy/questions.json']=lines(legacy);
  out['questions/order.json']=lines(bank.map(q=>q.id));
  out['app/bank-index.json']=lines(rows);
  // The records as the screens read them today, split so that one subject can be loaded at a time.
  for(const [s,list] of Object.entries(appRecords))out[`app/${s}.json`]=lines(list);

  const history=json('data/questions/assam_history.json'),historyKept={};
  out['questions/assam-history.json']=lines(history.map(old=>{
    const level={L1:'easy',L2:'medium',L3:'hard'}[old.difficulty];
    const q=valid(C.Question,{id:old.id,version:1,type:'single_choice',stem:old.stem,options:Object.entries(old.options).map(([key,text])=>({key,text})),answer:[old.answer],
      verification:'unrecorded',origin:'unknown',regions:['assam'],subjectId:'history',...(level?{difficulty:{level,method:'heuristic'}}:{})},old.id);
    const kept=split(old,q);delete kept.qnum;historyKept[q.id]=kept;
    if(!same(restore(old,q,kept),old))differences++;
    return q;
  }));
  out['legacy/assam-history.json']=lines(historyKept);

  const subjects=files('data/flashcards').filter(f=>!/-(question-mappings|relationships)\.json$/.test(f)).map(f=>path.basename(f,'.json'));
  let cards=0,modules=0;
  for(const s of subjects){
    const bankFile=json(`data/flashcards/${s}.json`),kept={};
    out[`flashcards/${s}.json`]=lines(bankFile.cards.map(c=>{
      const r=valid(C.Flashcard,{id:c.card_id,version:1,front:c.front,back:c.back,...(typeof c.explanation==='string'?{explanation:c.explanation}:{}),mode:'concept',format:'text',
        questionIds:c.related_question_ids??[],competencyIds:[],...(c.recall_module_id?{recallModuleId:c.recall_module_id}:{}),createdBy:'content'},c.card_id);
      const used={card_id:r.id,front:r.front,back:r.back,explanation:r.explanation,related_question_ids:r.questionIds,recall_module_id:r.recallModuleId};
      kept[r.id]=Object.fromEntries(Object.entries(c).filter(([k,v])=>!(k in used&&same(used[k],v))));
      if(!same({...Object.fromEntries(Object.keys(c).map(k=>[k,used[k]])),...kept[r.id]},c))differences++;
      cards++;return r;
    }));
    const {cards:_,...head}=bankFile;out[`legacy/flashcards-${s}.json`]=lines({file:head,cards:kept});

    const recall=json(`data/recall/${s}.json`),{modules:mods,...recallHead}=recall;
    out[`recall/${s}.json`]=lines(Object.entries(mods).map(([key,m])=>{
      const {module_id,title,...rest}=m;
      const r=valid(C.RecallModule,{id:module_id,subjectId:s,title,version:1,questionIds:m.associated_question_ids??[],body:rest},key);
      if(key!==module_id||!same({module_id:r.id,title:r.title,...r.body},m))differences++;
      modules++;return r;
    }));
    out[`legacy/recall-${s}.json`]=lines(recallHead);
  }

  const keyStatus=s=>/^official_final/.test(s)?'official':s==='official_provisional'?'provisional':/secondary/.test(s)?'secondary':/estimated|mixed/.test(s)?'estimated':s==='not_independently_verified'?'unknown':(()=>{throw Error('Unknown key status '+s)})();
  const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const exams=new Map(Object.entries(L.examIds).map(([group,id])=>[id,{id,name:{cce:'APSC CCE Prelims',allied:'APSC allied exams',upsc:'UPSC CSE Prelims GS I',cds:'UPSC CDS General Knowledge',capf:'UPSC CAPF',nda:'UPSC NDA General Ability'}[group],family:['cce','allied'].includes(group)?'apsc':'upsc',conductingAuthority:['cce','allied'].includes(group)?'APSC':'UPSC'}]));
  out['papers/papers.json']=lines(papers.map(({entry,paper:p})=>{
    const examId=slug(`${p.authority}-${p.exam}`);
    if(!exams.has(examId))exams.set(examId,{id:examId,name:`${p.authority} ${p.exam}`,family:slug(p.authority),conductingAuthority:p.authority});
    return valid(C.SourcePaper,{id:p.paperId,examId,year:p.year??null,...(p.session?{session:String(p.session)}:{}),...(p.series?{series:String(p.series)}:{}),
      totalQuestions:p.totalQuestions,durationSec:p.durationSec||null,positiveMarks:p.positiveMarks??null,negativeMarks:p.negativeMarks??null,
      ...(p.source&&p.sourceSha256?{sourceDocument:{fileId:String(p.source),sha256:p.sourceSha256}}:{}),
      keyStatus:keyStatus(p.answerKeyStatus),release:entry.status==='review_pending'?'review':entry.status,
      appearances:p.questions.filter(q=>q.questionId).map(q=>({position:q.position,questionId:q.questionId,optionOrder:q.optionOrder??['A','B','C','D'],
        ...(q.unscored?{unscored:{reason:q.reviewReason||'Answer key requires review'}}:{}),...(Number.isInteger(q.sourcePage)&&q.sourcePage>0?{sourcePage:q.sourcePage}:{})}))},p.paperId);
  }));
  // The full paper files are kept as they are: they hold the matching evidence.
  out['legacy/papers.json']=lines(Object.fromEntries(papers.map(p=>[p.paper.paperId,p.paper])));
  out['exams/exams.json']=lines([...exams.values()].map(e=>valid(C.Exam,e,e.id)));

  const taxonomies=[...files('data/taxonomy').map(f=>[f,'current']),...files('data/taxonomy-v2').map(f=>[f,'v2'])];
  out['taxonomy/taxonomies.json']=lines(taxonomies.map(([f,set])=>{const s=path.basename(f,'.json');return valid(C.Taxonomy,{id:`${set}:${s}`,subjectId:s,taxonomyVersion:set,body:json(f)},f);}));

  report.counts={questions:bank.length,assamHistory:history.length,flashcards:cards,recallModules:modules,papers:papers.length,taxonomies:taxonomies.length,
    legacySerials:Object.values(bySubject).flat().filter(q=>q.legacySerial).length,duplicatePairs:Object.keys(ALIASES).length,
    withheld:Object.values(bySubject).flat().filter(q=>q.withheld).length,originPyq:Object.values(bySubject).flat().filter(q=>q.origin==='pyq').length,
    wrongExamFlags:bank.filter(q=>['cce','upsc','cds','capf','nda'].some(g=>!!q['is'+g[0].toUpperCase()+g.slice(1)]!==(q.examGroup===g))).length,
    answerStatusValues:new Set(bank.map(q=>q.answerStatus).filter(Boolean)).size,fields:Object.keys(report.fields).length,differences};
  out['REPORT.md']=['# Content conversion report','','Generated by `npm run content` from `data/`. Do not edit by hand.','','| Count | Value |','|---|---:|',...Object.entries(report.counts).map(([k,v])=>`| ${k} | ${v} |`),
    '','## Question fields','','"Rebuilt" comes back exactly from the new record. "Kept" is stored unchanged in `legacy/questions.json`.','','| Field | Records | Rebuilt | Kept |','|---|---:|---:|---:|',
    ...Object.entries(report.fields).sort(([a],[b])=>a.localeCompare(b)).map(([k,f])=>`| ${k} | ${f.present} | ${f.rebuilt} | ${f.kept} |`),''].join('\n');
  return {out,report};
}

const GENERATED=['app','exams','flashcards','legacy','papers','questions','recall','taxonomy','REPORT.md','exams.json'];
function write(target){
  const {out,report}=convert();
  if(report.counts.differences)throw Error(report.counts.differences+' records cannot be rebuilt exactly; nothing written.');
  // policies/ and blueprints/ are written by hand and must survive.
  for(const name of GENERATED)fs.rmSync(path.join(target,name),{recursive:true,force:true});
  for(const [name,text] of Object.entries(out)){const f=path.join(target,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,text);}
  return report;
}
module.exports={convert,write,GENERATED};
if(require.main===module)console.log(write(path.join(root,'content')).counts);
