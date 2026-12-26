'use strict';
// Runs the browser journeys in Chromium, Firefox and WebKit (Safari's engine) and says which passed.
// First time: npx playwright install chromium firefox webkit
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../tests/browser'),files=fs.readdirSync(dir).filter(f=>f.endsWith('.test.cjs')).map(f=>path.join(dir,f));
const results=['chromium','firefox','webkit'].map(engine=>[engine,spawnSync(process.execPath,['--test','--test-concurrency=1',...files],{stdio:'inherit',env:{...process.env,BROWSER:engine}}).status===0]);
for(const [engine,ok] of results)console.log(engine.padEnd(10),ok?'passed':'FAILED');
process.exit(results.every(r=>r[1])?0:1);
