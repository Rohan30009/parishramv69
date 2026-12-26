'use strict';
// Compares this app with decisions recorded from Parishram 6.62 (tests/golden/parishram-6.62.json).
// Anything that differs must be explained by the answer ledger.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {load,capture,sha}=require('./golden/capture.cjs');
const root=path.resolve(__dirname,'..'),old=require('./golden/parishram-6.62.json'),now=capture(root),{ctx,bank}=load(root);
function csv(text){const rows=[];let row=[],cell='',q=false;for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=c;}else if(c==='"')q=true;else if(c===','){row.push(cell);cell='';}else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell='';}else cell+=c;}return rows;}
const read=f=>{const [head,...lines]=csv(fs.readFileSync(path.join(root,'docs/ledgers',f),'utf8'));return lines.map(l=>Object.fromEntries(head.map((h,i)=>[h,l[i]])));};
const ledger=read('2026-12-26-capf-nda-answers.csv'),repairs=read('2026-12-26-fused-question-repairs.csv').filter(r=>!r.action.startsWith('checked'));
const byId=new Map(bank.map(q=>[q.id,q])),listed=new Set([...ledger,...repairs].map(r=>r.id)),recovered=new Set(repairs.filter(r=>r.action==='recovered').map(r=>r.id)),withheld=repairs.filter(r=>r.action==='withheld').map(r=>r.id);
test('no question was lost or reordered; every added one was recovered from a damaged row',()=>{assert.equal(now.questionCount,old.questionCount+recovered.size);assert.equal(sha(bank.map(q=>q.id).filter(id=>!recovered.has(id))),old.idOrder);});
test('all 14 startable papers assemble exactly as in 6.62',()=>{assert.equal(Object.keys(old.papers).length,14);
  // One question in the CCE 2024 paper carried the next question's options. Put the old text back and the paper must match again.
  const id='pre-2024-q88',row=repairs.find(r=>r.id===id),opts=Object.fromEntries([...row.old_options.matchAll(/([A-D])\. (.*?)(?= \| [B-D]\. |$)/g)].map(m=>[m[1],m[2]]));
  const asBefore=bank.map(q=>q.id===id?{...q,options:opts,answer:row.old_answer}:q),p=JSON.parse(fs.readFileSync(path.join(root,'data/papers/index.json'))).papers.find(p=>p.paperId==='apsc-cce-2024-gs-a');
  const qs=ctx.SukaphaPapers.resolve(JSON.parse(fs.readFileSync(path.join(root,p.path))),asBefore,ctx.SukaphaEligibility.eligible);
  const hash=sha(Array.from(qs,q=>[q.id,q.answer,q.paperUnscored,Array.from(q.canonicalOptionOrder),q.options.A,q.options.B,q.options.C,q.options.D]));
  assert.notEqual(now.papers[p.paperId].hash,old.papers[p.paperId].hash);
  assert.deepEqual({...now.papers,[p.paperId]:{...now.papers[p.paperId],hash}},old.papers);});
test('scoring and flashcard scheduling are unchanged',()=>{assert.deepEqual(now.scores,old.scores);assert.deepEqual(now.schedule,old.schedule);});
test('every question usable in 6.62 is still usable; new ones are all in the ledger',()=>{
  const before=new Set(old.eligibleIds),after=new Set(now.eligibleIds);
  assert.deepEqual([...before].filter(id=>!after.has(id)).sort(),[...withheld].sort());assert.equal(withheld.length,5);
  const added=[...after].filter(id=>!before.has(id));
  assert.deepEqual(added.filter(id=>!listed.has(id)),[]);
  assert.equal(added.length,recovered.size+ledger.filter(r=>/^(official key|best estimate|official key accepts)/.test(r.method)&&!/held|cancelled|replaced/.test(r.method)).length);
});
test('question text shows as before, except ledger rows and the estimate label',()=>{
  const changed=bank.filter(q=>now.formatted[q.id]!==old.formatted[q.id]&&!listed.has(q.id));
  assert.ok(changed.every(q=>q.answerStatus==='best_estimated'),changed.filter(q=>q.answerStatus!=='best_estimated').slice(0,5).map(q=>q.id).join());
});
test('the ledger describes the bank as it is now, and official answers match the stored keys',()=>{
  const keys=require('../migration/answer-keys/capf-nda-official-keys.json').papers;
  const later=new Set(repairs.map(r=>r.id));
  for(const r of repairs){const q=byId.get(r.id);assert.equal(q.answer,r.new_answer,r.id);if(r.new_stem)assert.equal(q.stem.replace(/\s+/g,' ').trim(),r.new_stem,r.id);}
  for(const r of ledger){if(later.has(r.id)&&byId.get(r.id).answer!==r.new_answer)assert.fail(r.id);const q=byId.get(r.id);assert.equal(q.answer,r.new_answer,r.id);assert.equal(q.answerStatus??'',r.new_status,r.id);
    if(q.answerStatus==='official_verified'&&keys[q.exam])assert.equal(q.answer,keys[q.exam].key[q.qnum],r.id);}
});
test('estimated answers can be practised but never enter a generated scored test',()=>{
  const {eligible,scored}=ctx.SukaphaEligibility,est=bank.filter(q=>q.answerStatus==='best_estimated'&&eligible(q));
  assert.ok(est.length>0);assert.equal(est.filter(scored).length,0);
});
test('rows with damaged text are never served',()=>{for(const q of bank.filter(q=>q.qaStatus==='needs_source_review'))assert.equal(ctx.SukaphaEligibility.eligible(q),false,q.id);});

test('no usable question shows signs of two questions joined by a scan',()=>{
  // Signs seen in the 2026 repair: direction blocks, hint pages, page footers, or a full (a)-(d) list left in a CDS, CAPF, NDA or CSE question.
  const bad=bank.filter(q=>ctx.SukaphaEligibility.eligible(q)).map(q=>{const s=q.stem.replace(/\s+/g,' '),o=Object.values(q.options).join(' | '),signs=[];
    if(/DIRECTIONS? ?[(:]/.test(s+o)||/individually true and Statement II/i.test(s))signs.push('direction block');
    if(/HINTS & SO/.test(s+o))signs.push('hint page');
    if(/\b\d{1,3} C-( |$)|GHY-F-BST|FWLB-F-GAI/.test(s+' '+o))signs.push('page footer');
    if(['cds','capf','nda','upsc'].includes(q.examGroup)&&/\(a\).+\(b\).+\(c\).+\(d\)/.test(s))signs.push('options left in question');
    if(/\b\d{2,3}\. ?(Which|Consider|Who|What|The frequency)\b/.test(o))signs.push('question in options');
    if(/Codes? ?:? ?A$/.test(s))signs.push('answer grid lost');
    return signs.length?q.id+': '+signs.join(', '):null;}).filter(Boolean);
  assert.deepEqual(bad,[]);
});
