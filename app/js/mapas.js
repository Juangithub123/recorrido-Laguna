/* Imagen, relieve y senderos: primero lo guardado en el dispositivo, después internet.
   Esri (nítida) no permite descargarse: se usa solo en línea. Lo que se guarda es Sentinel-2, el relieve y OpenStreetMap. */
import{leer,claves,guardar,borrar,todos,varias,nuevoId}from'./datos.js';
import{R,mx,my,agrandar,contiene,cruzan}from'./geo.js';
export const FUENTES={
  hd:{url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',max:17,cred:'Imagen: Esri, Maxar, Earthstar Geographics'},
  s2:{url:'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg',max:14,cred:'Sentinel-2 cloudless (s2maps.eu) de EOX, con datos Copernicus Sentinel 2024'},
  dem:{url:'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',max:13,cred:'Relieve: Terrain Tiles (Mapzen, SRTM/USGS)'}};
export const CRED_OSM='Senderos y agua: © OpenStreetMap';
const url=(c,z,x,y)=>FUENTES[c].url.replace('{z}',z).replace('{x}',x).replace('{y}',y);

let guardadas=null;                    // claves de teselas guardadas, para no consultar la base en cada una
const indice=()=>guardadas||(guardadas=claves('teselas').then(k=>new Set(k)).catch(()=>new Set()));
export async function tesela(c,z,x,y,señal){
  const n=2**z;x=((x%n)+n)%n;if(y<0||y>=n)return null;const k=`${c}/${z}/${x}/${y}`;
  if((await indice()).has(k)){const b=await leer('teselas',k);if(b)return new Blob([b])}
  if(!navigator.onLine)return null;
  try{const r=await fetch(url(c,z,x,y),{signal:señal});return r.ok?await r.blob():null}catch{return null}}
/* Imagen de una tesela; si no está en ese detalle, recorta y agranda la de un nivel menor */
export async function imagen(c,z,x,y,señal){
  for(let k=Math.max(0,z-FUENTES[c].max);k<=z&&k<8;k++){const b=await tesela(c,z-k,x>>k,y>>k,señal);
    if(b)try{const im=await createImageBitmap(b),l=im.width/2**k;return{im,sx:(x&(1<<k)-1)*l,sy:(y&(1<<k)-1)*l,l}}catch{}
    if(señal?.aborted)return null}
  return null}

/* ── Relieve ── */
const alturas=new Map();
function tesAltura(z,x,y){const n=2**z;x=((x%n)+n)%n;const k=`${z}/${x}/${y}`;let p=alturas.get(k);
  if(p){alturas.delete(k);alturas.set(k,p);return p}
  p=(async()=>{const b=await tesela('dem',z,x,y);if(!b)return null;const im=await createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'}),c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);
    const d=g.getImageData(0,0,256,256).data,e=new Float32Array(65536);for(let i=0;i<65536;i++)e[i]=d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768;return e})().catch(()=>null);
  alturas.set(k,p);p.then(v=>{if(!v)alturas.delete(k)});if(alturas.size>48)alturas.delete(alturas.keys().next().value);return p}
/* Lector de alturas para un rectángulo de píxeles globales del nivel z */
async function lector(z,x0,y0,x1,y1){
  const T={},a=x0>>8,b=x1>>8,c=y0>>8,d=y1>>8,ps=[];for(let x=a;x<=b;x++)for(let y=c;y<=d;y++)ps.push(tesAltura(z,x,y).then(e=>T[x+','+y]=e));await Promise.all(ps);
  if(!Object.values(T).some(Boolean))return null;
  const en=(i,j)=>{const t=T[(i>>8)+','+(j>>8)];return t?t[(j&255)*256+(i&255)]:NaN};
  return(px,py)=>{px-=.5;py-=.5;const i=Math.floor(px),j=Math.floor(py),u=px-i,v=py-j,p=en(i,j),q=en(i+1,j),r=en(i,j+1),s=en(i+1,j+1);if(p!==p)return q===q?q:r===r?r:s;const Q=q===q?q:p,Z=r===r?r:p,S=s===s?s:Q;return(p*(1-u)+Q*u)*(1-v)+(Z*(1-u)+S*u)*v}}
export async function altitud(lat,lon){
  for(const z of[13,12,11]){const n=256*2**z,x=mx(lon)*n,y=my(lat)*n,f=await lector(z,Math.floor(x-1),Math.floor(y-1),Math.floor(x+1),Math.floor(y+1));if(f){const e=f(x,y);if(e===e&&e>-500)return e}}return null}

/* Dibuja sombreado, curvas de nivel y (si no hay satélite) el fondo topográfico en una tesela del mapa */
const PASO=z=>z>=16?[10,50]:z>=15?[20,100]:z>=14?[20,100]:z>=13?[50,250]:z>=12?[100,500]:z>=11?[200,1000]:null;
export const TONOS={dia:[[-50,[186,212,206]],[200,[206,222,190]],[700,[190,211,172]],[1200,[214,214,180]],[1700,[222,209,186]],[2300,[232,228,222]],[3200,[248,250,250]]],
  noche:[[-50,[20,40,46]],[200,[27,46,36]],[700,[31,51,40]],[1200,[44,54,42]],[1700,[58,58,48]],[2300,[74,78,76]],[3200,[104,112,112]]]};
export async function dibujarRelieve(cv,z,x,y,{sombra,curvas,fondo}){
  const zd=Math.min(z,FUENTES.dem.max),k=2**(z-zd),ox=x*256/k,oy=y*256/k,lado=256/k,n=z>zd?48:128,m=n+3,f=await lector(zd,Math.floor(ox-lado/n-2),Math.floor(oy-lado/n-2),Math.ceil(ox+lado+lado/n+2),Math.ceil(oy+lado+lado/n+2));
  if(!f)return false;const g=cv.getContext('2d'),E=new Float32Array(m*m);for(let j=0;j<m;j++)for(let i=0;i<m;i++)E[j*m+i]=f(ox+(i-1)*lado/n,oy+(j-1)*lado/n);
  if(sombra>0||fondo){
    const c=document.createElement('canvas');c.width=c.height=n;const q=c.getContext('2d'),d=q.createImageData(n,n),lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+.5)/2**z))),paso=40075016.7*Math.cos(lat)/2**zd/256*lado/n*2,T=fondo&&TONOS[fondo];
    const ex=z<12?2:1.3,S=sombra/100;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const p=(j+1)*m+i+1,dx=(E[p+1]-E[p-1])/paso*ex,dy=(E[p+m]-E[p-m])/paso*ex,l=(dx*.5+dy*.5+.7071)/Math.sqrt(1+dx*dx+dy*dy)-.7071,o=(j*n+i)*4;   // luz desde el noroeste
      const v=l!==l?0:Math.max(-1,Math.min(1,l*1.7));
      if(T){let a=0;const e=E[p]===E[p]?E[p]:0;while(a<T.length-2&&e>T[a+1][0])a++;const w=Math.min(1,Math.max(0,(e-T[a][0])/(T[a+1][0]-T[a][0]))),h=1+v*(.25+S*.75)*(v<0?.75:.35);for(let b=0;b<3;b++)d.data[o+b]=Math.min(255,(T[a][1][b]*(1-w)+T[a+1][1][b]*w)*h);d.data[o+3]=255}
      else{const w=v>0?255:0;d.data[o]=d.data[o+1]=d.data[o+2]=w;d.data[o+3]=Math.abs(v)*S*(v>0?120:235)}}
    q.putImageData(d,0,0);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(c,0,0,256,256)}
  const P=PASO(z);if(!P||!curvas)return true;
  const A=fondo?.45+curvas/182:curvas/100,h=256/n,claro=!fondo,noche=fondo==='noche',fina=claro?`rgba(255,238,205,${A*.55})`:noche?`rgba(214,170,120,${A*.45})`:`rgba(150,92,44,${A*.6})`,gruesa=claro?`rgba(255,238,205,${A*.95})`:noche?`rgba(224,180,130,${A*.85})`:`rgba(140,80,34,${A})`;
  const seg={0:[],1:[]};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const p=(j+1)*m+i+1,a=E[p],b=E[p+1],c=E[p+m+1],d=E[p+m],lo=Math.min(a,b,c,d),hi=Math.max(a,b,c,d);if(!(hi-lo<2000))continue;
    for(let e=Math.ceil(lo/P[0])*P[0];e<=hi;e+=P[0]){if(e<=0)continue;const X=[];const cruza=(u,v,x0,y0,x1,y1)=>{if((u<e)!==(v<e)){const t=(e-u)/(v-u);X.push([(i+x0+(x1-x0)*t)*h,(j+y0+(y1-y0)*t)*h])}};
      cruza(a,b,0,0,1,0);cruza(b,c,1,0,1,1);cruza(c,d,1,1,0,1);cruza(d,a,0,1,0,0);for(let s=0;s+1<X.length;s+=2)seg[e%P[1]?0:1].push([X[s],X[s+1],e])}}
  g.lineCap='round';for(const t of[0,1]){g.strokeStyle=t?gruesa:fina;g.lineWidth=t?1.3:.8;g.beginPath();for(const[a,b]of seg[t]){g.moveTo(...a);g.lineTo(...b)}g.stroke()}
  if(z>=12){const vis=new Set();g.font='600 11px Overpass,sans-serif';g.textAlign='center';g.textBaseline='middle';
    for(const[a,b,e]of seg[1]){if(vis.size>1)break;if(vis.has(e)||a[0]<44||a[0]>212||a[1]<44||a[1]>212)continue;vis.add(e);let t=Math.atan2(b[1]-a[1],b[0]-a[0]);if(t>1.57)t-=3.1416;if(t<-1.57)t+=3.1416;
      g.save();g.translate(...a);g.rotate(t);g.lineWidth=3;g.strokeStyle=claro?'rgba(20,30,24,.75)':noche?'rgba(20,34,28,.95)':'rgba(236,240,226,.95)';g.strokeText(e,0,0);g.fillStyle=claro?'#ffeecd':noche?'#e6bd8f':'#8a4f22';g.fillText(e,0,0);g.restore()}}
  return true}

