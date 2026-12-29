/* Mapa de campo (Leaflet): liviano, sin 3D. */
import{imagen,dibujarRelieve,osmDe,bajarOSM,FUENTES,CRED_OSM}from'./mapas.js';
import{ajustes}from'./datos.js';
import{agrandar,medidas}from'./geo.js';
import{icoEl}from'./iconos.js';
import{h}from'./ui.js';
const L=window.L;
export const COL={traza:'#ff5a1f',guia:'#1f8fd6',mio:'#e0920a',importado:'#8a3fc7'};
export const TIPOS=[['nota','Nota'],['agua','Agua'],['mirador','Mirador'],['cruce','Cruce'],['peligro','Peligro'],['campamento','Campamento'],['refugio','Refugio'],['descanso','Descanso']];
const tactil=matchMedia('(pointer:coarse)').matches;
export function crearMapa(el,noche){
  const map=L.map(el,{zoomControl:false,attributionControl:false,minZoom:3,maxZoom:18,zoomSnap:.5,preferCanvas:true,inertia:true}).setView([-42,-71.55],11);
  L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);
  const cred=L.control.attribution({prefix:'',position:'bottomright'}).addTo(map);
  map.createPane('satelite').style.zIndex=200;map.createPane('relieve').style.zIndex=210;map.createPane('capas').style.zIndex=215;map.createPane('vectores').style.zIndex=300;map.createPane('trazas').style.zIndex=410;
  const rv=L.canvas({pane:'vectores',padding:.3}),rt=L.canvas({pane:'trazas',padding:.3,tolerance:tactil?14:7});
  const teselas=pinta=>L.GridLayer.extend({createTile(c,listo){const cv=document.createElement('canvas');cv.width=cv.height=256;const a=new AbortController();cv._a=a;pinta(cv,c,a.signal).then(()=>listo(null,cv),()=>listo(null,cv));return cv}});
  const soltar=l=>l.on('tileunload',e=>e.tile._a?.abort());
  const Sat=teselas(async(cv,{x,y,z},s)=>{let r=null;if(ajustes.hd&&navigator.onLine)r=await imagen('hd',z,x,y,s);if(!r&&!s.aborted)r=await imagen('s2',z,x,y,s);if(!r)return;const g=cv.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(r.im,r.sx,r.sy,r.l,r.l,0,0,256,256);r.im.close?.()});
  const Rel=teselas((cv,{x,y,z},s)=>s.aborted?Promise.resolve():dibujarRelieve(cv,z,x,y,{sombra:ajustes.sombra,curvas:ajustes.curvas,fondo:ajustes.base==='topo'&&(noche()?'noche':'dia')}));
  let sat=null,rel=null;const vec=L.layerGroup().addTo(map),img=L.layerGroup().addTo(map),otros=L.layerGroup().addTo(map),tr=L.layerGroup().addTo(map),guia=L.layerGroup().addTo(map),vivo=L.layerGroup().addTo(map),marcas=L.layerGroup().addTo(map),yo=L.layerGroup().addTo(map);
  function base(){el.dataset.base=ajustes.base;
    if(sat)map.removeLayer(sat);if(rel)map.removeLayer(rel);sat=rel=null;const topo=ajustes.base==='topo',op={updateWhenIdle:true,keepBuffer:1,maxZoom:18};
    if(!topo)sat=soltar(new Sat({...op,pane:'satelite',attribution:ajustes.hd&&navigator.onLine?FUENTES.hd.cred:FUENTES.s2.cred})).addTo(map);
    if(topo||ajustes.sombra||ajustes.curvas)rel=soltar(new Rel({...op,pane:'relieve',attribution:FUENTES.dem.cred})).addTo(map)}
  /* Senderos y agua de OpenStreetMap */
  const EST={sendero:{color:'#fff3d6',weight:2,dashArray:'6 5'},huella:{color:'#f3dcae',weight:1.8,dashArray:'10 4'},camino:{color:'#ffffff',weight:1.6,opacity:.55},rio:{color:'#7fc4e6',weight:2.6,opacity:.85},arroyo:{color:'#7fc4e6',weight:1.2,opacity:.8}};
  const TOPO={sendero:{color:'#8a2f16'},huella:{color:'#7a5a30'},camino:{color:'#6d6a60'},rio:{color:'#2b7a9b'},arroyo:{color:'#2b7a9b'}};
  let osmPuntos=[],osm=[];
  function pintarOSM(){vec.clearLayers();osmPuntos=[];cred.removeAttribution(CRED_OSM);if(!ajustes.senderos||!osm.length)return;cred.addAttribution(CRED_OSM);
    for(const e of osm){const p=[];for(let i=0;i<e.g.length;i+=2)p.push([e.g[i],e.g[i+1]]);
      if(EST[e.k]){const s={...EST[e.k],...(ajustes.base==='topo'&&!noche()?TOPO[e.k]:{}),renderer:rv,interactive:false};L.polyline(p,s).addTo(vec)}
      else if(p.length>1)L.polygon(p,{renderer:rv,interactive:false,stroke:false,fillColor:e.k==='glaciar'?'#eaf6fb':'#4fa3cc',fillOpacity:.6}).addTo(vec);
      else{const i={cumbre:'mirador',fuente:'agua',refugio:'refugio',camping:'campamento',mirador:'mirador'}[e.k];if(!i&&!e.n)continue;
        const d=document.createElement('div');d.className='osm '+e.k;if(i)d.append(icoEl(i,15));if(e.n||e.e)d.append(h('span',{},[e.n,e.e&&e.e+' m'].filter(Boolean).join(' ')));osmPuntos.push(L.marker(p[0],{interactive:false,keyboard:false,icon:L.divIcon({className:'',html:d,iconSize:[0,0]})}).addTo(vec))}}
    verNombres()}
  const verNombres=()=>map.getPane('markerPane').classList.toggle('lejos',map.getZoom()<12);map.on('zoomend',verNombres);
  /* Con internet, baja los senderos de lo que se está mirando */
  let vista=null,pidiendo=null;
  async function mirar(caja){if(!ajustes.senderos||!navigator.onLine||map.getZoom()<12||Math.max(...medidas(caja))>2.6e4)return;if(vista&&vista.s<=caja.s&&vista.n>=caja.n&&vista.o<=caja.o&&vista.e>=caja.e)return;
    pidiendo?.abort();const a=pidiendo=new AbortController(),g=agrandar(caja,Math.max(...medidas(caja))*.35);try{const o=await bajarOSM(g,a.signal);if(a.signal.aborted)return;vista=g;cajaOSM='';osm=o;pintarOSM()}catch{}}
  let cajaOSM='';
  async function senderos(caja,enLinea){const k=JSON.stringify(caja)+!!enLinea;if(k===cajaOSM)return;cajaOSM=k;osm=await osmDe(caja).catch(()=>[]);
    if(!osm.length&&enLinea&&navigator.onLine&&Math.max(...medidas(caja))<3e4)osm=await bajarOSM(caja).catch(()=>[]);if(cajaOSM===k)pintarOSM();return osm}
  /* Trazos */
  const partir=p=>{const f=[[]],h=[];p.forEach((q,i)=>{if(q[4]&&i){if(q[4]===1)h.push([p[i-1].slice(0,2),q.slice(0,2)]);f.push([])}f[f.length-1].push([q[0],q[1]])});return[f,h]};
  function linea(g,p,color,ancho=4,mas={}){const[f,h]=partir(p),o={renderer:rt,interactive:false,lineCap:'round',lineJoin:'round',...mas};L.polyline(f,{...o,color:'#fff',weight:ancho+3,opacity:.85}).addTo(g);if(h.length)L.polyline(h,{...o,color,weight:ancho-1,dashArray:'2 9'}).addTo(g);return L.polyline(f,{...o,color,weight:ancho}).addTo(g)}
  /* Los demás recorridos guardados: se tocan para ver la ficha */
  function otro(p,color,alTocar){const[f]=partir(p);L.polyline(f,{renderer:rt,interactive:false,color:'#fff',weight:6,opacity:.8}).addTo(otros);const l=L.polyline(f,{renderer:rt,color,weight:3.5,opacity:.95,lineCap:'round'}).addTo(otros);l.on('click',e=>{L.DomEvent.stop(e);alTocar()})}
  let lv=null,nv=0;
  function pintarVivo(p){if(!p.length){vivo.clearLayers();lv=null;nv=0;return}if(!lv||p.length<nv||p.slice(nv).some(q=>q[4])){vivo.clearLayers();lv=linea(vivo,p,COL.traza,5);nv=p.length;return}
    for(;nv<p.length;nv++){const u=lv.getLatLngs();vivo.eachLayer(l=>{if(!l.options.dashArray){const a=l.getLatLngs();l.addLatLng([p[nv][0],p[nv][1]],a[a.length-1])}})}}
  let punto=null,circ=null;
  function pintarYo(q,rumbo){if(!q){yo.clearLayers();punto=null;return}const ll=[q.lat,q.lon];
    if(!punto){const d=document.createElement('div');d.className='yo';d.innerHTML='<i></i><b></b>';circ=L.circle(ll,{radius:q.acc,color:'#fff',weight:1,opacity:.6,fillColor:COL.traza,fillOpacity:.12,interactive:false,renderer:rt}).addTo(yo);punto=L.marker(ll,{interactive:false,keyboard:false,zIndexOffset:900,icon:L.divIcon({className:'',html:d,iconSize:[0,0]})}).addTo(yo);punto.d=d}
    punto.setLatLng(ll);circ.setLatLng(ll).setRadius(q.acc);const r=rumbo??q.rumbo;punto.d.classList.toggle('con',r!=null);if(r!=null)punto.d.style.setProperty('--r',r+'deg')}
  function pin(g,ll,cont,cl,alClic,nombre){const b=document.createElement('button');b.type='button';b.className='pin2 '+cl;b.append(cont);b.setAttribute('aria-label',nombre);b.onclick=e=>{L.DomEvent.stop(e);alClic()};L.marker(ll,{keyboard:false,icon:L.divIcon({className:'',html:b,iconSize:[0,0]})}).addTo(g);return b}
  function capas(cs=[]){img.clearLayers();for(const c of cs){const u=c.url||(c.url=URL.createObjectURL(c.blob));L.imageOverlay(u,[[c.caja.s,c.caja.o],[c.caja.n,c.caja.e]],{pane:'capas',opacity:.85}).addTo(img)}}
  return{map,base,senderos,mirar,otros,otro,osm:()=>osm,pintarOSM,linea,tr,guia,marcas,pintarVivo,pintarYo,pin,capas,ver:(c,m=300)=>{const b=agrandar(c,m);map.fitBounds([[b.s,b.o],[b.n,b.e]],{paddingTopLeft:[20,60],paddingBottomRight:[20,90],maxZoom:16,animate:false})},
    caja:()=>{const b=map.getBounds();return{s:b.getSouth(),n:b.getNorth(),o:b.getWest(),e:b.getEast()}}}}
