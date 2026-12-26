'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadTypeScriptViewModel } = require('./load-typescript-view-model.cjs');

const root = path.resolve(__dirname, '..');
const schedulerSource = fs.readFileSync(path.join(root, 'js/flashcard-scheduler.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(root, 'js/flashcard-ui.js'), 'utf8');
const modelPromise = loadTypeScriptViewModel('flashcard-view-model.ts');
const clean = x => JSON.parse(JSON.stringify(x));

function legacy(store, today) {
  const memory = new Map([['sukapha_flashcards_v1', JSON.stringify(store)]]);
  const localStorage = {
    getItem: k => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, String(v)),
  };
  const context = { SukaphaStore: localStorage, console, Date, JSON, setTimeout, clearTimeout };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(schedulerSource, context, {filename: 'flashcard-scheduler.js'});
  const stats = clean(context.FlashcardScheduler.getStats(today));
  // Run the actual UI's due-list expression, not a duplicate selector implementation.
  const match = uiSource.match(/var dueList = ([\s\S]*?\.filter\(function \(c\) \{ return [\s\S]*?\}\);)/);
  assert.ok(match, 'legacy openCentre due-list expression must remain discoverable');
  context.today = today;
  context.store = context.FlashcardScheduler.loadStore();
  const due = clean(vm.runInContext(match[1], context));
  return { stats, due, scheduler: context.FlashcardScheduler };
}

const today = '2026-12-25';
const store = {schema_version:'1.0.0',cards:{
  'FC-POL-1': {card_id:'FC-POL-1',subject:'Polity',subject_code:'POL',front:'A',learningState:'new',nextReviewDate:null},
  'FC-HIS-2': {card_id:'FC-HIS-2',subject:'History',subject_code:'HIS',front:'B',learningState:'learning',lapseCount:2,nextReviewDate:'2026-12-24'},
  'FC-POL-3': {card_id:'FC-POL-3',subject:'Polity',subject_code:'POL',front:'C',learningState:'maintenance',nextReviewDate:today},
  'FC-POL-4': {card_id:'FC-POL-4',subject:'Polity',subject_code:'POL',front:'D',suspended:true,learningState:'new',nextReviewDate:'2026-12-20'},
  'FC-ENV-5': {card_id:'FC-ENV-5',subject:'Environment',subject_code:'ENV',front:'E',learningState:'learning',nextReviewDate:'2027-01-01'},
}};

test('empty scheduler: stats and UI preview agree exactly with legacy', async () => {
  const model = await modelPromise;
  const empty = {cards:{}};
  const expected = legacy(empty,today);
  assert.deepEqual(clean(model.selectFlashcardStats(empty,today)),expected.stats);
  assert.deepEqual(clean(model.selectFlashcardDuePreview(empty,today)),expected.due);
});

test('saved-card stats match the actual legacy scheduler across statuses', async () => {
  const model = await modelPromise;
  assert.deepEqual(clean(model.selectFlashcardStats(store,today)),legacy(store,today).stats);
});

test('due preview matches legacy UI order, suspended handling and missing dates', async () => {
  const model = await modelPromise;
  const expected = legacy(store,today).due;
  assert.deepEqual(clean(model.selectFlashcardDuePreview(store,today)),expected);
  assert.deepEqual(clean(model.selectFlashcardDuePreview(store,today,2)),expected.slice(0,2));
});

test('React view model delegates stats to authoritative scheduler', async () => {
  const model = await modelPromise;
  const old = legacy(store,today);
  const snapshot = {questionCount:42,topicCount:6};
  const projected = model.createFlashcardViewModel(snapshot,[],{
    loadStore:()=>store, getStats:()=>old.stats, todayISO:()=>today,
  });
  assert.equal(projected.savedAvailable,true);
  assert.deepEqual(clean(projected.stats),old.stats);
  assert.deepEqual(clean(projected.duePreview),old.due);
});

test('academic deck summary counts only actual records and saved cards', async () => {
  const model = await modelPromise;
  const banks = [{schema_version:'1',subject_code:'POL',subject_name:'Polity',cards:[{card_id:'FC-POL-1'},{card_id:'FC-POL-3'}],total_cards:2,total_modules_covered:1,category_breakdown:{core_concept:2}}];
  const summaries = model.selectFlashcardDeckSummaries(banks,store);
  assert.equal(summaries.length,1);
  assert.equal(summaries[0].availableCards,2);
  assert.equal(summaries[0].savedCards,3);
  assert.equal(summaries[0].modulesCovered,1);
});

test('missing scheduler reports unavailable data without fabricated metrics', async () => {
  const model = await modelPromise;
  const projected = model.createFlashcardViewModel({questionCount:12,topicCount:3},[],undefined);
  assert.equal(projected.savedAvailable,false);
  assert.equal(projected.stats,null);
  assert.equal(projected.duePreview,null);
});
