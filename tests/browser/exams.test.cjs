'use strict';
// The two exam packs, taken the way a student would, and the old Mock Test screen that lists them.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {start}=require('./harness.cjs');const root=path.resolve(__dirname,'../..');
let app;before(async()=>{app=await start();});after(async()=>{await app?.stop();});
const laptop={width:1366,height:768},wide={width:1920,height:1080},phone={width:390,height:844};
const json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const stored=(page,key)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const link=(page,name)=>page.getByRole('link',{name,exact:true});
const accessible=async page=>{await page.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'));return (await page.evaluate(()=>axe.run(document,{runOnly:['wcag2a','wcag2aa']}))).violations.map(v=>v.id+': '+v.nodes.slice(0,4).map(n=>n.target.join(' ')).join(', '));};
const fits=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
const shot=async(page,name)=>{if(process.env.SHOTS)await page.screenshot({path:`${process.env.SHOTS}/${name}.png`});};
const SBI='SBI_PO_PRE_2025_03_08_S1',NDA='UPSC_NDA_2026_I_MATH_A';
const keyOf=(pack,paper)=>json(`content/packs/${pack}/papers/${paper}/key.json`);

/** A page whose clock the test can move. */
async function timed(at,viewport=laptop){
  const context=await app.browser.newContext({viewport});
  await context.route('**/*',r=>r.request().url().startsWith(app.base)?r.continue():r.abort());
  await context.clock.install({time:new Date('2026-12-26T09:00:00Z')});
  const page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  await page.goto(app.base+at);await page.waitForSelector('h1');
  return {context,page,errors,requests};
}

test('old Mock Test screen: APSC, UPSC and Bank Exams; NDA & NA and SBI PO open in the new app',async()=>{
  const {page,errors,context}=await app.open(laptop);
  await page.evaluate(()=>{switchView('mock');setMockSetupMode('papers');});
  await page.waitForFunction(()=>document.querySelectorAll('#paperAuthority option').length===3);
  assert.deepEqual(await page.locator('#paperAuthority option').allTextContents(),['APSC','UPSC','Bank Exams']);
  await page.selectOption('#paperAuthority','UPSC');
  await page.waitForFunction(()=>[...document.querySelectorAll('#paperExam option')].some(o=>o.value==='NDA & NA'));
  assert.deepEqual(await page.locator('#paperExam option').allTextContents(),['CSE','NDA & NA']);
  await page.selectOption('#paperExam','NDA & NA');await page.locator('[data-pack-paper]').first().waitFor();
  assert.equal(await page.locator('[data-pack-paper]').count(),2);assert.equal(await page.locator('#paperStageLabel').isVisible(),false);
  const nda=await page.locator('[data-pack-paper]').first().innerText();
  for(const part of ['(I) 2026','Mathematics','Booklet A','120 questions','300 marks','150 min','+2.5 / −0.83','Not attempted','not an official'])assert.ok(nda.includes(part),part+' in '+nda);
  await page.selectOption('#paperAuthority','Bank Exams');await page.locator('[data-pack-paper^="SBI"]').first().waitFor();
  assert.equal(await page.locator('#paperExam').inputValue(),'SBI PO');assert.equal(await page.locator('#paperStage').inputValue(),'Prelims');
  assert.equal(await page.locator('[data-pack-paper]').count(),3);await shot(page,'old-selector-bank');
  await link(page,'Start Mock Test: SBI PO Prelims · 8 March 2025 · Shift 1').click();
  await page.getByRole('heading',{name:/8 March 2025/}).waitFor();assert.ok(page.url().includes('/app/#/exam/sbi-po-prelims/'+SBI));
  assert.deepEqual(errors,[]);await context.close();
});

test('SBI: instructions, saving rules, palette, section locks on the clock, auto submit, result and review',async()=>{
  const {page,errors,requests,context}=await timed(`app/#/exam/sbi-po-prelims/${SBI}`);
  assert.equal(await stored(page,'sukapha_exam_active_v1'),null,'no clock before Start');
  assert.deepEqual(await accessible(page),[]);
  await button(page,'Next').click();assert.ok(await button(page,'Start Examination').isDisabled());
  await page.getByRole('checkbox').check();await shot(page,'sbi-instructions');await button(page,'Start Examination').click();
  await page.locator('[data-cbt]').waitFor();
  assert.equal(await page.getByRole('navigation',{name:'Main'}).count(),0,'no app menus during the test');
  const state=async()=>(await stored(page,'sukapha_exam_active_v1'))[SBI].state;
  const keys=keyOf('sbi-po-prelims',SBI),pick=l=>page.locator('fieldset label').filter({hasText:`(${l.toLowerCase()})`}).locator('input').check();
  const cell=n=>page.getByRole('button',{name:new RegExp(`^Question ${n}, `)});
  // Picking is not saving.
  await pick(keys[0].answer);await cell(2).click();await cell(1).click();
  assert.equal(await page.locator('fieldset input:checked').count(),0);assert.equal(await cell(1).getAttribute('aria-label'),'Question 1, not answered');
  await pick(keys[0].answer);await button(page,'Save & Next').click();
  assert.equal(await cell(1).getAttribute('aria-label'),'Question 1, answered');
  await pick(keys[1].answer==='A'?'B':'A');await button(page,'Mark for Review & Next').click();
  assert.equal(await cell(2).getAttribute('aria-label'),'Question 2, answered and marked');
  await button(page,'Mark for Review & Next').click();assert.equal(await cell(3).getAttribute('aria-label'),'Question 3, marked');
  await cell(1).click();await button(page,'Clear Response').click();assert.equal(await cell(1).getAttribute('aria-label'),'Question 1, not answered');
  await pick(keys[0].answer);await button(page,'Save & Next').click();
  assert.equal(await page.locator('[data-cbt] ol li button').count(),40);
  // The page never scrolls; the passage and the question scroll on their own.
  await cell(14).click();await page.getByRole('region',{name:'Shared information'}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth));
  await shot(page,'sbi-cbt-1366');assert.deepEqual(await accessible(page),[]);
  await page.setViewportSize(wide);await shot(page,'sbi-cbt-1920');await page.setViewportSize(phone);assert.ok(await fits(page));await shot(page,'sbi-cbt-phone');await page.setViewportSize(laptop);
  // Refresh neither restarts the clock nor loses anything.
  const before=await state();await context.clock.fastForward('05:00');await page.reload();await page.locator('[data-cbt]').waitFor();
  assert.equal((await state()).sections[0].endsAt,before.sections[0].endsAt);assert.equal((await state()).items[0].saved,keys[0].answer);
  assert.match(await page.getByRole('timer',{name:'Section time left'}).innerText(),/1[45]:\d\d/);
  // Section 1 ends by itself; an unsaved pick is dropped.
  await cell(5).click();await pick('A');await context.clock.fastForward('15:01');
  await page.getByText('of 30 in Quantitative Aptitude').waitFor();
  let now=await state();assert.equal(now.items[4].saved,undefined);assert.equal(now.section,1);
  assert.equal(await page.getByRole('button',{name:/^Question 1, /}).count(),0,'the finished section is gone');
  // Early submission waits for the scheduled time.
  await button(page,'Submit Section').click();await page.getByRole('dialog').getByRole('button',{name:'Submit section'}).click();
  await page.getByRole('heading',{name:'Quantitative Aptitude is submitted and locked'}).waitFor();
  assert.ok(await button(page,'Save & Next').isDisabled());await shot(page,'sbi-waiting');
  await context.clock.fastForward('20:01');await page.getByText('of 30 in Reasoning Ability').waitFor();
  assert.equal(requests.filter(u=>/key\.json/.test(u)).length,0,'no answers fetched during the test');
  // Closed past the end: submitted at the scheduled end, once.
  const startedAt=(await state()).startedAt;await page.goto('about:blank');await context.clock.fastForward('45:00');
  await page.goto(app.base+`app/#/exam/sbi-po-prelims/${SBI}`);await page.getByRole('heading',{name:'Result',exact:true}).waitFor();
  let attempts=await stored(page,'sukapha_exam_attempts_v1');
  assert.equal(attempts.length,1);assert.equal(attempts[0].reason,'time_up');assert.equal(attempts[0].submittedAt,startedAt+3600_000);
  assert.equal(attempts[0].summary.correct,1);assert.equal(attempts[0].summary.incorrect,1);assert.equal(attempts[0].summary.score,0.75);
  assert.match(await page.getByTestId('score').innerText(),/^0\.75 of 96 /);await shot(page,'sbi-result');
  const tracker=await stored(page,'apsc_upsc_tracker_meta_v1');assert.equal(Object.keys(tracker.attemptHistory).length,2);
  await page.reload();await page.getByRole('heading',{name:'Result',exact:true}).waitFor();
  assert.equal((await stored(page,'sukapha_exam_attempts_v1')).length,1);assert.equal(Object.values((await stored(page,'apsc_upsc_tracker_meta_v1')).attemptHistory).flat().length,2);
  // Review: nothing open, correct answer hidden until asked.
  await link(page,'Review Solutions').click();await page.getByRole('heading',{name:'Review solutions'}).waitFor();
  assert.equal(await page.locator('article details[open]').count(),0);assert.equal(await page.getByText('Correct answer',{exact:true}).count(),0);
  await page.locator('summary',{hasText:'Guide Me'}).click();await page.locator('summary',{hasText:'Give Me a Hint'}).click();
  assert.equal(await page.locator('article details[open]').count(),2);assert.equal(await page.getByText('Correct answer',{exact:true}).count(),0);
  await page.locator('summary',{hasText:'Show Solution'}).click();await page.getByText('Correct answer',{exact:true}).waitFor();
  await button(page,'Add to revision').click();await page.getByRole('button',{name:'In revision'}).waitFor();
  assert.deepEqual(await accessible(page),[]);await shot(page,'sbi-review');
  await link(page,'Back to the result').click();await link(page,'View Competency Analysis').click();
  await page.getByRole('heading',{name:'Competency analysis'}).waitFor();assert.deepEqual(await accessible(page),[]);await shot(page,'sbi-analysis');
  await link(page,'Back to the result').click();await link(page,'Reattempt Mock').click();await page.getByRole('heading',{name:/8 March 2025/}).waitFor();
  assert.deepEqual(errors,[]);await context.close();
});

