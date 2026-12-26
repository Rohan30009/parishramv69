'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {audit}=require('../scripts/audit-storage-contract.cjs');
test('subject recall storage keys are unique and boot before storage adapter',()=>{
 const r=audit();
 assert.ok(r.subjectCount>0);
 assert.equal(r.duplicates.length,0);
 assert.equal(r.registryBeforeStore,true);
 assert.equal(new Set(r.subjectKeys).size,r.subjectCount);
});
