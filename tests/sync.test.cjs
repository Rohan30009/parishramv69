'use strict';
// B25: two devices, long offline spells and interruptions. Nothing is lost and nothing is doubled.
const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./support/load-ts.cjs');
const {sync,turnOn,turnOff,readState}=load('packages/data/sync/engine.ts'),{memoryDb}=load('packages/data/student/db.ts');

function memoryStore(){const m=new Map();return{m,getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{m.set(k,String(v));},removeItem:k=>{m.delete(k);}};}
/** The account, behaving like the SQL: records are only added, a repeat is ignored, pulls go by number. */
function server(){const rows=[],ids=new Set();return{rows,
  async push(records){for(const r of structuredClone(records)){const k=r.kind+'|'+r.id;if(!ids.has(k)){ids.add(k);rows.push({seq:rows.length+1,record:r});}}},
  async pull(after,limit){return structuredClone(rows.filter(r=>r.seq>after).slice(0,limit));}};}
function device(){
  const store=memoryStore(),db=memoryDb();let clock=Date.parse('2026-12-26T00:00:00Z');
  const env={db,store,subjectKeys:['sukapha_polity_recall_v1'],presentKeys:()=>[...store.m.keys()],now:()=>new Date(clock+=1000)};
  const json=(k,v)=>v===undefined?JSON.parse(store.getItem(k)??'null'):store.setItem(k,JSON.stringify(v));
  const tracker=fn=>{const t=json('apsc_upsc_tracker_meta_v1')??{collections:{},attemptHistory:{},lastAttempted:{},questionNotes:{},quickNotes:''};fn(t);json('apsc_upsc_tracker_meta_v1',t);};
  return{env,store,db,json,tracker,
    answer:(q,ts)=>tracker(t=>{(t.attemptHistory[q]??=[]).push({ts,picked:'A',correct:true,source:'mock'});}),
    noteText:(q,text,updatedAt)=>tracker(t=>{t.questionNotes[q]={text,updatedAt};}),
    answers:()=>Object.entries(json('apsc_upsc_tracker_meta_v1')?.attemptHistory??{}).flatMap(([q,l])=>l.map(a=>q+'@'+a.ts)).sort(),
    notes:()=>json('apsc_upsc_tracker_meta_v1')?.questionNotes??{}};
}
const day=(h,m=0,s=0)=>`2026-12-26T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.000Z`;

test('two devices offline for a day then reconnect: everything from both, once; latest note wins and the other is kept',async()=>{
  const cloud=server(),a=device(),b=device();
  await turnOn(a.env,'u',true);await turnOn(b.env,'u',true);await sync(a.env,cloud);await sync(b.env,cloud);
  a.answer('q1',day(1));a.noteText('q9','from the phone',day(2));a.tracker(t=>{t.collections.q1={revise:true,critical:false,wrong:false};});
  b.answer('q2',day(3));b.noteText('q9','from the laptop, later',day(4));b.json('sukapha_exam_attempts_v1',[{id:'p@1',paperId:'p',packId:'x',submittedAt:5}]);
  a.json('sukapha_recall_events_v1',{version:1,events:{'recall:1:c':{id:'recall:1:c',flashcardId:'c',rating:'good',updatedAt:day(5)}}});
  await a.db.write([{store:'events',put:{id:'s:000001',sessionId:'s',kind:'paused',at:day(1),schema:1}}]);
  await sync(a.env,cloud);await sync(b.env,cloud);await sync(a.env,cloud);
  for(const d of [a,b]){
    assert.deepEqual(d.answers(),['q1@'+day(1),'q2@'+day(3)]);
    assert.equal(d.notes().q9.text,'from the laptop, later');
    assert.equal(d.json('apsc_upsc_tracker_meta_v1').collections.q1.revise,true);
    assert.equal(d.json('sukapha_exam_attempts_v1').length,1);
    assert.equal(Object.keys(d.json('sukapha_recall_events_v1').events).length,1);
    assert.equal((await d.db.all('events')).length,1);
  }
  assert.ok(cloud.rows.some(r=>r.record.body.text==='from the phone'),'the earlier note is kept in the account');
  const before=cloud.rows.length;await sync(a.env,cloud);await sync(b.env,cloud);assert.equal(cloud.rows.length,before,'nothing is sent twice');
});

