'use strict';
// Lists every CAPF and NDA question that cannot be used, with the reason, and draws 50 answers for a person to check.
// Writes content/keys/. Reads data/ only. Run: node tools/content/ingest/blocked.cjs
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const rules={};rules.window=rules;vm.createContext(rules);vm.runInContext(read('js/eligibility.js'),rules);
function csv(text){const rows=[[]];let cell='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}
    else if(c==='"')quoted=true;else if(c===','){rows.at(-1).push(cell);cell='';}else if(c==='\n'){rows.at(-1).push(cell.replace(/\r$/,''));cell='';rows.push([]);}else cell+=c;}
  if(cell||rows.at(-1).length)rows.at(-1).push(cell);
  const [head,...body]=rows.filter(r=>r.length);return body.map(r=>Object.fromEntries(head.map((h,i)=>[h.replace(/^\uFEFF/,''),r[i]??''])));}
const out=(f,head,rows)=>{const p=path.join(root,'content/keys',f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,[head,...rows].map(r=>r.map(c=>/[",\n]/.test(String(c))?`"${String(c).replace(/"/g,'""')}"`:c).join(',')).join('\n')+'\n');};
const ledger=new Map(csv(read('docs/ledgers/2026-12-26-capf-nda-answers.csv')).map(r=>[r.id,r]));
const all=JSON.parse(read('data/questions/prelims.json')).filter(q=>/^(CAPF|NDA)/.test(q.exam??''));
const reason=q=>{
  const held=ledger.get(q.id)?.hold_reason;if(held)return held;
  if(q.answerStatus==='dropped')return 'UPSC dropped this question from the paper.';
  if(!['A','B','C','D'].every(k=>String(q.options?.[k]??'').trim()))return 'An option is missing from the stored text.';
  if(!/^[ABCD]$/.test(q.answer??''))return 'No key answer has been matched to this question.';
  if(q.qaStatus==='needs_source_review'||q.qaStatus==='review_candidate')return 'The stored text needs checking against the printed paper.';
  if(['unverified','provisional'].includes(q.answerStatus))return 'The stored answer has no confirmed source.';
  return 'Marked defective, or the text says the question was cancelled.';
};
const blocked=all.filter(q=>!rules.SukaphaEligibility.eligible(q));
out('blocked-capf-nda.csv',['id','exam','question_no','answer','answer_status','reason'],blocked.map(q=>[q.id,q.exam,q.qnum??'',q.answer??'',q.answerStatus??'',reason(q)]));
const rank=id=>crypto.createHash('sha256').update('b19:'+id).digest('hex');
const matched=all.filter(q=>ledger.has(q.id)&&!ledger.get(q.id).hold_reason&&rules.SukaphaEligibility.eligible(q)&&q.answerStatus==='official_verified').sort((a,b)=>rank(a.id).localeCompare(rank(b.id))).slice(0,50);
out('check-50-matches.csv',['id','exam','question_no','stem','recorded_answer','source','source_url','your_answer_from_pdf'],matched.map(q=>{const l=ledger.get(q.id);return [q.id,q.exam,l.question_no,q.stem,q.answer,l.source,l.source_url,''];}));
const estimated=all.filter(q=>q.answerStatus==='best_estimated'&&rules.SukaphaEligibility.eligible(q)).length;
console.log(JSON.stringify({capfNda:all.length,usable:all.length-blocked.length,blocked:blocked.length,usableButEstimated:estimated,sampleToCheck:matched.length}));