/* ── Senderos, agua, cumbres y refugios (OpenStreetMap) ── */
const SERV=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter'];
export async function bajarOSM(b,señal){
  const c=`(${[b.s,b.o,b.n,b.e].map(v=>v.toFixed(5))})`,q=`[out:json][timeout:60][maxsize:67108864];(way["highway"~"^(path|footway|track|steps|bridleway|cycleway|unclassified|residential|tertiary|secondary|primary|trunk)$"]${c};way["waterway"~"^(river|stream)$"]${c};way["natural"~"^(water|glacier)$"]${c};relation["natural"="water"]${c};node["natural"~"^(peak|saddle|spring|volcano)$"]${c};node["tourism"~"^(alpine_hut|wilderness_hut|camp_site|viewpoint)$"]${c};node["amenity"~"^(shelter|drinking_water)$"]${c};node["place"~"^(town|village|hamlet|locality)$"]${c};);out tags geom;`;
  let er;for(const s of SERV)try{const r=await fetch(s,{method:'POST',body:new URLSearchParams({data:q}),signal:señal});if(!r.ok)throw Error('OSM '+r.status);return compactar((await r.json()).elements,b)}catch(e){er=e;if(señal?.aborted)throw e}
  throw er}
function anillos(v){                    // une los pedazos de orilla de un lago grande
  const o=[],eq=(a,b)=>a&&b&&a.lat===b.lat&&a.lon===b.lon;v=v.filter(w=>w.length>1).map(w=>w.slice());
  while(v.length){let r=v.pop(),sigue=true;while(sigue&&!eq(r[0],r[r.length-1])){sigue=false;for(let i=0;i<v.length;i++){const w=v[i],f=r[r.length-1];if(eq(w[0],f)||eq(w[w.length-1],f)){r=r.concat((eq(w[0],f)?w:w.slice().reverse()).slice(1));v.splice(i,1);sigue=true;break}}}
    if(eq(r[0],r[r.length-1]))o.push(r)}return o}
