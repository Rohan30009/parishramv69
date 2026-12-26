'use strict';
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {start}=require('./harness.cjs');
const root=path.resolve(__dirname,'../..');let app;before(async()=>{app=await start();});after(async()=>{await app?.stop();});
const phone={width:390,height:844};
const accessible=async page=>{await page.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'));return (await page.evaluate(()=>axe.run(document,{runOnly:['wcag2a','wcag2aa']}))).violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));};

test('no page needs another website to display, and charts still draw',async()=>{
  const {page,errors,outside}=await app.open();
  await page.evaluate(()=>switchView('gs1'));assert.equal(await page.evaluate(()=>typeof Chart),'function');
  await page.evaluate(()=>{switchView('mock');setMockPreset('apsc_mode');startMockTest();document.getElementById('btnSubmitMockNow').click();document.getElementById('btnConfirmSubmitModal').click();switchView('performance');});
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('canvas')].some(c=>Chart.getChart(c))));
  assert.ok(await page.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].some(f=>f.family.includes('Inter')&&f.status==='loaded');}));
  await page.goto(app.base+'app/');await page.waitForSelector('h1');await page.goto(app.base+'diagnostic.html');await page.waitForTimeout(300);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
});

test('every Tailwind class seen on an old screen is in the built stylesheet',async()=>{
  const {page,errors}=await app.open();const seen=new Set(),collect=async()=>{for(const c of await page.evaluate(()=>[...document.querySelectorAll('[class]')].flatMap(e=>[...e.classList])))seen.add(c);};
  for(const v of ['dashboard','prelims','question-analytics','mock','performance','revision-bank','daily-quiz','pyqs','themes','upsc-mains','gs1','gs2','gs3','gs5','study-material']){await page.evaluate(v=>switchView(v),v);await page.waitForTimeout(150);await collect();}
  await page.evaluate(()=>{switchView('prelims');preViewMode='focus';renderPrelimsView();document.querySelector('#preFocusContainer [data-pre-letter="A"]').click();});await collect();
  await page.evaluate(()=>{switchView('mock');setMockPreset('apsc_mode');startMockTest();document.querySelector('#mockQOptions [data-mock-opt="B"]').click();document.getElementById('btnSubmitMockNow').click();});await collect();
  await page.evaluate(()=>document.getElementById('btnConfirmSubmitModal').click());await collect();await page.evaluate(()=>{switchView('performance');});await collect();
  await page.evaluate(()=>{switchView('dashboard');FlashcardUI.openForModule('POL-M046');});await page.waitForTimeout(500);await collect();
  const postcss=require('postcss'),tailwind=require('tailwindcss');
  const css=await postcss([tailwind({content:[{raw:[...seen].join(' ')}]})]).process('@tailwind utilities;',{from:undefined});
  const dist=path.join(root,'dist/assets'),built=postcss.parse(fs.readFileSync(path.join(dist,fs.readdirSync(dist).find(f=>/^main-.*\.css$/.test(f))),'utf8')),have=new Set();
  // The build shortens rules, so compare selectors after removing spaces.
  const each=(tree,fn)=>tree.walkRules(r=>r.selectors.forEach(s=>fn(s.replace(/\\2c /g,'\\,').replace(/\s+/g,'').replace(/::/g,':'))));each(built,s=>have.add(s));
  const missing=[];let used=0;each(css.root,s=>{used++;if(!have.has(s))missing.push(s);});
  assert.ok(used>150,'only '+used+' classes seen');assert.deepEqual(missing.filter(s=>!s.includes(':not(')),[]);assert.deepEqual(errors,[]);
});

test('no menu item in the old pages opens a blank screen',async()=>{
  const {page,errors}=await app.open();
  const views=await page.evaluate(()=>NAV_CONFIG.primary.flatMap(i=>i.children||[i]).map(i=>i.view));assert.ok(views.length>=11);
  for(const v of views.filter(v=>v!=='flashcards'))assert.ok(await page.evaluate(v=>{switchView(v);return [...document.querySelectorAll('[id^="view-"]')].some(e=>e.offsetHeight>100);},v),v);
  assert.deepEqual(errors,[]);
});

