'use strict';
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {start}=require('./harness.cjs');
let app;before(async()=>{app=await start();});after(async()=>{await app?.stop();});
const laptop={width:1366,height:768},phone={width:390,height:844};
const open=(vp=laptop,screen='solve')=>app.open(vp,'app/#/'+screen);
const startMock=async(page,format)=>{await page.goto(app.base+'app/#/mocks');await page.locator('label',{hasText:format}).first().click();await button(page,'Start mock').click();await button(page,'Submit').waitFor();};
const stored=(page,key)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const dbRows=(page,store)=>page.evaluate(s=>new Promise(ok=>{const r=indexedDB.open('sukapha_student_v1');r.onsuccess=()=>{const q=r.result.transaction(s).objectStore(s).getAll();q.onsuccess=()=>{ok(q.result);r.result.close();};};}),store);
const radios=page=>page.locator('article input[type=radio]:checked').evaluateAll(a=>a.map(x=>x.value));
const accessible=async page=>{await page.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'));return (await page.evaluate(()=>axe.run(document,{runOnly:['wcag2a','wcag2aa']}))).violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));};
// Records without the parts that depend on the clock.
const settled=r=>{const {id,timestamp,date,dateTime,iso,timeUsed,timeUsedSec,...rest}=r;return rest;};
const attempts=t=>Object.fromEntries(Object.entries(t.attemptHistory).map(([k,v])=>[k,v.map(a=>[a.picked,a.correct,a.source])]));

test('practice saves every answer in the old format, works offline and survives a refresh',async()=>{
  const {page,errors,context}=await open(laptop,'bank');
  await button(page,'Practise 10').click();await button(page,'Finish').waitFor();
  await page.keyboard.press('b');
  await page.getByText('Correct answer',{exact:true}).waitFor();
  await page.keyboard.press('c');assert.deepEqual(await radios(page),['B'],'the first answer stands');
  await context.setOffline(true);
  await page.keyboard.press('ArrowRight');await page.keyboard.press('a');await page.keyboard.press('m');
  await context.setOffline(false);
  const picks=await stored(page,'apsc_pre_quiz_attempts_v2');assert.equal(Object.keys(picks).length,2);
  assert.equal(Object.values((await stored(page,'apsc_upsc_tracker_meta_v1')).attemptHistory).length,2);
  await page.reload();await page.waitForSelector('h1');
  await button(page,'Continue practice').click();await button(page,'Finish').waitFor();
  assert.deepEqual(await radios(page),['A']);await button(page,'Unmark').waitFor();
  await page.keyboard.press('ArrowLeft');assert.deepEqual(await radios(page),['B']);
  await button(page,'Finish').click();await button(page,'Finish now').click();
  await page.getByRole('heading',{name:'Practice finished'}).waitFor();
  assert.equal(await stored(page,'sukapha_solver_practice_v1'),null);
  const events=await dbRows(page,'events');assert.ok(events.some(e=>e.kind==='started')&&events.some(e=>e.kind==='submitted'));
  assert.deepEqual(errors,[]);await context.close();
});

test('a paper solved here leaves the same records as the same paper solved in the old screens',async()=>{
  const id='apsc-cce-2023-gs-a',keys=['A','B','C','D','A','B','C','D','A','B','C','D'];
  const a=await open(laptop,'mocks');
  await a.page.locator(`[data-paper="${id}"] button`).click();await button(a.page,'Submit').waitFor();
  for(const [i,k] of keys.entries()){await a.page.keyboard.press(k.toLowerCase());if(i===2)await a.page.keyboard.press('m');await a.page.keyboard.press('ArrowRight');}
  await button(a.page,'Submit').click();await button(a.page,'Submit now').click();
  await a.page.getByRole('heading',{name:'Your result'}).waitFor();
  const b=await app.open(laptop);
  await b.page.evaluate(async ({id,keys})=>{switchView('mock');await startOriginalPaper((await loadPaperCatalogue()).papers.find(p=>p.paperId===id));keys.forEach((k,i)=>mockState.answers[i]=k);mockState.marked[2]=true;finishMockTest();},{id,keys});
  const [mine]=await stored(a.page,'apsc_mock_full_history_v1'),[theirs]=await stored(b.page,'apsc_mock_full_history_v1');
  assert.deepEqual(settled(mine),settled(theirs));assert.equal(mine.attemptType,'original_paper');
  assert.deepEqual(attempts(await stored(a.page,'apsc_upsc_tracker_meta_v1')),attempts(await stored(b.page,'apsc_upsc_tracker_meta_v1')));
  const recall=page=>page.evaluate(()=>Object.fromEntries(SukaphaSubjects.list.map(s=>[s.storageKey,Object.entries(JSON.parse(localStorage.getItem(s.storageKey)||'{}')).map(([m,v])=>[m,v.status,v.rightCount||0,v.wrongCount||0]).sort()])));
  const theirRecall=await recall(b.page);assert.ok(Object.values(theirRecall).flat().length>0);
  await a.page.goto(app.base+'index.html');await a.page.waitForFunction(()=>window.SukaphaStateAccess&&document.getElementById('ss-loader-overlay')?.style.display==='none');
  assert.deepEqual(await recall(a.page),theirRecall);
  // The old Performance page can reopen a result made here.
  await a.page.evaluate(id=>reopenFullMock(id),mine.id);assert.equal(await a.page.evaluate(()=>mockState.phase),'result');
  assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);await a.context.close();await b.context.close();
});

