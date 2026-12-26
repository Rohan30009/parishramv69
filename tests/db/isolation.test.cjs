'use strict';
// B24: one student cannot read or change another's data, and one school cannot see another's.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const {start,as,quote}=require('./pg.cjs');
const id=n=>`00000000-0000-0000-0000-0000000000${n}`;
const [asha,bipul,teacherA,teacherB,chitra]=['a1','b1','c1','d1','e1'].map(id),schoolA=id('f1'),schoolB=id('f2'),cohortA=id('91'),cohortB=id('92');
const tables=['study_events','answers','card_reviews','notes','collection_changes','exam_attempts','test_results','state_versions'];
let db;
const push=(user,records)=>db.psql(as(user,`select sync_push(${quote(JSON.stringify(records))}::jsonb);`));
const count=(user,table='answers',where='')=>Number(db.psql(as(user,`select count(*) from ${table} ${where};`)));
const answer=(n,at='2026-12-26T10:00:00Z')=>({kind:'answer',id:'q'+n,body:{question_id:'q'+n,picked:'A',correct:true,source:'mock',at}});

before(()=>{
  db=start();if(!db)return;
  db.psql(`insert into auth.users values ('${asha}'),('${bipul}'),('${teacherA}'),('${teacherB}'),('${chitra}');
    insert into tenants values ('${schoolA}','School A'),('${schoolB}','School B');
    insert into tenant_members values ('${schoolA}','${asha}','student'),('${schoolA}','${teacherA}','teacher'),('${schoolB}','${chitra}','student'),('${schoolB}','${teacherB}','teacher');
    insert into cohorts values ('${cohortA}','${schoolA}','A1'),('${cohortB}','${schoolB}','B1');
    insert into cohort_members values ('${cohortA}','${schoolA}','${asha}','student'),('${cohortA}','${schoolA}','${teacherA}','teacher'),('${cohortB}','${schoolB}','${chitra}','student'),('${cohortB}','${schoolB}','${teacherB}','teacher');`);
  push(asha,[answer(1),answer(2)]);push(bipul,[answer(3)]);push(chitra,[answer(4)]);
});
after(()=>db?.stop());
const needs=(t)=>{if(!db){t.skip('PostgreSQL is not installed (set PG_BIN)');return false;}return true;};

test('each student sees only their own rows, in every table',t=>{
  if(!needs(t))return;
  assert.equal(count(asha),2);assert.equal(count(bipul),1);assert.equal(count(chitra),1);
  for(const table of tables)assert.equal(count(bipul,table,`where user_id <> '${bipul}'`),0,table);
});

test('a student cannot write as someone else, into another school, or change and delete rows',t=>{
  if(!needs(t))return;
  db.psql(as(bipul,`insert into answers (user_id,tenant_id,id,record) values ('${asha}','${schoolA}','forged','{}');`),{expectError:true});
  db.psql(as(bipul,`insert into answers (user_id,tenant_id,id,record) values ('${bipul}','${schoolA}','intruder','{}');`),{expectError:true});
  for(const table of tables){db.psql(as(bipul,`update ${table} set record='{}';`),{expectError:true});db.psql(as(bipul,`delete from ${table};`),{expectError:true});}
  db.psql(as(bipul,`insert into tenant_members values ('${schoolA}','${bipul}','admin');`),{expectError:true});
  db.psql(as(bipul,`insert into cohort_members values ('${cohortA}','${schoolA}','${bipul}','teacher');`),{expectError:true});
  assert.equal(count(asha),2);
});

test('a visitor who is not signed in can do nothing',t=>{
  if(!needs(t))return;
  for(const sql of [...tables.map(x=>`select * from ${x};`),`select sync_pull();`,`select sync_push('[]');`,`select delete_my_data();`,`select * from tenants;`])db.psql('set role anon;\n'+sql,{expectError:true});
});

test('a teacher sees a student only in their own cohort, only with consent, and never another school',t=>{
  if(!needs(t))return;
  assert.equal(count(teacherA),0,'no consent yet');
  db.psql(as(asha,`insert into sharing_consents (user_id,tenant_id) values ('${asha}','${schoolA}');`));
  assert.equal(count(teacherA),2);assert.equal(count(teacherA,'answers',`where user_id='${bipul}'`),0);assert.equal(count(teacherA,'answers',`where user_id='${chitra}'`),0);
  assert.equal(count(teacherB),0,'the other school sees nothing of School A');
  db.psql(as(teacherA,`insert into sharing_consents (user_id,tenant_id) values ('${chitra}','${schoolB}');`),{expectError:true});
  assert.equal(JSON.parse(db.psql(as(teacherA,'select sync_pull();'))).length,0,'sync returns only your own');
  db.psql(as(asha,`update sharing_consents set revoked_at=now() where user_id='${asha}';`));
  assert.equal(count(teacherA),0,'withdrawn');
});

test('sending twice adds nothing; rows carry the right school; a student can erase their data',t=>{
  if(!needs(t))return;
  assert.equal(push(asha,[answer(1),answer(2)]),'0');assert.equal(count(asha),2);
  assert.equal(db.psql(`select distinct tenant_id from answers where user_id='${asha}';`),schoolA);
  assert.equal(db.psql(`select distinct tenant_id from answers where user_id='${bipul}';`),id('01'));
  db.psql(as(bipul,'select delete_my_data();'));assert.equal(count(bipul),0);assert.equal(count(asha),2);
});

test('the numbered release loads into the database, and loading it twice adds nothing',t=>{
  if(!needs(t))return;
  const {sql}=require('../../tools/release/to-sql.cjs'),seed=sql();
  db.psql(seed);
  const counts=()=>db.psql('select (select count(*) from questions),(select count(*) from flashcards),(select count(*) from recall_items);');
  const first=counts();db.psql(seed);assert.equal(counts(),first);
  assert.ok(Number(first.split('|')[0])>8000,first);
  db.psql(as(asha,"update questions set payload='{}';"));
  assert.equal(db.psql("select count(*) from questions where payload='{}';"),'0','students cannot change content');
});