function compactar(el,b){
  const g=agrandar(b,400),o=[],r=v=>Math.round(v*1e5)/1e5,linea=(k,n,ge,pol)=>{let s=[];const cierra=()=>{if(s.length>2)o.push({k,n,g:s,...(pol&&{pol:1})});s=[]};for(const q of ge||[]){if(!q)continue;if(pol||contiene(g,q.lat,q.lon))s.push(r(q.lat),r(q.lon));else cierra()}cierra()};
  for(const e of el){const t=e.tags||{},n=t.name||'';
    if(e.type==='node'){const k=t.natural==='spring'||t.amenity==='drinking_water'?'fuente':t.natural==='saddle'?'paso':t.natural?'cumbre':t.tourism==='viewpoint'?'mirador':t.tourism==='camp_site'?'camping':t.tourism||t.amenity==='shelter'?'refugio':'lugar';o.push({k,n,g:[r(e.lat),r(e.lon)],...(t.ele&&{e:parseInt(t.ele)})})}
    else if(e.type==='relation')for(const g of anillos((e.members||[]).filter(m=>m.role!=='inner'&&m.geometry).map(m=>m.geometry.filter(Boolean))))linea('agua',n,g,1);
    else if(t.highway)linea(/^(path|footway|steps|bridleway)$/.test(t.highway)?'sendero':t.highway==='track'?'huella':'camino',n,e.geometry);
    else if(t.waterway)linea(t.waterway==='river'?'rio':'arroyo',n,e.geometry);
    else linea(t.natural==='glacier'?'glaciar':'agua',n,e.geometry,1)}
  return o}

