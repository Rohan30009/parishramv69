'use strict';
// Exam packs: the content itself, scoring, the sectional timetable, maths layout and stored attempts.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {load,root}=require('./support/load-ts.cjs');
const packs=require('../tools/content/packs/index.cjs');
const S=load('packages/domain/exam/sectional'),{score,marksFor,showMarks}=load('packages/domain/exam/score'),{parseMath}=load('packages/domain/exam/math'),store=load('packages/data/student/exam-store');
const json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const memory=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),map:m};};
const papers=()=>json('content/packs/index.json').packs.flatMap(id=>json(`content/packs/${id}/pack.json`).papers.map(p=>({pack:json(`content/packs/${id}/pack.json`),id:p.id,at:`content/packs/${id}/papers/${p.id}/`})));

test('every pack passes its checks and items.json is current',()=>{
  for(const r of packs.run({write:false}))assert.deepEqual(r.problems,[],r.pack.id);
});

test('five papers, their counts, and the answers that are not scored',()=>{
  const got=Object.fromEntries(papers().map(p=>{const k=json(p.at+'key.json');return [p.id,[k.length,k.filter(x=>x.status==='provisional').length,k.filter(x=>x.status==='review').length,k.filter(x=>x.status==='unresolved').length]];}));
  assert.deepEqual(got,{
    SBI_PO_PRE_2025_03_08_S1:[100,96,0,4],SBI_PO_PRE_2026_08_01_S1:[100,99,0,1],SBI_PO_PRE_2026_08_01_S2:[100,87,5,8],
    UPSC_NDA_2026_I_MATH_A:[120,103,10,7],UPSC_NDA_2026_II_MATH_A:[120,108,11,1],
  });
  for(const p of papers())assert.ok(!/"(answer|solution|hint|guide)"/.test(fs.readFileSync(path.join(root,p.at+'questions.json'),'utf8')),p.id+' questions file holds no answers');
});

test('NDA marking is exact: +5/2 and -5/6 are never rounded before adding',()=>{
  const nda={correct:[5,2],wrong:[5,6]};
  assert.equal(marksFor(1,3,nda).score,0);assert.equal(marksFor(120,0,nda).score,300);assert.equal(marksFor(0,6,nda).score,-5);
  assert.equal(marksFor(1,1,nda).score,5/3);assert.equal(showMarks(-5/6),'−0.83');
  assert.equal(marksFor(1,1,{correct:[1,1],wrong:[1,4]}).score,0.75);
});

test('a flagged or unresolved question never adds or removes marks',()=>{
  const pack={marking:{correct:[1,1],wrong:[1,4]},sections:[{id:'a',name:'A'}]};
  const qs=['1','2','3','4'].map(id=>({id,section:'a',topic:'t'}));
  const keys=new Map([['1',{answer:'A',status:'provisional'}],['2',{answer:'A',status:'review'}],['3',{answer:null,status:'unresolved'}],['4',{answer:'B',status:'official'}]]);
  const r=score(pack,qs,keys,['A','B','C',undefined].map(answer=>({answer,marked:false,visited:true,ms:1000}))).all;
  assert.deepEqual([r.correct,r.incorrect,r.unattempted,r.excluded,r.excludedAnswered,r.score,r.max,r.accuracy,r.attempted],[1,0,1,2,2,1,2,1,3]);
});

const sections=[{id:'e',minutes:20,questions:3},{id:'q',minutes:20,questions:2},{id:'r',minutes:20,questions:2}];
const T0=1_000_000,min=60_000;

test('sectional: select is not save; mark, clear and palette follow the five states',()=>{
  let s=S.startSectional(sections,T0);const go=(c,at=1000)=>{s=S.act(s,c,T0+at);};
  go({type:'select',letter:'A'});go({type:'go',to:1});go({type:'go',to:0});
  assert.equal(s.selected,undefined);assert.equal(S.statusOf(s.items[0]),'unanswered');assert.equal(S.statusOf(s.items[2]),'notVisited');
  go({type:'select',letter:'B'});go({type:'save'});assert.equal(s.current,1);assert.equal(S.statusOf(s.items[0]),'answered');
  go({type:'select',letter:'C'});go({type:'mark'});assert.equal(S.statusOf(s.items[1]),'answeredMarked');
  go({type:'mark'});assert.equal(S.statusOf(s.items[2]),'marked');assert.equal(s.current,2,'stays on the last question of the section');
  go({type:'go',to:3});assert.equal(s.current,2,'another section cannot be opened');
  go({type:'go',to:1});assert.equal(s.selected,'C');go({type:'clear'});assert.equal(S.statusOf(s.items[1]),'marked');
  go({type:'go',to:0});go({type:'save'});assert.equal(S.statusOf(s.items[0]),'answered');
});

