'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {load,root}=require('./support/load-ts.cjs');
const C=load('packages/domain/recall/core.ts'),{POLICY}=load('packages/domain/recall/config.ts');
const R=load('packages/domain/recall/related.ts'),M=load('packages/domain/evidence/minimum.ts'),V=load('packages/domain/revision/index.ts');

const ref=(id,extra={})=>({flashcardId:id,sourceQuestionId:null,subjectId:'POL',topicId:'T',microtopicId:'M',competencyIds:[],...extra});
const at=(d,h=10)=>`2026-03-${String(d).padStart(2,'0')}T${String(h).padStart(2,'0')}:00:00.000Z`;
const attempt=n=>({sessionId:'s',attemptId:'s:'+n,source:'module'});

test('the specification example: 12 confident, 5 partial, 3 not recalled is 72.5%',()=>{
  let ev={};
  for(let i=0;i<20;i++)ev=C.record(ev,ref('c'+i),attempt(i),i<12?'CONFIDENT_RECALL':i<17?'PARTIAL_RECALL':'NO_RECALL',at(1));
  const s=C.strength(C.cardStats(Object.values(ev)),Array.from({length:40},(_,i)=>'c'+i));
  assert.equal(s.percent,72.5);assert.deepEqual([s.reviewed,s.confident,s.partial,s.none,s.available,s.coverage],[20,12,5,3,40,0.5]);
});
test('repeating a rating changes nothing; correcting it updates the same attempt; a new attempt is a new event',()=>{
  const one=C.record({},ref('a'),attempt(0),'NO_RECALL',at(1));
  assert.equal(C.record(one,ref('a'),attempt(0),'NO_RECALL',at(1,11)),one);
  const fixed=C.record(one,ref('a'),attempt(0),'CONFIDENT_RECALL',at(1,12));
  assert.equal(Object.keys(fixed).length,1);const e=Object.values(fixed)[0];assert.deepEqual([e.score,e.createdAt,e.updatedAt],[1,at(1),at(1,12)]);
  const two=C.record(fixed,ref('a'),attempt(1),'PARTIAL_RECALL',at(2));
  const st=C.cardStats(Object.values(two)).get('a');assert.deepEqual([st.attempts,st.latestScore,st.trend,st.priority,st.weighted],[2,0.5,'down','medium',0.75]);
});
test('an unrated card is recorded as unrated, never as a failure, and never erases a rating',()=>{
  const seen=C.record({},ref('a'),attempt(0),null,at(1));
  assert.equal(Object.values(seen)[0].score,null);
  const s=C.strength(C.cardStats(Object.values(seen)),['a']);assert.deepEqual([s.reviewed,s.percent],[0,null]);
  const rated=C.record(seen,ref('a'),attempt(0),'PARTIAL_RECALL',at(1,11));assert.equal(C.record(rated,ref('a'),attempt(0),null,at(1,12)),rated);
});
test('a card listed under two competencies counts once in the wider total',()=>{
  let ev=C.record({},ref('a',{competencyIds:['X','Y']}),attempt(0),'CONFIDENT_RECALL',at(1));
  ev=C.record(ev,ref('b'),attempt(1),'NO_RECALL',at(1));
  assert.equal(C.strength(C.cardStats(Object.values(ev)),['a','a','b']).percent,50);
});
test('the four mastery and recall cases, and no mastery claim without evidence',()=>{
  const recall=p=>({percent:p,reviewed:5,available:10});
  const know=a=>({state:'early',accuracy:a}),none={state:'not_enough_evidence',accuracy:null};
  assert.equal(C.intervene(know(0.3),recall(20)).action,'remediate');
  assert.equal(C.intervene(know(0.9),recall(20)).action,'reinforce');
  assert.equal(C.intervene(know(0.3),recall(90)).action,'apply');
  assert.equal(C.intervene(know(0.9),recall(90)).action,'maintain');
  assert.equal(C.intervene(none,recall(90),POLICY.confidentRunBeforeCheck).action,'practise');
  assert.equal(C.intervene(none,{percent:null,reviewed:0,available:10}),null);
});
test('accuracy is claimed only from enough different questions on enough days, using first answers',()=>{
  const a=(n,days)=>Array.from({length:n},(_,i)=>({questionId:'q'+i,correct:i%2===0,at:at(1+(i%days))}));
  assert.equal(M.estimate(a(4,4)).state,'not_enough_evidence');assert.equal(M.estimate(a(8,1)).accuracy,null);
  assert.equal(M.estimate(a(6,2)).state,'early');const big=M.estimate(a(20,4));assert.equal(big.state,'estimated');assert.ok(big.low<0.5&&big.high>0.5);
  assert.equal(M.estimate([{questionId:'q',correct:false,at:at(1)},{questionId:'q',correct:true,at:at(2)}]).correct,0);
});
test('related cards: explicit links first, then the microtopic; no duplicates, self or empty cards; neighbours kept',()=>{
  const bank=JSON.parse(fs.readFileSync(path.join(root,'data/flashcards/polity.json'))).cards;
  const rel=JSON.parse(fs.readFileSync(path.join(root,'data/flashcards/polity-relationships.json'))).relationships;
  const current=bank.find(c=>c.card_id==='FC-POL-M001-001'),out=R.relatedCards(current,[...bank,{...current},{card_id:'x',front:'',back:'',recall_module_id:'POL-M001'}],rel);
  const ids=out.map(r=>r.card.card_id);
  assert.equal(new Set(ids).size,ids.length);assert.ok(!ids.includes(current.card_id)&&!ids.includes('x'));assert.ok(out.length<=POLICY.maxRelated);
  assert.equal(out[0].relation,'Linked');assert.ok(out.some(r=>r.relation==='Same microtopic'));
  assert.ok(out.some(r=>['Prerequisite','Adjacent concept','Same topic'].includes(r.relation)));
  assert.deepEqual(R.relatedCards({card_id:'z',front:'f',back:'b'},[],{}),[]);
});
test('the revision queue holds recorded mistakes with their reason, worst first',()=>{
  const t={attemptHistory:{a:[{ts:at(1),correct:false}],b:[{ts:at(1),correct:false},{ts:at(2),correct:false}],c:[{ts:at(1),correct:true}],d:[{ts:at(1),correct:false},{ts:at(3),correct:true}]},lastAttempted:{d:{correct:true}},collections:{}};
  const q=V.mistakeQueue(t,x=>x.slice(0,10));
  assert.deepEqual(q.map(x=>x.id),['b','a']);assert.equal(q[0].reason,'Wrong 2 times, last on 2026-03-02');
  const moved=V.setMembership(t,'a','revise',true,at(4));assert.deepEqual(V.inCollection(moved,'revise'),['a']);assert.equal(moved.revisionHistory.a[0].action,'added:revise');
});
