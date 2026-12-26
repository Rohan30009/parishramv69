'use strict';
// Generates many mocks for every format, source and level and checks each one. Run with: npm run audit:mocks
const fs=require('node:fs'),path=require('node:path');
const {load,root}=require('../../../tests/support/load-ts.cjs');
const S=load('packages/domain/selection/index.ts'),G=load('packages/domain/assessment/generate.ts');
const json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));

function audit(runs){
  const items=json('content/app/bank-index.json'),policies=json('content/policies/policies.json'),blueprints=json('content/blueprints/blueprints.json');
  const byId=new Map(items.map(q=>[q.id,q])),problems=[];let made=0;
  for(const b of blueprints)for(const p of policies){
    const pool=new Set(G.scoredPool(b,p,items).map(q=>q.id));
    for(const level of ['easy','medium','hard'])for(let n=0;n<runs;n++){
      const m=G.generate(b,p,items,level,String(n)),ids=m.questionIds,qs=ids.map(id=>byId.get(id));made++;
      const fail=why=>problems.push(`${b.id} ${p.id} ${level} seed ${n}: ${why}`);
      const short=rule=>m.shortfalls.some(s=>s.rule===rule);
      if(new Set(ids).size!==ids.length||new Set(qs.map(q=>q.survivor??q.id)).size!==ids.length)fail('duplicate question');
      if(ids.some(id=>!pool.has(id)))fail('question outside the source or not scorable');
      if(ids.length!==Math.min(b.totalQuestions,pool.size))fail('wrong number of questions: '+ids.length);
      if(ids.length<b.totalQuestions&&!short('questions'))fail('short paper not reported');
      for(const z of b.quotas){const want=Math.round(z.share*b.totalQuestions),got=qs.filter(q=>S.matches(z.filter,q)).length;
        if(got!==want&&!short('quota:'+z.filter.regions.join(', '))&&!short('quota:others'))fail(`quota ${got} of ${want} not reported`);}
      const want=G.share(ids.length,b.difficultyMix[level]);
      for(const [l,w] of Object.entries(want)){const got=qs.filter(q=>q.difficulty.level===l).length;if(w-got>b.quotas.length&&!short('difficulty:'+l))fail(`${l} ${got} of ${w} not reported`);}
      if(problems.length>20)return {made,problems};
    }
  }
  return {made,problems};
}
module.exports={audit};
if(require.main===module){const r=audit(Number(process.argv[2]??1000));console.log(`${r.made} mocks generated, ${r.problems.length} problems`);for(const p of r.problems)console.log(p);process.exit(r.problems.length?1:0);}