test('the two new mock pools contain exactly what they say',async()=>{
  const {page,errors}=await app.open();await page.evaluate(()=>switchView('mock'));
  const pool=id=>page.evaluate(id=>{const s=document.getElementById('mockSourcePool');setMockPreset('apsc_mode');s.value=id;s.dispatchEvent(new Event('change'));startMockTest();
    const label=[...s.options].find(o=>o.value===id).textContent,q=mockState.questions,r={label,n:q.length,assam:q.filter(x=>x.assam).length,national:q.filter(x=>isUpscQbQ(x)&&!x.assam).length,mode:mockMode};stopMockTimer();clearSavedMock();mockState.phase='setup';return r;},id);
  const want=await page.evaluate(()=>{const gs=PRELIMS_MCQS.filter(q=>qScored(q)&&q.topic!=='viii');return {no:gs.filter(q=>!q.assam).length,mix:gs.filter(q=>!isUpscQbQ(q)||q.assam).length};});
  const no=await pool('all_no_assam');assert.equal(no.assam,0);assert.equal(no.n,100);assert.equal(no.mode,'upsc_mode');assert.ok(no.label.includes(`(${want.no.toLocaleString('en-IN')})`),no.label);
  const mix=await pool('apsc_assam');assert.deepEqual([mix.n,mix.assam,mix.national,mix.mode],[100,33,0,'apsc_mode']);assert.ok(mix.label.includes(`(${want.mix.toLocaleString('en-IN')})`),mix.label);
  assert.deepEqual(errors,[]);
});

test('new app: every menu item and every address opens the right screen',async()=>{
  const {page,errors}=await app.open(undefined,'app/');
  assert.match(await page.textContent('h1'),/Start with a few questions/);assert.match(await page.title(),/^Home/);
  const links=await page.$$eval('nav[aria-label="Main"] a',a=>a.map(x=>x.getAttribute('href')));assert.equal(links.length,12);assert.ok(['#/bank','#/mocks','#/results'].every(h=>links.includes(h)));
  const seen={'index.html#view=prelims':'view-prelims','index.html#view=mock':'view-mock','index.html#view=daily-quiz':'view-daily-quiz','index.html#view=revision-bank':'view-revision-bank','index.html#view=performance':'view-performance','index.html#view=study-material':'view-study-material','index.html#view=apsc-mains':'view-paper','index.html#view=upsc-mains':'view-upsc-mains','index.html#view=flashcards':'fc-modal-root','diagnostic.html':null};
  for(const href of links.filter(h=>h.startsWith('../'))){
    const key=href.slice(3);assert.ok(key in seen,key);await page.goto('about:blank');await page.goto(app.base+key);
    if(seen[key])await page.waitForFunction(id=>document.getElementById('ss-loader-overlay')?.style.display==='none'&&(document.getElementById(id)?.offsetHeight>0||document.querySelector('#'+id+' .fc-modal')),seen[key],{timeout:60000});}
  for(const [address,id] of [['#/daily-quiz','view-daily-quiz'],['#/mains/upsc','view-upsc-mains']]){await page.goto('about:blank');await page.goto(app.base+'app/'+address);await page.waitForFunction(id=>document.getElementById(id)?.offsetHeight>0,id,{timeout:60000});}
  await page.goto('about:blank');await page.goto(app.base+'app/#/nothing-here');assert.match(await page.textContent('h1'),/does not exist/);await page.click('main a');await page.waitForFunction(()=>/Start with/.test(document.querySelector('h1').textContent));
  assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H1');
  assert.deepEqual(errors,[]);
});

test('both apps share one progress: a mock begun in the old page shows in the new one and resumes',async()=>{
  const {page,errors}=await app.open();
  await page.evaluate(()=>{switchView('mock');setMockPreset('apsc_mode');startMockTest();for(let i=0;i<7;i++){mockState.currentIdx=i;renderMockActiveQuestion();document.querySelector('#mockQOptions [data-mock-opt="B"]').click();}FlashcardScheduler.addCard({card_id:'T1',front:'f',back:'b'});recordCanonicalAttempt('pre-2025-q1','A',false,'prelims');});
  const was=await page.evaluate(()=>JSON.stringify(SukaphaStore.exportSnapshot()));
  await page.goto(app.base+'app/');const box=page.locator('section[aria-label="Unfinished test"]');assert.match(await box.textContent(),/APSC Prelims mock7 of 100 answered\. (2 h 0|1 h 59) min left/);
  assert.match(await page.textContent('#so-far + dl'),/Different questions answered1.*Flashcards in your deck1/);assert.match(await page.textContent('a[href$="#/flashcards"]:has(span)'),/1 card is due today/);
  assert.equal(await page.evaluate(()=>JSON.stringify(SukaphaStore.exportSnapshot())),was,'the new app must not write');
  await box.locator('a').click();await page.getByRole('button',{name:'Resume test'}).click();await page.getByText('7 answered, 93 left').waitFor();
  assert.deepEqual(errors,[]);
});

