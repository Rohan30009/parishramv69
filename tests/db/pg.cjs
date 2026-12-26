'use strict';
// A throw-away PostgreSQL server for the database tests. Nothing outside its temporary folder is touched.
const {execFileSync,spawnSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
function bin(){
  if(process.env.PG_BIN)return process.env.PG_BIN;
  const base='/usr/lib/postgresql';
  if(fs.existsSync(base))for(const v of fs.readdirSync(base).sort().reverse()){const b=path.join(base,v,'bin');if(fs.existsSync(path.join(b,'initdb')))return b;}
  const found=spawnSync(process.platform==='win32'?'where':'which',['initdb'],{encoding:'utf8'});
  return found.status===0?path.dirname(found.stdout.split(/\r?\n/)[0]):null;
}
function start(){
  const dir=bin();if(!dir)return null;
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sukapha-pg-')),data=path.join(tmp,'data'),port=String(20000+Math.floor(Math.random()*20000));
  // PostgreSQL refuses to run as the root user, so as root it runs as "postgres".
  const asRoot=process.getuid?.()===0;if(asRoot){execFileSync('chown',['postgres',tmp]);}
  const run=(cmd,args,opts={})=>asRoot?execFileSync('runuser',['-u','postgres','--',cmd,...args],opts):execFileSync(cmd,args,opts);
  run(path.join(dir,'initdb'),['-D',data,'-A','trust','-U','postgres'],{stdio:'ignore'});
  run(path.join(dir,'pg_ctl'),['-D',data,'-o',`-p ${port} -c listen_addresses=127.0.0.1 -k ${tmp}`,'-l',path.join(tmp,'log'),'-w','start'],{stdio:'ignore'});
  const psql=(sql,{expectError=false}={})=>{
    const r=spawnSync(path.join(dir,'psql'),['-h','127.0.0.1','-p',port,'-U','postgres','-d','postgres','-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-f','-'],{input:sql,encoding:'utf8',maxBuffer:64e6});
    if(expectError){if(r.status===0)throw Error('expected the database to refuse:\n'+sql+'\n'+r.stdout);return r.stderr;}
    if(r.status!==0)throw Error(r.stderr+'\n'+sql.slice(0,500));
    return r.stdout.trim();
  };
  for(const f of ['infra/supabase/tests/local_shim.sql','infra/supabase/migrations/001_foundation.sql','infra/supabase/migrations/002_accounts_sync.sql'])psql(fs.readFileSync(path.join(root,f),'utf8'));
  return {psql,stop:()=>{try{run(path.join(dir,'pg_ctl'),['-D',data,'-m','immediate','stop'],{stdio:'ignore'});}finally{fs.rmSync(tmp,{recursive:true,force:true});}}};
}
/** Runs SQL as a signed-in student, the way Supabase does for a request carrying their token. */
const as=(user,sql)=>`set role authenticated;\nset request.jwt.claim.sub = '${user}';\n${sql}`;
const quote=s=>"'"+String(s).replace(/'/g,"''")+"'";
module.exports={start,as,quote};
