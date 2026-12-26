'use strict';
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {start}=require('./harness.cjs');
let app;before(async()=>{app=await start();});after(async()=>{await app?.stop();});
const answerSome=(page,n)=>page.evaluate(n=>{for(let i=0;i<n;i++){mockState.currentIdx=i;renderMockActiveQuestion();const right=mockState.questions[i].answer,pick=i%4===3?'ABCD'.replace(right,'')[0]:right;document.querySelector(`#mockQOptions [data-mock-opt="${pick}"]`).click();}},n);

test('dashboard: true counts, working shortcuts, no developer panels',async()=>{
  const {page,errors}=await app.open();
  const want=await page.evaluate(()=>({all:PRELIMS_MCQS.length,upsc:PRELIMS_MCQS.filter(isUpscQbQ).length,ready:PRELIMS_MCQS.filter(qEligible).length}));
  const n=async id=>+(await page.textContent('#'+id)).replace(/[^\d]/g,'');
  assert.equal(await n('qbCountAll'),want.all);assert.equal(await n('qbCountUpsc'),want.upsc);assert.equal(await n('qbCountApsc'),want.all-want.upsc);assert.equal(await n('qbCountReady'),want.ready);
  assert.doesNotMatch(await page.evaluate(()=>document.body.innerText),/Compare React|Mathematics Taxonomy|undefined|NaN/);
  for(const [view,id] of [['prelims','view-prelims'],['mock','view-mock'],['performance','view-performance'],['revision-bank','view-revision-bank'],['dashboard','view-dashboard']]){await page.click(`[data-quick-view="${view}"]`);assert.ok(await page.isVisible('#'+id),view);}
  await page.click('.hub-row:has-text("Practice APSC QB")');assert.equal(await page.evaluate(()=>getQbPool(preQb).some(isUpscQbQ)),false);assert.equal(await page.inputValue('#preQbSelect'),'apsc_papers');
  await page.evaluate(()=>switchView('dashboard'));await page.click('.hub-line:has-text("Static GK")');assert.equal(await page.evaluate(()=>preSubject),'i');
  await page.evaluate(()=>switchView('dashboard'));await page.click('.hub-line:has-text("Assam History")');assert.ok(await page.isVisible('#smExplorerView'));
  assert.deepEqual(errors,[]);
});

test('practice: wrong then right answer, estimate label, and progress survives a refresh',async()=>{
  const {page,errors,reload}=await app.open();
  const q=await page.evaluate(()=>{switchView('prelims');preViewMode='focus';renderPrelimsView();const id=document.querySelector('#preFocusContainer .pre-card').dataset.qid;return {id,right:PRELIMS_MCQS.find(x=>x.id===id).answer};});
  await page.click(`#preFocusContainer [data-pre-letter="${'ABCD'.replace(q.right,'')[0]}"]`);assert.equal(await page.locator('#preFocusContainer .is-correct').count(),0);
  await page.click(`#preFocusContainer [data-pre-letter="${q.right}"]`);assert.equal(await page.locator('#preFocusContainer .is-correct').count(),1);
  await reload();
  assert.equal(await page.evaluate(id=>JSON.parse(localStorage.getItem('apsc_upsc_tracker_meta_v1')).attemptHistory[id].length>0,q.id),true);
  assert.match(await page.evaluate(()=>formatPreStem(PRELIMS_MCQS.find(x=>x.answerStatus==='best_estimated'&&qEligible(x)))),/best estimated answer, not an official key/);
  assert.deepEqual(errors,[]);
});

