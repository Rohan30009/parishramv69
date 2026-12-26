'use strict';
// B12, B13 and B14: the Question bank, Mocks and papers, and Results screens.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {start}=require('./harness.cjs');const root=path.resolve(__dirname,'../..');
let app;before(async()=>{app=await start();});after(async()=>{await app?.stop();});
const laptop={width:1366,height:768},phone={width:390,height:844};
const json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const stored=(page,key)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const count=page=>page.getByTestId('count').innerText();
const select=(page,label)=>page.getByRole('combobox',{name:new RegExp('^'+label)});
const accessible=async page=>{await page.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'));return (await page.evaluate(()=>axe.run(document,{runOnly:['wcag2a','wcag2aa']}))).violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));};
const fits=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
const shot=async(page,name)=>{if(process.env.SHOTS)await page.screenshot({path:`${process.env.SHOTS}/${name}.png`});};

test('bank: counts match, filters live in the address, one subject loads at a time, empty sources say so',async()=>{
  const {page,errors,context}=await app.open(laptop,'app/#/bank');
  const subjects=[];page.on('request',r=>{const m=/content\/app\/(\w+)\.json/.exec(r.url());if(m&&m[1]!=='bank-index')subjects.push(m[1]);});
  await page.getByText('9,450 questions').waitFor();
  await select(page,'Source').selectOption('only-assam');assert.match(await count(page),/^1,080 questions, 1,051 can be practised/);
  await select(page,'Subject').selectOption('polity');
  const want=json('content/app/bank-index.json').filter(q=>q.regions.length&&q.subjectId==='polity'&&!q.survivor).length;
  await page.waitForFunction(n=>document.querySelector('[data-testid=count]').textContent.startsWith(n),want.toLocaleString('en-IN'));
  assert.match(page.url(),/#\/bank\?policy=only-assam&subject=polity$/);
  await page.locator('main ol li').first().waitFor();await shot(page,'bank-1366');
  assert.deepEqual(await accessible(page),[]);
  const address=page.url(),before=await count(page);
  await page.reload();await page.locator('main ol li').first().waitFor();assert.equal(page.url(),address);assert.equal(await count(page),before);
  subjects.length=0;await page.reload();await page.locator('main ol li').first().waitFor();assert.deepEqual(subjects,['polity'],'only the chosen subject is fetched');
  await page.getByRole('searchbox').fill('Sixth Schedule');await page.waitForFunction(b=>{const t=document.querySelector('[data-testid=count]').textContent;return t!==b&&/^\d/.test(t);},before);
  assert.match(await page.locator('main ol li p').first().innerText(),/\S/);assert.ok(parseInt(await count(page))<want);
  await select(page,'Source').selectOption('nda-maths');await page.getByText('has no questions for “NDA Maths” yet').waitFor();assert.ok(await button(page,'Practise 10').isDisabled());
  await button(page,'Clear filters').click();await page.getByText('9,450 questions').waitFor();
  await select(page,'Subject').selectOption('economy');await button(page,'Practise 10').click();await button(page,'Finish').waitFor();
  assert.equal((await stored(page,'sukapha_solver_practice_v1')).events[0].session.questions.length,10);
  assert.deepEqual(errors,[]);await context.close();
});

test('mocks: every format and source starts or explains why not; shortfalls show before starting',async()=>{
  const {page,errors,context}=await app.open(laptop,'app/#/mocks');
  const preview=page.getByTestId('preview');await preview.waitFor();
  const policies=json('content/policies/policies.json').map(p=>p.id),empty=['non-pyq-only','maths-minus-nda','nda-maths'];
  for(const format of ['APSC Prelims','UPSC Prelims','CDS GK'])for(const level of ['Easy','Medium','Hard']){
    await page.locator('label',{hasText:format}).first().click();await page.locator('label',{hasText:level}).click();
    for(const id of policies){
      await page.getByRole('combobox',{name:/^Source/}).selectOption(id);
      assert.equal(await button(page,'Start mock').isDisabled(),empty.includes(id),`${format} ${level} ${id}`);
      if(empty.includes(id))assert.match(await preview.getByRole('alert').innerText(),/cannot start.*no questions/);
    }
  }
  await page.locator('label',{hasText:'APSC Prelims'}).first().click();await page.locator('label',{hasText:'Medium'}).click();
  await page.getByRole('combobox',{name:/^Source/}).selectOption('all-minus-assam');
  assert.match(await preview.innerText(),/33 Assam questions are wanted, but this source has 0/);
  await shot(page,'mocks-1366');assert.deepEqual(await accessible(page),[]);
  assert.equal(await page.locator('[data-paper]').count(),14);
  assert.deepEqual(errors,[]);await context.close();
});

test('mocks: all 14 papers start with their questions in the recorded order',async()=>{
  const index=json('data/papers/index.json').papers.filter(p=>['pilot','ready'].includes(p.status));assert.equal(index.length,14);
  const {page,errors,context}=await app.open(laptop,'app/#/mocks');
  for(const p of index){
    await page.goto(app.base+'app/#/mocks');await page.evaluate(()=>localStorage.removeItem('sukapha_active_mock_v1'));
    await page.locator(`[data-paper="${p.paperId}"] button`).click();await button(page,'Submit').waitFor();
    assert.deepEqual((await stored(page,'sukapha_active_mock_v1')).questionIds,json(p.path).questions.map(q=>q.questionId),p.paperId);
  }
  assert.deepEqual(errors,[]);await context.close();
});

test('results: a mock and a paper are told apart, totals match, wrong answers get a next step, old results open',async()=>{
  const {page,errors,context}=await app.open(laptop,'app/#/mocks');
  await page.getByRole('combobox',{name:/^Source/}).selectOption('only-assam');
  await page.locator('label',{hasText:'UPSC Prelims'}).first().click();await page.getByRole('combobox',{name:/^Source/}).selectOption('only-assam');
  await button(page,'Start mock').click();await button(page,'Submit').waitFor();
  assert.equal((await stored(page,'sukapha_active_mock_v1')).title,'UPSC Prelims mock · Only Assam · Medium');
  for(const k of ['a','a','a','a','a','a','a','a']){await page.keyboard.press(k);await page.keyboard.press('ArrowRight');}
  await button(page,'Submit').click();await button(page,'Submit now').click();
  await page.getByRole('heading',{name:'Your result'}).waitFor();
  const [record]=await stored(page,'apsc_mock_full_history_v1');
  assert.equal(record.attemptType,'generated_mock');assert.equal(record.poolLabel,'UPSC Prelims mock · Only Assam · Medium');assert.equal(record.mock.policyId,'only-assam');
  const totals=await page.getByTestId('totals').innerText();assert.ok(totals.includes(record.scoreText),totals);assert.match(totals,new RegExp(`Correct\\s*${record.correct}\\s*Wrong\\s*${record.wrong}\\s*Not answered\\s*${record.skipped}`));
  assert.equal(record.correct+record.wrong,8);
  await button(page,`Wrong (${record.wrong})`).click();
  for(let i=0;i<record.wrong;i++){
    await page.getByTestId('next-step').waitFor();assert.equal(await page.getByTestId('next-step').count(),1);
    if(i+1<record.wrong)await button(page,'Next').click();
  }
  await page.getByTestId('next-step').locator('summary, a').first().click();
  await shot(page,'result-1366');assert.deepEqual(await accessible(page),[]);
  // A paper, then the list of both.
  await page.goto(app.base+'app/#/mocks');await page.locator('[data-paper="apsc-cce-2023-gs-a"] button').click();await button(page,'Submit').waitFor();
  await button(page,'Submit').click();await button(page,'Submit now').click();await page.getByRole('heading',{name:'Your result'}).waitFor();
  await page.goto(app.base+'app/#/results');await page.locator('main li a').first().waitFor();
  const lines=await page.locator('main li a').allInnerTexts();assert.equal(lines.length,2);assert.match(lines[0],/Original paper/);assert.match(lines[1],/Mock ·/);
  // A result made by the old screens opens here too.
  await page.goto(app.base+'index.html');await page.waitForFunction(()=>window.SukaphaStateAccess&&document.getElementById('ss-loader-overlay')?.style.display==='none');
  const old=await page.evaluate(()=>{switchView('mock');setMockPreset('apsc_mode');startMockTest();for(let i=0;i<5;i++)mockState.answers[i]='B';finishMockTest();return JSON.parse(localStorage.getItem('apsc_mock_full_history_v1'))[0];});
  await page.goto(app.base+'app/#/results?id='+old.id);await page.getByRole('heading',{name:'Your result'}).waitFor();
  assert.ok((await page.getByTestId('totals').innerText()).includes(old.scoreText));await button(page,`Not answered (${old.skipped})`).waitFor();
  // And the old Performance page still opens the new mock.
  await page.goto(app.base+'index.html');await page.waitForFunction(()=>window.SukaphaStateAccess&&document.getElementById('ss-loader-overlay')?.style.display==='none');
  assert.equal(await page.evaluate(id=>{reopenFullMock(id);return mockState.phase;},record.id),'result');
  assert.deepEqual(errors,[]);await context.close();
});

test('bank, mocks and results fit a phone and pass the accessibility check',async()=>{
  const {page,errors,context}=await app.open(phone,'app/#/bank');
  await page.locator('main ol li').first().waitFor();assert.ok(await fits(page),'bank');
  assert.equal(await select(page,'Subject').count(),0,'other filters are folded on a phone');await page.getByRole('button',{name:'More filters'}).click();await select(page,'Subject').waitFor();assert.ok(await fits(page));assert.deepEqual(await accessible(page),[],'filters open');await button(page,'Hide filters').click();assert.deepEqual(await accessible(page),[],'bank');await shot(page,'bank-390');
  await page.goto(app.base+'app/#/mocks');await page.getByTestId('preview').waitFor();assert.ok(await fits(page),'mocks');assert.deepEqual(await accessible(page),[],'mocks');await shot(page,'mocks-390');
  await page.locator('[data-paper="apsc-cce-2023-gs-a"] button').click();await button(page,'Submit').waitFor();await page.keyboard.press('a');
  await button(page,'Submit').click();await button(page,'Submit now').click();await page.getByTestId('totals').waitFor();await page.locator('article').waitFor();
  assert.ok(await fits(page),'result');assert.deepEqual(await accessible(page),[],'result');await shot(page,'result-390');
  assert.deepEqual(errors,[]);await context.close();
});
