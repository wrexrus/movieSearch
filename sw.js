self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith('movieee-')&&k!==version) await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url)
  if(url.origin!==location.origin||url.pathname.startsWith('/api/')||e.request.method!=='GET') return
  e.respondWith((async()=>{
    const cache=await caches.open(version)
    if(e.request.mode==='navigate'){
      try{
        const response=await fetch(e.request,{cache:'no-store'})
        if(response.ok||response.status<500)return response
      }catch{}
      return await cache.match(url.pathname)||await cache.match('/')||Response.error()
    }
    const path=url.pathname==='/index.html'?'/':url.pathname
    return await cache.match(path)||fetch(e.request)
  })())
})

self.addEventListener('message',e=>{
  if(e.data==='version')e.source?.postMessage({movieee:appVersion})
})
