const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/legacy-progress-v1.json'),'utf8'));
function setup(failAt=-1){
 const data=new Map();let writes=0;
 const localStorage={get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem(k,v){if(++writes===failAt)throw Error('synthetic quota failure');data.set(k,String(v));},removeItem:k=>data.delete(k)};
 const ctx={console,localStorage};ctx.window=ctx;vm.createContext(ctx);
 for(const file of ['js/subject-registry.js','js/store.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
 return {data,store:ctx.SukaphaStore};
}
test('synthetic progress fixture survives backup, restore, and repeated restore without altering raw values',()=>{
 const {data,store}=setup();for(const [k,v] of Object.entries(fixture.entries))data.set(k,v);
 const snapshot=store.exportSnapshot();assert.equal(Object.keys(snapshot).length,Object.keys(fixture.entries).length);
 data.clear();store.restoreSnapshot(snapshot);store.restoreSnapshot(snapshot);
 assert.deepEqual(Object.fromEntries(data),fixture.entries);
});
test('malformed backup is rejected before any writes',()=>{
 const {data,store}=setup();data.set('apsc_mock_history_v1','[]');
 assert.throws(()=>store.restoreSnapshot({'apsc_mock_history_v1':'{bad'}));
 assert.equal(data.get('apsc_mock_history_v1'),'[]');
});
test('unknown keys remain untouched by restoration',()=>{
 const {data,store}=setup();data.set('third_party_key','do not touch');
 store.restoreSnapshot(fixture.entries);
 assert.equal(data.get('third_party_key'),'do not touch');
});
test('failed multi-key restoration rolls back previously written keys',()=>{
 const {data,store}=setup(2);
 data.set('apsc_mock_history_v1','[]');data.set('apsc_pre_quiz_attempts_v2','{}');
 assert.throws(()=>store.restoreSnapshot({'apsc_mock_history_v1':'[{"id":1}]','apsc_pre_quiz_attempts_v2':'{"new":true}'}),/synthetic quota failure/);
 assert.equal(data.get('apsc_mock_history_v1'),'[]');
 assert.equal(data.get('apsc_pre_quiz_attempts_v2'),'{}');
});
