'use strict';
// Loads project TypeScript in Node tests and tools, without a build step.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const cache=new Map(),root=path.resolve(__dirname,'../..');
function find(base){for(const f of [base,base+'.ts',path.join(base,'index.ts')])if(fs.existsSync(f)&&fs.statSync(f).isFile())return f;throw Error('Cannot resolve '+base);}
function load(file){
  file=find(path.resolve(root,file));
  if(cache.has(file))return cache.get(file).exports;
  const module={exports:{}};cache.set(file,module);
  const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function('module','exports','require',js)(module,module.exports,id=>id.startsWith('.')?load(path.resolve(path.dirname(file),id)):require(id));
  return module.exports;
}
module.exports={load,root};