test('new app: the list of papers matches the catalogue, and a failed load can be retried',async()=>{
  const {page,context}=await app.open(undefined,'app/');
  const papers=JSON.parse(fs.readFileSync(path.join(root,'data/papers/index.json'))).papers.filter(p=>['pilot','ready'].includes(p.status));
  await page.waitForSelector('#papers ~ ul');const shown=await page.$$eval('#papers ~ ul li span:last-child',s=>s.flatMap(x=>x.textContent.split(', ')));assert.equal(shown.length,papers.length);
  let block=true;await context.route('**/data/papers/index.json',r=>block?r.abort():r.continue());await page.reload();await page.waitForSelector('[role="alert"]');assert.match(await page.textContent('[role="alert"]'),/did not load/);
  block=false;await page.click('[role="alert"] button');await page.waitForSelector('#papers ~ ul');
});

test('new app: fits a phone, passes the automated accessibility check, and has no developer page',async()=>{
  const a=await app.open(phone,'app/');await a.page.waitForSelector('#papers ~ ul');
  assert.ok(await a.page.evaluate(()=>document.documentElement.scrollWidth)<=390);assert.equal(await a.page.locator('nav[aria-label="Main, phone"] a').count(),4);
  assert.ok(await a.page.evaluate(()=>[...document.querySelectorAll('main a, nav[aria-label="Main, phone"] a')].every(x=>x.getBoundingClientRect().height>=44)));
  assert.deepEqual(await accessible(a.page),[]);
  const b=await app.open(undefined,'app/');await b.page.waitForSelector('#papers ~ ul');assert.deepEqual(await accessible(b.page),[]);
  await b.page.goto(app.base+'app/#/parts');await b.page.waitForFunction(()=>/does not exist/.test(document.querySelector('h1').textContent));
  assert.deepEqual([...a.errors,...b.errors],[]);
});

test('design parts: keyboard answering, palette, marking and the submit dialog',async()=>{
  const {createServer}=await import('vite');const dev=await createServer({root,logLevel:'error',server:{port:0,host:'127.0.0.1',hmr:false},optimizeDeps:{include:['react','react-dom/client','react/jsx-dev-runtime']}});await dev.listen();
  const page=await app.browser.newPage({viewport:phone}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto(`http://127.0.0.1:${dev.httpServer.address().port}/app/#/parts`);await page.waitForSelector('article',{timeout:30000});
    assert.equal(await page.locator('text=Correct answer').count(),0);
    await page.focus('input[value="A"]');await page.keyboard.press('Space');await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');assert.ok(await page.isChecked('input[value="C"]'));
    await page.click('text=Mark for review');assert.equal(await page.locator('nav[aria-label="Questions"] button').first().getAttribute('aria-label'),'Question 1, answered, marked for review');
    await page.click('text=Clear answer');assert.match(await page.textContent('nav[aria-label="Questions"]'),/0 answered, 3 left, 1 marked/);
    await page.click('label:has(input[value="C"])');await page.click('text=Save and next');assert.match(await page.textContent('article'),/Best estimated answer/);
    await page.click('label:has(input[value="B"])');assert.deepEqual(await accessible(page),[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=390);
    await page.click('button[aria-label^="Question 3"]');await page.click('article button:has-text("Submit")');assert.match(await page.textContent('dialog[open]'),/2 of 3/);
    await page.keyboard.press('Escape');assert.equal(await page.locator('dialog[open]').count(),0);
    await page.click('article button:has-text("Submit")');await page.click('dialog button:has-text("Submit")');await page.click('button[aria-label^="Question 2"]');
    assert.match(await page.textContent('label:has(input[value="A"])'),/Correct answer/);assert.match(await page.textContent('label:has(input[value="B"])'),/Your answer/);
    assert.deepEqual(errors,[]);
  }finally{await page.close();await dev.close();}
});
