/** Diagnostic read-only projection parity and legacy delegation checks. */
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
let view;
let tmp;
before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'parishram-diagnostic-parity-'));
  const tsc = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), 
    '--target', 'ES2020', '--module', 'ESNext', '--moduleResolution', 'bundler',
    '--lib', 'ES2020,DOM', '--outDir', tmp,
    path.join(root, 'engine/diagnostic-view-model.ts'),
    path.join(root, 'engine/state-store.ts'),
  ], { encoding: 'utf8' });
  assert.equal(tsc.status, 0, `TypeScript compilation failed: ${tsc.stderr}\n${tsc.stdout}`);
  const compiled = path.join(tmp, 'diagnostic-view-model.js');
  const js = fs.readFileSync(compiled, 'utf8').replace(/from ['"]\.\/state-store['"]/, "from './state-store.js'");
  fs.writeFileSync(compiled, js);
  fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
  view = await import(pathToFileURL(compiled).href);
});
function attempt(testId, responses = {}, extra = {}) {
  return JSON.stringify({test_id:testId,attempt_id:'attempt-1',completed_at:'2026-12-21T00:00:00Z',time_used_sec:1500,responses,...extra});
}
function fakeStore(entries) {
  const requested=[];
  return {requested, read(key){requested.push(key);return entries[key] ?? null;}};
}
test('rejects absent, malformed and wrong-test saved attempts without writes', () => {
  assert.equal(view.parseDiagnosticAttempt(null,'adre'),null);
  assert.equal(view.parseDiagnosticAttempt('{','adre'),null);
  assert.equal(view.parseDiagnosticAttempt(attempt('apsc'),'adre'),null);
  assert.equal(view.parseDiagnosticAttempt(attempt('adre',{}, {time_used_sec:'bad'}),'adre'),null);
  assert.equal(view.parseDiagnosticAttempt(attempt('adre',{q1:null}),'adre'),null);
});
test('reads current ADRE key without legacy fallback when present', () => {
  const store=fakeStore({sukapha_diag_last_attempt_v1_adre:attempt('adre')});
  assert.equal(view.readDiagnosticAttempt('adre',store.read).attempt_id,'attempt-1');
  assert.deepEqual(store.requested,['sukapha_diag_last_attempt_v1_adre']);
});
test('falls back to legacy ADRE key and does not use it for APSC', () => {
  const store=fakeStore({sukapha_diag_last_attempt_v1:attempt('adre')});
  assert.equal(view.readDiagnosticAttempt('adre',store.read).test_id,'adre');
  assert.deepEqual(store.requested.slice(0,2),['sukapha_diag_last_attempt_v1_adre','sukapha_diag_last_attempt_v1']);
  const apsc=fakeStore({sukapha_diag_last_attempt_v1:attempt('apsc')});
  assert.equal(view.readDiagnosticAttempt('apsc',apsc.read),null);
  assert.deepEqual(apsc.requested,['sukapha_diag_last_attempt_v1_apsc']);
});
test('counts selected, flagged and timing from stored responses only', () => {
  const parsed=view.parseDiagnosticAttempt(attempt('adre',{
    q1:{selected:'A',time_spent_sec:12,flagged:true,confidence:'Sure'},
    q2:{selected:null,time_spent_sec:3,flagged:false},
    q3:{selected:'B',time_spent_sec:5,flagged:true},
  }),'adre');
  const result=view.selectDiagnosticAttemptOverview('adre',parsed);
  assert.equal(result.answeredCount,2);
  assert.equal(result.responseCount,3);
  assert.equal(result.flaggedCount,2);
  assert.equal(result.totalRecordedSeconds,20);
  assert.equal(result.attempt.time_used_sec,1500);
});
test('returns zero counters when no attempt exists', () => {
  const r=view.selectDiagnosticAttemptOverview('apsc',null);
  assert.deepEqual([r.answeredCount,r.responseCount,r.flaggedCount,r.totalRecordedSeconds],[0,0,0,0]);
});
test('selects the latest valid completion timestamp', () => {
  const store=fakeStore({
    sukapha_diag_last_attempt_v1_adre:attempt('adre',{}, {completed_at:'2026-12-20T00:00:00Z'}),
    sukapha_diag_last_attempt_v1_apsc:attempt('apsc',{}, {completed_at:'2026-12-22T00:00:00Z'}),
  });
  assert.equal(view.createDiagnosticViewModel(store.read).latestTest,'apsc');
});
test('delegates intervention planning to the actual legacy DiagnosticPlan.plan', () => {
  const ctx=vm.createContext({window:{},console});
  vm.runInContext(fs.readFileSync(path.join(root,'js/diagnostic-plan.js'),'utf8'),ctx);
  const planner=ctx.window.DiagnosticPlan;
  const profile={rows:[],groups:[],need:[],focus:[],maintenance:true};
  const expected=planner.plan(profile);
  const actual=view.selectDiagnosticInterventionPlan(planner,profile);
  assert.equal(JSON.stringify(actual),JSON.stringify(expected));
  assert.equal(view.selectDiagnosticInterventionPlan(null,profile),null);
  assert.equal(view.selectDiagnosticInterventionPlan(planner,null),null);
});
