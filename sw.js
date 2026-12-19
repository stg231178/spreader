const root = self.registration.scope;
const prefix = `spreader:${root}:assets:`;
const version = prefix + '1';
const inbox = `spreader:${root}:inbox`;
const assets = [
  'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png',
  'vendor/icons.js', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(assets.map(path => new Request(root + path, {cache:'reload'})))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for(const name of await caches.keys()){
      if(name.startsWith(prefix) && name !== version) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

async function receiveShare(request){
  try{
    const cache = await caches.open(inbox);
    for(const entry of await cache.keys()){
      const created = Number(new URL(entry.url).searchParams.get('created'));
      if(Date.now() - created > 3600000) await cache.delete(entry);
    }
    const target = new URL(root);
    target.searchParams.set('share',crypto.randomUUID());
    target.searchParams.set('created',Date.now());
    const data = await request.formData();
    await cache.put(target.href,new Response(data));
    return Response.redirect(target.href,303);
  }catch{
    return Response.redirect(root+'?share=error',303);
  }
}

async function openReader(){
  const cache = await caches.open(version);
  const page = root+'index.html';
  try{
    const response = await fetch(page,{cache:'no-cache',signal:AbortSignal.timeout(3000)});
    if(response.ok && !response.redirected){
      await cache.put(page,response.clone());
      return response;
    }
  }catch{}
  return (await cache.match(page)) || Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if(request.method === 'POST' && request.url === root+'share'){
    event.respondWith(receiveShare(request));
    return;
  }
  if(request.method !== 'GET' || !request.url.startsWith(root)) return;
  const path = new URL(request.url).pathname.slice(new URL(root).pathname.length) || 'index.html';
  if(!assets.includes(path)) return;
  if(path === 'index.html' && request.mode === 'navigate' && !new URL(request.url).searchParams.has('share')){
    event.respondWith(openReader());
    return;
  }
  event.respondWith(caches.open(version).then(async cache =>
    (await cache.match(root+path)) || fetch(request)
  ));
});