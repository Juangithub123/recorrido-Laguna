/* Entrada y salida en formatos estándar: GPX, KML, KMZ, TCX, GeoJSON y el proyecto completo (.zip con fotos). */
import{unzip,zip,strToU8,strFromU8}from'../lib/fflate.js';
import{husoLocal,ponerHoras}from'./geo.js';
import{nuevoId}from'./datos.js';
import{N,compartir,descargar}from'./nativo.js';
const num=s=>{const n=parseFloat(s);return isFinite(n)?n:null},seg=s=>{const t=Date.parse((s||'').trim());return isFinite(t)?t/1000:null};
const hijos=(e,n)=>[...e.getElementsByTagNameNS('*',n)],txt=(e,n)=>{for(const c of e.children)if(c.localName===n)return c.textContent.trim();return''};
const limpio=s=>{const d=new DOMParser().parseFromString(s,'text/html');return(d.body.textContent||'').replace(/\s+/g,' ').trim().slice(0,500)};
const descomprimir=b=>new Promise((ok,mal)=>unzip(b,(e,r)=>e?mal(e):ok(r)));
const comprimir=o=>new Promise((ok,mal)=>zip(o,(e,r)=>e?mal(e):ok(r)));
const xml=t=>{const d=new DOMParser().parseFromString(t.replace(/^\uFEFF/,''),'text/xml');if(d.getElementsByTagName('parsererror').length)throw Error('El archivo está dañado o incompleto.');return d};

function gpx(d){
  const P=e=>[num(e.getAttribute('lat')),num(e.getAttribute('lon')),num(txt(e,'ele')),seg(txt(e,'time'))],recs=[];
  for(const t of hijos(d,'trk')){const p=[];for(const s of hijos(t,'trkseg'))hijos(s,'trkpt').forEach((e,i)=>{const q=P(e);if(!i&&p.length)q[4]=2;p.push(q)});if(p.length)recs.push({nombre:txt(t,'name'),puntos:p})}
  for(const r of hijos(d,'rte')){const p=hijos(r,'rtept').map(P);if(p.length)recs.push({nombre:txt(r,'name'),puntos:p})}
  return{recs,marcas:hijos(d,'wpt').map(e=>{const[lat,lon,ele,t]=P(e);return{lat,lon,ele,t,titulo:txt(e,'name'),nota:limpio(txt(e,'desc')||txt(e,'cmt'))}}),nombre:txt(hijos(d,'metadata')[0]||d.documentElement,'name')}}
function kml(d){
  const recs=[],marcas=[],capas=[],lista=s=>s.trim().split(/\s+/).map(c=>{const[a,b,e]=c.split(',').map(Number);return[b,a,isFinite(e)&&e?e:null,null]}).filter(p=>isFinite(p[0])&&isFinite(p[1]));
  for(const m of hijos(d,'Placemark')){const nombre=txt(m,'name'),p=[];
    for(const t of hijos(m,'Track')){const w=hijos(t,'when').map(e=>seg(e.textContent));hijos(t,'coord').forEach((c,i)=>{const[a,b,e]=c.textContent.trim().split(/\s+/).map(Number);p.push([b,a,isFinite(e)?e:null,w[i]??null,!i&&p.length?2:0])})}
    if(!p.length)for(const l of hijos(m,'LineString'))lista(txt(l,'coordinates')).forEach((q,i)=>{if(!i&&p.length)q[4]=2;p.push(q)});
    if(p.length>1)recs.push({nombre,puntos:p});
    else for(const pt of hijos(m,'Point')){const q=lista(txt(pt,'coordinates'))[0];if(q)marcas.push({lat:q[0],lon:q[1],ele:q[2],t:seg(hijos(m,'when')[0]?.textContent),titulo:nombre,nota:limpio(txt(m,'description'))})}}
  for(const g of hijos(d,'GroundOverlay')){const b=hijos(g,'LatLonBox')[0],h=hijos(g,'href')[0]?.textContent.trim();if(b&&h)capas.push({nombre:txt(g,'name')||'Mapa',href:h,caja:{n:num(txt(b,'north')),s:num(txt(b,'south')),e:num(txt(b,'east')),o:num(txt(b,'west'))}})}
  return{recs,marcas,capas,nombre:txt(hijos(d,'Document')[0]||d.documentElement,'name')}}
