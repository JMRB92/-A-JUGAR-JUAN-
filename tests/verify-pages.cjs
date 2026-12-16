const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const crypto=require('node:crypto');
const root=process.cwd();
const inventory=JSON.parse(fs.readFileSync(path.join(root,'voice/assets/inventory.json'),'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const result={files:[],voices:[],cache:'a-jugar-juan-voice-v2',mode:'local-first/offline'};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.wasm':'application/wasm','.onnx':'application/octet-stream','.data':'application/octet-stream'};
const server=http.createServer((req,res)=>{
 let pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
 if(pathname==='/')pathname='/index.html';
 const file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}
 fs.readFile(file,(err,bytes)=>{if(err){res.writeHead(404).end('Not found');return}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes)});
});
(async()=>{
 let browser;
 try{
  assert.equal(inventory.files.length,13,'Inventario Piper debe contener 13 recursos');
  for(const name of inventory.files){
   assert.match(name,/^[a-zA-Z0-9._-]+$/,'Nombre de recurso inseguro');
   const file=path.join(root,'voice/assets',name);
   assert(fs.existsSync(file),'Falta recurso Piper: '+name);
   const b=fs.readFileSync(file);
   assert.equal(sha(b),inventory.sha256[name],'SHA-256 incorrecto: '+name);
   result.files.push({name,bytes:b.length,sha256:sha(b)});
   console.log('PASS SHA-256 local',name,b.length);
  }
  await new Promise(resolve=>server.listen(4174,'127.0.0.1',resolve));
  browser=await chromium.launch();
  const context=await browser.newContext({viewport:{width:1280,height:800}});
  const page=await context.newPage();
  await page.goto('http://127.0.0.1:4174/');
  assert.equal(await page.getByText('MI MÚSICA',{exact:false}).count(),0);
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.evaluate(()=>new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Timeout preparando Piper')),240000);
   navigator.serviceWorker.addEventListener('message',e=>{
    if(!e.data||!('voiceReady' in e.data))return;
    clearTimeout(timer);
    e.data.voiceReady?resolve():reject(Error(e.data.error||'No se pudo preparar Piper'));
   },{once:true});
   navigator.serviceWorker.controller.postMessage('prepare-voice');
  }));
  const before=await page.evaluate(async()=>{
   const c=await caches.open('a-jugar-juan-voice-v2');
   return (await c.keys()).map(x=>x.url.split('/').pop());
  });
  for(const name of inventory.files)assert(before.includes(name),'No se guardó en caché: '+name);
  assert(before.includes('inventory.json'),'No se guardó inventory.json');
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(()=>!!window.JuanPiper);
  const offline=await page.evaluate(async()=>{
   const c=await caches.open('a-jugar-juan-voice-v2');
   const cached=(await c.keys()).map(x=>x.url.split('/').pop());
   const out=[];
   for(const speaker of [1,0]){
    const x=await JuanPiper.synth('Hola, vamos a jugar.',speaker,.85);
    out.push({speaker,samples:x.pcm.length,rate:x.rate,energy:x.pcm.reduce((s,v)=>s+v*v,0),first:Array.from(x.pcm.slice(0,2000))});
   }
   return {cached,out};
  });
  for(const name of inventory.files)assert(offline.cached.includes(name),'Recurso ausente en modo avión: '+name);
  for(const x of offline.out){
   assert(x.samples>1000,'Audio demasiado corto para voz '+x.speaker);
   assert.equal(x.rate,22050,'Frecuencia de muestreo inesperada');
   assert(Number.isFinite(x.energy)&&x.energy>0,'Audio silencioso o inválido');
   const {first,...summary}=x;result.voices.push(summary);
  }
  assert.notDeepEqual(offline.out[0].first,offline.out[1].first,'Las dos voces deben ser distintas');
  result.success=true;
  result.offlineSynthesis=true;
  console.log('PASS: 13 recursos Piper íntegros, caché completa y dos voces sintetizadas sin red');
 }catch(e){result.success=false;result.error=String(e);throw e}
 finally{
  fs.writeFileSync('pages-results.json',JSON.stringify(result,null,2));
  if(browser)await browser.close();
  if(server.listening)server.close();
 }
})().catch(e=>{console.error(e);process.exit(1)});
