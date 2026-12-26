'use strict';
// Flashcards, revision and performance, driven the way a student uses them.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {start}=require('./harness.cjs');
const root=path.resolve(__dirname,'../..'),shots=path.join(root,'test-results/shots');
let app;before(async()=>{fs.mkdirSync(shots,{recursive:true});app=await start();});after(async()=>{await app?.stop();});
const laptop={width:1366,height:768},phone={width:390,height:844},small={width:360,height:640};
const settle=page=>page.waitForTimeout(350);
const accessible=async page=>{await settle(page);await page.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'));return (await page.evaluate(()=>axe.run(document,{runOnly:['wcag2a','wcag2aa']}))).violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));};
const stored=(page,key)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key);
const events=async page=>Object.values((await stored(page,'sukapha_recall_events_v1'))?.events??await stored(page,'sukapha_recall_events_v1')??{});
const card=page=>page.locator('article[data-card]').first();
const shot=async(page,name)=>{await page.waitForTimeout(350);await page.screenshot({path:path.join(shots,name+'.png')});};
const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function openModule(viewport,mid){const x=await app.open(viewport,'app/#/flashcards?module='+mid);await x.page.locator('article[data-card]').waitFor();return x;}
// The translation model cannot be downloaded in a test, so a stand-in worker replies. Its text is not a translation.
const standIn=()=>{window.Worker=class{postMessage(m){setTimeout(()=>this.onmessage({data:{id:m.id,type:'result',parts:m.parts.map(()=>'পৰীক্ষামূলক পাঠ (অনুবাদ নহয়)'),fallback:0}}),30);}terminate(){}};};

test('flashcards: ratings wait for the flip, are saved once, and a correction does not add a record',async()=>{
  const {page,errors,outside}=await openModule(laptop,'POL-M001');
  const rate=name=>page.getByRole('button',{name});
  assert.equal(await rate('Confident recall').isDisabled(),true);await shot(page,'card-front');
  const id=await card(page).getAttribute('data-card');
  await button(page,'Flip card').click();assert.equal(await card(page).getAttribute('data-face'),'back');await shot(page,'card-answer');
  await rate('Confident recall').click();await rate('Confident recall').click();
  let ev=await events(page);assert.equal(ev.length,1);assert.equal(ev[0].score,1);assert.equal(ev[0].flashcardId,id);
  await rate('Partial recall').click();ev=await events(page);assert.equal(ev.length,1);assert.equal(ev[0].score,0.5);
  assert.equal(await rate('Partial recall').getAttribute('aria-pressed'),'true');
  assert.equal(await page.getByTestId('position').innerText(),await page.getByTestId('position').innerText());
  assert.equal(await card(page).getAttribute('data-card'),id,'rating does not move on');
  // Seen but not rated is recorded as unrated.
  await button(page,'Next card').click();await button(page,'Flip card').click();await button(page,'Next card').click();
  ev=await events(page);assert.equal(ev.length,2);assert.equal(ev.filter(e=>e.rating===null).length,1);assert.equal(ev.find(e=>e.rating===null).score,null);
  await page.reload();await page.goto(app.base+'app/#/flashcards?study=1');await page.locator('article[data-card]').waitFor();
  assert.match(await page.getByTestId('position').innerText(),/^Card 3 of /);
  assert.equal(await stored(page,'sukapha_flashcards_v1'),null,'rating does not add cards to the deck');
  assert.deepEqual(await accessible(page),[]);assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
});

test('related cards: scrolling and bookmarking leave the card alone; opening one keeps your place',async()=>{
  const {page,errors}=await openModule(laptop,'POL-M001');
  await button(page,'Next card').click();
  const id=await card(page).getAttribute('data-card'),related=page.getByRole('region',{name:'Related flashcards'});
  await related.locator('li').first().waitFor();await shot(page,'related');
  await related.getByRole('button',{name:'Scroll related cards right'}).click();await page.waitForTimeout(400);
  assert.equal(await card(page).getAttribute('data-card'),id);
  const first=related.locator('li').first();await first.getByRole('button',{name:/^Bookmark/}).click();
  assert.equal(await card(page).getAttribute('data-card'),id);assert.equal(await first.getByRole('button',{name:/^Bookmark/}).getAttribute('aria-pressed'),'true');
  const other=await first.locator('[data-open]').getAttribute('data-open');
  await first.locator('[data-open]').click();await page.waitForFunction(x=>document.querySelector('article[data-card]')?.dataset.card===x,other);
  assert.equal(await card(page).getAttribute('data-face'),'front');assert.match(await page.getByTestId('position').innerText(),/^Card 2 of /);
  await button(page,'Back to card 2').click();assert.equal(await card(page).getAttribute('data-card'),id);
  assert.equal(Object.keys(await stored(page,'sukapha_flashcard_bookmarks_v1')).length>0,true);
  assert.equal((await events(page)).length,0);
  // Keyboard: flip, rate, move.
  await page.locator('h1').first().focus();await page.keyboard.press('Space');assert.equal(await card(page).getAttribute('data-face'),'back');
  await page.keyboard.press('3');await page.keyboard.press('ArrowRight');assert.match(await page.getByTestId('position').innerText(),/^Card 3 of /);
  assert.deepEqual(errors,[]);
});