test('mock: right mix, survives a refresh, asks before submitting, scores and records',async()=>{
  const {page,errors,reload}=await app.open();
  await page.evaluate(()=>{switchView('mock');setMockPreset('apsc_mode');});await page.click('#btnStartMockTest');
  const mix=await page.evaluate(()=>({n:mockState.questions.length,assam:mockState.questions.filter(q=>q.assam).length,est:mockState.questions.filter(q=>!qScored(q)).length,unique:new Set(mockState.questions.map(q=>q.id)).size}));
  assert.deepEqual(mix,{n:100,assam:33,est:0,unique:100});
  await answerSome(page,40);const saved=await page.evaluate(()=>({ids:mockState.questions.map(q=>q.id),answers:{...mockState.answers},started:mockState.startedAt}));
  await reload();
  assert.match(await page.textContent('#dashMockStatus'),/40 of 100 answered/);await page.click('#dashMockResume');await page.waitForFunction(()=>mockState.phase==='active');
  assert.deepEqual(await page.evaluate(()=>({ids:mockState.questions.map(q=>q.id),answers:{...mockState.answers},started:mockState.startedAt})),saved);
  await page.click('#btnSubmitMockNow');assert.ok(await page.isVisible('#mockSubmitModal'));assert.match(await page.textContent('#mockSubmitModalMsg'),/40 of 100/);
  await page.click('#btnCancelSubmitModal');assert.equal(await page.evaluate(()=>mockState.phase),'active');
  await page.click('#btnSubmitMockNow');await page.click('#btnConfirmSubmitModal');
  assert.equal(await page.textContent('#mockResScore'),'55 / 200'); // 30 right x 2 - 10 wrong x 0.5
  assert.deepEqual(await page.evaluate(()=>[JSON.parse(localStorage.getItem('apsc_mock_full_history_v1')).length,localStorage.getItem('sukapha_active_mock_v1')]),[1,null]);
  assert.deepEqual(errors,[]);
});

test('mock clock follows real time and closes an expired test',async()=>{
  const {page,errors,reload}=await app.open();
  await page.evaluate(()=>{switchView('mock');setMockPreset('upsc_mode');});await page.click('#btnStartMockTest');await answerSome(page,4);
  await page.evaluate(()=>{mockState.startedAt-=3600e3;tickMockClock();saveActiveMock();});assert.ok(Math.abs(await page.evaluate(()=>mockState.remainingSec)-3600)<=5);
  await page.evaluate(()=>{mockState.startedAt-=3700e3;saveActiveMock();mockState.phase='setup';stopMockTimer();});await reload();
  await page.click('#dashMockResume');await page.waitForFunction(()=>mockState.phase==='result');assert.match(await page.textContent('#mockResReasonBadge'),/Time ran out/);assert.equal(await page.textContent('#mockResCorrect'),'3');
  assert.deepEqual(errors,[]);
});

test('every pool builds a full, correctly sourced test; national pools explain the format change',async()=>{
  const {page,errors}=await app.open();await page.evaluate(()=>switchView('mock'));
  await page.selectOption('#mockSourcePool','capf');assert.match(await page.textContent('#mockPoolNote'),/33 Assam questions/);
  const out=await page.evaluate(()=>[...document.getElementById('mockSourcePool').options].map(o=>{setMockPreset('apsc_mode');const s=document.getElementById('mockSourcePool');s.value=o.value;s.dispatchEvent(new Event('change'));mockState.phase='active';startMockTest();const r=[o.value,mockMode,mockState.questions.length,mockState.questions.every(q=>mockPoolMatch(o.value,q)&&qScored(q))];stopMockTimer();clearSavedMock();mockState.phase='setup';return r;}));
  for(const [pool,mode,n,ok] of out){assert.ok(ok,pool);assert.equal(n,mode==='cds_mode'?120:100,pool);}
  assert.equal(out.length,11);assert.deepEqual(errors,[]);
});

