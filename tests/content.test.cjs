'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {load,root}=require('./support/load-ts.cjs');
const {convert,GENERATED}=require('../tools/content/convert/index.cjs'),D=load('packages/data/content/index.ts');
const first=convert(),target=path.join(root,'content');
const read=async p=>JSON.parse(fs.readFileSync(path.join(target,p),'utf8'));
const subjects=['polity','economy','geography','environment','science','history','current','aptitude'];

test('every record can be rebuilt exactly, and the counts are complete',()=>{
  const c=first.report.counts;
  assert.equal(c.differences,0);assert.equal(c.questions,9463);assert.equal(c.assamHistory,210);assert.equal(c.flashcards,2638);
  assert.equal(c.recallModules,308);assert.equal(c.papers,40);assert.equal(c.legacySerials,2515);assert.equal(c.duplicatePairs,13);assert.equal(c.wrongExamFlags,0);
});
test('converting twice gives identical files, and content/ matches data/ (if not, run "npm run content")',()=>{
  assert.deepEqual(convert().out,first.out);
  const list=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(path.join(d,e.name)):[path.relative(target,path.join(d,e.name))]);
  assert.deepEqual(list(target).filter(f=>GENERATED.includes(f.split(path.sep)[0])).sort(),Object.keys(first.out).sort());
  for(const [name,text] of Object.entries(first.out))assert.ok(fs.readFileSync(path.join(target,name),'utf8')===text,name);
});
test('content loads through the checked reader with every ID kept once',async()=>{
  const ids=[];for(const s of subjects){ids.push(...(await D.loadQuestions(read,s)).map(q=>q.id));await D.loadFlashcards(read,s);await D.loadRecall(read,s);}
  await D.loadPapers(read);
  assert.deepEqual(ids.sort(),JSON.parse(fs.readFileSync(path.join(root,'data/questions/prelims.json'))).map(q=>q.id).sort());
});
