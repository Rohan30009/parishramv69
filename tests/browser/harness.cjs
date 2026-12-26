'use strict';
// Serves the production build under a sub-folder, the way GitHub Pages does, and opens it in Chromium.
// Requests to any other website are blocked and listed in `outside`.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const playwright=require('playwright');
// BROWSER=firefox or BROWSER=webkit runs the same journeys in the other two engines.
const engine=process.env.BROWSER||'chromium';
const dist=path.resolve(__dirname,'../../dist'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.geojson':'application/json'};
async function start(){
  if(!fs.existsSync(path.join(dist,'index.html')))throw Error('Run "npm run build" first.');
  const server=http.createServer((req,res)=>{
    const p=decodeURIComponent(new URL(req.url,'http://x').pathname);let f=path.join(dist,p.replace(/^\/parishram/,''));if(p.endsWith('/'))f=path.join(f,'index.html');
    if(!p.startsWith('/parishram/')||!f.startsWith(dist)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}
    res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${server.address().port}/parishram/`;
  const browser=await playwright[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']}:{});
  async function open(viewport={width:1366,height:820},at=''){
    const context=await browser.newContext({viewport,acceptDownloads:true});
    const outside=[];
    await context.route('**/*',r=>{const u=r.request().url();if(u.startsWith(base)||/^(blob|data):/.test(u))return r.continue();outside.push(u);return r.abort();});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)errors.push(r.status()+' '+r.url());});
    const ready=()=>page.waitForFunction(()=>window.SukaphaStateAccess&&document.getElementById('ss-loader-overlay')?.style.display==='none',null,{timeout:60000});
    await page.goto(base+at);if(at.startsWith('app/'))await page.waitForSelector('h1');else await ready();
    return {page,errors,outside,context,reload:async()=>{await page.reload();await ready();}};
  }
  return {base,open,browser,stop:async()=>{await browser.close();server.close();}};
}
module.exports={start};