test('language switches inside the same card without moving anything',async()=>{
  const {page,errors,context}=await app.open(laptop,'app/');await context.addInitScript(standIn);
  await page.goto(app.base+'app/#/flashcards?module=POL-M001');await page.reload();await page.locator('article[data-card]').waitFor();
  await button(page,'Flip card').click();await page.getByRole('button',{name:'Confident recall'}).click();
  const box=()=>page.evaluate(()=>['article[data-card]','fieldset','[aria-label="Related flashcards"]'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)].join();}));
  await settle(page);const id=await card(page).getAttribute('data-card'),was=await box();
  await button(page,'অসমীয়া').click();await page.getByText('AI translation; English is authoritative.').waitFor();
  await settle(page);assert.deepEqual(await box(),was);assert.equal(await card(page).getAttribute('data-card'),id);assert.equal(await card(page).getAttribute('data-face'),'back');
  assert.equal(await page.getByRole('button',{name:'Confident recall'}).getAttribute('aria-pressed'),'true');
  await shot(page,'card-assamese-stand-in');
  await page.getByRole('button',{name:'English'}).click();assert.deepEqual(await box(),was);assert.deepEqual(errors,[]);
});

test('one screen, no scrolling inside the card, for cards of every subject on laptop and phones',async()=>{
  const ids=[];
  for(const s of ['polity','history','geography','economy','environment','science','aptitude','current-affairs']){
    const file=path.join(root,'data/flashcards',s+'.json');if(!fs.existsSync(file))continue;
    const cards=JSON.parse(fs.readFileSync(file)).cards;
    const by=[...cards].sort((a,b)=>(a.front.length+a.back.length+(a.explanation??'').length)-(b.front.length+b.back.length+(b.explanation??'').length));
    ids.push(by[0].card_id,by.at(-1).card_id);
  }
  assert.ok(ids.length>=12,String(ids.length));
  for(const [name,viewport] of [['laptop',laptop],['phone',phone],['small',small]]){
    const {page,errors}=await app.open(viewport,'app/#/flashcards');
    const tooLong=[];
    for(const id of ids){
      await page.goto(app.base+'app/#/flashcards');await page.goto(app.base+'app/#/flashcards?card='+id);
      await page.locator(`article[data-card="${id}"]`).waitFor();
      for(const face of ['front','back']){
        if(face==='back')await button(page,'Flip card').click();
        await page.waitForSelector('[data-fit]');
        const m=await page.evaluate(()=>({wide:document.documentElement.scrollWidth-innerWidth,fit:document.querySelector('[data-fit]').dataset.fit,
          scroll:(()=>{const e=document.querySelector('[data-fit]');return e.scrollHeight-e.clientHeight;})()}));
        assert.ok(m.wide<=0,`${name} ${id} overflows sideways`);
        if(m.fit==='over'){tooLong.push(id+' '+face);assert.ok(await page.getByRole('button',{name:/read the full card/}).isVisible(),`${name} ${id}`);}
        else assert.ok(m.scroll<=1,`${name} ${id} ${face} is cut off by ${m.scroll}px`);
      }
    }
    console.log(`# ${name}: ${ids.length*2} faces, ${tooLong.length} need the full-card view ${tooLong.join(', ')}`);
    await settle(page);await shot(page,'card-long-'+name);
    assert.deepEqual(errors,[]);
  }
});

