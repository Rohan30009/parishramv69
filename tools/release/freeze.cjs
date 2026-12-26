'use strict';
// Numbered releases of the academic data: a fingerprint of every file, so a release can be proved unchanged.
//   node tools/release/freeze.cjs            write releases/<package version>.json
//   node tools/release/freeze.cjs --check    compare the files with it
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),version=require('../../package.json').version,file=path.join(root,'releases',version+'.json');
const PARTS=['content/app','content/questions','content/flashcards','content/recall','content/taxonomy','content/mappings','content/packs','content/papers','content/keys','content/policies','content/blueprints','content/exams','data'];
const walk=d=>fs.readdirSync(path.join(root,d),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(d+'/'+e.name):[d+'/'+e.name]);
// Line endings are ignored, so a checkout on Windows matches.
const sha=f=>{const b=fs.readFileSync(path.join(root,f));return crypto.createHash('sha256').update(/\.(json|csv|md)$/.test(f)?b.toString('utf8').replace(/\r\n/g,'\n'):b).digest('hex');};
const current=()=>Object.fromEntries(PARTS.filter(p=>fs.existsSync(path.join(root,p))).flatMap(walk).sort().map(f=>[f,sha(f)]));
function differences(){
  const was=JSON.parse(fs.readFileSync(file,'utf8')).files,now=current();
  return [...new Set([...Object.keys(was),...Object.keys(now)])].filter(f=>was[f]!==now[f]);
}
module.exports={current,differences,file,version};
if(require.main===module){
  if(process.argv.includes('--check')){const d=differences();console.log(d.length?'Changed since release '+version+':\n'+d.join('\n'):'Release '+version+' is unchanged.');process.exit(d.length?1:0);}
  if(fs.existsSync(file)&&!process.argv.includes('--replace'))throw Error('Release '+version+' exists. Raise the version, or pass --replace before it is published.');
  const files=current();fs.writeFileSync(file,JSON.stringify({release:version,files},null,1)+'\n');console.log('Release',version,Object.keys(files).length,'files');
}
