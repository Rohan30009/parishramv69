'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
function setup(){
 const data=new Map();
 const localStorage={get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
 const ctx={console,localStorage};ctx.window=ctx;vm.createContext(ctx);
 for(const file of ['js/subject-registry.js','js/store.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
 return {data,store:ctx.SukaphaStore};
}
const diagnosticKeys=[
 'sukapha_diag_last_attempt_v1','sukapha_diag_blueprint_checks_v1',
 'sukapha_diag_last_attempt_v1_adre','sukapha_diag_blueprint_checks_v1_adre',
 'sukapha_diag_last_attempt_v1_apsc','sukapha_diag_blueprint_checks_v1_apsc',
 'sukapha_diag_last_attempt_v1_adre_baseline','sukapha_diag_blueprint_checks_v1_apsc_baseline',
 'sukapha_diag_plan_v2_adre_legacy','sukapha_diag_plan_v2_apsc_2026-12-25T12:00:00.000Z',
 'sukapha_diag_plan_v2_adre_attempt:01+retry'
];
test('all observed diagnostic key families survive exact backup/restore',()=>{
 const {data,store}=setup();
 for(const [i,k] of diagnosticKeys.entries())data.set(k,JSON.stringify({attempt:i,answers:[0,1,2]}));
 const snapshot=store.exportSnapshot();
 assert.deepEqual(Object.keys(snapshot).sort(),[...diagnosticKeys].sort());
 data.clear();store.restoreSnapshot(snapshot);
 for(const [i,k] of diagnosticKeys.entries())assert.equal(data.get(k),JSON.stringify({attempt:i,answers:[0,1,2]}));
});
test('unapproved dynamic diagnostic key variants cannot enter restored backup',()=>{
 const {data,store}=setup();
 for(const key of ['sukapha_diag_plan_v2_bank_legacy','sukapha_diag_plan_v2_adre_slash/segment','sukapha_diag_last_attempt_v1_bank','sukapha_diag_plan_v2_apsc_']){
  assert.throws(()=>store.restoreSnapshot({[key]:'{}'}),/Invalid backup key\/value/);
  data.set(key,'{}');
 }
 assert.equal(Object.keys(store.exportSnapshot()).length,0);
});
test('malformed JSON in dynamic diagnostic backup fails before any writes',()=>{
 const {data,store}=setup();data.set('sukapha_diag_last_attempt_v1_apsc','{"old":true}');
 assert.throws(()=>store.restoreSnapshot({'sukapha_diag_last_attempt_v1_apsc':'{"new":true}','sukapha_diag_plan_v2_adre_legacy':'{broken'}));
 assert.equal(data.get('sukapha_diag_last_attempt_v1_apsc'),'{"old":true}');
});
test('runtime diagnostic key expressions remain constrained to known exam IDs',()=>{
 const engine=fs.readFileSync(path.join(root,'js/diagnostic-engine.js'),'utf8');
 const plan=fs.readFileSync(path.join(root,'js/diagnostic-plan.js'),'utf8');
 for(const key of ['sukapha_diag_last_attempt_v1_adre','sukapha_diag_last_attempt_v1_apsc','sukapha_diag_blueprint_checks_v1_adre','sukapha_diag_blueprint_checks_v1_apsc'])assert.ok(engine.includes(key),key);
 assert.ok(plan.includes("'sukapha_diag_plan_v2_'"));
});
