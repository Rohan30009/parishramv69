 'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const sourcePath='data/taxonomy-v2/english.json';
const sourceBytes=fs.readFileSync(path.join(root,sourcePath));
const raw=JSON.parse(sourceBytes.toString('utf8'));
const compiled=fs.mkdtempSync(path.join(os.tmpdir(),'parishram-english-taxonomy-'));
try {execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--target','ES2022','--module','commonjs','--moduleResolution','node','--skipLibCheck','--outDir',compiled,'engine/types.ts','engine/english-taxonomy-adapter.ts'],{cwd:root,stdio:'pipe'});}
catch(error){fs.rmSync(compiled,{recursive:true,force:true});throw new Error('English taxonomy adapter TypeScript compilation failed: '+String(error.stderr||error.message));}
const {englishTaxonomyAdapter,loadEnglishTaxonomy,resolveEnglishNode,listEnglishTopics,listEnglishMicrotopics,listEnglishCompetencies}=require(path.join(compiled,'english-taxonomy-adapter.js'));
test.after(()=>fs.rmSync(compiled,{recursive:true,force:true}));
test('loads mounted English v2 without changing source bytes',async()=>{
  const paths=[];
  const result=await loadEnglishTaxonomy(async p=>{paths.push(p);return JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));});
  assert.deepEqual(paths,[sourcePath]);
  assert.equal(result.ok,true,JSON.stringify(result.ok?[]:result.issues.slice(0,3)));
  assert.equal(result.value.taxonomy.version,raw.release);
  assert.equal(result.value.taxonomy.topics.length,raw.topics.length);
  assert.deepEqual(fs.readFileSync(path.join(root,sourcePath)),sourceBytes);
});
test('resolves actual IDs and lists normalized nodes',()=>{
  const result=englishTaxonomyAdapter.normalize(raw,sourcePath);
  assert.equal(result.ok,true,JSON.stringify(result.ok?[]:result.issues.slice(0,3)));
  const taxonomy=result.value.taxonomy;
  const topic=raw.topics[0],micro=topic.microtopics[0],cid=micro.tier2_competency_ids[0];
  assert.equal(resolveEnglishNode(taxonomy,topic.topic_id).id,topic.topic_id);
  assert.equal(resolveEnglishNode(taxonomy,micro.microtopic_id).id,micro.microtopic_id);
  assert.equal(resolveEnglishNode(taxonomy,cid).id,cid);
  assert.equal(resolveEnglishNode(taxonomy,'__unknown_id__'),undefined);
  assert.equal(listEnglishTopics(taxonomy).length,raw.topics.length);
  assert.equal(listEnglishMicrotopics(taxonomy).length,raw.topics.reduce((n,t)=>n+t.microtopics.length,0));
  assert.equal(listEnglishCompetencies(taxonomy).length,raw.topics.reduce((n,t)=>n+t.microtopics.reduce((s,m)=>s+m.tier2_competency_ids.length,0),0));
  assert.deepEqual(fs.readFileSync(path.join(root,sourcePath)),sourceBytes);
});