test('NDA: one clock, exact negative marks, flagged positions not scored, maths laid out',async()=>{
  const {page,errors,requests,context}=await timed(`app/#/exam/upsc-nda-maths/${NDA}`);
  await button(page,'Start Mock Test').click();await button(page,'Submit').waitFor();
  const keys=keyOf('upsc-nda-maths',NDA),scored=k=>k.answer&&k.status==='provisional';
  const wrongOf=k=>'ABCD'.split('').find(l=>l!==k.answer);
  const choose=l=>page.locator(`main fieldset input[value="${l}"]`).check({force:true});
  const go=n=>page.getByRole('button',{name:new RegExp(`^Question ${n}, `)}).click();
  const right=keys.findIndex(scored),bad=keys.findIndex((k,i)=>i>right&&scored(k)),flag=keys.findIndex(k=>!scored(k));
  await go(right+1);await choose(keys[right].answer);await go(bad+1);await choose(wrongOf(keys[bad]));await go(flag+1);await choose('A');
  await go(14);await page.getByRole('math').first().waitFor();await shot(page,'nda-matrix');
  await page.reload();await button(page,'Submit').waitFor();
  assert.equal(requests.filter(u=>/key\.json/.test(u)).length,0);
  assert.deepEqual(await accessible(page),[]);
  await button(page,'Submit').click();await page.getByRole('dialog').getByRole('button',{name:'Submit now'}).click();
  await page.getByRole('heading',{name:'Result',exact:true}).waitFor();
  const [a]=await stored(page,'sukapha_exam_attempts_v1');
  assert.equal(a.summary.correct,1);assert.equal(a.summary.incorrect,1);assert.ok(Math.abs(a.summary.score-(2.5-5/6))<1e-12,String(a.summary.score));
  assert.equal(a.summary.max,keys.filter(scored).length*2.5);
  assert.match(await page.getByTestId('score').innerText(),/^1\.67 of /);
  const tracker=await stored(page,'apsc_upsc_tracker_meta_v1');assert.equal(Object.keys(tracker.attemptHistory).length,2,'the flagged answer is not evidence');
  await shot(page,'nda-result');
  await link(page,'Review Solutions').click();await page.getByRole('combobox',{name:/^Show/}).selectOption('flagged');
  await page.getByText('Not scored.',{exact:false}).first().waitFor();assert.deepEqual(errors,[]);await context.close();
});