test('an unfinished mock moves between the new screen and the old one without losing answers',async()=>{
  const {page,errors,context}=await open();
  await startMock(page,'APSC Prelims');
  await page.keyboard.press('a');await page.keyboard.press('ArrowRight');await page.keyboard.press('b');
  const first=await stored(page,'sukapha_active_mock_v1');assert.deepEqual(first.answers,{0:'A',1:'B'});assert.equal(first.questionIds.length,100);
  await page.goto(app.base+'index.html');await page.waitForFunction(()=>window.SukaphaStateAccess&&document.getElementById('ss-loader-overlay')?.style.display==='none');
  await page.evaluate(async()=>{await resumeSavedMock();mockState.answers[2]='C';mockState.answers[0]='D';mockState.currentIdx=2;renderMockPalette();});
  await page.goto(app.base+'app/#/solve');await button(page,'Resume test').click();await button(page,'Submit').waitFor();
  assert.deepEqual(await radios(page),['C']);await page.keyboard.press('ArrowLeft');await page.keyboard.press('ArrowLeft');assert.deepEqual(await radios(page),['D']);
  await page.reload();await button(page,'Resume test').click();await button(page,'Submit').waitFor();
  assert.deepEqual((await stored(page,'sukapha_active_mock_v1')).answers,{0:'D',1:'B',2:'C'});
  // Starting another test asks first.
  await button(page,'Save and leave').click();await page.getByRole('link',{name:'Mocks and papers'}).click();
  await page.locator('label',{hasText:'UPSC Prelims'}).first().click();await button(page,'Start mock').click();await button(page,'Keep my test').click();
  assert.equal((await stored(page,'sukapha_active_mock_v1')).startedAt,first.startedAt);
  assert.deepEqual(errors,[]);await context.close();
});

test('time running out submits the saved answers, on screen and after being away',async()=>{
  const a=await open();
  await a.page.clock.install();
  await startMock(a.page,'CDS GK');await a.page.keyboard.press('a');
  await a.page.clock.fastForward('02:00:05');
  await a.page.getByText('Time was up').waitFor();
  let [r]=await stored(a.page,'apsc_mock_full_history_v1');
  assert.equal(r.submitReason,"Time's up — Auto-submitted");assert.equal(r.correct+r.wrong,1);assert.equal(r.total,120);assert.equal(r.timeUsedSec,7200);
  await a.context.close();
  const b=await open();
  await startMock(b.page,'APSC Prelims');await b.page.keyboard.press('a');await button(b.page,'Save and leave').click();
  await b.page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('sukapha_active_mock_v1'));s.startedAt-=3*3600*1000;localStorage.setItem('sukapha_active_mock_v1',JSON.stringify(s));});
  await b.page.reload();await button(b.page,'Resume test').click();
  await b.page.getByText('Time was up').waitFor();
  [r]=await stored(b.page,'apsc_mock_full_history_v1');assert.equal(r.correct+r.wrong,1);
  assert.equal(await stored(b.page,'sukapha_active_mock_v1'),null);
  assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);await b.context.close();
});

test('an ordinary question fits a laptop screen; a phone never scrolls sideways; no accessibility violations',async()=>{
  for(const vp of [laptop,phone]){
    const {page,errors,context}=await open(vp);
    assert.deepEqual(await accessible(page),[],'start page '+vp.width);
    await startMock(page,'APSC Prelims');
    // Walk to a short, plain question.
    for(let i=0;i<60;i++){const n=await page.locator('[data-stem]').innerText();if(n.length<120)break;await page.keyboard.press('ArrowRight');}
    if(vp===laptop){const bottom=await page.locator('article footer').evaluate(e=>e.getBoundingClientRect().bottom);assert.ok(bottom<=768,'footer ends at '+bottom);}
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'sideways scroll at '+vp.width);
    await page.locator('article input[type=radio]').first().focus();await page.keyboard.press('ArrowDown');assert.deepEqual(await radios(page),[],'arrows move, they do not answer');
    await page.keyboard.press('a');
    assert.deepEqual(await accessible(page),[],'question '+vp.width);
    if(process.env.SHOTS)await page.screenshot({path:`${process.env.SHOTS}/solver-${vp.width}.png`});
    await button(page,'Submit').click();assert.deepEqual(await accessible(page),[],'dialog');await button(page,'Go back').click();
    assert.deepEqual(errors,[]);await context.close();
  }
});

test('progress from the old pages is copied into the database once',async()=>{
  const {page,context,errors}=await app.open(laptop);
  await page.evaluate(()=>{switchView('prelims');preViewMode='focus';renderPrelimsView();document.querySelector('#preFocusContainer [data-pre-letter="A"]').click();});
  await page.goto(app.base+'app/#/solve');await page.waitForSelector('h1');await page.waitForTimeout(500);
  const n=(await dbRows(page,'attempts')).length;assert.equal(n,1);
  await page.reload();await page.waitForSelector('h1');await page.waitForTimeout(500);
  assert.equal((await dbRows(page,'attempts')).length,n);assert.deepEqual(errors,[]);await context.close();
});
