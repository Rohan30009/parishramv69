'use strict';
// Checks every exam pack under content/packs and writes its items.json, the light list the app loads first.
//   npm run packs            check and write
//   node tools/content/packs/index.cjs --check   fail if an items.json is out of date
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../..');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const taxonomyDir=path.join(root,'data/taxonomy-v2');
let known=null;
function competencyIds(){
  if(!known){known=new Map();for(const f of fs.readdirSync(taxonomyDir).filter(f=>f.endsWith('.json'))){const t=read(path.join(taxonomyDir,f));for(const c of t.tier2_competencies||[])known.set(c.competency_id,c.topic_ids||[]);}}
  return known;
}
const verification={official:'official',provisional:'provisional',review:'disputed',unresolved:'unknown'};

function check(dir){
  const problems=[],bad=m=>problems.push(m);
  const pack=read(path.join(dir,'pack.json')),maps=fs.existsSync(path.join(dir,'competencies.json'))?read(path.join(dir,'competencies.json')):{};
  if(pack.id!==path.basename(dir))bad('pack.json id must be the folder name');
  for(const k of ['authority','exam','title','examId','verification'])if(!pack[k])bad('pack.json needs '+k);
  if(!['focused','sectional'].includes(pack.runner))bad('runner must be focused or sectional');
  for(const k of ['correct','wrong'])if(!(Array.isArray(pack.marking?.[k])&&pack.marking[k].length===2&&pack.marking[k][1]>0))bad('marking.'+k+' must be a fraction [number, divisor]');
  if(pack.bank&&pack.sections.length!==1&&pack.runner==='focused')bad('a bank pack needs one focused section');
  const want=pack.sections.reduce((t,s)=>t+s.questions,0),items=[],seen=new Set(),report=[];
  for(const paper of pack.papers){
    if(!/^[A-Za-z0-9_-]+$/.test(paper.id))bad('unsafe paper id '+paper.id);
    const at=path.join(dir,'papers',paper.id),questions=read(path.join(at,'questions.json')),keys=read(path.join(at,'key.json')),stimuli=read(path.join(at,'stimuli.json'));
    if(questions.length!==want)bad(`${paper.id}: ${questions.length} questions, ${want} expected`);
    const keyById=new Map(keys.map(k=>[k.id,k])),stim=new Set(stimuli.map(s=>s.id));
    if(keys.length!==questions.length||keyById.size!==keys.length)bad(paper.id+': one key is needed for each question');
    let next=0;
    for(const s of pack.sections){
      for(let i=0;i<s.questions;i++,next++)if(questions[next]&&questions[next].section!==s.id)bad(`${paper.id} position ${next+1}: section should be ${s.id}`);
    }
    const count={positions:questions.length,provisional:0,official:0,review:0,unresolved:0,mapped:0,unmapped:0,stimuli:stimuli.length};
    questions.forEach((q,i)=>{
      const where=`${paper.id} Q${q.number}`;
      if(q.number!==i+1)bad(where+': numbers must run 1, 2, 3…');
      if(seen.has(q.id))bad(where+': repeated id '+q.id);seen.add(q.id);
      if(!q.stem&&!q.blocks)bad(where+': no question text');
      const letters=q.options.map(o=>o.key).join('');
      if(!['ABCD','ABCDE'].includes(letters)||q.options.some(o=>!o.text))bad(where+': options must be A–D or A–E with text');
      if('answer' in q||'solution' in q)bad(where+': the answer belongs in key.json only');
      if(q.stimulusId&&!stim.has(q.stimulusId))bad(where+': missing shared material '+q.stimulusId);
      const k=keyById.get(q.id);
      if(!k){bad(where+': no key');return;}
      if(!(k.status in verification))bad(where+': unknown key status '+k.status);
      if(k.answer!==null&&!letters.includes(k.answer))bad(where+': key letter is not an option');
      if(['official','provisional'].includes(k.status)&&!k.answer)bad(where+': a scored key needs an answer');
      if(k.status==='unresolved'&&k.answer)bad(where+': an unresolved key cannot carry an answer');
      count[k.status]++;
      const m=maps[[q.subject,q.topic,q.microtopic||''].join('|')];
      if(m?.competencyId){count.mapped++;if(!competencyIds().has(m.competencyId))bad(where+': no competency '+m.competencyId+' in the taxonomy');}else count.unmapped++;
      const scored=!!k.answer&&['official','provisional'].includes(k.status);
      const section=pack.sections.find(s=>s.id===q.section);
      items.push({id:q.id,examId:pack.examId,group:pack.examId,family:pack.authority.toLowerCase().replace(/\W+/g,'-'),year:paper.year,origin:'pyq',regions:[],subjectId:section?.subjectId||q.section,topic:q.topic,module:'',verification:verification[k.status],difficulty:{level:'medium',method:'heuristic'},eligible:scored,scored,pack:pack.id,paper:paper.id,competencyId:m?.competencyId||null});
    });
    for(const b of [...stimuli.flatMap(s=>s.blocks),...questions.flatMap(q=>q.blocks||[])])if(b.type==='image'&&!(/^[\w-]+\.(png|jpg)$/.test(b.file)&&fs.existsSync(path.join(dir,'img',b.file))))bad(paper.id+': missing picture '+b.file);
    report.push({paper:paper.id,...count});
  }
  return {pack,problems,report,items:'[\n'+items.map(i=>JSON.stringify(i)).join(',\n')+'\n]\n'};
}

function run({write,dir=path.join(root,'content/packs')}){
  const out=[];
  for(const id of read(path.join(dir,'index.json')).packs){
    if(!/^[a-z0-9-]+$/.test(id))throw Error('unsafe pack id '+id);
    const r=check(path.join(dir,id)),file=path.join(dir,id,'items.json');
    if(!r.problems.length){
      const maps=path.join(dir,id,'competencies.json');
      if(write){fs.writeFileSync(file,r.items);if(!fs.existsSync(maps))fs.writeFileSync(maps,'{}\n');}
      else if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==r.items)r.problems.push('items.json is out of date; run "npm run packs"');
    }
    out.push(r);
  }
  return out;
}
module.exports={run,check};

if(require.main===module){
  const results=run({write:!process.argv.includes('--check')});
  for(const r of results){console.log(r.pack.id);for(const p of r.report)console.log('  ',JSON.stringify(p));for(const p of r.problems)console.log('   PROBLEM',p);}
  if(results.some(r=>r.problems.length))process.exit(1);
}
