'use strict';
// SQL that copies a numbered release into the database. Refuses if the files have changed since the release.
//   node tools/release/to-sql.cjs > seed.sql
const fs=require('node:fs'),path=require('node:path');
const {differences,version,file}=require('./freeze.cjs');
const root=path.resolve(__dirname,'../..'),json=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const list=d=>fs.readdirSync(path.join(root,d)).filter(f=>f.endsWith('.json')&&f!=='order.json').sort().flatMap(f=>json(d+'/'+f));
const q=v=>v===null||v===undefined?'null':"'"+String(v).replace(/'/g,"''")+"'";
function sql(){
  if(!fs.existsSync(file))throw Error('Freeze the release first: node tools/release/freeze.cjs');
  const changed=differences();if(changed.length)throw Error('These files changed since release '+version+': '+changed.slice(0,5).join(', '));
  const out=['begin;'],insert=(table,cols,values)=>out.push(`insert into ${table} (${cols}) values (${values.join(',')}) on conflict (id) do update set payload = excluded.payload;`);
  for(const t of json('content/taxonomy/taxonomies.json'))insert('taxonomy_nodes','id,subject,title,payload',[q(t.id),q(t.subjectId),q(t.body.subject_name??t.id),q(JSON.stringify(t))]);
  for(const x of list('content/questions'))insert('questions','id,subject,exam_type,year,verification_status,payload',[q(x.id),q(x.subjectId),q(x.primaryExamId),Number.isInteger(x.year)?x.year:'null',q(x.verification),q(JSON.stringify(x))]);
  const recall=list('content/recall'),recallIds=new Set(recall.map(r=>r.id));
  for(const r of recall)insert('recall_items','id,subject,payload',[q(r.id),q(r.subjectId),q(JSON.stringify(r))]);
  for(const f of fs.readdirSync(path.join(root,'content/flashcards')).filter(f=>f.endsWith('.json')).sort())for(const c of json('content/flashcards/'+f))
    insert('flashcards','id,subject,recall_id,payload',[q(c.id),q(f.slice(0,-5)),q(recallIds.has(c.recallModuleId)?c.recallModuleId:null),q(JSON.stringify(c))]);
  insert('academic_documents','id,payload',[q('release'),q(JSON.stringify({release:version}))]);
  out.push('commit;');
  return out.join('\n')+'\n';
}
module.exports={sql};
if(require.main===module)process.stdout.write(sql());
