'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {load,root}=require('./support/load-ts.cjs');
const S=load('packages/domain/assessment/session.ts'),{tally}=load('packages/domain/assessment/scoring.ts'),E=load('packages/domain/evidence/index.ts'),C=load('packages/contracts/src/index.ts');
const config=(()=>{const ctx={};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'js/exam-config.js'),'utf8'),ctx);return ctx.SukaphaExamConfig;})();
const golden=require('./golden/parishram-6.62.json');
const T=Date.parse('2026-12-26T10:00:00Z');
const session=(n,extra={})=>({id:'s',userId:'local',tenantId:null,mode:'exam',purpose:'mock',source:{kind:'collection',policyId:'p'},questions:Array.from({length:n},(_,i)=>({questionId:'q'+i,version:1,optionOrder:['A','B','C','D']})),contentVersion:'v',startedAt:S.iso(T),deadlineAt:S.iso(T+60000),submittedAt:null,...extra});
const key=()=>({correct:'A',verification:'official'});

test('scores equal the recorded 6.62 results for every pattern, and unscored questions count for nothing',()=>{
  for(const [name,want] of Object.entries(golden.scores)){
    const [mode,pattern]=name.split(':'),[c,w]=pattern.split('/').map(Number);
    const items=[...Array(c).fill({picked:'A',correct:'A'}),...Array(w).fill({picked:'B',correct:'A'}),{correct:'A'},{picked:'A',correct:'A',unscored:true},{picked:'B',correct:'A',unscored:true}];
    const r=tally(items,config.scoring[mode]);
    assert.deepEqual([r.correct,r.wrong,r.skipped,r.unscored],[c,w,1,2],name);
    assert.ok(Math.abs(r.score-want)<1e-6,name+' '+r.score+' '+want);
  }
});
test('a sitting is rebuilt exactly from its events, and every event is a valid record',()=>{
  let s=S.start(session(3),key),t=T;
  for(const c of [{type:'answer',letter:'B'},{type:'mark'},{type:'move',to:1},{type:'pause'},{type:'resume'},{type:'answer',letter:'A'},{type:'clear'},{type:'answer',letter:'C'},{type:'move',to:0},{type:'answer',letter:'A'},{type:'mark'},{type:'submit'}])s=S.run(s,key,c,t+=2000);
  assert.deepEqual(S.rebuild(JSON.parse(JSON.stringify(s.events))),s);
  for(const e of s.events)assert.deepEqual(C.problems(['started','paused','resumed','submitted'].includes(e.kind)?C.SessionEvent:C.ResponseEvent,e),[],e.kind);
  assert.deepEqual(s.items.map(i=>[i.answer,i.marked,i.tries]),[['A',false,2],['C',false,2],[undefined,false,0]]);
  assert.equal(s.session.submitReason,'student');
  assert.equal(new Set(s.events.map(e=>e.id)).size,s.events.length);
});
test('the first answer is the evidence; later clicks are kept only',()=>{
  let s=S.start(session(1),key);s=S.run(s,key,{type:'answer',letter:'B'},T+5000);s=S.run(s,key,{type:'answer',letter:'A'},T+6000);
  assert.deepEqual(E.firstAnswers(s.events).map(e=>e.answer),[['B']]);
  const link={questionId:'q0',competencyId:'c',taxonomyVersion:'1',role:'primary',confidence:'high',method:'human',review:{status:'approved'}};
  const [ev]=E.evidenceFrom(s.events,[link]);assert.equal(ev.correct,false);assert.equal(ev.usable,true);
  assert.deepEqual(E.evidenceFrom(s.events,[]),[]);
});
test('time on a question leaves out time away, on the real clock',()=>{
  let s=S.start(session(2),key);
  s=S.run(s,key,{type:'pause'},T+5000);s=S.run(s,key,{type:'resume'},T+25000);s=S.run(s,key,{type:'move',to:1},T+30000);
  const left=s.events.find(e=>e.kind==='left');assert.equal(left.activeMs,10000);assert.equal(left.awayMs,20000);
  assert.equal(S.secondsLeft(s,T+30000),30);
});
test('at the deadline the sitting is submitted with what was saved, and nothing changes afterwards',()=>{
  let s=S.start(session(2),key);s=S.run(s,key,{type:'answer',letter:'A'},T+1000);
  s=S.run(s,key,{type:'move',to:1},T+90000);
  assert.equal(s.session.submitReason,'time_up');assert.equal(s.session.submittedAt,S.iso(T+60000));assert.equal(s.current,0);
  assert.strictEqual(S.run(s,key,{type:'answer',letter:'B'},T+91000),s);
});
