'use strict';
// B25 against the real database functions: the same engine, with sync_push and sync_pull run in PostgreSQL.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {load}=require('../support/load-ts.cjs'),{start,as,quote}=require('./pg.cjs');
const {sync,turnOn}=load('packages/data/sync/engine.ts'),{memoryDb}=load('packages/data/student/db.ts');
const user='00000000-0000-0000-0000-0000000000a9';
const at=h=>`2026-12-26T0${h}:00:00.000Z`;

function device(){
  const m=new Map(),store={getItem:k=>m.get(k)??null,setItem:(k,v)=>{m.set(k,v);},removeItem:k=>{m.delete(k);}},db=memoryDb();
  const json=(k,v)=>v===undefined?JSON.parse(m.get(k)??'null'):m.set(k,JSON.stringify(v));
  return{db,json,env:{db,store,subjectKeys:[],presentKeys:()=>[...m.keys()],now:()=>new Date('2026-12-26T10:00:00Z')}};
}

test('two devices sync through PostgreSQL; every record kind is accepted and nothing is doubled',async t=>{
  const pg=start();if(!pg)return t.skip('PostgreSQL is not installed (set PG_BIN)');
  try{
    pg.psql(`insert into auth.users values ('${user}');`);
    const cloud={push:async r=>{pg.psql(as(user,`select sync_push(${quote(JSON.stringify(r))}::jsonb);`));},pull:async(after,n)=>JSON.parse(pg.psql(as(user,`select sync_pull(${Number(after)},${Number(n)});`)))};
    const a=device(),b=device();
    a.json('apsc_upsc_tracker_meta_v1',{collections:{q1:{revise:true}},attemptHistory:{q1:[{ts:at(1),picked:'B',correct:false,source:'mock'}],q2:[{picked:'A',correct:true,source:'prelims_migrated'}]},lastAttempted:{},questionNotes:{q1:{text:"it's a note",updatedAt:at(1)}},quickNotes:'quick'});
    a.json('apsc_mock_full_history_v1',[{iso:at(2),score:4}]);
    a.json('sukapha_exam_attempts_v1',[{id:'p@1',paperId:'p',packId:'x',submittedAt:1780000000000}]);
    a.json('sukapha_recall_events_v1',{version:1,events:{e:{id:'e',flashcardId:'c',rating:null,updatedAt:at(3)}}});
    a.json('sukapha_flashcards_v1',{version:1,cards:{c:{interval:3}}});
    await a.db.write([{store:'events',put:{id:'s:000001',sessionId:'s',kind:'paused',at:at(1),schema:1}}]);
    await turnOn(a.env,user,true);await sync(a.env,cloud);
    await turnOn(b.env,user,true);await sync(b.env,cloud);await sync(a.env,cloud);
    assert.deepEqual(b.json('apsc_upsc_tracker_meta_v1').attemptHistory,a.json('apsc_upsc_tracker_meta_v1').attemptHistory);
    for(const k of ['apsc_mock_full_history_v1','sukapha_exam_attempts_v1','sukapha_recall_events_v1','sukapha_flashcards_v1'])assert.deepEqual(b.json(k),a.json(k),k);
    assert.equal((await b.db.all('events')).length,1);
    const counts=pg.psql(`select (select count(*) from answers),(select count(*) from notes),(select count(*) from collection_changes),(select count(*) from study_events),(select count(*) from card_reviews),(select count(*) from exam_attempts),(select count(*) from test_results),(select count(*) from state_versions);`);
    assert.equal(counts,'2|2|1|1|1|1|1|1');
  }finally{pg.stop();}
});