test('pack mistakes reach Revision, Results and Performance, and the old pages still work with them',async()=>{
  const {page,errors,context}=await timed(`app/#/exam/sbi-po-prelims/${SBI}`);
  await button(page,'Next').click();await page.getByRole('checkbox').check();await button(page,'Start Examination').click();
  const keys=keyOf('sbi-po-prelims',SBI);
  await page.locator('fieldset input').nth(keys[0].answer==='A'?1:0).check();await button(page,'Save & Next').click();
  for(let i=0;i<3;i++){await button(page,'Submit Section').click();await page.getByRole('dialog').getByRole('button',{name:/^Submit/}).click();if(i<2)await context.clock.fastForward('20:00');}
  await page.getByRole('heading',{name:'Result',exact:true}).waitFor();
  await page.goto(app.base+'app/#/revision');await page.getByRole('heading',{name:'Questions you got wrong (1)'}).waitFor();
  await page.getByRole('button',{name:'Practise 1'}).click();await button(page,'Finish').waitFor();
  assert.equal(await page.locator('main fieldset input').count(),5,'five options');
  await page.goto(app.base+'app/#/results');await page.getByRole('heading',{name:'Exam mocks'}).waitFor();
  await page.goto(app.base+'app/#/performance');await page.getByRole('heading',{name:'Performance'}).waitFor();await page.waitForTimeout(500);
  await page.goto(app.base+'app/#/mocks');await page.locator('[data-pack-paper]').first().waitFor();assert.equal(await page.locator('[data-pack-paper]').count(),5);assert.equal(await page.locator('[data-paper]').count(),14);
  assert.deepEqual(await accessible(page),[]);await shot(page,'new-mocks');
  await page.goto(app.base+'index.html');await page.waitForFunction(()=>window.SukaphaStateAccess&&document.getElementById('ss-loader-overlay')?.style.display==='none',null,{timeout:60000});
  for(const v of ['dashboard','performance','revision-bank','mock'])await page.evaluate(v=>switchView(v),v);
  assert.deepEqual(errors,[]);await context.close();
});
