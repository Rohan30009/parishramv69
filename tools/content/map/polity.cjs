'use strict';
// Turns content/mappings/polity/assignments.txt into proposals, a summary and a blind review page. Reads data/ only.
// A line is "<position in the Polity list> <code>[+<code>][h|l]": a number is competency POL-C####, M<n> is a gap.
// Run: node tools/content/map/polity.cjs
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8'),out=(f,t)=>fs.writeFileSync(path.join(root,'content/mappings/polity',f),t);
const GAPS={M1:'Governor and State executive',M2:'Finance Commission, GST Council, CAG, Attorney General and Public Service Commissions',M3:'Statutory and regulatory bodies and national commissions',
  M4:'Tribunals, Lok Adalats and subordinate courts',M5:'Emergency provisions',M6:'Anti-defection, party recognition and privileges',M7:'Government schemes and welfare programmes',M8:'Statutes (criminal, civil, social, cyber)',
  M9:'Scheduled and Tribal Areas, autonomous councils, Union Territories',M10:'Right to Information, transparency and e-governance',M11:'Pressure groups, international movements and other countries',M12:'Indices, reports and current affairs',
  M13:'Official languages, national symbols and honours',M14:'Constitutional history before 1950 and State political history',M15:'Outside Polity, case-based or unclear',M16:'Science, technology or environment filed under Polity',
  M18:'International relations theory',M19:'Administrative concepts (delegation, bureaucracy)'};
const taxonomy=JSON.parse(read('data/taxonomy-v2/polity.json'));
const names=new Map(taxonomy.topics.flatMap(t=>(t.microtopics??[]).map(m=>[null,[t.title??t.name,m.title??m.name]])).map(([,v],i)=>['POL-C'+String(i+1).padStart(4,'0'),v]));
const questions=JSON.parse(read('data/questions/prelims.json')).filter(q=>q.topic==='iv');
const given=new Map();
for(const line of read('content/mappings/polity/assignments.txt').split('\n').filter(Boolean)){
  const m=/^(\d+) (M?\d+)([hl])?(?:\+(M?\d+))?([hl])?$/.exec(line);if(!m)throw Error('Bad line: '+line);
  if(given.has(+m[1]))throw Error('Twice: '+line);
  given.set(+m[1],{codes:[m[2],m[4]].filter(Boolean),confidence:{h:'high',l:'low'}[m[5]??m[3]]??'medium'});
}
if(given.size!==questions.length||[...given.keys()].some(k=>k>=questions.length))throw Error(`${given.size} assignments for ${questions.length} questions`);
const id=c=>{const x='POL-C'+c.padStart(4,'0');if(!names.has(x))throw Error('No competency '+x);return x;};
const proposals=questions.map((q,i)=>{const {codes,confidence}=given.get(i),real=codes.filter(c=>c[0]!=='M'),gaps=codes.filter(c=>c[0]==='M');
  for(const g of gaps)if(!GAPS[g])throw Error('No gap '+g);
  // Unmapped when the first code is a gap: a secondary link alone must not stand in for the subject of the question.
  const primary=codes[0][0]==='M'?null:id(codes[0]);
  return {questionId:q.id,primary,secondary:real.map(id).filter(x=>x!==primary),gaps,confidence,method:'ai_proposed',review:{status:'pending',reviewer:null}};});
out('proposals.json','{"taxonomyVersion":"1.0-rc1","proposals":[\n'+proposals.map(p=>JSON.stringify(p)).join(',\n')+'\n]}\n');
const count=(list)=>[...list.reduce((m,k)=>m.set(k,(m.get(k)??0)+1),new Map())].sort((a,b)=>b[1]-a[1]);
const unmapped=proposals.filter(p=>!p.primary),used=new Set(proposals.flatMap(p=>[p.primary,...p.secondary]).filter(Boolean));
const share=`${unmapped.length} of ${proposals.length} (${(100*unmapped.length/proposals.length).toFixed(1)}%)`;
out('REPORT.md',`# Polity mapping: proposals, not yet reviewed

${proposals.length} questions read. Proposed by AI from the start of each stem (and the keyed option where the stem was too short). Nothing here is used by the app.

- With a primary competency: ${proposals.length-unmapped.length}. Without one: ${share}.
- Confidence (the proposer's own, not tested): ${count(proposals.map(p=>p.confidence)).map(([k,v])=>`${k} ${v}`).join(', ')}.
- Competencies with at least one question: ${used.size} of ${names.size}.
- Agreement with a human reviewer: **not measured**. Use blind-review.html.

## Missing from the taxonomy (questions with no primary competency)
| Gap | Questions |
|---|---|
${count(unmapped.map(p=>p.gaps[0])).map(([g,v])=>`| ${GAPS[g]} | ${v} |`).join('\n')}

## Competencies with no question
${[...names].filter(([k])=>!used.has(k)).map(([k,v])=>`${k} ${v[1]}`).join('; ')}

## Decision for the owner
Extend the taxonomy (the gaps above are the candidates), revise it, or stop. A quarter or more without a home means it should not yet drive mastery.
`);
const rank=i=>crypto.createHash('sha256').update('b20:'+i).digest('hex');
const sample=[...questions].sort((a,b)=>rank(a.id).localeCompare(rank(b.id))).slice(0,150);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const options=[...names].map(([k,v])=>`<option value="${k}">${esc(v[0])} › ${esc(v[1])}</option>`).join('')+'<option value="none">No competency fits</option>';
// The reviewer's page holds no proposal, so it cannot be seen before choosing. compare.cjs does the comparison.
out('blind-review.html',`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Polity: blind review of 150</title>
<style>body{font:16px/1.5 system-ui;max-width:760px;margin:24px auto;padding:0 12px}article{border-top:1px solid #ccc;padding:12px 0}select{width:100%;padding:8px}p{white-space:pre-line}</style>
<h1>Choose the competency for each question</h1><p>Your choices stay in this browser. When done, download them and run: node tools/content/map/compare.cjs choices.json</p><button id="save">Download choices</button> <b id="n"></b>
<template id="o"><option value="">Choose…</option>${options}</template>
${sample.map((q,i)=>`<article data-id="${esc(q.id)}"><h2>${i+1}</h2><p>${esc(q.stem)}</p><ol type="A">${'ABCD'.split('').map(k=>`<li>${esc(q.options?.[k])}</li>`).join('')}</ol><label>Competency<select></select></label></article>`).join('\n')}
<script>const k='polity-blind-review',v=JSON.parse(localStorage.getItem(k)||'{}'),all=[...document.querySelectorAll('article')];const tell=()=>n.textContent=Object.values(v).filter(Boolean).length+' of '+all.length;
for(const a of all){const s=a.querySelector('select');s.append(o.content.cloneNode(true));s.value=v[a.dataset.id]||'';s.onchange=()=>{v[a.dataset.id]=s.value;localStorage.setItem(k,JSON.stringify(v));tell();};}tell();
save.onclick=()=>{const x=document.createElement('a');x.href=URL.createObjectURL(new Blob([JSON.stringify(v,null,1)],{type:'application/json'}));x.download='choices.json';x.click();};</script>
`);
console.log(JSON.stringify({questions:proposals.length,unmapped:unmapped.length,used:used.size,sample:sample.length}));