test('sectional: fixed timetable, early submission, expiry, and no time back',()=>{
  let s=S.startSectional(sections,T0);
  s=S.act(s,{type:'select',letter:'A'},T0+min);s=S.act(s,{type:'submitSection'},T0+5*min);
  assert.ok(S.waiting(s));assert.equal(s.items[0].saved,undefined);assert.equal(s.sections[1].endsAt,T0+40*min,'the timetable does not move');
  assert.equal(S.act(s,{type:'select',letter:'A'},T0+6*min).selected,undefined);
  s=S.advance(s,T0+20*min);assert.equal(s.section,1);assert.equal(s.current,3);
  // An action sent from a section that has just closed changes nothing in the next one.
  const late=S.act({...s,selected:'D'},{type:'save'},T0+41*min);assert.equal(late.section,2);assert.equal(late.items[3].saved,undefined);assert.equal(late.items[5].saved,undefined);
  // The device clock moved back: the latest time seen still counts.
  const seen=S.advance(s,T0+39*min);assert.equal(S.sectionSecondsLeft(seen,T0),60);
  const end=S.advance(s,T0+500*min);assert.equal(end.submittedAt,T0+60*min);assert.equal(end.reason,'time_up');
  assert.strictEqual(S.advance(end,T0+600*min),end,'a finished test is never reopened');
  assert.ok(end.items.every(x=>x.ms>=0&&x.ms<=20*min));
  let last=S.advance(S.startSectional(sections,T0),T0+41*min);last=S.act(last,{type:'submitSection'},T0+42*min);assert.equal(last.submittedAt,T0+42*min);assert.equal(last.reason,'student');
});

test('maths notation: powers, subscripts, matrices and determinants; anything else is left as written',()=>{
  assert.deepEqual(parseMath('x^2 + p_(n−1)'),['x',{sup:['2']},' + p',{sub:['n−1']}]);
  assert.deepEqual(parseMath('m^th'),['m',{sup:['th']}]);
  const m=parseMath('A = [[1, −tan θ], [tan θ, 1]].');assert.equal(m[1].kind,'matrix');assert.equal(m[1].matrix.length,2);assert.equal(m[2],'.');
  assert.equal(parseMath('|[a, b, c], [p, q, r], [x, y, z]|')[0].kind,'det');
  for(const plain of ['[π/4, π/2]','|[x]|','[[a, b], [c]]','[3x], where [·] is the greatest integer function','|x − 1|'])assert.deepEqual(parseMath(plain),[plain]);
});

test('attempts: stored once, progress only from scored answers, another tab is not overwritten',()=>{
  const m=memory(),a=store.saveActive(m,{packId:'p',paperId:'x',startedAt:1,rev:0,kind:'sectional',state:{}});
  const b=store.saveActive(m,a);assert.equal(b.rev,2);
  assert.throws(()=>store.saveActive(m,a),/another tab/);
  const attempt={id:'x@1',packId:'p',paperId:'x',startedAt:1,submittedAt:2,reason:'student',questionIds:['q1','q2'],responses:[{answer:'A'},{answer:'B'}],summary:{}};
  const correct=id=>(id==='q1'?'A':null);
  store.finishAttempt(m,attempt,correct);store.finishAttempt(m,attempt,correct);
  assert.equal(store.readAttempts(m).length,1);assert.deepEqual(store.readActive(m),{});
  const t=JSON.parse(m.getItem('apsc_upsc_tracker_meta_v1'));assert.deepEqual(Object.keys(t.attemptHistory),['q1']);assert.equal(t.attemptHistory.q1.length,1);
  assert.throws(()=>store.saveActive(m,b),/another tab/,'a finished attempt cannot be revived');
});

test('new exam keys travel in the student backup',()=>{
  const vm=require('node:vm'),map=new Map();
  const ctx={localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),get length(){return map.size;},key:i=>[...map.keys()][i]},SukaphaSubjects:{list:[]},console};
  ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'js/store.js'),'utf8'),ctx);
  ctx.SukaphaStore.restoreSnapshot({sukapha_exam_active_v1:'{}',sukapha_exam_attempts_v1:'[]'});
  assert.deepEqual(Object.keys(ctx.SukaphaStore.exportSnapshot()).sort(),['sukapha_exam_active_v1','sukapha_exam_attempts_v1']);
});
