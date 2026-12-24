const PREFIX='a-jugar-juan-',CACHE=PREFIX+'v1.22-scope-safe';const VOICE=PREFIX+'voice-v2';const FILES=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png','./apple-touch-icon.png','./favicon-32x32.png','./voice/client.js','./voice/worker.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(self.registration.scope))return;
 if(u.href.startsWith(new URL('voice/assets/',self.registration.scope).href)){
  e.respondWith(caches.open(VOICE).then(async c=>await c.match(e.request)||new Response('Recurso de voz no preparado para modo avión',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})));return;
 }
 e.respondWith(caches.open(CACHE).then(async c=>{
  let hit=await c.match(e.request);if(hit)return hit;
  let path=e.request.mode==='navigate'?'./index.html':e.request.url;
  return await c.match(path)||new Response('Recurso no disponible sin conexión',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
 }));
});
self.addEventListener('message',e=>{
 if(e.data!=='prepare-voice')return;
 e.waitUntil((async()=>{
  try{
   let root=new URL('voice/assets/',self.registration.scope),c=await caches.open(VOICE);
   let r=await fetch(new URL('inventory.json',root));if(!r.ok)throw Error('Paquete no publicado');
   let list=await r.clone().json();if(!Array.isArray(list.files)||list.files.length!==13||!list.sha256)throw Error('Inventario inválido');
   for(const f of list.files){
    if(!/^[a-zA-Z0-9._-]+$/.test(f)||!/^[a-f0-9]{64}$/.test(list.sha256[f]||''))throw Error('Archivo inválido');
    let u=new URL(f,root),x=await c.match(u);if(!x)x=await fetch(u,{cache:'reload'});if(!x.ok)throw Error(f);
    const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
    if(await hash(x.clone())!==list.sha256[f]){await c.delete(u);x=await fetch(u,{cache:'reload'});if(!x.ok||await hash(x.clone())!==list.sha256[f])throw Error('Integridad: '+f)}
    await c.put(u,x);
   }
   await c.put(new URL('inventory.json',root),r);e.source?.postMessage({voiceReady:true});
  }catch(err){e.source?.postMessage({voiceReady:false,error:String(err)})}
 })());
});