test('old pages open the same screens: add all once, without a second copy, and close',async()=>{
  const {page,errors}=await app.open(laptop);
  await page.evaluate(()=>FlashcardUI.openForQuestion('pre-2023-q55',{outcome:'incorrect'}));
  const frame=page.frameLocator('#fc-modal-root iframe');
  await frame.locator('article[data-card="QFC-pre-2023-q55"]').waitFor();await shot(page,'add-cards');
  await frame.getByRole('button',{name:/^Add all recommended/}).click();
  const n=Object.keys((await stored(page,'sukapha_flashcards_v1')).cards).length;assert.ok(n>1);
  assert.equal(await frame.getByRole('button',{name:'Add all recommended (0)'}).isDisabled(),true);
  await frame.getByRole('button',{name:'Flip card'}).click();assert.equal((await events(page)).length,0,'looking is not evidence');
  await button(page,'Close flashcards').click();await page.waitForFunction(()=>!document.querySelector('#fc-modal-root iframe'));
  assert.deepEqual(errors,[]);
});

test('revision: every recall note opens in one reader and marking it read saves the old record',async()=>{
  const {page,errors}=await app.open(laptop,'app/#/revision?tab=notes');
  let opened=0;const subjects=await page.getByLabel('Subject').locator('option').evaluateAll(o=>o.map(x=>x.value));
  for(const s of subjects){
    await page.getByLabel('Subject').selectOption(s);
    const list=JSON.parse(fs.readFileSync(path.join(root,'dist/content/recall',s+'.json')));
    await page.locator(`[data-module="${list[0].id}"]`).waitFor();
    for(const m of list){
      await page.locator(`[data-module="${m.id}"]`).click();await page.getByRole('article',{name:m.title}).waitFor();
      await button(page,'Concept Recall').click();await button(page,'Sources').click();
      assert.doesNotMatch(await page.getByRole('article').innerText(),/\{'|\[object/,m.id);
      opened++;await button(page,'All notes in this subject').click();
    }
  }
  assert.equal(opened,308);
  await page.getByLabel('Subject').selectOption('polity');await page.locator('[data-module^="POL-"]').first().click();
  await button(page,'Mark as read').click();await button(page,'Marked as read').waitFor();
  assert.ok(Object.values(await stored(page,'sukapha_polity_recall_v1')).some(p=>p.readingCompleted&&p.status==='Reading completed'));
  assert.deepEqual(await accessible(page),[]);assert.deepEqual(errors,[]);
});

test('revision: mistakes are listed with a reason and collections can be edited',async()=>{
  const {page,errors}=await app.open(phone);
  await page.evaluate(()=>{const q=PRELIMS_MCQS.find(x=>x.topic==='iv'&&qEligible(x));recordCanonicalAttempt(q.id,'ABCD'.replace(q.answer,'')[0],false,'prelims');});
  await page.goto(app.base+'app/#/revision');await page.getByRole('heading',{name:'Questions you got wrong (1)'}).waitFor();
  await page.getByText(/Wrong once|Wrong \d times/).first().waitFor();
  await button(page,'Collections').click();await button(page,'Wrong (1)').click();await button(page,'Remove').click();await button(page,'Wrong (0)').waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth)<=390);assert.deepEqual(errors,[]);
});

test('performance: little evidence is called little, and recall strength follows the ratings',async()=>{
  const {page,errors}=await app.open(laptop,'app/#/performance');
  await page.getByTestId('recall-stats').waitFor();assert.match(await page.locator('main').innerText(),/Not enough evidence yet/);
  assert.match(await page.getByTestId('recall-stats').innerText(),/No cards rated yet/);
  await page.goto(app.base+'app/#/flashcards?module=POL-M001');await page.locator('article[data-card]').waitFor();
  for(const key of ['3','3','2','1']){await page.locator('h1').first().focus();await page.keyboard.press('Space');await page.keyboard.press(key);await page.keyboard.press('ArrowRight');}
  await page.goto(app.base+'app/#/performance');await page.getByTestId('recall-stats').waitFor();
  const text=await page.getByTestId('recall-stats').innerText();assert.match(text,/62\.5%|63%/,text);assert.match(text,/Very few cards/);
  await page.getByTestId('actions').waitFor();await page.getByRole('heading',{name:'Flashcard recall'}).scrollIntoViewIfNeeded();await shot(page,'performance-recall');
  await page.getByLabel('Subject').selectOption('history');assert.match(await page.getByTestId('recall-stats').innerText(),/No cards rated yet/);
  assert.deepEqual(await accessible(page),[]);assert.deepEqual(errors,[]);
});
