'use strict';
// B24/B25 in the browser, against a stand-in account server: sign in by code, consent, sync, turn off.
const test=require('node:test'),assert=require('node:assert/strict');
const {start}=require('./harness.cjs');
let site;
test.before(async()=>{site=await start();});
test.after(async()=>{await site.stop();});

test('without an account server the app says so and asks for nothing',async()=>{
  const {page,errors}=await site.open(undefined,'app/#/account');
  await page.getByText('Accounts are not switched on').waitFor();
  assert.equal(await page.locator('input').count(),0);
  assert.deepEqual(errors,[]);
});

test('sign in by emailed code, choose what to upload, sync, and keep the browser copy when turning it off',async()=>{
  const {page,errors,context}=await site.open(undefined,'app/#/');
  const rows=[];
  await context.route('**/content/account/config.json',r=>r.fulfill({json:{url:'https://accounts.example.test',anonKey:'public'}}));
  await context.route('https://accounts.example.test/**',r=>{
    const path=new URL(r.request().url()).pathname,body=r.request().postDataJSON();
    const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'};
    const reply=json=>r.fulfill({json,headers:cors});
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
    if(path==='/auth/v1/verify')return reply({user:{id:'u1',email:body.email},access_token:'t',refresh_token:'r',expires_in:3600});
    if(path.endsWith('/sync_push')){rows.push(...body.records);return reply(body.records.length);}
    if(path.endsWith('/sync_pull'))return reply(rows.map((record,i)=>({seq:i+1,record})).filter(x=>x.seq>body.after).slice(0,body.max_rows));
    return reply(null);
  });
  await page.evaluate(()=>localStorage.setItem('apsc_upsc_tracker_meta_v1',JSON.stringify({collections:{},attemptHistory:{q1:[{ts:'2026-12-26T01:00:00.000Z',picked:'A',correct:true,source:'mock'}]}})));
  await page.reload();
  await page.getByRole('link',{name:'Account and sync across devices'}).click();
  await page.getByLabel('Email address').fill('student@example.test');
  await page.getByRole('button',{name:'Email me a code'}).click();
  await page.getByLabel(/Code sent to/).fill('123456');
  await page.getByRole('button',{name:'Sign in'}).click();
  await page.getByRole('heading',{name:/Should the progress/}).waitFor();
  assert.equal(rows.length,0,'nothing is sent before the student chooses');
  await page.getByRole('button',{name:'Upload it and sync'}).click();
  await page.getByText('Sync is on.').waitFor();
  assert.deepEqual(rows.map(x=>x.kind),['answer']);
  const saved=()=>page.evaluate(()=>localStorage.getItem('apsc_upsc_tracker_meta_v1'));
  const before=await saved();
  await page.getByRole('button',{name:'Turn sync off'}).click();
  await page.getByText('Sync is off.').waitFor();
  assert.equal(await saved(),before);
  const backup=await page.evaluate(()=>JSON.stringify(window.SukaphaStore.exportSnapshot()));
  assert.ok(!backup.includes('access')&&!backup.includes('refreshToken'),'the sign-in is not in a backup');
  assert.deepEqual(errors,[]);
});
