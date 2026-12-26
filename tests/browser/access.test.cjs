'use strict';
// B22: phone layout, automated accessibility checks, keyboard alone, and plain messages when things fail.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {start}=require('./harness.cjs');
let app;before(async()=>{app=await start();});after(async()=>{await app?.stop();});
const phone={width:390,height:844},laptop={width:1366,height:768};
const serious=async page=>{await page.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'));return (await page.evaluate(()=>axe.run(document,{runOnly:['wcag2a','wcag2aa']}))).violations.filter(v=>['serious','critical'].includes(v.impact)).map(v=>v.id+': '+v.nodes.slice(0,3).map(n=>n.target.join(' ')).join(', '));};
/** Controls smaller than 24px either way fail WCAG 2.2; the app aims for 44px. Text links inside a sentence are excepted. */
const small=page=>page.evaluate(()=>[...document.querySelectorAll('button,select,input,summary,a[href]')].filter(e=>{
  if(e.closest('p,li p,h1,.sr-only')||e.classList.contains('sr-only'))return false;
  const target=e.matches('input[type=radio],input[type=checkbox]')?e.closest('label')||e:e,r=target.getBoundingClientRect();
  return r.width>1&&r.height>1&&(r.width<43.5||r.height<39.5);
}).map(e=>(e.getAttribute('aria-label')||e.textContent||e.tagName).trim().slice(0,40)+' '+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height)));
const SBI='app/#/exam/sbi-po-prelims/SBI_PO_PRE_2026_08_01_S1',NDA='app/#/exam/upsc-nda-maths/UPSC_NDA_2026_II_MATH_A';

/** Tabs until the focused element matches, then returns. Fails if it cannot be reached. */
async function tabTo(page,name,limit=200){
  for(let i=0;i<limit;i++){
    const at=await page.evaluate(()=>{const e=document.activeElement;if(e===document.body||e.tagName==='MAIN')return '';return ((e.getAttribute('aria-label')||e.closest('label')?.textContent||e.textContent||'')).trim();});
    if(typeof name==='string'?at===name:name.test(at))return;
    await page.keyboard.press('Tab');
  }
  assert.fail('not reachable by keyboard: '+name);
}

test('every new screen on a phone: no serious accessibility failure, no sideways scroll, controls large enough',async()=>{
  const {page,errors,context}=await app.open(phone,'app/');
  const problems=[];
  const check=async name=>{
    await page.waitForTimeout(250);
    for(const v of await serious(page))problems.push(name+' '+v);
    if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))problems.push(name+' scrolls sideways');
    for(const s of await small(page))problems.push(name+' small: '+s);
  };
  for(const [path,ready] of [['','main h1'],['#/bank','main ol li'],['#/mocks','[data-pack-paper]'],['#/solve','main h1'],['#/results','main h1'],['#/flashcards','main h1'],['#/revision','main h1'],['#/performance','main h1']]){
    await page.goto(app.base+'app/'+path);await page.waitForSelector(ready);await check(path||'home');
  }
  await page.goto(app.base+SBI);await page.getByRole('button',{name:'Next',exact:true}).waitFor();await check('sbi instructions 1');
  await page.getByRole('button',{name:'Next',exact:true}).click();await check('sbi instructions 2');
  await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Start Examination'}).click();await page.locator('[data-cbt]').waitFor();await check('sbi test');
  await page.getByRole('button',{name:'Show palette'}).click();await check('sbi palette');
  await page.goto(app.base+NDA);await page.getByRole('button',{name:'Start Mock Test'}).click();await page.getByRole('button',{name:'Submit',exact:true}).waitFor();await check('nda test');
  await page.getByRole('button',{name:'Submit',exact:true}).click();await check('nda submit dialog');
  assert.ok(await page.evaluate(()=>!!document.activeElement.closest('dialog')),'focus is inside the dialog');
  await page.getByRole('button',{name:'Submit now'}).click();await page.getByRole('heading',{name:'Result',exact:true}).waitFor();await check('nda result');
  await page.getByRole('link',{name:'Review Solutions'}).click();await page.getByRole('heading',{name:'Review solutions'}).waitFor();await check('nda review');
  assert.deepEqual(problems,[]);assert.deepEqual(errors,[]);await context.close();
});

test('keyboard alone: take both exams from instructions to result',async()=>{
  const {page,errors,context}=await app.open(laptop,SBI);
  await tabTo(page,'Next');await page.keyboard.press('Enter');
  await tabTo(page,/I have read and understood/);await page.keyboard.press('Space');
  await tabTo(page,'Start Examination');await page.keyboard.press('Enter');await page.locator('[data-cbt]').waitFor();
  await tabTo(page,/^\(a\)/);await page.keyboard.press('Space');
  await tabTo(page,'Save & Next');await page.keyboard.press('Enter');
  await page.getByRole('button',{name:'Question 1, answered',exact:true}).waitFor();
  await tabTo(page,'Submit Section');await page.keyboard.press('Enter');
  await tabTo(page,'Submit section');await page.keyboard.press('Enter');
  await page.getByRole('heading',{name:/is submitted and locked/}).waitFor();
  await page.goto(app.base+NDA);await tabTo(page,'Start Mock Test');await page.keyboard.press('Enter');
  await page.getByRole('button',{name:'Submit',exact:true}).waitFor();await page.keyboard.press('b');
  await page.getByRole('button',{name:'Question 1, answered',exact:true}).waitFor();
  await tabTo(page,'Submit');await page.keyboard.press('Enter');await tabTo(page,'Submit now');await page.keyboard.press('Enter');
  await page.getByRole('heading',{name:'Result',exact:true}).waitFor();
  await tabTo(page,'Review Solutions');await page.keyboard.press('Enter');await page.getByRole('heading',{name:'Review solutions'}).waitFor();
  await tabTo(page,'Guide Me');await page.keyboard.press('Enter');assert.equal(await page.locator('article details[open]').count(),1);
  assert.deepEqual(errors,[]);await context.close();
});

test('offline, full storage and failed loading each say what happened',async()=>{
  const {page,context}=await app.open(laptop,'app/#/mocks');await page.locator('[data-pack-paper]').first().waitFor();
  await context.route('**/papers/**',r=>r.abort());
  await page.goto(app.base+NDA);await page.getByRole('heading',{name:'This test did not load'}).waitFor();
  await context.unroute('**/papers/**');await page.getByRole('button',{name:'Try again'}).click();await page.getByRole('button',{name:'Start Mock Test'}).waitFor();
  await page.evaluate(()=>{window.realSet=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError');};});
  await page.getByRole('button',{name:'Start Mock Test'}).click();await page.getByText('Browser storage may be full or blocked').waitFor();
  await page.evaluate(()=>{Storage.prototype.setItem=window.realSet;});await page.getByRole('button',{name:'Start Mock Test'}).click();await page.getByRole('button',{name:'Submit',exact:true}).waitFor();
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError');};});
  await page.keyboard.press('a');await page.getByText('could not be saved').first().waitFor();
  await context.close();
});

test('less motion is respected',async()=>{
  const context=await app.browser.newContext({viewport:laptop,reducedMotion:'reduce'}),page=await context.newPage();
  await page.goto(app.base+'app/#/mocks');await page.locator('[data-pack-paper]').first().waitFor();
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>{const s=getComputedStyle(e);return s.animationName!=='none'||parseFloat(s.transitionDuration)>0;}).length),0);
  await context.close();
});
