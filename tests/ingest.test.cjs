'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),cli=path.join(root,'tools/content/ingest/cli.cjs'),L=require('../tools/content/ingest/lib.cjs');

const known={id:'old-1',topic:'iv',topicShort:'Polity',topicFull:'iv. Polity',answer:'A',stem:'Which article of the Constitution abolishes untouchability in India?',options:{A:'Article 17',B:'Article 14',C:'Article 21',D:'Article 32'},expl:'x'};
const source=`1. Which article of the Constitution abolishes untouchability in India?
(a) Article 17
(b) Article 14
(c) Article 21
(d) Article 32
2. Which planet of the solar system has the shortest year of all?
(a) Venus
(b) Mercury
(c) Mars
(d) Earth
`;
function setup(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ingest-')),put=(f,v)=>{const p=path.join(dir,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n');};
  put('data/questions/prelims.json',[known]);put('data/papers/index.json',{papers:[]});
  const run=(...a)=>spawnSync(process.execPath,[cli,...a,'--root',dir],{encoding:'utf8'});
  const inbox=f=>`content/inbox/demo-2027/${f}`,read=f=>fs.readFileSync(path.join(dir,f),'utf8');
  put(inbox('paper.json'),{paperId:'demo-2027',authority:'UPSC',exam:'CSE',year:2027,paper:'GS I',series:'A',durationSec:7200,totalQuestions:2,maximumMarks:4,positiveMarks:2,negativeMarks:0.66,source:'demo.txt',session:null,key:{ownerVerified:false}});
  put(inbox('source.txt'),source);put(inbox('key.csv'),'series,A\n1,B\n2,B\n');
  return {dir,put,run,inbox,read};
}
const steps=['new','extract','normalise','key','identify','map','enrich','check'];

test('a new paper: the known question is linked, one is added, and publishing needs the approved report',()=>{
  const t=setup();
  for(const s of steps){const r=t.run(s,'demo-2027');assert.equal(r.status,0,s+' '+r.stderr);}
  const before=t.read('data/questions/prelims.json');
  assert.equal(t.run('publish','demo-2027').status,1);assert.equal(t.read('data/questions/prelims.json'),before);
  const hash=/--approve (\w+)/.exec(t.run('check','demo-2027').stdout)[1];
  const done=t.run('publish','demo-2027','--approve',hash);assert.equal(done.status,0,done.stderr);
  const bank=JSON.parse(t.read('data/questions/prelims.json'));
  assert.deepEqual(bank.map(q=>q.id),['old-1','demo-2027-q2']);assert.equal(bank[0].answer,'A','a disagreeing key is recorded, never applied');
  const paper=JSON.parse(t.read('data/papers/upsc/cse/demo-2027.json'));
  assert.equal(paper.keyDisagreements.length,1);assert.equal(paper.status,'review');assert.ok(t.read('data/releases/1.json').includes('demo-2027-q2'));
  // The same paper again changes nothing.
  const after=t.read('data/questions/prelims.json');
  for(const s of steps)assert.equal(t.run(s,'demo-2027').status,0,s);
  assert.match(t.run('publish','demo-2027').stdout,/Nothing to change/);assert.equal(t.read('data/questions/prelims.json'),after);
});
test('it stops on a missing number, a missing option, a short key and an undecided near match',()=>{
  const t=setup();t.run('new','demo-2027');
  t.put(t.inbox('source.txt'),source.replace('2. Which','Which'));assert.match(t.run('extract','demo-2027').stderr,/missing: 2/);
  t.put(t.inbox('source.txt'),source.replace('(d) Earth',''));assert.equal(t.run('extract','demo-2027').status,0);assert.match(t.run('normalise','demo-2027').stderr,/D is missing/);
  t.put(t.inbox('key.csv'),'1,B\n');assert.match(t.run('key','demo-2027').stderr,/key has 1 answers/);
  // Reordered options are not an exact duplicate: a person decides.
  t.put(t.inbox('source.txt'),source.replace('(a) Article 17\n(b) Article 14','(a) Article 14\n(b) Article 17'));
  t.run('extract','demo-2027');t.run('normalise','demo-2027');assert.match(t.run('identify','demo-2027').stderr,/decisions\.json/);
  t.put(t.inbox('decisions.json'),{1:{use:'old-1'}});assert.equal(t.run('identify','demo-2027').status,0);
});
test('one changed word is not an exact match',()=>{
  assert.equal(L.same(known,{...known,stem:known.stem.replace('abolishes','does not abolish')}),false);
  assert.equal(L.same(known,{...known}),true);
});
