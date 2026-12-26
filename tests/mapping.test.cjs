'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
test('every Polity question has exactly one pending proposal that points at real records',()=>{
  const p=json('content/mappings/polity/proposals.json').proposals,polity=json('data/questions/prelims.json').filter(q=>q.topic==='iv');
  assert.deepEqual(p.map(x=>x.questionId),polity.map(q=>q.id));
  const known=new Set(JSON.stringify(json('data/taxonomy-v2/polity.json')).match(/POL-C\d{4}/g));
  for(const x of p){for(const c of [x.primary,...x.secondary].filter(Boolean))assert.ok(known.has(c),c);assert.ok(x.primary||x.gaps.length,x.questionId);assert.ok(x.secondary.length<=2);
    assert.deepEqual([x.method,x.review.status],['ai_proposed','pending']);}
});
test('the blind review page carries no proposal and the blocked list gives every row a reason',()=>{
  const page=fs.readFileSync(path.join(root,'content/mappings/polity/blind-review.html'),'utf8');
  assert.equal((page.match(/<article /g)??[]).length,150);assert.doesNotMatch(page,/selected|ai_proposed|data-proposed/);
  const rows=fs.readFileSync(path.join(root,'content/keys/blocked-capf-nda.csv'),'utf8').trim().split('\n').slice(1);
  assert.ok(rows.length>0);assert.ok(rows.every(r=>!r.endsWith(',')));
});