function tcx(d){const recs=[];for(const a of[...hijos(d,'Activity'),...hijos(d,'Course')]){const p=hijos(a,'Trackpoint').map(e=>{const q=hijos(e,'Position')[0];return q&&[num(txt(q,'LatitudeDegrees')),num(txt(q,'LongitudeDegrees')),num(txt(e,'AltitudeMeters')),seg(txt(e,'Time'))]}).filter(Boolean);if(p.length)recs.push({nombre:txt(a,'Name')||txt(a,'Id'),puntos:p})}return{recs,marcas:[]}}
function geojson(o){const recs=[],marcas=[],c=(a,t)=>[a[1],a[0],a[2]??null,t??null];
  const geo=(g,pr)=>{if(!g)return;const nombre=pr.name||pr.nombre||pr.title||'',tm=pr.coordTimes||pr.times||pr.coordinateProperties?.times||[];
    if(g.type==='LineString')recs.push({nombre,puntos:g.coordinates.map((a,i)=>c(a,typeof tm[i]==='string'?seg(tm[i]):null))});
    if(g.type==='MultiLineString')recs.push({nombre,puntos:g.coordinates.flatMap((l,k)=>l.map((a,i)=>{const q=c(a);if(k&&!i)q[4]=2;return q}))});
    if(g.type==='Point')marcas.push({lat:g.coordinates[1],lon:g.coordinates[0],ele:g.coordinates[2]??null,t:seg(pr.time||''),titulo:String(nombre),nota:limpio(String(pr.desc||pr.description||''))});
    if(g.type==='GeometryCollection')g.geometries.forEach(x=>geo(x,pr))};
  (o.type==='FeatureCollection'?o.features:[o]).forEach(f=>f.type==='Feature'?geo(f.geometry,f.properties||{}):geo(f,{}));return{recs,marcas}}

/* Pasa lo leído a proyectos de la app */
function proyectos(r,archivo){
  const base=archivo.replace(/\.[^.]+$/,'').replace(/[_]+/g,' ').trim(),huso=husoLocal(),ahora=new Date().setHours(10,0,0,0)/1000;   // sin horas: se supone que se sale a las 10
  const recs=r.recs.map(x=>({...x,puntos:x.puntos.filter(p=>p[0]!=null&&p[1]!=null)})).filter(x=>x.puntos.length>1);
  if(!recs.length&&!r.marcas.length&&!r.capas?.length)throw Error('El archivo no tiene ningún recorrido ni punto.');
  if(!recs.length)recs.push({nombre:'',puntos:[]});
  return recs.map((x,i)=>{const con=x.puntos.filter(p=>p[3]!=null).length>x.puntos.length*.5;let p=x.puntos;
    if(!con)p=ponerHoras(p,ahora);else{let u=p.find(q=>q[3]!=null)[3];p=p.map(q=>{u=q[3]??u;return[q[0],q[1],q[2],u,q[4]||0]})}
    const momentos=i?[]:r.marcas.filter(m=>m.lat!=null).map(m=>({id:nuevoId(),tipo:'nota',titulo:m.titulo||'Punto',nota:m.nota||'',lat:m.lat,lon:m.lon,ele:m.ele,t:m.t}));
    return{id:nuevoId(),nombre:(x.nombre||(!i&&r.nombre)||base||'Recorrido importado').slice(0,80)+(recs.length>1&&!x.nombre?' '+(i+1):''),tipo:'importado',horaEstimada:!con&&p.length>0,creado:Date.now(),huso,puntos:p,momentos,capas:i?[]:r.capas||[],medios:[]}})}

export async function leerArchivo(f){
  const b=new Uint8Array(await f.arrayBuffer());
  if(b[0]===80&&b[1]===75){           // zip: KMZ o proyecto completo
    const z=await descomprimir(b),nom=Object.keys(z);
    if(z['proyecto.json']){const p=JSON.parse(strFromU8(z['proyecto.json']));if(!Array.isArray(p.puntos))throw Error('El proyecto está dañado.');
      const id=nuevoId(),medios=(p.medios||[]).filter(m=>z[m.archivo]).map(({archivo,...m})=>({...m,id:nuevoId(),viejo:m.id,proyecto:id,blob:new Blob([z[archivo]],{type:m.mime||'image/jpeg'})}));
      const pasa=v=>medios.find(m=>m.viejo===v)?.id;p.momentos=(p.momentos||[]).map(m=>({...m,foto:m.foto&&pasa(m.foto)}));medios.forEach(m=>delete m.viejo);
      p.capas=(p.capas||[]).filter(c=>z[c.archivo]).map(c=>({nombre:c.nombre,caja:c.caja,blob:new Blob([z[c.archivo]])}));
      return[{...p,id,creado:Date.now(),medios}]}
    const k=nom.find(n=>/(^|\/)doc\.kml$/i.test(n))||nom.find(n=>/\.kml$/i.test(n));
    if(!k){const g=nom.find(n=>/\.(gpx|tcx|geojson)$/i.test(n));if(g)return leerArchivo(new File([z[g]],g.split('/').pop()));throw Error('El .zip no tiene un recorrido adentro.')}
    const r=kml(xml(strFromU8(z[k]))),dir=k.includes('/')?k.replace(/[^/]+$/,''):'';
    r.capas=r.capas.map(c=>{const d=z[dir+c.href]||z[c.href];return d&&{nombre:c.nombre,caja:c.caja,blob:new Blob([d],{type:/png$/i.test(c.href)?'image/png':'image/jpeg'})}}).filter(Boolean);
    return proyectos(r,f.name)}
  const t=new TextDecoder().decode(b).trim();
  if(t[0]==='{')return proyectos(geojson(JSON.parse(t)),f.name);
  if(!t.includes('<'))throw Error('No reconozco este formato. Sirven GPX, KML, KMZ, TCX, GeoJSON y proyectos de Senderismo Comarcal.');
  const d=xml(t),n=d.documentElement.localName;const r=n==='gpx'?gpx(d):n==='kml'?kml(d):n==='TrainingCenterDatabase'?tcx(d):null;
  if(!r)throw Error('No reconozco este formato. Sirven GPX, KML, KMZ, TCX, GeoJSON y proyectos de Senderismo Comarcal.');
  if(r.capas)r.capas=[];return proyectos(r,f.name)}

