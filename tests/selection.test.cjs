'use strict';
// B06, B07, B12 and B14: source policies, the mock generator, bank filters and result explanations.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {load,root}=require('./support/load-ts.cjs');
const C=load('packages/contracts/src/index.ts'),S=load('packages/domain/selection/index.ts'),B=load('packages/domain/selection/browse.ts'),
  G=load('packages/domain/assessment/generate.ts'),R=load('packages/domain/results/index.ts'),H=load('packages/domain/assessment/history.ts');
const {audit}=require('../tools/content/audit/mocks.cjs');
const json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const items=json('content/app/bank-index.json'),policies=json('content/policies/policies.json'),blueprints=json('content/blueprints/blueprints.json');
const bank=json('data/questions/prelims.json'),byId=new Map(bank.map(q=>[q.id,q]));
const rules={};rules.window=rules;vm.createContext(rules);for(const f of ['js/eligibility.js','js/exam-config.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),rules);
const policy=id=>policies.find(p=>p.id===id),blueprint=id=>blueprints.find(b=>b.id===id);
const none={lastAttempted:{},collections:{}};
const filters=o=>({...B.readFilters(''),...o});

test('policies, blueprints and exams are valid records, and every exam group and paper is registered',()=>{
  for(const p of policies)assert.deepEqual(C.problems(C.SourcePolicy,p,p.id),[]);
  for(const b of blueprints){assert.deepEqual(C.problems(C.Blueprint,b,b.id),[]);assert.equal(b.rulesVerified,false);
    const mode={'apsc-prelims':'apsc_mode','upsc-prelims':'upsc_mode','cds-gk':'cds_mode'}[b.id],old=rules.SukaphaExamConfig;
    assert.deepEqual([b.totalQuestions,b.durationSec,b.positiveMarks,b.negativeMarks],[old.modes[mode].questionCount,old.modes[mode].durationSec,old.scoring[b.marking].positive,old.scoring[b.marking].negative]);}
  const exams=new Set(json('content/exams/exams.json').map(e=>e.id)),papers=json('content/papers/papers.json');
  assert.equal(papers.length,40);for(const p of papers)assert.ok(exams.has(p.examId),p.id);for(const q of items)assert.ok(exams.has(q.examId),q.id);
});
test('policy counts equal a direct count of the data, with each duplicate counted once',()=>{
  const assam=q=>!!q.assam,apsc=q=>['cce','allied'].includes(q.examGroup),dups=new Map(items.filter(q=>q.survivor).map(q=>[q.id,q.survivor]));
  const direct={'all-sources':()=>true,'all-minus-assam':q=>!assam(q),'upsc-only':q=>!apsc(q),'apsc-plus-assam':q=>apsc(q)||assam(q),'only-assam':assam,
    'non-pyq-only':()=>false,'maths-minus-nda':()=>false,'nda-maths':()=>false};
  for(const [id,rule] of Object.entries(direct)){
    const ids=new Set(bank.filter(rule).map(q=>q.id)),twice=[...dups].filter(([d,s])=>ids.has(d)&&ids.has(s)).length;
    assert.equal(S.select(policy(id),items).length,ids.size-twice,id);
  }
  assert.deepEqual(['all-sources','all-minus-assam','upsc-only','apsc-plus-assam','only-assam','pyq-only'].map(id=>S.select(policy(id),items).length),[9450,8370,6352,3244,1080,3298]);
});
test('the same seed gives the same paper, another seed another, and unseen questions come first',()=>{
  const b=blueprint('apsc-prelims'),p=policy('all-sources');
  const one=G.generate(b,p,items,'medium','a');assert.deepEqual(G.generate(b,p,items,'medium','a'),one);assert.notDeepEqual(G.generate(b,p,items,'medium','z').questionIds,one.questionIds);
  assert.deepEqual(C.problems(C.GeneratedMock,Object.fromEntries(Object.entries(one).filter(([k])=>!['complete','poolSize','labelled'].includes(k))),'mock'),[]);
  assert.equal(one.questionIds.filter(id=>byId.get(id).assam).length,33);assert.deepEqual(one.shortfalls,[]);
  const next=G.generate(b,p,items,'medium','a',new Set(one.questionIds));assert.equal(next.questionIds.filter(id=>one.questionIds.includes(id)).length,0);
});
test('a source that cannot supply the Assam share says so instead of dropping the questions',()=>{
  const m=G.generate(blueprint('apsc-prelims'),policy('all-minus-assam'),items,'easy','1');
  assert.equal(m.questionIds.length,100);assert.deepEqual(m.shortfalls,[{rule:'quota:assam',wanted:33,found:0,relaxedTo:'other questions'}]);
  // The UPSC papers alone hold enough Assam questions today, so no shortfall is due there.
  const upsc=G.generate(blueprint('apsc-prelims'),policy('upsc-only'),items,'easy','1');assert.deepEqual(upsc.shortfalls,[]);
  const few=items.filter(q=>!q.regions.includes('assam')||q.family!=='upsc'),scarce=G.generate(blueprint('apsc-prelims'),policy('upsc-only'),few,'easy','1');
  assert.deepEqual(scarce.shortfalls.map(s=>[s.rule,s.wanted,s.found]),[['quota:assam',33,0]]);
  const empty=G.generate(blueprint('cds-gk'),policy('nda-maths'),items,'easy','1');assert.equal(empty.complete,false);assert.deepEqual(empty.shortfalls,[{rule:'questions',wanted:120,found:0,relaxedTo:'none'}]);
});
test('every format, source and level: no duplicates, and quotas met or reported (20 each; "npm run audit:mocks" runs 1,000)',()=>{
  const r=audit(20);assert.equal(r.made,3*9*3*20);assert.deepEqual(r.problems,[]);
});
test('every bank filter value gives the same count as counting the data directly',()=>{
  const all=B.browse(items,policies,filters({}),none),ids=new Set(all.map(q=>q.id)),raw=bank.filter(q=>ids.has(q.id));
  const groups={exam:q=>q.examGroup,year:q=>String(Number(q.year)||null),subject:q=>({i:'current',ii:'history',iii:'geography',iv:'polity',v:'economy',vi:'environment',vii:'science',viii:'aptitude'})[q.topic],topic:q=>q.stdTopic||''};
  for(const [key,of] of Object.entries(groups))for(const v of new Set(raw.map(of))){if(!v||v==='null')continue;assert.equal(B.browse(items,policies,filters({[key]:v}),none).length,raw.filter(q=>of(q)===v).length,`${key}=${v}`);}
  const statuses={official:['official_verified','official_key_series_a'],provisional:['official_provisional'],estimated:['best_estimated'],dropped:['dropped'],secondary:['secondary_key_aligned','secondary_unverified'],unknown:['provisional','unverified'],unrecorded:['verified','academic_verified',undefined,'']};
  for(const [v,old] of Object.entries(statuses))assert.equal(B.browse(items,policies,filters({key:v}),none).length,raw.filter(q=>old.includes(q.answerStatus)).length,v);
  const [a,b,c]=all.map(q=>q.id),student={lastAttempted:{[a]:{correct:true},[b]:{correct:false}},collections:{[c]:{revise:true}}};
  const found=o=>B.browse(items,policies,filters(o),student).map(q=>q.id);
  assert.deepEqual(found({history:'right'}),[a]);assert.deepEqual(found({history:'wrong'}),[b]);assert.equal(found({history:'new'}).length,all.length-2);assert.deepEqual(found({collection:'revise'}),[c]);
});
test('bank filters survive a round trip through the page address',()=>{
  const f=filters({policy:'only-assam',subject:'polity',topic:'Constitution & Preamble',q:'a&b=c'});
  assert.deepEqual(B.readFilters(B.writeFilters(f)),f);assert.equal(B.writeFilters(filters({})),'');
});
test('every question has one revision step',()=>{
  const read=(k,s)=>json(`content/${k}/${s}.json`),seen={recall:0,card:0,practise:0};
  const links=Object.fromEntries([...new Set(items.map(q=>q.subjectId))].map(s=>[s,[read('recall',s),read('flashcards',s)]]));
  for(const q of items){const step=R.nextStep(q.id,q,...links[q.subjectId]);seen[step.kind]++;assert.ok(step.kind!=='practise'||step.subject,q.id);}
  assert.equal(seen.recall+seen.card+seen.practise,items.length);assert.ok(seen.recall>7000,JSON.stringify(seen));
});
test('a saved paper result is rebuilt with its option order, and its totals match the recorded score',()=>{
  const qs=bank.filter(q=>q.answer).slice(0,4),order=['B','A','C','D'];
  const shown=qs.map(q=>({...q,options:{A:q.options.B,B:q.options.A,C:q.options.C,D:q.options.D},answer:order[['A','B','C','D'].indexOf(q.answer)]}));
  const record=H.historyRecord({mode:'apsc_mode',marking:'apsc',pool:'x',questions:shown.map(q=>({...q,canonicalOptionOrder:order})),answers:{0:shown[0].answer,1:shown[1].answer==='A'?'B':'A',3:shown[3].answer},marked:{1:true},startedAt:0,endedAt:60000,durationSec:7200,timeUp:false,topics:[],
    paper:{paperId:'p',title:'P',positiveMarks:2,negativeMarks:.5,maximumMarks:8}},rules.SukaphaExamConfig.scoring);
  const list=R.rows(record,byId);
  assert.deepEqual(list.map(r=>r.outcome),['correct','wrong','skipped','correct']);assert.equal(list[0].options.A,qs[0].options.B);
  const [total]=R.breakdown(list,()=> 'all');assert.deepEqual([total.correct,total.wrong,total.skipped,total.total],[record.correct,record.wrong,record.skipped,record.total]);
});
