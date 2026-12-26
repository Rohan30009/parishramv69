 'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadTypeScriptViewModel } = require('./load-typescript-view-model.cjs');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const modelPromise = loadTypeScriptViewModel('revision-view-model.ts');
const questions = Array.from({length: 29}, (_, i) => ({
  id: `q${i}`, topic: i % 2 ? 'i' : 'ii', topicFull: i % 2 ? 'Polity' : 'History',
  topicSub: i % 2 ? 'Constitution—Basics' : 'Modern–Colonial', stem: `Question ${i}`,
  exam: i % 5 === 0 ? 'CDS' : i % 5 === 1 ? 'CAPF' : i % 5 === 2 ? 'NDA' : i % 5 === 3 ? 'CSE' : 'APSC',
  isUpsc: i % 5 === 3, assam: i === 4,
}));
const tracker = {
  version:1, migratedPreQuiz:false, collections:Object.fromEntries(questions.map((q,i)=>[q.id, {revise:true,critical:i%2===0,wrong:i%3===0}])),
  attemptHistory:{},lastAttempted:{q0:{correct:false},q1:{correct:true}},revisionHistory:{},questionNotes:{},quickNotes:'',quickNotesUpdatedAt:null,
};
const progress = {q0:{studied:true},q1:{studied:true,revised:true}};
const preQuizAttempts = {q2:{wrongs:['A']},q3:{solved:true,picked:'B'}};
const normalize = value => JSON.parse(JSON.stringify(value));
function legacy(bank, collection, filters = {}) {
  const ctx = {
    PRELIMS_MCQS:questions,trackerMeta:tracker,state:progress,
    PRE_SUBJECT_META:[{key:'i',short:'I'},{key:'ii',short:'II'}],
    COLLECTION_META:{revise:{label:'Revise',desc:'',numColor:''},critical:{label:'Critical',desc:'',numColor:''},wrong:{label:'Wrong',desc:'',numColor:''}},
    window:{SukaphaStateAccess:{getPreQuizAttemptsSnapshot:()=>preQuizAttempts}},
    document:{getElementById:()=>null},esc:x=>String(x),
    getSubjectMeta:key=>({short:key}),getSubTopicLabel:q=>q.topicSub,
    getCollectionPillsHtml:()=>'',getRecallBadgeHtml:()=>'',
    isInCollection:(id,key)=>Boolean(tracker.collections[id]?.[key]),
  };
  vm.createContext(ctx);
  vm.runInContext(read('js/revision-ui-functions.js'),ctx);
  vm.runInContext(read('js/revision-bank-ui-functions.js'),ctx);
  vm.runInContext(`var rbQb=${JSON.stringify(bank)}; var rbSubject=${JSON.stringify(filters.subject||'all')}; var rbTopicFilter=${JSON.stringify(filters.topic||'all')}; var rbSourceFilter=${JSON.stringify(filters.source||'all')}; var rbStatusFilter=${JSON.stringify(filters.status||'all')}; var rbSearch=${JSON.stringify(filters.search||'')}; var rbPage=${Number(filters.page||1)}; var RB_PER_PAGE=12;`,ctx);
  const el={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null};
  vm.runInContext(`renderRbCollectionPage(__container, ${JSON.stringify(collection)})`,Object.assign(ctx,{__container:el}));
  const base=normalize(vm.runInContext(`getRbCollectionQuestions(${JSON.stringify(collection)}).map(q=>q.id)`,ctx));
  return {base,html:el.innerHTML,page:ctx.rbPage};
}
function model(questionsInput=questions) {
  return {questions:questionsInput,tracker,progress,preQuizAttempts,questionCount:questionsInput.length,topicCount:2,questionsAvailable:true};
}
function assertParity(legacyOutput,actual) {
  assert.equal(actual.page,legacyOutput.page);
  assert.deepEqual(actual.questions.map(q=>q.id), [...legacyOutput.html.matchAll(/data-rb-prac-q="([^"]+)"/g)].map(m=>m[1]));
}
test('legacy question-bank pools and collection membership',async()=>{
  const m=await modelPromise;
  for (const bank of ['apsc_qb','upsc_qb','entire_qb']) for (const col of ['revise','critical','wrong']) {
    const old=legacy(bank,col);
    const pool=m.selectRevisionQuestionPool(questions,bank);
    assert.deepEqual(m.selectRevisionCollection(pool,tracker,col).map(q=>q.id),old.base);
  }
});
test('legacy collection overview counts and preview membership',async()=>{
  const m=await modelPromise;
  for(const bank of ['apsc_qb','upsc_qb','entire_qb']) {
    const overview=m.selectRevisionOverview(questions,tracker,bank);
    for(const col of ['revise','critical','wrong']) {
      const old=legacy(bank,col);
      assert.equal(overview.counts[col],old.base.length);
      assert.deepEqual(overview.previews[col].map(q=>q.id),old.base.slice(0,3));
    }
  }
});
test('legacy page rows, source/status/subject/search filters and pagination',async()=>{
  const m=await modelPromise;
  for(const filters of [{},{page:2},{page:4},{source:'cds'},{source:'apsc'},{source:'upsc'},
    {source:'capf'},{source:'nda'},{subject:'i'},{topic:'ii'},{status:'studied'},
    {status:'pending'},{status:'revised'},{status:'correct'},{status:'incorrect'},
    {search:'question 1'},{source:'cds',status:'incorrect'}]) {
    const old=legacy('apsc_qb','revise',filters);
    const actual=m.selectRevisionBankPage(model(),{questionBank:'apsc_qb',collection:'revise',...filters});
    assertParity(old,actual);
  }
});
test('no question rows never fabricates a revision bank',async()=>{
  const m=await modelPromise;
  const result=m.createRevisionViewModel({questionCount:29,topicCount:2,preQuizAttempts:{},progress:{}} ,undefined,tracker);
  assert.equal(result.questionsAvailable,false);
  assert.equal(result.questions,null);
});
