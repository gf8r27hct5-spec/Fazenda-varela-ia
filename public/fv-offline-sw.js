/* Only the explicitly listed, public offline shell is cached. Never cache authenticated HTML, RSC, API, or mutations. */
const CACHE='fv-offline-shell-v34';
const SHELL=['/offline-fazenda.html','/offline-fazenda.js','/offline-fazenda.css','/icon.svg','/offline-jsqr.js','/offline-jsqr.LICENSE.txt','/offline-fiscal-xml.js','/offline-calculator-core.js','/offline-calculator-ui.js'];
// A protected preview requires its same-origin access cookie even for static files.
const expectedType=path=>path.endsWith('.js')?/^(application|text)\/javascript\b/i:path.endsWith('.html')?/^text\/html\b/i:path.endsWith('.css')?/^text\/css\b/i:path.endsWith('.svg')?/^image\/svg\+xml\b/i:/^text\/plain\b/i;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const entries=await Promise.all(SHELL.map(async path=>{
  const url=new URL(path,self.location.origin).href;
  const response=await fetch(url,{cache:'reload',credentials:'same-origin',redirect:'error'});
  if(!response.ok||response.url!==url||!expectedType(path).test(response.headers.get('Content-Type')||''))throw new Error('Arquivo offline indisponível: '+path);
  if(path.endsWith('.html')&&!(await response.clone().text()).includes('<title>Fazenda Varela IA · Offline</title>'))throw new Error('Página offline inválida');
  return [path,response];
 }));
 const cache=await caches.open(CACHE);
 try{await Promise.all(entries.map(([path,response])=>cache.put(path,response)));}catch(error){await caches.delete(CACHE);throw error;}
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('fv-offline-shell-')&&name!==CACHE)await caches.delete(name);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;
 if(SHELL.includes(u.pathname)&&!u.search){
 event.respondWith((async()=>{const cached=await caches.match(u.pathname,{cacheName:CACHE});return cached||fetch(r);})());return;
 }
 if(r.mode==='navigate'&&(u.pathname==='/painel'||u.pathname.startsWith('/painel/')||u.pathname.startsWith('/lotes/'))){
 event.respondWith((async()=>{
  try{
    // navigator.onLine is a hint; a real fetch also detects a disconnected server when the device reports connectivity.
    if(self.navigator.onLine!==false){
      const response=await fetch(r,{cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(![502,503,504].includes(response.status))return response;
    }
  }catch{/* network unavailable */}
  const cached=await caches.match('/offline-fazenda.html',{cacheName:CACHE});
  return cached||new Response('Modo offline indisponível. Conecte-se para prepará-lo.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
 })());
 }
});
