'use strict';
// Compares a reviewer's blind choices with the proposals. Run: node tools/content/map/compare.cjs choices.json
const fs=require('node:fs'),path=require('node:path');
const by=new Map(JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../../content/mappings/polity/proposals.json'),'utf8')).proposals.map(p=>[p.questionId,p]));
const chosen=Object.entries(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))).filter(([id,v])=>v&&by.has(id));
const primary=chosen.filter(([id,v])=>(by.get(id).primary??'none')===v).length,any=chosen.filter(([id,v])=>{const p=by.get(id);return (p.primary??'none')===v||p.secondary.includes(v);}).length;
console.log(`${chosen.length} reviewed. Same primary: ${primary}. Primary or secondary: ${any}.`);
for(const [id,v] of chosen)if((by.get(id).primary??'none')!==v)console.log(`  ${id}: you ${v}, proposed ${by.get(id).primary??'none'}`);
