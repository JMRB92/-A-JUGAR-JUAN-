const { chromium }=require('playwright');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=process.cwd();
const vm=require('node:vm');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const scriptStart=html.indexOf('<script>');
const scriptEnd=html.lastIndexOf('</script>');
if(scriptStart<0||scriptEnd<0)throw Error('No se encuentra el script principal de index.html');
try{new vm.Script(html.slice(scriptStart+8,scriptEnd),{filename:'index.html:inline-script'})}catch(e){console.error('ERROR sintaxis JavaScript:',e.stack||e);throw e}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.wasm':'application/wasm'};
const server=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p==='/')p='/index.html';let file=path.resolve(root,'.'+p);if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(e,b)=>{if(e){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(b)})});
(async()=>{let browser;try{await new Promise(r=>server.listen(4173,'127.0.0.1',r));browser=await chromium.launch();const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1});const page=await context.newPage();const stage=s=>console.log('[layout-offline] '+s);page.on('pageerror',e=>console.error('[pageerror]',e.stack||e));page.on('console',m=>{if(m.type()==='error')console.error('[browser]',m.text())});stage('abrir aplicación');await page.goto('http://127.0.0.1:4173/');stage('esperar activación del service worker');await page.waitForFunction(()=>navigator.serviceWorker.getRegistration().then(r=>!!r?.active),null,{timeout:20000}).catch(async e=>{const state=await page.evaluate(async()=>({controller:!!navigator.serviceWorker.controller,registrations:await navigator.serviceWorker.getRegistrations().then(rs=>rs.map(r=>({active:!!r.active,installing:!!r.installing,waiting:!!r.waiting,scope:r.scope}))),swResources:performance.getEntriesByType('resource').filter(x=>x.name.includes('sw.js')).map(x=>x.name)}));throw Error('Service worker no se activa: '+JSON.stringify(state)+'; '+e.message)});stage('recargar con service worker');await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:20000});const dimensions=async()=>page.evaluate(()=>({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,innerWidth,innerHeight,overflowX:getComputedStyle(document.documentElement).overflowX,overflowY:getComputedStyle(document.documentElement).overflowY}));stage('comprobar menú');let d=await dimensions();if(d.width>d.innerWidth+1||d.height>d.innerHeight+1)throw Error('El menú necesita desplazamiento: '+JSON.stringify(d));stage('seleccionar jugador y abrir Abre la caja');await page.getByRole('button',{name:/JUAN/}).click();await page.getByRole('button',{name:/Abre la caja/}).click();await page.locator('.box-grid button').nth(0).click();await page.locator('.box-grid button').nth(1).click();await page.locator('.box-grid button').nth(2).click();await page.locator('.box-grid button').nth(3).click();stage('comprobar modal de banca');await page.getByRole('dialog').waitFor({timeout:10000});if(await page.getByRole('dialog').count()!==1)throw Error('La oferta de la banca no aparece como modal');await page.getByRole('button',{name:/Seguir jugando/}).click();d=await dimensions();if(d.width>d.innerWidth+1||d.height>d.innerHeight+1)throw Error('El juego/modal necesita desplazamiento: '+JSON.stringify(d));// Al salir, la partida se elimina; al volver a entrar siempre comienza desde cero.
await page.getByRole('button',{name:/Inicio/}).click();
let saved=await page.evaluate(()=>localStorage.getItem('juan-save-boxes'));
if(saved!==null)throw Error('Salir del juego no eliminó la partida de cajas: '+saved);
stage('comprobar reinicio y Mayor o menor');await page.getByRole('button',{name:/Mayor o menor/}).click();
if(!(await page.locator('body').innerText()).includes('Ronda 1 de 10'))throw Error('Mayor o menor no comienza directamente en la primera ronda');
if((await page.locator('body').innerText()).includes('¿Continuamos la partida?'))throw Error('Se sigue ofreciendo continuar una partida anterior');
await page.getByRole('button',{name:/MÁS ALTO/}).click();
await page.waitForFunction(()=>document.body.innerText.includes('Ronda 2 de 10'),{timeout:5000});
await page.getByRole('button',{name:/Inicio/}).click();
saved=await page.evaluate(()=>localStorage.getItem('juan-save-higher'));
if(saved!==null)throw Error('Salir de mayor o menor no eliminó la partida');
stage('comprobar solitario');await page.getByRole('button',{name:/Solitario/}).click();
const emptyBases=await page.locator('.sol-foundations button').filter({hasText:/Base/}).count();
if(emptyBases!==4)throw Error('Las cuatro bases del solitario deben mostrarse vacías; encontradas: '+emptyBases);
await page.getByRole('button',{name:/Inicio/}).click();
// Una pulsación mantenida debe activar el botón una sola vez, sin exigir un toque rápido.
const longPress=async(locator,duration=800)=>{const box=await locator.boundingBox();if(!box)throw Error('No se encuentra el botón para pulsación larga');await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.waitForTimeout(duration);await page.mouse.up()};
// Mantener el dedo más de 1,5 s no debe ejecutar dos veces una acción.
await page.evaluate(()=>{window.__longPressCount=0;const b=document.createElement('button');b.textContent='Prueba de pulsación larga';b.dataset.action=String(actions.push(()=>window.__longPressCount++)-1);document.querySelector('main').append(b)});
stage('comprobar pulsación larga prolongada');await longPress(page.getByRole('button',{name:'Prueba de pulsación larga'}),1900);
const longPressCount=await page.evaluate(()=>window.__longPressCount);
if(longPressCount!==1)throw Error('Una pulsación larga de 1,9 s ejecutó la acción '+longPressCount+' veces');
await page.getByRole('button',{name:'Prueba de pulsación larga'}).evaluate(b=>b.remove());
await longPress(page.getByRole('button',{name:/Mayor o menor/}));
if(!(await page.locator('body').innerText()).includes('Ronda 1 de 10'))throw Error('La pulsación larga no inicia el juego directamente');
await longPress(page.getByRole('button',{name:/Inicio/}));
if(!(await page.locator('body').innerText()).includes('¿A qué jugamos hoy?'))throw Error('La pulsación larga no activa Inicio desde el juego');
stage('comprobar modo avión y caché');await context.setOffline(true);await page.reload();await page.waitForSelector('h1',{timeout:10000});d=await dimensions();if(d.width>d.innerWidth+1||d.height>d.innerHeight+1)throw Error('La interfaz offline necesita desplazamiento: '+JSON.stringify(d));const offline=await page.evaluate(async()=>({controller:!!navigator.serviceWorker.controller,cache:(await caches.keys()).filter(x=>x.includes('v1.21-pantalla-offline'))}));if(!offline.controller||!offline.cache.length)throw Error('No se conserva la caché offline: '+JSON.stringify(offline));console.log(JSON.stringify({success:true,menu:d,bankModal:true,offline},null,2));await browser.close();server.close()}catch(e){if(browser)await browser.close();server.close();console.error(e);process.exit(1)}})();