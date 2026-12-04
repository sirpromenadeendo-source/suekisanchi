// 同じアプリのキャッシュだけを管理し、通信失敗・HTTPエラー時は保存済みの版を使う。
const CACHE = 'sue-sanchi-v10';
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('sue-sanchi-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
 const req=e.request,url=new URL(req.url),scope=new URL(self.registration.scope);
 if(req.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 e.respondWith((async()=>{
  const cache=await caches.open(CACHE),ctl=new AbortController();
  const timer=setTimeout(()=>ctl.abort(),5000);
  try{
   const res=await fetch(req,{signal:ctl.signal,cache:'no-cache'});
   if(!res.ok)throw new Error('HTTP '+res.status);
   // 容量不足でもオンラインの応答は表示する。
   try{await cache.put(req,res.clone());}catch(e){}
   return res;
  }catch(err){
   const hit=await cache.match(req,{ignoreSearch:true})||(req.mode==='navigate'?await cache.match('./index.html'):null);
   if(hit)return hit;throw err;
  }finally{clearTimeout(timer);}
 })());
});
