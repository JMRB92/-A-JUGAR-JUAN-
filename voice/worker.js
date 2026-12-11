/* Local Piper v1 inference. No remote runtime requests. */
importScripts('./assets/ort.wasm.min.js','./assets/piper_phonemize.js');
ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths=new URL('./assets/',self.location.href).href;
let session,config,queue=Promise.resolve();
async function synth(text,speaker,rate){
 if(!config){const r=await fetch('./assets/voice.onnx.json');if(!r.ok)throw Error('Modelo no instalado');config=await r.json()}
 if(!session)session=await ort.InferenceSession.create(new URL('./assets/voice.onnx',self.location.href).href,{executionProviders:['wasm']});
 let sentences=[];
 const phon=await createPiperPhonemize({locateFile:f=>new URL('./assets/'+f,self.location.href).href,print:s=>{try{const p=JSON.parse(s);if(p.phoneme_ids?.length)sentences.push(p.phoneme_ids)}catch{}},printErr:s=>console.warn(s)});
 phon.callMain(['-l','es','--input',JSON.stringify([{text}]),'--espeak_data','/espeak-ng-data']);
 if(!sentences.length)throw Error('Sin fonemas');
 let parts=[];
 for(const ids of sentences){
  const input={input:new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length]),input_lengths:new ort.Tensor('int64',BigInt64Array.of(BigInt(ids.length)),[1]),scales:new ort.Tensor('float32',Float32Array.of(.667,1/Math.max(.5,Math.min(1.5,rate)),.8),[3]),sid:new ort.Tensor('int64',BigInt64Array.of(BigInt(speaker)),[1])};
  const out=await session.run(input);parts.push(out[session.outputNames[0]].data);
 }
 let pcm=new Float32Array(parts.reduce((n,p)=>n+p.length,0));let pos=0;for(const p of parts){pcm.set(p,pos);pos+=p.length}
 if(!pcm.length||!pcm.every(Number.isFinite)||!pcm.some(x=>Math.abs(x)>.0001))throw Error('Audio inválido');
 return {pcm,rate:config.audio.sample_rate};
}
self.onmessage=e=>{let {id,text,speaker,rate}=e.data;queue=queue.catch(()=>{}).then(async()=>{try{let r=await synth(text,speaker,rate);self.postMessage({id,...r},[r.pcm.buffer])}catch(err){self.postMessage({id,error:String(err)})}})};
