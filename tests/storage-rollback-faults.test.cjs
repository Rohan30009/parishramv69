'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
function harness({failSetAt=null,failRemoveAt=null,failReadAt=null}={}) {
 const data=new Map();let writes=0,removes=0,reads=0;const warnings=[];
 const localStorage={get length(){return data.size;},key(i){return [...data.keys()][i]??null;},getItem(k){if(++reads===failReadAt)throw Error('synthetic read failure');return data.get(k)??null;},setItem(k,v){if(++writes===failSetAt)throw Error('synthetic write failure');data.set(k,String(v));},removeItem(k){if(++removes===failRemoveAt)throw Error('synthetic remove failure');data.delete(k);}};
 const context={localStorage,console:{warn:(...args)=>warnings.push(args)},document:{body:{appendChild:el=>{context.warningElement=el;}},getElementById:()=>context.warningElement??null,createElement:()=>({setAttribute(){},style:{}})}};
 context.window=context;vm.createContext(context);
 for(const file of ['js/subject-registry.js','js/store.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 return {data,warnings,store:context.SukaphaStore,context};
}
const key1='apsc_mock_history_v1',key2='apsc_pre_quiz_attempts_v2';
test('failed write rolls back both existing and newly introduced keys',()=>{
 const {data,store}=harness({failSetAt:2});data.set(key1,'[]');
 assert.throws(()=>store.restoreSnapshot({[key1]:'[{"id":1}]',[key2]:'{}'}),/synthetic write failure/);
 assert.equal(data.get(key1),'[]');assert.equal(data.has(key2),false);
});
test('failure during initial snapshot read causes zero writes',()=>{
 const {data,store}=harness({failReadAt:2});data.set(key1,'[]');data.set(key2,'{}');
 assert.throws(()=>store.restoreSnapshot({[key1]:'[1]',[key2]:'{"ok":true}'}),/synthetic read failure/);
 assert.equal(data.get(key1),'[]');assert.equal(data.get(key2),'{}');
});
test('rollback warning is raised and original write error rethrown when rollback itself fails',()=>{
 const {data,store,warnings,context}=harness({failSetAt:2,failRemoveAt:1});data.set(key1,'[]');
 assert.throws(()=>store.restoreSnapshot({[key1]:'[1]',[key2]:'{}'}),/synthetic write failure/);
 assert.equal(data.get(key1),'[]');assert.ok(warnings.length>=1);assert.equal(context.warningElement?.id,'ss-storage-warning');
});
test('invalid nested prototype properties are rejected before mutation',()=>{
 const {data,store}=harness();data.set(key1,'[]');
 assert.throws(()=>store.restoreSnapshot({[key1]:'{"nested":{"__proto__":{"polluted":true}}}'}),/Unsafe backup property/);
 assert.equal(data.get(key1),'[]');
});
