'use strict';
// Loads the app's rule scripts without a browser and records what they decide.
// Usage (only to re-record on purpose): node tests/golden/capture.cjs <app folder> > tests/golden/parishram-6.62.json
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const sha=x=>crypto.createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
function load(root){
  const read=p=>fs.readFileSync(path.join(root,p),'utf8');
  const el=()=>({addEventListener(){},classList:{toggle(){},add(){},remove(){}},setAttribute(){},replaceChildren(){},appendChild(){}});
  const ctx={console,document:{getElementById:el,querySelectorAll:()=>[],createElement:el,readyState:'complete',addEventListener(){}}};
  ctx.window=ctx;vm.createContext(ctx);
  for(const f of ['js/eligibility.js','js/exam-config.js','js/papers.js','js/flashcard-scheduler.js','js/quiz-ui-functions.js'])vm.runInContext(read(f),ctx,{filename:f});
  vm.runInContext('if(typeof esc==="undefined")globalThis.esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")',ctx);
  return {read,ctx,bank:JSON.parse(read('data/questions/prelims.json'))};
}
function capture(root){
  const {read,ctx,bank}=load(root), out={};
  out.questionCount=bank.length;
  out.idOrder=sha(bank.map(q=>q.id));
  out.eligibleIds=bank.filter(q=>ctx.SukaphaEligibility.eligible(q)).map(q=>q.id);
  out.papers={};
  for(const p of JSON.parse(read('data/papers/index.json')).papers.filter(p=>['ready','pilot'].includes(p.status))){
    const qs=ctx.SukaphaPapers.resolve(JSON.parse(read(p.path)),bank,ctx.SukaphaEligibility.eligible);
    out.papers[p.paperId]={count:qs.length,unscored:qs.filter(q=>q.paperUnscored).length,hash:sha(Array.from(qs,q=>[q.id,q.answer,q.paperUnscored,Array.from(q.canonicalOptionOrder),q.options.A,q.options.B,q.options.C,q.options.D]))};
  }
  out.scores={};
  for(const m of ['apsc','upsc','cds','none','raw'])for(const [c,w] of [[0,0],[40,20],[100,0],[0,100],[73,27]])out.scores[`${m}:${c}/${w}`]=+ctx.SukaphaExamConfig.score(m,c,w).toFixed(6);
  out.formatted={};
  for(const q of bank)out.formatted[q.id]=sha(vm.runInContext('formatPreStem',ctx)(q)).slice(0,10);
  const S=ctx.FlashcardScheduler;out.schedulerApi=Object.keys(S).sort();
  let card={};out.schedule=['good','good','hard','easy','again','good','easy','easy'].map((r,i)=>{card=S.scheduleNext(card,r,`2026-01-${String(i+1).padStart(2,'0')}`);return [r,card.interval,card.nextReviewDate,card.learningState,card.lapseCount];});
  return out;
}
module.exports={load,capture,sha};
if(require.main===module)process.stdout.write(JSON.stringify(capture(path.resolve(process.argv[2]||'.')))+'\n');
