const { chromium }=require('playwright');const assert=require('node:assert/strict');const fs=require('node:fs');
(async()=>{const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});try{
const context=await browser.newContext();await context.route('**/*',r=>new URL(r.request().url()).origin==='http://localhost:8080'?r.continue():r.abort());
const page=await context.newPage();await page.goto('http://localhost:8080/');await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await page.evaluate(()=>navigator.serviceWorker.ready);
await page.evaluate(()=>new Promise((resolve,reject)=>{let timer=setTimeout(()=>reject(Error('Timeout caché')),180000);navigator.serviceWorker.addEventListener('message',e=>{if('voiceReady'in e.data){clearTimeout(timer);e.data.voiceReady?resolve():reject(Error(e.data.error))}},{once:true});navigator.serviceWorker.controller.postMessage('prepare-voice')}));
await context.setOffline(true);await page.reload();await page.waitForFunction(()=>!!window.JuanPiper);
const result=await page.evaluate(async()=>{let a=await JuanPiper.synth('Hola, vamos a jugar.',1,.85),b=await JuanPiper.synth('Hola, vamos a jugar.',0,.85);return [a,b].map(x=>({samples:x.pcm.length,rate:x.rate,energy:x.pcm.reduce((s,v)=>s+v*v,0),first:Array.from(x.pcm.slice(0,2000))}))});
for(let x of result){assert(x.samples>1000);assert(x.rate===22050);assert(x.energy>0);assert(Number.isFinite(x.energy))}assert.notDeepEqual(result[0].first,result[1].first);fs.writeFileSync('piper-results.json',JSON.stringify(result.map(({first,...x})=>x),null,2));console.log('PASS: dos voces sintetizadas sin red');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