/* ── Salida ── */
const x=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,''),iso=t=>new Date(t*1000).toISOString().replace('.000','');
const tramos=p=>{const o=[[]];for(const q of p){if(q[4]&&o[o.length-1].length)o.push([]);o[o.length-1].push(q)}return o};
export const nombreArchivo=(p,ext)=>(p.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w .-]+/g,' ').replace(/\s+/g,' ').trim()||'recorrido')+'.'+ext;
export function aGPX(p){const h=!p.horaEstimada;
  return new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Senderismo Comarcal" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${x(p.nombre)}</name></metadata>\n`,
    ...p.momentos.map(m=>`<wpt lat="${m.lat}" lon="${m.lon}">${m.ele!=null?`<ele>${Math.round(m.ele)}</ele>`:''}${m.t?`<time>${iso(m.t)}</time>`:''}<name>${x(m.titulo)}</name>${m.nota?`<desc>${x(m.nota)}</desc>`:''}</wpt>\n`),
    `<trk><name>${x(p.nombre)}</name>\n`,...tramos(p.puntos).map(s=>'<trkseg>\n'+s.map(q=>`<trkpt lat="${q[0]}" lon="${q[1]}">${q[2]!=null?`<ele>${Math.round(q[2]*10)/10}</ele>`:''}${h&&q[3]?`<time>${iso(q[3])}</time>`:''}</trkpt>`).join('\n')+'\n</trkseg>\n'),'</trk>\n</gpx>\n'],{type:'application/gpx+xml'})}
const u8=async b=>new Uint8Array(await b.arrayBuffer()),ext=m=>/png/.test(m)?'png':/quicktime/.test(m)?'mov':/webm/.test(m)?'webm':/video/.test(m)?'mp4':/webp/.test(m)?'webp':'jpg';
export async function aKMZ(p,medios){
  const z={},fotos=medios.filter(m=>m.tipo==='foto'&&m.lat!=null);for(const[i,m]of fotos.entries())z[`fotos/${i+1}.jpg`]=[await u8(m.blob),{level:0}];
  z['doc.kml']=strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${x(p.nombre)}</name>
<Style id="t"><LineStyle><color>ff1f5aff</color><width>4</width></LineStyle></Style>
<Placemark><name>${x(p.nombre)}</name><styleUrl>#t</styleUrl><MultiGeometry>${tramos(p.puntos).map(s=>`<LineString><tessellate>1</tessellate><coordinates>${s.map(q=>`${q[1]},${q[0]}${q[2]!=null?','+Math.round(q[2]):''}`).join(' ')}</coordinates></LineString>`).join('')}</MultiGeometry></Placemark>
${p.momentos.map(m=>`<Placemark><name>${x(m.titulo)}</name><description>${x(m.nota)}</description><Point><coordinates>${m.lon},${m.lat}</coordinates></Point></Placemark>`).join('\n')}
${fotos.map((m,i)=>`<Placemark><name>${x(m.texto||'Foto')}</name><description><![CDATA[<img src="fotos/${i+1}.jpg" width="480">]]></description><Point><coordinates>${m.lon},${m.lat}</coordinates></Point></Placemark>`).join('\n')}
</Document></kml>`);
  return new Blob([await comprimir(z)],{type:'application/vnd.google-earth.kmz'})}
export async function aProyecto(p,medios){
  const z={},{id,miniatura,...q}=p;q.medios=[];q.capas=[];
  for(const[i,m]of medios.entries()){const{blob,mini,proyecto,...r}=m,a=`medios/${String(i+1).padStart(3,'0')}.${ext(blob.type)}`;z[a]=[await u8(blob),{level:0}];q.medios.push({...r,archivo:a,mime:blob.type})}
  for(const[i,c]of(p.capas||[]).entries()){const a=`capas/${i+1}`;z[a]=[await u8(c.blob),{level:0}];q.capas.push({nombre:c.nombre,caja:c.caja,archivo:a})}
  z['proyecto.json']=strToU8(JSON.stringify(q));if(p.puntos.length)z['recorrido.gpx']=await u8(aGPX(p));
  return new Blob([await comprimir(z)],{type:'application/zip'})}
export async function entregar(blob,nombre,como){if(N)return como==='guardar'?descargar(blob,nombre):compartir(blob,nombre);     // en el teléfono abre "Compartir"; en la PC descarga
  const f=new File([blob],nombre,{type:blob.type});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f],title:nombre});return'compartido'}catch(e){if(e.name==='AbortError')return'cancelado'}}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=nombre;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);return'descargado'}
