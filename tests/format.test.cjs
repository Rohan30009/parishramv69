'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {load,root}=require('./support/load-ts.cjs');
const F=load('packages/domain/questions/format.ts'),H=load('packages/domain/assessment/history.ts'),L=load('packages/domain/questions/legacy.ts'),C=load('packages/contracts/src/index.ts');
const bank=JSON.parse(fs.readFileSync(path.join(root,'data/questions/prelims.json')));
const old={};old.window=old;vm.createContext(old);
for(const f of ['js/quiz-ui-functions.js','js/mock-ui-functions.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),old,{filename:f});
const plain=x=>JSON.parse(JSON.stringify(x));

test('every question and option reads exactly as in the old screens',()=>{
  const different=bank.filter(q=>JSON.stringify(plain(F.parseStem(q.stem)))!==JSON.stringify(plain(old.qParse(q.stem)))||Object.values(q.options).some(o=>F.cleanText(o)!==old.qText(o))).map(q=>q.id);
  assert.deepEqual(different,[]);
});
test('difficulty estimates match the old builder for every question',()=>{
  for(const q of bank){
    assert.equal(H.difficultyOf(q),old.getMockDifficulty(q),q.id);
  }
});
test('every question becomes a valid contract record',()=>{
  const bad=bank.flatMap(q=>C.problems(C.Question,L.toQuestion(q),q.id)).slice(0,5);
  assert.deepEqual(bad,[]);
});
