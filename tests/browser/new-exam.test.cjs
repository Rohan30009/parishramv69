'use strict';
// B21: an exam the app has never heard of is added to the built site by content files alone.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {start}=require('./harness.cjs');const packs=require('../../tools/content/packs/index.cjs');
const dir=path.resolve(__dirname,'../../dist/content/packs'),id='sample-exam-gk',paper='SAMPLE_2027_A';
const write=(f,v)=>{fs.mkdirSync(path.dirname(path.join(dir,f)),{recursive:true});fs.writeFileSync(path.join(dir,f),JSON.stringify(v));};
let app,index;
before(async()=>{
  index=fs.readFileSync(path.join(dir,'index.json'),'utf8');
  const n=[1,2,3,4,5];
  write(`${id}/pack.json`,{schema:1,id,authority:'Sample Board',exam:'Sample GK',title:'Sample Board GK',examId:id,runner:'focused',bank:true,
    marking:{correct:[2,1],wrong:[1,2],label:'+2 / −0.5'},sections:[{id:'gk',name:'General knowledge',subjectId:'polity',questions:5,marks:10,minutes:5}],
    verification:'Made-up questions used only by this test.',papers:[{id:paper,title:'Sample Board GK 2027',year:2027}]});
  write(`${id}/papers/${paper}/questions.json`,n.map(i=>({id:`${paper}_Q00${i}`,number:i,section:'gk',subject:'Polity',topic:'Sample topic',stem:`Made-up question ${i}?`,options:['A','B','C','D'].map(key=>({key,text:`Choice ${key}`}))})));
  write(`${id}/papers/${paper}/key.json`,n.map(i=>({id:`${paper}_Q00${i}`,answer:'A',status:'official',guide:['Step'],hint:'Hint',solution:'Because.'})));
  write(`${id}/papers/${paper}/stimuli.json`,[]);
  write('index.json',{schema:1,packs:[...JSON.parse(index).packs,id]});
  const r=packs.run({write:true,dir});assert.deepEqual(r.flatMap(x=>x.problems),[]);
  app=await start();
});
after(async()=>{await app?.stop();fs.writeFileSync(path.join(dir,'index.json'),index);fs.rmSync(path.join(dir,id),{recursive:true,force:true});});

test('the new exam is in the bank filters, the papers list and the mock tests, and can be taken',async()=>{
  const {page,errors,context}=await app.open({width:1366,height:768},'app/#/bank');
  await page.getByText('9,455 questions').waitFor();
  await page.getByRole('combobox',{name:/^Exam/}).selectOption(id);await page.waitForFunction(()=>document.querySelector('[data-testid=count]').textContent.startsWith('5 '));
  await page.getByText('Made-up question 1?').waitFor();
  await page.getByRole('button',{name:'Practise 5'}).click();await page.getByRole('button',{name:'Finish',exact:true}).waitFor();
  await page.goto(app.base+'app/#/mocks');await page.getByRole('link',{name:'Start mock test: Sample Board GK 2027'}).or(page.getByRole('link',{name:'Start Mock Test: Sample Board GK 2027'})).click();
  await page.getByRole('button',{name:'Start Mock Test',exact:true}).click();
  await page.locator('main fieldset input[value="A"]').check({force:true});
  await page.getByRole('button',{name:'Submit',exact:true}).click();await page.getByRole('button',{name:'Submit now'}).click();
  await page.getByRole('heading',{name:'Result',exact:true}).waitFor();assert.match(await page.getByTestId('score').innerText(),/^2 of 10 /);
  await page.goto(app.base+'index.html');await page.waitForFunction(()=>window.SukaphaStateAccess&&document.getElementById('ss-loader-overlay')?.style.display==='none',null,{timeout:60000});
  await page.evaluate(()=>{switchView('mock');setMockSetupMode('papers');});
  await page.waitForFunction(()=>[...document.querySelectorAll('#paperAuthority option')].some(o=>o.value==='Sample Board'));
  await page.selectOption('#paperAuthority','Sample Board');await page.locator(`[data-pack-paper="${paper}"]`).waitFor();
  assert.deepEqual(errors,[]);await context.close();
});