test('previous-year paper: starts, survives a refresh and keeps its own order',async()=>{
  const {page,errors,reload}=await app.open();await page.evaluate(()=>switchView('mock'));
  const id=await page.evaluate(async()=>{const c=await loadPaperCatalogue(),p=c.papers.find(p=>p.status==='pilot'||p.status==='ready');await startOriginalPaper(p);return p.paperId;});
  await answerSome(page,5);const was=await page.evaluate(()=>mockState.questions.map(q=>q.id+q.answer).join());
  await reload();await page.evaluate(()=>switchView('mock'));await page.click('#btnMockResume');await page.waitForFunction(()=>mockState.phase==='active');
  assert.equal(await page.evaluate(()=>mockState.paperId),id);assert.equal(await page.evaluate(()=>mockState.questions.map(q=>q.id+q.answer).join()),was);assert.equal(await page.evaluate(()=>Object.keys(mockState.answers).length),5);
  assert.deepEqual(errors,[]);
});

test('revision and flashcards: a wrong answer is listed, a card is added and rescheduled',async()=>{
  const {page,errors}=await app.open();
  const r=await page.evaluate(()=>{const q=PRELIMS_MCQS.find(x=>x.topic==='iv'&&qEligible(x)&&FlashcardEngine.canOpenQuestion(x));recordCanonicalAttempt(q.id,'ABCD'.replace(q.answer,'')[0],false,'prelims');
    switchView('revision-bank');const a=FlashcardScheduler.addCard({card_id:'TEST-1',front:'f',back:'b'}),b=FlashcardScheduler.reviewCard('TEST-1','good');return {added:a.added,interval:(b.card||b).interval,wrong:hasHistoricalWrong(q.id)};});
  assert.equal(r.added,true);assert.equal(r.wrong,true);assert.ok(r.interval>=1);assert.ok(await page.isVisible('#view-revision-bank'));
  await page.click('[data-quick-view="flashcards"]');await page.waitForSelector('#fc-modal-root .fc-modal');assert.deepEqual(errors,[]);
});

test('backup file restores everything on a clean browser, including an unfinished mock',async()=>{
  const a=await app.open();await a.page.evaluate(()=>{switchView('mock');setMockPreset('apsc_mode');startMockTest();});await answerSome(a.page,7);
  const before=await a.page.evaluate(()=>SukaphaStore.exportSnapshot());assert.ok(before.sukapha_active_mock_v1);
  const [file]=await Promise.all([a.page.waitForEvent('download'),a.page.evaluate(()=>document.getElementById('btnExportJson').click())]);const where=await file.path();
  const b=await app.open();b.page.on('dialog',d=>d.accept());await b.page.setInputFiles('#inputImportJson',{name:'backup.json',mimeType:'application/json',buffer:fs.readFileSync(where)});
  // The page reloads itself after a restore, so wait for the value itself: waitForFunction survives the reload.
  await b.page.waitForFunction(v=>localStorage.getItem('sukapha_active_mock_v1')===v,before.sukapha_active_mock_v1,{timeout:10000});
  assert.deepEqual([...a.errors,...b.errors],[]);
});

test('phone: nothing overflows, header controls do not overlap, Diagnostics is in the menu',async()=>{
  const {page,errors}=await app.open({width:390,height:844});
  for(const v of ['dashboard','prelims','mock','performance','revision-bank','study-material']){await page.evaluate(v=>switchView(v),v);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=391,v);}
  const boxes=await page.evaluate(()=>['.sk-brand-btn','#btnToggleNotepad','#btnMobileMenuToggle'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.right];}));
  assert.ok(boxes[0][1]<=boxes[1][0]&&boxes[1][1]<=boxes[2][0]&&boxes[2][1]<=390,JSON.stringify(boxes));
  await page.click('#btnMobileMenuToggle');assert.equal(await page.locator('#mobileNavDrawer a[href="diagnostic.html"]').count(),1);assert.deepEqual(errors,[]);
});

test('build: Assam atlas is included and answer-key evidence is not published',async()=>{
  const get=async p=>(await fetch(app.base+p)).status;
  assert.equal(await get('study-material/mapping/assam/index.html'),200);assert.equal(await get('diagnostic.html'),200);
  for(const p of ['data/papers/answer-keys/soil-ranger-gs-2026-paper.json','sources/','docs/STATE.md','migration/ACADEMIC_FILE_HASHES.json'])assert.equal(await get(p),404,p);
});
