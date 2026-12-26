'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {load,root}=require('./support/load-ts.cjs');
const {memoryDb,STORES}=load('packages/data/student/db.ts'),{importLegacy}=load('packages/data/student/import.ts'),R=load('packages/data/student/records.ts'),{ALIASES}=load('packages/domain/questions/aliases.ts');
const fixture=require('./fixtures/legacy-progress-v1.json').entries;
const dup=Object.keys(ALIASES)[0],survivor=ALIASES[dup];
const snapshot={...fixture,
  apsc_upsc_tracker_meta_v1:JSON.stringify({attemptHistory:{[dup]:[{ts:'2026-01-02T03:04:05.000Z',picked:'B',correct:true,source:'prelims'}],q2:[{ts:'2026-01-02T03:04:05.000Z',picked:'A',correct:false,source:'prelims_migrated'}]},collections:{[dup]:{wrong:true},[survivor]:{critical:true}},questionNotes:{[dup]:{text:'one'},[survivor]:{text:'two'}},quickNotes:'quick'}),
  apsc_pre_quiz_attempts_v2:JSON.stringify({q3:{picked:'C',wrongs:['A'],solved:true}}),
  sukapha_flashcards_v1:JSON.stringify({cards:{c1:{history:[{date:'2026-03-01',rating:'good',interval:3}],personalNote:'n'}}}),
  apsc_mock_full_history_v1:JSON.stringify([{id:'m1',score:4}]),
};
const dump=async db=>{const o={};for(const s of STORES)if(s!=='meta')o[s]=(await db.all(s)).sort((a,b)=>a.id.localeCompare(b.id));return o;};

test('import keeps every key, marks unknown times, follows duplicate IDs, and running twice adds nothing',async()=>{
  const db=memoryDb(),before=JSON.stringify(snapshot);
  const report=await importLegacy(db,snapshot),first=await dump(db);
  await importLegacy(db,snapshot);assert.deepEqual(await dump(db),first);
  assert.equal(JSON.stringify(snapshot),before);
  assert.deepEqual(first.legacy.map(r=>r.id),Object.keys(snapshot).sort());
  for(const r of first.legacy)assert.equal(r.value,snapshot[r.id]);
  assert.equal(report.attempts,4);assert.deepEqual(report.unreadable,[]);assert.equal(report.rejected,0);
  const a=first.attempts.find(r=>r.originalQuestionId===dup);assert.equal(a.questionId,survivor);assert.equal(a.timeKnown,true);
  assert.ok(first.attempts.filter(r=>r!==a).every(r=>r.at===null&&r.timeKnown===false));
  assert.deepEqual(first.collections.find(r=>r.id===survivor),{id:survivor,revise:false,critical:true,wrong:true});
  assert.equal(first.notes.find(r=>r.id===survivor).text,'one\n\ntwo');
  assert.equal(first.cardReviews[0].dueOn,'2026-03-04');
});
test('a corrupted value is reported and kept, and the rest still comes across',async()=>{
  const db=memoryDb(),report=await importLegacy(db,{...snapshot,apsc_pre_quiz_attempts_v2:'{broken'});
  assert.deepEqual(report.unreadable,['apsc_pre_quiz_attempts_v2']);
  assert.equal((await db.get('legacy','apsc_pre_quiz_attempts_v2')).value,'{broken');
  assert.equal(report.attempts,2);
});
test('a full store or an interrupted import leaves the database empty, and a later run succeeds',async()=>{
  const full=memoryDb(3);await assert.rejects(importLegacy(full,snapshot),/full/);
  for(const s of STORES)assert.deepEqual(await full.all(s),[]);
  const db=memoryDb();let fail=true;const flaky={...db,write:ops=>fail?Promise.reject(Error('closed')):db.write(ops)};
  await assert.rejects(importLegacy(flaky,snapshot),/closed/);fail=false;await importLegacy(flaky,snapshot);
  assert.equal((await db.all('attempts')).length,4);
});
test('backup restores to the same records; a damaged backup changes nothing',async()=>{
  const a=memoryDb();await importLegacy(a,snapshot);
  const file=JSON.parse(JSON.stringify(await R.backup(a))),b=memoryDb();
  await R.restore(b,file);assert.deepEqual(await dump(b),await dump(a));
  await assert.rejects(R.restore(b,{...file,stores:{...file.stores,notes:'x'}}),/damaged/);
  await assert.rejects(R.restore(b,{}),/not a student backup/);assert.deepEqual(await dump(b),await dump(a));
});
