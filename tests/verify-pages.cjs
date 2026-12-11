const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const base='https://jmrb92.github.io/-A-JUGAR-JUAN-/';
const inventory=JSON.parse(fs.readFileSync('voice/assets/inventory.json','utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const result={files:[],voices:[],cache:'v1.19-voz'};
const get=async path=>{const r=await fetch(base+path,{cache:'no-store',signal:AbortSignal.timeout(120000)});assert(r.ok,path+' HTTP '+r.status);return Buffer.from(await r.arrayBuffer())};
(async()=>{
try{
  // Wait for the expected revision, not just any successful HTTP response.
  let ready=false;
  for(let i=0;i<18;i++){
    try{const b=await get('sw.js?verify='+Date.now());if(sha(b)===sha(fs.readFileSync('sw.js'))){ready=true;break}}catch(e){console.log(e.message)}
    await new Promise(r=>setTimeout(r,10000))
  }
  assert(ready,'GitHub Pages no sirve el service worker esperado');
  const publicInventory=JSON.parse(await get('voice/assets/inventory.json'));
  assert.deepEqual(publicInventory,inventory);assert.equal(inventory.files.length,13);
  for(const name of inventory.files){
    const b=await get('voice/assets/'+name);assert.equal(sha(b),inventory.sha256[name],name);
    result.files.push({name,bytes:b.length,sha256:sha(b)});console.log('PASS HTTP SHA-256',name,b.length)
  }
  const browser=await chromium.launch();
  try{
    const context=await browser.newContext();
    const page=await context.newPage();
    await page.goto(base);
    assert.equal(await page.getByText('MI MÚSICA',{exact:false}).count(),0);
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.evaluate(()=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Timeout preparando voz')),240000);
      navigator.serviceWorker.addEventListener('message',e=>{if('voiceReady' in e.data){clearTimeout(timer);e.data.voiceReady?resolve():reject(Error(e.data.error))}},{once:true});
      navigator.serviceWorker.controller.postMessage('prepare-voice')
    }));
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(()=>!!window.JuanPiper);
    const cached=await page.evaluate(async()=>{
      const c=await caches.open('a-jugar-juan-voice-v2');
      return (await c.keys()).map(x=>x.url.split('/').pop())
    });
    for(const f of inventory.files)assert(cached.includes(f),'No guardado: '+f);
    assert(cached.includes('inventory.json'));
    const signals=await page.evaluate(async()=>{
      const out=[];
      for(const speaker of [1,0]){
        const x=await JuanPiper.synth('Hola, vamos a jugar.',speaker,.85);
        out.push({speaker,samples:x.pcm.length,rate:x.rate,energy:x.pcm.reduce((s,v)=>s+v*v,0),first:Array.from(x.pcm.slice(0,2000))})
      }return out
    });
    for(const x of signals){assert(x.samples>1000&&x.rate===22050&&Number.isFinite(x.energy)&&x.energy>0);const {first,...summary}=x;result.voices.push(summary)}
    assert.notDeepEqual(signals[0].first,signals[1].first);
    console.log('PASS: 13 recursos públicos íntegros y dos voces offline');
  }finally{await browser.close()}
  result.success=true;
}catch(e){result.success=false;result.error=String(e);throw e}
finally{fs.writeFileSync('pages-results.json',JSON.stringify(result,null,2))}
})().catch(e=>{console.error(e);process.exit(1)});
