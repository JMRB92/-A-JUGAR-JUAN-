/* Offline speech adapter. User gesture unlocks audio. */
(function(){
 let worker,ctx,source,serial=0,requests=new Map(),sequence=0;
 const root=new URL('./voice/',document.baseURI);
 function unlock(){try{ctx ||= new (window.AudioContext||window.webkitAudioContext)();ctx.resume().catch(()=>{})}catch{}}
 document.addEventListener('pointerdown',unlock,{capture:true});
 document.addEventListener('keydown',unlock,{capture:true});
 function synth(text,speaker,rate=.85){return new Promise((resolve,reject)=>{
  try{if(!worker){worker=new Worker(new URL('worker.js',root));worker.onmessage=e=>{const p=requests.get(e.data.id);if(!p)return;requests.delete(e.data.id);clearTimeout(p.timer);e.data.error?p.reject(Error(e.data.error)):p.resolve(e.data)};worker.onerror=e=>{for(const p of requests.values()){clearTimeout(p.timer);p.reject(Error(e.message||'Motor no disponible'))}requests.clear();worker.terminate();worker=null}}
  let id=++serial;let timer=setTimeout(()=>{requests.delete(id);reject(Error('Tiempo de síntesis agotado'))},120000);requests.set(id,{resolve,reject,timer});worker.postMessage({id,text,speaker,rate});
  }catch(e){reject(e)}
 })}
 function stop(){sequence++;if(source){try{source.stop()}catch{}source=null}}
 async function speak(text,speaker,rate,volume){stop();let seq=sequence;unlock();let r=await synth(text,speaker,rate);if(seq!==sequence)return false;if(!ctx)throw Error('Audio no disponible');await ctx.resume();if(seq!==sequence)return false;let b=ctx.createBuffer(1,r.pcm.length,r.rate);b.copyToChannel(r.pcm,0);let g=ctx.createGain();g.gain.value=volume;source=ctx.createBufferSource();source.buffer=b;source.connect(g);g.connect(ctx.destination);source.start();return true}
 window.JuanPiper={synth,speak,stop,unlock};
})();
