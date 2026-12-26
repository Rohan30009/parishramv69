'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {load,root}=require('./support/load-ts.cjs');
const C=load('packages/contracts/src/index.ts');
const at='2026-12-26T10:00:00Z',opts=['A','B','C','D'];
const session={id:'s1',userId:'local',tenantId:null,mode:'exam',purpose:'original_paper',source:{kind:'paper',paperId:'p'},questions:[{questionId:'q',version:1,optionOrder:opts}],contentVersion:'v',startedAt:at,deadlineAt:null,submittedAt:null};
// One good sample per record, and one change that must be rejected.
const samples={
  Exam:[{id:'x',name:'X',family:'apsc',conductingAuthority:'APSC'},{family:''}],
  SourcePaper:[{id:'p',examId:'x',year:null,totalQuestions:100,durationSec:null,positiveMarks:2,negativeMarks:0.5,keyStatus:'official',release:'review',appearances:[]},{durationSec:0}],
  QuestionAppearance:[{position:1,questionId:'q',optionOrder:opts},{position:0}],
  Question:[{id:'q',version:1,type:'single_choice',stem:'S',options:[{key:'A',text:'a'}],answer:['A'],verification:'official',origin:'pyq',regions:[],subjectId:'polity'},{verification:'sure'}],
  Competency:[{id:'POL-C1',taxonomyVersion:'1',subjectId:'polity',topicIds:[],microtopicIds:[],name:'N',prerequisites:[]},{id:1}],
  QuestionCompetency:[{questionId:'q',competencyId:'c',taxonomyVersion:'1',role:'primary',confidence:'high',method:'human',review:{status:'pending'}},{role:'main'}],
  SourceFilter:[{regions:['assam']},{region:['assam']}],
  SourcePolicy:[{id:'p',version:1,name:'P',include:[{}],exclude:[]},{include:{}}],
  Blueprint:[{id:'b',version:1,examId:'x',name:'B',rulesVerified:false,totalQuestions:100,durationSec:7200,positiveMarks:2,negativeMarks:.5,sections:[],quotas:[],difficultyMix:{easy:{easy:1,medium:0,hard:0},medium:{easy:0,medium:1,hard:0},hard:{easy:0,medium:0,hard:1}},minVerification:['official'],submission:{confirm:true,showAnswersDuring:false},marking:'apsc',defaultPolicyId:'all'},{submission:{confirm:false,showAnswersDuring:false}}],
  GeneratedMock:[{seed:'1',blueprintId:'b',blueprintVersion:1,policyId:'p',policyVersion:1,level:'easy',questionIds:['q'],shortfalls:[]},{level:'mid'}],
  AssessmentSession:[session,{startedAt:'yesterday'}],
  ResponseEvent:[{id:'e',sessionId:'s1',userId:'local',tenantId:null,questionId:'q',questionVersion:1,kind:'answered',answer:['B'],correct:false,attemptNo:1,activeMs:10,awayMs:0,helpVisible:false,verificationAtTime:'official',at,schema:1},{activeMs:-1}],
  SessionEvent:[{id:'e',sessionId:'s1',kind:'submitted',at,schema:1,reason:'student'},{reason:'bored'}],
  ImportedAttempt:[{id:'i',questionId:'q',originalQuestionId:'q',answer:'A',correct:true,at:null,timeKnown:false,source:'old',imported:true},{imported:false}],
  Flashcard:[{id:'f',version:1,front:'F',back:'B',mode:'concept',format:'text',questionIds:[],competencyIds:[],createdBy:'content'},{front:''}],
  CardReview:[{id:'r',cardId:'f',userId:'local',tenantId:null,rating:'good',intervalDays:3,dueOn:'2026-12-29',at},{rating:'ok'}],
  LearningEvidence:[{userId:'local',competencyId:'c',role:'primary',responseEventId:'e',correct:true,at,flags:[],usable:true},{flags:['lucky']}],
  MasteryEstimate:[{targetId:'t',targetKind:'topic',distinctQuestions:1,distinctDays:1,state:'early',modelId:'m',modelVersion:'1',reasons:[]},{state:'mastered'}],
  RecallModule:[{id:'m',subjectId:'polity',title:'T',version:1,questionIds:[],body:{}},{body:[]}],
  Taxonomy:[{id:'t',subjectId:'polity',taxonomyVersion:'1',body:{}},{subjectId:undefined}],
};
for(const [kind,[good,bad]] of Object.entries(samples))test(kind+': accepts a good sample, rejects a bad one and unknown fields',()=>{
  assert.deepEqual(C.problems(C[kind],good),[]);
  assert.ok(C.problems(C[kind],{...good,...bad}).length);
  assert.ok(C.problems(C[kind],{...good,surprise:1}).length);
  assert.throws(()=>C.read(C[kind],null));
});
test('every record definition has a sample',()=>{
  const defined=Object.entries(C).filter(([,v])=>v&&typeof v.check==='function').map(([k])=>k).filter(k=>!['Letter','AnswerVerification','SessionSource'].includes(k));
  assert.deepEqual(defined.filter(k=>!samples[k]),[]);
});
test('the contracts package builds on its own',()=>{execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),'-p',path.join(root,'packages/contracts')],{stdio:'pipe'});});
// Which folders each layer may import from. Anything else is a mistake.
const rules={'packages/contracts':['packages/contracts'],'packages/domain':['packages/domain','packages/contracts'],'packages/data':['packages/data','packages/domain','packages/contracts'],'packages/ui':['packages/ui']};
const files=d=>!fs.existsSync(d)?[]:fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(d,e.name)):/\.tsx?$/.test(e.name)?[path.join(d,e.name)]:[]);
test('lower layers import nothing from higher ones, and core code never touches the page',()=>{
  const bad=[];
  for(const [folder,allowed] of Object.entries(rules))for(const f of files(path.join(root,folder))){
    const src=fs.readFileSync(f,'utf8');
    for(const [,id] of src.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)){
      if(!id.startsWith('.')){if(!(folder==='packages/ui'&&id==='react'))bad.push(f+' imports '+id);continue;}
      const to=path.relative(root,path.resolve(path.dirname(f),id));if(!allowed.some(a=>to.startsWith(a)))bad.push(f+' imports '+to);
    }
    if(/packages\/(contracts|domain)/.test(f)&&/\b(window|document|localStorage|indexedDB)\s*[.[]/.test(src))bad.push(f+' touches the browser');
  }
  assert.deepEqual(bad,[]);
});