/* ── Zonas para usar sin señal ── */
const rango=(b,z)=>{const n=2**z;return[Math.floor(mx(b.o)*n),Math.floor(mx(b.e)*n),Math.floor(my(b.n)*n),Math.floor(my(b.s)*n)]};
export function lista(b){const o=[];for(const[c,a,h]of[['s2',7,14],['dem',8,13]])for(let z=a;z<=h;z++){const m=c==='dem'?1:0,[x0,x1,y0,y1]=rango(b,z);for(let x=x0-m;x<=x1+m;x++)for(let y=y0-m;y<=y1+m;y++)if(y>=0&&y<2**z)o.push([c,z,x,y])}return o}
export const TOPE=6000;
export const pesar=b=>{const l=lista(b);return{n:l.length,bytes:l.reduce((a,t)=>a+(t[0]==='dem'?48e3:t[1]>=14?11e3:13e3),0)}};
export async function bajarZona(z,avance,señal){
  const l=lista(z.caja),ya=await indice(),T=l.length+1;let hechas=0,fallas=0,bytes=0;const cola=l.slice().reverse();
  const obrero=async()=>{for(let t;(t=cola.pop())&&!señal?.aborted;){const k=t.join('/');
    if(!ya.has(k)){let ok=false;for(let i=0;i<3&&!ok&&!señal?.aborted;i++){try{const r=await fetch(url(...t),{signal:señal});if(r.status===404){ok=true;break}if(!r.ok)throw 0;const b=await r.arrayBuffer();
        try{await guardar('teselas',b,k)}catch(e){cola.length=0;throw Object.assign(Error('No hay más lugar en el dispositivo. Borrá otra zona o algunos videos.'),{lleno:1})}
        ya.add(k);bytes+=b.byteLength;ok=true}catch(e){if(e?.lleno)throw e;await new Promise(o=>setTimeout(o,400*(i+1)))}}if(!ok)fallas++}
    avance?.(++hechas/T)}};
  await Promise.all(Array.from({length:6},obrero));if(señal?.aborted)throw new DOMException('cancelada','AbortError');
  let osm=null;try{osm=await bajarOSM(z.caja,señal)}catch(e){if(señal?.aborted)throw e}avance?.(1);
  const zona={id:z.id||nuevoId(),nombre:z.nombre,caja:z.caja,fecha:Date.now(),bytes:(z.bytes||0)+bytes,n:l.length,fallas,osm:osm||z.osm||null,sinOSM:!osm&&!z.osm};
  await guardar('zonas',zona);dispatchEvent(new Event('zonas'));return zona}
export async function borrarZona(id){
  const zs=await todos('zonas'),z=zs.find(q=>q.id===id);if(!z)return;const otras=new Set(zs.filter(q=>q.id!==id&&cruzan(q.caja,agrandar(z.caja,8e4))).flatMap(q=>lista(q.caja).map(t=>t.join('/'))));
  const ya=await indice(),k=lista(z.caja).map(t=>t.join('/')).filter(t=>ya.has(t)&&!otras.has(t));for(let i=0;i<k.length;i+=500)await varias('teselas',k.slice(i,i+500).map(q=>[q]));k.forEach(q=>ya.delete(q));
  await borrar('zonas',id);dispatchEvent(new Event('zonas'))}
/* Lo que haya de OpenStreetMap guardado para esa caja */
export async function osmDe(b){const v=new Map();for(const z of await todos('zonas'))if(z.osm&&cruzan(z.caja,b))for(const e of z.osm)v.set(e.k+e.g.slice(0,4)+e.g.length,e);return[...v.values()]}
export async function cubierta(b){return(await todos('zonas')).some(z=>z.caja.s<=b.s+.002&&z.caja.n>=b.n-.002&&z.caja.o<=b.o+.002&&z.caja.e>=b.e-.002)}