test('removing a bookmark stays removed, and a correction to a card rating reaches the other device',async()=>{
  const cloud=server(),a=device(),b=device();
  await turnOn(a.env,'u',true);await turnOn(b.env,'u',true);
  a.json('sukapha_flashcard_bookmarks_v1',{version:1,cards:{c1:{at:day(1)}}});
  a.json('sukapha_recall_events_v1',{version:1,events:{e:{id:'e',flashcardId:'c1',rating:'again',updatedAt:day(1)}}});
  await sync(a.env,cloud);await sync(b.env,cloud);
  assert.ok(b.json('sukapha_flashcard_bookmarks_v1').cards.c1);
  a.json('sukapha_flashcard_bookmarks_v1',{version:1,cards:{}});
  a.json('sukapha_recall_events_v1',{version:1,events:{e:{id:'e',flashcardId:'c1',rating:'easy',updatedAt:day(2)}}});
  await sync(a.env,cloud);await sync(b.env,cloud);await sync(a.env,cloud);
  for(const d of [a,b]){assert.equal(d.json('sukapha_flashcard_bookmarks_v1').cards.c1,undefined);assert.equal(d.json('sukapha_recall_events_v1').events.e.rating,'easy');}
});

test('existing progress is uploaded only if the student says so; turning sync off leaves the browser copy complete',async()=>{
  const cloud=server(),a=device();a.answer('old',day(1));a.noteText('q','mine',day(1));
  await turnOn(a.env,'u',false);await sync(a.env,cloud);assert.equal(cloud.rows.length,0);
  a.answer('new',day(2));await sync(a.env,cloud);assert.deepEqual(cloud.rows.map(r=>r.record.body.question_id),['new']);
  const copy=new Map(a.store.m);await turnOff(a.db);assert.deepEqual(a.store.m,copy);assert.equal(await readState(a.db),undefined);
  await assert.rejects(sync(a.env,cloud),/Sync is off/);
});

test('unreadable saved data is left exactly as it was',async()=>{
  const cloud=server(),a=device(),b=device();a.answer('q1',day(1));await turnOn(a.env,'u',true);await sync(a.env,cloud);
  b.store.setItem('apsc_upsc_tracker_meta_v1','{broken');await turnOn(b.env,'u',true);
  await assert.rejects(sync(b.env,cloud));assert.equal(b.store.getItem('apsc_upsc_tracker_meta_v1'),'{broken');
});

test('1,000 simulated interruptions: no event lost or doubled',async()=>{
  let seed=20261226;const random=()=>(seed=(seed*48271)%2147483647)/2147483647;
  const cloud=server(),devices=[device(),device()];let interruptions=0,armed=false;
  const fail=(chance,what)=>{if(armed&&random()<chance){interruptions++;armed=false;throw new Error('interrupted: '+what);}};
  const flaky={async push(r){fail(.25,'before send');await cloud.push(r);fail(.3,'reply lost');},async pull(a,n){fail(.2,'fetch');return cloud.pull(a,n);}};
  for(const d of devices){
    await turnOn(d.env,'u',true);
    const {setItem}=d.store,{write}=d.db;
    d.env.store={...d.store,setItem:(k,v)=>{fail(.1,'storage write');setItem(k,v);}};
    d.env.db={...d.db,write:async ops=>{fail(.08,'database write');await write(ops);}};
  }
  const answered=[],events=[];let n=0;
  while(interruptions<1000){
    const i=random()<.5?0:1,d=devices[i];
    if(random()<.3){const q='q'+Math.floor(random()*40),ts=new Date(Date.parse(day(0))+(++n)*1000).toISOString();d.answer(q,ts);answered.push(q+'@'+ts);}
    if(random()<.05){const id=`s${i}:${String(++n).padStart(6,'0')}`;await d.db.write([{store:'events',put:{id,sessionId:'s'+i,kind:'paused',at:day(1),schema:1}}]);events.push(id);}
    armed=true;
    try{await sync(d.env,flaky);}catch(e){assert.match(e.message,/interrupted/);}
    armed=false;
  }
  for(let k=0;k<2;k++)for(const d of devices)await sync(d.env,cloud);
  answered.sort();events.sort();
  assert.ok(answered.length>100);
  for(const d of devices){assert.deepEqual(d.answers(),answered);assert.deepEqual((await d.db.all('events')).map(e=>e.id).sort(),events);}
  assert.equal(cloud.rows.filter(r=>r.record.kind==='answer').length,answered.length);
  assert.equal(cloud.rows.filter(r=>r.record.kind==='event').length,events.length);
});
