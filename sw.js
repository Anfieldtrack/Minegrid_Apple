const PREFIX='minegrid-ios-web-';
const CACHE=PREFIX+'v1';
const FILES=["./", "./index.html", "./style.css", "./desktop.css", "./mobile.css", "./app.mjs", "./fit.mjs", "./scores.mjs", "./online.mjs", "./game.mjs", "./solver.mjs", "./worker.mjs", "./logo.svg", "./icon-192.png", "./icon-512.png", "./manifest.webmanifest"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;e.respondWith(caches.open(CACHE).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)));});
