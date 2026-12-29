/* Guarda la app para que abra sin señal. Al cambiar cualquier archivo de app/, subir VERSION. */
const VERSION='comarcal-6';
const ARCHIVOS=['./','index.html','estilo.css','manifest.webmanifest','ejemplo.json','iconos/icono.svg','iconos/icono-192.png','iconos/icono-512.png','iconos/icono-mascara-512.png',
  ...['datos','escena','formatos','geo','gps','iconos','main','mapa2d','mapas','meta','nativo','paisaje','ui','video'].map(n=>`js/${n}.js`),
  ...['three.min.js','OrbitControls.js','LineSegmentsGeometry.js','LineGeometry.js','LineMaterial.js','LineSegments2.js','Line2.js','leaflet.js','leaflet.css','fflate.js','mp4-muxer.js','overpass-latin-400-normal.woff2','overpass-latin-600-normal.woff2','overpass-latin-800-normal.woff2'].map(n=>'lib/'+n)];
self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(ARCHIVOS.map(u=>new Request(u,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('comarcal-')&&k!==VERSION)await caches.delete(k);await clients.claim()})()));
self.addEventListener('message',e=>{if(e.data==='ya')self.skipWaiting()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
  e.respondWith((async()=>{const c=await caches.open(VERSION);return await c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})||fetch(e.request)})())});
