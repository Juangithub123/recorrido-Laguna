import*as DB from'./datos.js';
import{ajustes,ajustar,megas,nuevoId}from'./datos.js';
import{Traza,km,dur,fecha,husoLocal,agrandar,medidas,sol,ponerHoras,NOMBRE_RUMBO,contiene,dist,dificultad,cruzan}from'./geo.js';
import*as M from'./mapas.js';
import{leerArchivo,aGPX,aKMZ,aProyecto,entregar,nombreArchivo}from'./formatos.js';
import{leerMedio}from'./meta.js';
import*as GPS from'./gps.js';
import{G,Guia}from'./gps.js';
import{crearMapa,TIPOS,COL}from'./mapa2d.js';
import{icoEl,ico}from'./iconos.js';
import{N,PASO,cada,explicar,recibido,versionNueva}from'./nativo.js';
import{$,h,avisar,dialogo,preguntar,llave,rango,opciones,vestir,perfil,poner}from'./ui.js';

const pc=matchMedia('(min-width:900px)'),tactil=matchMedia('(pointer:coarse)').matches;
/* ───────── Estado ───────── */
const A={vista:'lista',escena:'mapa',p:null,medios:[],T:null,guia:null,zonaNueva:null};
let mapa,noche=false;
const urls=new WeakMap(),urlDe=b=>{let u=urls.get(b);if(!u)urls.set(b,u=URL.createObjectURL(b));return u};
const puntosDe=p=>p.id===G.id&&G.estado!=='quieto'?G.puntos:p.puntos;
const grabando=()=>G.estado!=='quieto';

/* ───────── Día y noche ───────── */
function tema(){const q=G.pos||{lat:mapa?.map.getCenter().lat??-42,lon:mapa?.map.getCenter().lng??-71.5},n=ajustes.tema==='noche'||(ajustes.tema==='auto'&&sol(Date.now()/1000,q.lat,q.lon).alt<-3);
  if(n===noche&&document.documentElement.dataset.tema===(n?'noche':'dia'))return;noche=n;document.documentElement.dataset.tema=n?'noche':'dia';document.querySelector('meta[name=theme-color]').content=n?'#101a16':'#eef2ee';if(mapa){mapa.base();mapa.pintarOSM()}}

/* ───────── Navegación ───────── */
function ir(v){cerrarFicha();
  A.vista=v;if(v==='mapa'||v==='tres')A.escena=v;document.body.dataset.vista=v;document.body.dataset.escena=A.escena;cerrarPop();
  for(const b of document.querySelectorAll('#barra button'))b.toggleAttribute('aria-current',false),(b.dataset.ir===v||(v==='detalle'&&b.dataset.ir==='lista'))&&b.setAttribute('aria-current','page');
  if(v==='lista')pintarLista();else if(v==='detalle')pintarDetalle();else if(v==='zonas')pintarZonas();else if(v==='ajustes')pintarAjustes();
  else if(pc.matches)A.p?pintarDetalle():pintarLista();
  if(v==='mapa')mapa.map.invalidateSize();if(v==='tres')abrirTres();if(v!=='tres'&&!pc.matches)andar(false);if(['lista','detalle','zonas','ajustes'].includes(v))$('panel').scrollTop=0}

/* ───────── Lista de recorridos ───────── */
const filtro={q:'',de:'todos'},mio=p=>p.tipo==='grabado',resumenes=new Map();
function res(p){const k=p.id+':'+puntosDe(p).length;let r=resumenes.get(k);if(!r){const T=new Traza(puntosDe(p),p.huso),d=T.desnivel();r={T0:T.T0,largo:T.LARGO,sube:d.sube,baja:d.baja,dur:T.DUR,caja:T.caja,dif:dificultad(T.LARGO,d.sube,d.baja)};resumenes.set(k,r)}return r}
const guardados=async()=>(await DB.todos('proyectos')).sort((a,b)=>(b.modificado||b.creado)-(a.modificado||a.creado));
async function pintarLista(){
  const ps=await guardados();if(A.vista!=='lista'&&!(pc.matches&&!A.p))return;
  const c=$('panel'),caja=h('div');poner(c,h('div.cab',{},h('h1',{},'Recorridos'),h('button',{ico:'compartir',onclick:()=>elegirArchivo('importar')},'Importar')),
    !ps.length&&h('div.hoja.vacio',{},h('h2',{},'Todavía no hay recorridos'),h('p',{},'Grabá uno en el mapa, importá un archivo que te hayan pasado (GPX, KML, KMZ) o abrí el de ejemplo para ver cómo queda.'),h('div.fila',{},h('button.fuerte',{onclick:()=>ir('mapa')},'Ir al mapa'),h('button',{onclick:ejemplo},'Abrir el ejemplo')),h('p.suave.chico',{},'Todo lo que cargues queda guardado en este dispositivo. No se sube a internet.')),
    ps.length>2&&h('div.filtros',{},h('input',{type:'search',placeholder:'Buscar un recorrido','aria-label':'Buscar un recorrido',value:filtro.q,oninput:e=>{filtro.q=e.target.value;tarjetas()}}),opciones([['todos','Todos'],['mios','Grabados'],['imp','Importados']],filtro.de,v=>{filtro.de=v;tarjetas()})),
    ps.length>1&&h('button',{ico:'mapa',style:'width:100%;margin-bottom:14px',onclick:verTodos},'Ver todos en el mapa'),caja);
  const llano=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function tarjetas(){const v=ps.filter(p=>llano(p.nombre).includes(llano(filtro.q.trim()))&&(filtro.de==='todos'||(filtro.de==='mios')===mio(p)));
    caja.replaceChildren(...v.map(p=>{const r=res(p),m=h('div.mini');if(p.miniatura)m.style.backgroundImage=`url(${urlDe(p.miniatura)})`;
      return h('button.tarjeta.hoja',{onclick:()=>abrir(p.id),...(A.p?.id===p.id&&{'aria-current':'true'})},m,h('div',{},h('b',{},p.nombre),h('span',{},p.id===G.id&&grabando()?'Grabando ahora':p.horaEstimada?'Ruta importada':fecha(r.T0||p.creado/1000,p.huso)),h('span',{},r.largo?`${km(r.largo)}, ${Math.round(r.sube)} m de subida`:`${p.momentos.length} puntos marcados`),r.largo>0&&h('span.dif.'+r.dif[0],{},r.dif[1])))}));if(ps.length&&!v.length)caja.append(h('p.suave',{},'Ninguno coincide con la búsqueda.'))}
  tarjetas()}
/* ───────── Todos los recorridos en el mapa ───────── */
async function pintarOtros(){mapa.otros.clearLayers();if(!ajustes.otros)return;for(const p of await guardados()){if(p.id===A.p?.id||p.id===A.guia?.id||p.puntos.length<2||(p.id===G.id&&grabando()))continue;mapa.otro(p.puntos,mio(p)?COL.mio:COL.importado,()=>ficha(p))}}
async function verTodos(){if(!ajustes.otros)ajustar('otros',true);if(!grabando()){A.p=null;A.T=null;A.medios=[];soltarTres()}pintarEnMapa();const cs=(await guardados()).filter(p=>p.puntos.length>1).map(p=>res(p).caja);if(cs.length)mapa.ver({s:Math.min(...cs.map(c=>c.s)),n:Math.max(...cs.map(c=>c.n)),o:Math.min(...cs.map(c=>c.o)),e:Math.max(...cs.map(c=>c.e))});ir('mapa')}
function cerrarFicha(){$('ficha').hidden=true;$('campo').hidden=false}
function ficha(p){const r=res(p);if(document.body.classList.contains('eligiendo')||document.body.classList.contains('marcando'))return;poner($('ficha'),h('button.plano.x',{ico:'cerrar','aria-label':'Cerrar',onclick:cerrarFicha}),h('h2',{},p.nombre),h('p',{},h('span.dif.'+r.dif[0],{},r.dif[1]),h('span.suave',{},`   ${km(r.largo)}, sube ${Math.round(r.sube)} m y baja ${Math.round(r.baja)} m, ${dur(r.dur)}${p.horaEstimada?' estimadas':''}`)),h('div.fila',{},h('button.fuerte',{onclick:()=>{cerrarFicha();abrir(p.id)}},'Abrir'),h('button',{onclick:()=>{cerrarFicha();abrir(p.id,'tres')}},'3D'),h('button',{ico:'guia',onclick:()=>{cerrarFicha();seguirGuia(p)}},'Guía')));$('ficha').hidden=false;$('campo').hidden=!grabando()?true:false;if(grabando())$('ficha').style.bottom=$('campo').offsetHeight+22+'px';else $('ficha').style.bottom=''}
async function ejemplo(){const e=await(await fetch('ejemplo.json')).json(),p={...e,id:nuevoId(),tipo:'grabado',creado:Date.now(),capas:[]};await DB.guardarProyecto(p);await abrir(p.id);miniatura(p)}

async function abrir(id,v='detalle'){
  const p=await DB.leer('proyectos',id);if(!p)return ir('lista');const otro=A.p?.id!==id;A.p=p;A.medios=await DB.mediosDe(id);armarTraza();if(otro)soltarTres();
  pintarEnMapa();if(A.T?.P.length&&!(grabando()&&G.id===id))mapa.ver(A.T.caja);else if(p.momentos.length)mapa.ver({s:Math.min(...p.momentos.map(m=>m.lat)),n:Math.max(...p.momentos.map(m=>m.lat)),o:Math.min(...p.momentos.map(m=>m.lon)),e:Math.max(...p.momentos.map(m=>m.lon))},800);
  ir(v)}
function armarTraza(){const q=puntosDe(A.p);A.T=q.length>1?new Traza(q,A.p.huso):null;for(const m of A.medios)ubicarMedio(m);A.medios.sort((a,b)=>(a.seg??1e12)-(b.seg??1e12));for(const m of A.p.momentos)m.seg=segundoDe(m)}
function segundoDe(m){if(!A.T)return null;if(m.t){const s=m.t-A.T.T0;if(s>=-43200&&s<=A.T.DUR+43200)return Math.min(A.T.DUR,Math.max(0,s))}return m.lat!=null?A.T.cercano(m.lat,m.lon).t:null}
function ubicarMedio(m){           // por GPS si lo trae; si no, por la hora
  m.x=null;const s=m.hora&&A.T?m.hora/1000-A.T.T0:null,vale=s!=null&&s>=-43200&&s<=A.T.DUR+43200;
  if(m.lat!=null){m.x={lat:m.lat,lon:m.lon};m.seg=vale?Math.min(A.T.DUR,Math.max(0,s)):A.T?A.T.cercano(m.lat,m.lon).t:null}
  else if(vale&&!A.p.horaEstimada){m.seg=Math.min(A.T.DUR,Math.max(0,s));const q=A.T.en(m.seg);m.x={lat:q.lat,lon:q.lon}}else m.seg=null}
const guardarP=()=>{const p={...A.p,momentos:A.p.momentos.map(({seg,...m})=>m)};return DB.guardarProyecto(p)};

/* Miniatura: el recorrido sobre su propia carta topográfica */
async function miniatura(p){
  const T=new Traza(p.puntos,p.huso);if(T.P.length<2)return;const{mx,my}=await import('./geo.js'),w=280,H=280,b=agrandar(T.caja,250);let z=15;while(z>6&&((mx(b.e)-mx(b.o))*256*2**z>w||(my(b.s)-my(b.n))*256*2**z>H))z--;
  const n=256*2**z,x0=(mx(b.o)+mx(b.e))/2*n-w/2,y0=(my(b.n)+my(b.s))/2*n-H/2,c=document.createElement('canvas');c.width=w;c.height=H;const g=c.getContext('2d');g.fillStyle='#c6d6bd';g.fillRect(0,0,w,H);
  for(let x=Math.floor(x0/256);x<=(x0+w)/256;x++)for(let y=Math.floor(y0/256);y<=(y0+H)/256;y++){const t=document.createElement('canvas');t.width=t.height=256;if(await M.dibujarRelieve(t,z,x,y,{sombra:70,curvas:75,fondo:'dia'}).catch(()=>false))g.drawImage(t,x*256-x0,y*256-y0)}
  g.lineJoin=g.lineCap='round';for(const[cl,a]of[['#fff',9],['#ff5a1f',5]]){g.strokeStyle=cl;g.lineWidth=a;g.beginPath();T.P.forEach((q,i)=>{const X=mx(q[1])*n-x0,Y=my(q[0])*n-y0;i&&q[4]!==2?g.lineTo(X,Y):g.moveTo(X,Y)});g.stroke()}
  const bl=await new Promise(o=>c.toBlob(o,'image/jpeg',.85)),u=await DB.leer('proyectos',p.id);if(!u||!bl)return;u.miniatura=bl;await DB.guardar('proyectos',u);if(A.p?.id===p.id)A.p.miniatura=bl;if(A.vista==='lista')pintarLista()}

/* ───────── Detalle ───────── */
const dato=(n,v)=>h('div',{},h('dt',{},n),h('dd',{},v));
function pintarDetalle(){
  const p=A.p,T=A.T,c=$('panel');if(!p)return pintarLista();const vivo=grabando()&&G.id===p.id,r=T?.resumen();
  const nom=h('textarea.nombre',{rows:'1','aria-label':'Nombre del recorrido',maxlength:'80',onkeydown:e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur()}},onchange:e=>{p.nombre=e.target.value.trim()||'Recorrido';guardarP()}});nom.value=p.nombre;
  c.replaceChildren(h('button.plano',{ico:'atras',style:'margin:-8px 0 6px -14px',onclick:()=>{if(pc.matches)A.p&&ir('lista');else ir('lista')}},'Recorridos'),h('div',{},nom,h('p.suave',{},vivo?'Grabando ahora':T?p.horaEstimada?'Ruta importada, con horarios estimados':`${fecha(T.T0,p.huso)}, de ${T.hhmm(0)} a ${T.hhmm(T.DUR)}`:'Sin recorrido, solo puntos marcados')));
  if(r)c.append(h('dl.datos',{},dato('Distancia',km(r.largo)),dato('Subida',Math.round(r.sube)+' m'),dato('Bajada',Math.round(r.baja)+' m'),dato(p.horaEstimada?'Tiempo estimado':'Duración',dur(r.dur)),p.horaEstimada?null:dato('En movimiento',dur(r.mov)),dato('Altura máxima',Math.round(r.max)+' m')),h('p',{},h('span.dif.'+dificultad(r.largo,r.sube,r.baja)[0],{},'Dificultad estimada: '+dificultad(r.largo,r.sube,r.baja)[1].toLowerCase())));
  if(T){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class','perfil-fijo');c.append(h('div',{},s));perfil(s,T,{claro:true,marcas:p.momentos.map(m=>m.seg).filter(v=>v!=null)})}
  c.append(h('div.acciones',{},T&&h('button.fuerte',{ico:'monte',onclick:()=>ir('tres')},'Ver en 3D'),h('button',{ico:'mapa',onclick:()=>ir('mapa')},'Ver en el mapa'),T&&!vivo&&h('button',{ico:'guia',onclick:()=>seguirGuia(p)},'Seguir como guía'),T&&h('button',{ico:'bajar',onclick:()=>bajarPara(p)},'Llevar el mapa sin señal'),T&&h('button',{ico:'video',onclick:()=>{ir('tres');esperarTres().then(()=>dialogoVideo()).catch(()=>{})}},'Crear video'),h('button',{ico:'compartir',onclick:dialogoExportar},'Exportar')));
  c.append(h('div.sec',{},h('h2',{},'Fotos y videos'),h('button',{ico:'mas',onclick:()=>elegirArchivo('fotos')},'Agregar')));
  if(A.medios.length)c.append(h('div.fotos',{},A.medios.map((m,i)=>h('button',{'aria-label':(m.tipo==='video'?'Video ':'Foto ')+(etiqueta(m)),onclick:()=>visor(i)},m.mini?h('img',{src:urlDe(m.mini),alt:'',loading:'lazy'}):icoEl('video'),h('i',{},(m.tipo==='video'?'▶ ':'')+etiqueta(m))))));else c.append(h('p.suave.chico',{},'Se ubican solas en el recorrido por su GPS o por la hora en que las sacaste. Quedan solo en este dispositivo.'));
  c.append(h('div.sec',{},h('h2',{},'Momentos'),h('button',{ico:'mas',onclick:async()=>{ir('mapa');const q=await elegirLugar('Tocá en el mapa el lugar del momento');if(q)dialogoMomento(null,q)}},'Agregar')));
  const ms=[...p.momentos].sort((a,b)=>(a.seg??a.t??0)-(b.seg??b.t??0));c.append(ms.length?h('div',{},ms.map(m=>h('button.mom',{onclick:()=>dialogoMomento(m)},icoEl(m.tipo,20),h('span',{},h('b',{},m.titulo),h('span',{},[m.t&&!p.horaEstimada?hora(m.t):'',m.nota].filter(Boolean).join(', ')||'Sin nota'))))):h('p.suave.chico',{},'Marcá agua, cruces, miradores o lo que quieras recordar.'));
  if(!vivo)c.append(h('div.sec',{},h('button.mal',{ico:'borrar',onclick:borrarEste},'Borrar recorrido')))}
const hora=t=>new Date((t+A.p.huso*60)*1000).toISOString().slice(11,16),etiqueta=m=>m.hora?hora(m.hora/1000):m.seg!=null?A.T.hhmm(m.seg):'sin ubicar';
async function borrarEste(){const n=A.medios.length;if(!await preguntar('¿Borrar este recorrido?',`Se borra "${A.p.nombre}"${n?` con ${n===1?'su foto':`sus ${n} fotos y videos`}`:''} de este dispositivo. No se puede deshacer.`,'Borrar',{mal:true}))return;if(A.guia?.id===A.p.id)dejarGuia();await DB.borrarProyecto(A.p.id);A.p=null;A.medios=[];A.T=null;soltarTres();pintarEnMapa();ir('lista')}

/* ───────── Mapa ───────── */
function pintarEnMapa(){
  mapa.tr.clearLayers();mapa.marcas.clearLayers();mapa.capas(A.p?.capas);$('b-tr').hidden=!A.T;pintarOtros();if(!A.p)return;const vivo=grabando()&&G.id===A.p.id;
  if(A.T&&!vivo&&A.guia?.id!==A.p.id){mapa.linea(mapa.tr,A.p.puntos,COL.traza);const a=A.T.P[0],b=A.T.P[A.T.P.length-1];for(const[q,cl,n]of[[a,'extremo','Inicio'],[b,'extremo fin','Final']])mapa.pin(mapa.marcas,[q[0],q[1]],'',cl,()=>avisar(`${n} del recorrido, a ${Math.round(q[2])} m`),n)}
  for(const m of A.p.momentos)if(m.lat!=null)mapa.pin(mapa.marcas,[m.lat,m.lon],icoEl(m.tipo,20),'',()=>dialogoMomento(m),m.titulo);
  const vis=[];A.medios.forEach((m,i)=>{if(!m.x||vis.some(v=>dist([v.lat,v.lon],[m.x.lat,m.x.lon])<25))return;vis.push(m.x);mapa.pin(mapa.marcas,[m.x.lat,m.x.lon],m.mini?h('img',{src:urlDe(m.mini),alt:''}):icoEl('video'),'ft',()=>visor(i),'Foto '+etiqueta(m))})}
let siguiendo=false;
$('b-yo').onclick=()=>{siguiendo=!siguiendo||!G.pos;$('b-yo').setAttribute('aria-pressed',siguiendo);if(siguiendo){GPS.ubicar(true);GPS.brujula();GPS.prepararSonido();if(G.pos)centrar(true);else nota('Buscando satélites…')}else if(!grabando()&&!A.guia){GPS.ubicar(false);nota('')}};
const centrar=acerca=>{const q=G.pos;if(q)mapa.map.setView([q.lat,q.lon],acerca?Math.max(15,mapa.map.getZoom()):mapa.map.getZoom(),{animate:!acerca})};
$('b-tr').onclick=()=>{siguiendo=false;$('b-yo').setAttribute('aria-pressed',false);if(A.T)mapa.ver(A.T.caja)};
const nota=t=>{$('nota-mapa').hidden=!t;$('nota-mapa').textContent=t||''};
function elegirLugar(txt){return new Promise(ok=>{document.body.classList.add('eligiendo');const e=$('elegir');e.hidden=false;e.firstChild.textContent=txt;const fin=v=>{mapa.map.off('click',tap);e.hidden=true;document.body.classList.remove('eligiendo');ok(v)},tap=ev=>fin({lat:ev.latlng.lat,lon:ev.latlng.lng});mapa.map.on('click',tap);e.lastElementChild.onclick=()=>fin(null)})}

/* Capas del mapa y del 3D en el mismo cuadro */
const cerrarPop=()=>{$('pop').hidden=true;$('b-capas').setAttribute('aria-expanded',false);$('t-capas').setAttribute('aria-expanded',false)};
let rebase=0;const cambiarBase=()=>{clearTimeout(rebase);rebase=setTimeout(()=>{mapa.base();mapa.pintarOSM()},180)};
function relieveCtl(){return[rango('Sombreado del relieve',ajustes.sombra,0,100,5,v=>v?v+' %':'no',v=>{ajustar('sombra',v);cambiarBase();E3?.capa('rel',v)}),rango('Curvas de nivel',ajustes.curvas,0,100,5,v=>v?v+' %':'no',v=>{ajustar('curvas',v);cambiarBase();E3?.capa('curvas',v)})]}
$('b-capas').onclick=()=>{const p=$('pop');if(!p.hidden)return cerrarPop();p.replaceChildren(h('b',{},'Fondo'),opciones([['topo','Topográfico'],['sat','Satélite']],ajustes.base,v=>{ajustar('base',v);nombreBase();cambiarBase()}),...relieveCtl(),llave('Mis otros recorridos','Tocá uno para ver su ficha',ajustes.otros,v=>{ajustar('otros',v);pintarOtros()}),h('div.ley',{},[[COL.traza,'Recorrido abierto'],[COL.mio,'Grabados por vos'],[COL.importado,'Importados'],[COL.guia,'Guía que estás siguiendo']].map(([c,n])=>h('span',{},h('i',{style:'--c:'+c}),n))),llave('Senderos y puntos clave','Refugios, cumbres, vertientes, agua. De OpenStreetMap',ajustes.senderos,v=>{ajustar('senderos',v);mapa.pintarOSM();if(v)mapa.mirar(mapa.caja())}),llave('Imagen nítida','Solo con internet; gasta más datos',ajustes.hd,v=>{ajustar('hd',v);cambiarBase()}));p.hidden=false;$('b-capas').setAttribute('aria-expanded',true)};

const nombreBase=()=>{$('b-base').lastChild.textContent=ajustes.base==='topo'?'Satélite':'Topo'};$('b-base').onclick=()=>{ajustar('base',ajustes.base==='topo'?'sat':'topo');nombreBase();cambiarBase()};

/* ───────── Grabar ───────── */
async function permisoYlugar(){return new Promise((ok,mal)=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>ok({lat:p.coords.latitude,lon:p.coords.longitude}),mal,{enableHighAccuracy:true,timeout:9000,maximumAge:60000}):mal({code:2}))}
async function permisoNativo(){let r=await N.permisos();if(!r.ubicacion){if(await preguntar('Falta el permiso de ubicación','Para grabar con el teléfono bloqueado, permití la ubicación "Precisa", "Mientras se usa la app".','Abrir permisos'))N.abrirAjustes({cual:'app'});return false}
  if(!r.gps){if(await preguntar('La ubicación está apagada','Prendela en los ajustes del teléfono y volvé.','Abrir ajustes'))N.abrirAjustes({cual:'gps'});return false}return true}
/* Cada cuánto guardar un punto (app de Android) */
function elegirRitmo(){const t=h('p.suave.chico',{style:'margin:-8px 0 14px;min-height:3.9em'},explicar(ajustes.ritmo)),pone=v=>{ajustar('ritmo',v);t.textContent=explicar(v);otro.value=v},otro=h('input',{type:'number',min:'1',max:'3600',inputmode:'numeric',value:String(ajustes.ritmo),onchange:e=>{const v=Math.min(3600,Math.max(1,Math.round(+e.target.value)||30));pone(v);for(const b of op.children)b.setAttribute('aria-pressed',b.textContent===PASO.find(p=>p[0]===v)?.[1])}}),op=opciones(PASO,ajustes.ritmo,pone,'pasos');return[h('b',{},'Guardar un punto cada'),op,t,h('label.campo',{},'Otro intervalo, en segundos',otro)]}
async function avisoBateria(){const b=await N.bateria();return h('div',{},b.ahorro&&h('p.campo',{},'El teléfono está en ahorro de batería',h('small',{},'Algunos modelos cortan el GPS en ese modo. Si ves huecos en el trazo, apagalo y usá un intervalo más largo.')),!b.libre&&h('p.campo',{},'Android puede cerrar la app en salidas largas',h('small',{},'Para que no pase, dejala sin restricciones de batería.'),h('button',{type:'button',style:'margin-top:8px',onclick:()=>N.sinRestriccion()},'Quitar la restricción')))}
async function dialogoRitmo(){const b=await avisoBateria();await dialogo(c=>[h('h2',{},'Ahorro de batería'),...elegirRitmo(),G.encendido>0&&h('p.campo',{},`En esta salida, el GPS estuvo prendido el ${Math.max(1,Math.round(G.encendido*100))} % del tiempo`),b,h('p.suave.chico',{},'Podés bloquear el teléfono: la grabación sigue. La pantalla es lo que más gasta.'),h('div.fila.pie',{},h('button.fuerte',{onclick:()=>c()},'Listo'))])}
async function iniciar(){
  if(N&&!await permisoNativo())return;const bt=N&&await avisoBateria();
  GPS.prepararSonido();GPS.brujula();let q=null;try{q=await permisoYlugar()}catch(e){if(e.code===1){avisar('La ubicación está bloqueada. Permitila en los ajustes del navegador para este sitio y volvé a intentar.','',null,9);return}}
  const hay=q&&await M.cubierta({s:q.lat-.01,n:q.lat+.01,o:q.lon-.01,e:q.lon+.01}),nombre=h('input',{maxlength:'80',value:'Recorrido del '+new Date().toLocaleDateString('es-AR',{day:'numeric',month:'long'})});
  const si=await dialogo(c=>[h('h2',{},'Grabar recorrido'),h('label.campo',{},'Nombre',nombre),q&&!hay&&h('p.campo',{},'Este lugar no tiene el mapa descargado',h('small',{},'Vas a grabar igual, pero sin señal el fondo puede quedar vacío. Podés bajarlo antes desde "Sin señal".')),N&&h('div',{},elegirRitmo(),bt),N&&h('p.suave.chico',{},'Podés bloquear el teléfono o usar otras apps: la grabación sigue, y desde la notificación podés pausar o marcar un punto.'),!N&&h('p.campo',{},'Dejá la app abierta y la pantalla encendida',h('small',{},'Si bloqueás el teléfono o pasás a otra app, el navegador corta el GPS y queda un hueco hasta que vuelvas. Para gastar menos, usá "Ahorro" y bajá el brillo.')),h('div.fila.pie',{},h('button',{onclick:()=>c()},'Cancelar'),h('button.fuerte',{onclick:()=>c(true)},'Empezar'))]);if(!si)return;
  const p={id:nuevoId(),nombre:nombre.value.trim()||'Recorrido',tipo:'grabado',creado:Date.now(),huso:husoLocal(),puntos:[],momentos:[],capas:[]};await DB.guardarProyecto(p);DB.fijar();try{await GPS.empezar(p.id)}catch(e){await DB.borrarProyecto(p.id);return avisar(e.message||'No se pudo empezar a grabar.','',null,9)}if(A.guia)GPS.anotarGuia(A.guia.id,A.guia.traza.P);A.p=p;A.medios=[];A.T=null;soltarTres();siguiendo=true;$('b-yo').setAttribute('aria-pressed',true);pintarEnMapa();if(G.pos||q)mapa.map.setView([q?.lat??G.pos.lat,q?.lon??G.pos.lon],16);ir('mapa');tablero()}
async function acabar(){
  if(!await preguntar('¿Terminar el recorrido?',`Llevás ${km(G.largo)}. Se guarda en este dispositivo.`,'Terminar y guardar',{no:'Seguir grabando'}))return;salirAhorro();await GPS.sincronizar();
  const id=G.id,p=await DB.leer('proyectos',id),q=G.puntos;p.puntos=q;await DB.guardarProyecto(p);await GPS.terminar();await GPS.limpiarVivo();siguiendo=false;$('b-yo').setAttribute('aria-pressed',false);GPS.ubicar(!!A.guia);dejarGuia();mapa.pintarVivo([]);tablero();
  if(q.length<2&&!p.momentos.length){await DB.borrarProyecto(id);A.p=null;pintarEnMapa();avisar('No llegó ningún punto de GPS, así que no se guardó nada.');return ir('mapa')}
  await abrir(id);miniatura(p);avisar('Recorrido guardado')}
let tb=null;
function tablero(){
  const c=$('campo');if(!grabando()){tb=null;c.replaceChildren(h('button.fuerte.grabar',{onclick:iniciar},'Grabar recorrido'));pie();return}
  tb={t:h('dd'),d:h('dd'),e:h('dd'),s:h('dd')};const pausa=G.estado==='pausado';
  c.replaceChildren(h('div.hoja',{id:'tablero'},h('dl',{},h('div',{},h('dt',{},pausa?'En pausa':'Tiempo'),tb.t),h('div',{},h('dt',{},'Distancia'),tb.d),h('div',{},h('dt',{},'Altitud'),tb.e),h('div',{},h('dt',{},'Subida'),tb.s)),
    h('div.fila',{},pausa?h('button',{ico:'seguir','aria-label':'Seguir grabando',onclick:GPS.seguir}):h('button',{ico:'pausa','aria-label':'Pausar',onclick:GPS.pausar}),h('button',{ico:'parar','aria-label':'Terminar',onclick:acabar}),h('button.fuerte',{ico:'mas',onclick:()=>momentoAca()},'Momento'),h('button',{ico:'volver','aria-label':'Volver por donde vine',title:'Volver por donde vine',onclick:volver}),h('button',{ico:'pila','aria-label':'Ahorro de energía',title:'Ahorro de energía',onclick:N?dialogoRitmo:entrarAhorro}))));numeros();pie()}
const pie=()=>requestAnimationFrame(()=>document.documentElement.style.setProperty('--pie',$('campo').offsetHeight+16+'px'));
function numeros(){if(!tb&&!G.ahorro)return;const T=G.puntos.length>1?new Traza(G.puntos):null,v={t:dur(Date.now()/1000-G.inicio),d:km(G.largo),e:G.pos?.ele!=null?Math.round(G.pos.ele)+' m':'…',s:T?Math.round(T.desnivel().sube)+' m':'0 m'};if(tb)for(const k in v)tb[k].textContent=v[k];if(ah)pintarAhorro(v)}
setInterval(()=>{if(grabando()&&!document.hidden)numeros()},20000);
addEventListener('gps',e=>{
  if(e.detail==='estado')return tablero();if(e.detail==='error'){nota(G.error);if(ah)numeros();return}
  if(e.detail==='rumbo'){if(!G.ahorro&&A.escena==='mapa'){mapa.pintarYo(G.pos,G.rumbo);flecha()}return}
  if(e.detail!=='pos')return;nota(G.pos.acc>60?`Ubicación aproximada, con ${Math.round(G.pos.acc)} m de margen`:'');
  if(!G.ahorro){mapa.pintarYo(G.pos,G.rumbo);if(grabando())mapa.pintarVivo(G.puntos);if(siguiendo)centrar(!centrado),centrado=true}if(A.guia)mirarGuia();numeros()});
let centrado=false;
/* Puntos marcados desde la notificación */
addEventListener('marca',async e=>{const q=e.detail,p=A.p?.id===G.id?A.p:await DB.leer('proyectos',G.id);if(!p||p.momentos.some(m=>m.t===q.t))return;p.momentos.push({id:nuevoId(),tipo:'nota',titulo:'Punto marcado',nota:'',lat:q.lat,lon:q.lon,ele:q.ele,t:q.t});if(p===A.p){await guardarP();refrescar()}else await DB.guardarProyecto(p)});

/* ───────── Guía ───────── */
async function seguirGuia(p){
  A.guia=new Guia(new Traza(p.puntos,p.huso),p.nombre,p.id);GPS.anotarGuia(p.id,p.puntos);GPS.prepararSonido();GPS.brujula();GPS.ubicar(true);pintarGuia(p.puntos);pintarEnMapa();ir('mapa');mapa.ver(A.guia.traza.caja);
  $('guia').hidden=false;$('g-1').textContent=km(A.guia.traza.LARGO);$('g-2').textContent='Buscando tu ubicación…';if(!await M.cubierta(A.guia.traza.caja))avisar('El mapa de esta guía no está descargado.','Descargar',()=>bajarPara(p),10)}
const pintarGuia=q=>{mapa.guia.clearLayers();mapa.linea(mapa.guia,q,COL.guia,5)};
function volver(){if(G.puntos.length<3)return avisar('Todavía no hay camino para volver.');const q=G.puntos.slice().reverse(),p=ponerHoras(q.map((x,i)=>[x[0],x[1],x[2],0,i&&q[i-1][4]===2?2:0]),0);A.guia=new Guia(new Traza(p),'Volver por donde vine','volver');GPS.anotarGuia('volver',p);pintarGuia(p);$('guia').hidden=false;if(G.pos)mirarGuia();avisar('La línea celeste te lleva de vuelta al inicio.')}
function dejarGuia(){if(!A.guia)return;A.guia=null;GPS.anotarGuia(null);mapa.guia.clearLayers();$('guia').hidden=true;pintarEnMapa();if(!grabando()&&!siguiendo)GPS.ubicar(false)}
$('g-x').onclick=dejarGuia;
function textoGuia(i){return i.fuera?[`Estás a ${km(i.sep)} del sendero`,`Está hacia el ${NOMBRE_RUMBO(i.rumbo)}`]:i.llego?['Llegaste al final','']:[`Faltan ${km(i.falta)}`,i.sube>15?`con ${Math.round(i.sube)} m de subida`:'sin subidas fuertes']}
function mirarGuia(){const i=A.guia.mirar(G.pos),[a,b]=textoGuia(i);$('guia').classList.toggle('fuera',i.fuera);$('g-1').textContent=a;$('g-2').textContent=b;flecha();if(i.alarma&&!(N&&grabando()))GPS.alarma()}
const flecha=()=>{const i=A.guia?.info;if(i)$('g-flecha').style.transform=`rotate(${i.rumbo-(0)}deg)`};

/* ───────── Ahorro de energía ───────── */
let ah=null,bat=null,ofrecido=false;navigator.getBattery?.().then(b=>{bat=b;b.onlevelchange=()=>{if(ah)numeros();if(!N&&ajustes.ahorroAuto&&b.level<=.25&&!b.charging&&grabando()&&!G.ahorro&&!ofrecido){ofrecido=true;avisar(`Batería al ${Math.round(b.level*100)} %.`,'Usar ahorro',entrarAhorro,20)}}});
function entrarAhorro(){
  andar(false);soltarTres();GPS.ahorrar(true);const a=$('ahorro');a.hidden=false;$('escenario').style.display='none';ah={};const d=n=>{const e=h('dd');ah[n]=e;return e};ah.g=h('div.g');let reloj;
  const salir=h('button.salir',{},h('span',{},'Mantené apretado para salir'));const suelta=()=>{clearTimeout(reloj);salir.classList.remove('va')};salir.onpointerdown=()=>{salir.classList.add('va');reloj=setTimeout(salirAhorro,1000)};salir.onpointerup=salir.onpointerleave=salir.onpointercancel=suelta;salir.onclick=e=>{if(e.detail===0)salirAhorro()};salir.oncontextmenu=e=>e.preventDefault();
  ah.e=h('p',{style:'font-size:16px;color:#84847f'});a.replaceChildren(h('dl',{},h('div',{},h('dt',{},'Hora'),d('h')),h('div',{},h('dt',{},'Tiempo'),d('t')),h('div',{},h('dt',{},'Distancia'),d('d')),h('div',{},h('dt',{},'Altitud'),d('al')),h('div',{},h('dt',{},'Subida'),d('s')),h('div',{},h('dt',{},'Batería'),d('b'))),ah.g,ah.e,h('div.fila',{},h('button',{ico:'mas',onclick:()=>momentoAca()},'Momento'),salir));numeros()}
function pintarAhorro(v){ah.h.textContent=new Date().toTimeString().slice(0,5);ah.t.textContent=v.t;ah.d.textContent=v.d;ah.al.textContent=v.e;ah.s.textContent=v.s;ah.b.textContent=bat?Math.round(bat.level*100)+' %':'—';ah.e.textContent=G.error||`Un punto cada ${ajustes.cada} s. Bajá el brillo al mínimo: es lo que más ahorra.`;
  const i=A.guia?.info;ah.g.classList.toggle('fuera',!!i?.fuera);ah.g.replaceChildren();if(i){const f=icoEl('flecha',40);f.style.transform=`rotate(${i.rumbo}deg)`;ah.g.append(f,textoGuia(i).filter(Boolean).join('. '))}}
function salirAhorro(){if(!ah)return;ah=null;$('ahorro').hidden=true;$('escenario').style.display='';GPS.ahorrar(false);mapa.map.invalidateSize();if(grabando())mapa.pintarVivo(G.puntos);if(G.pos){mapa.pintarYo(G.pos,G.rumbo);if(siguiendo)centrar()}if(A.vista==='tres')abrirTres()}

/* ───────── Momentos ───────── */
function momentoAca(){if(G.pos&&Date.now()/1000-G.pos.t<300)return dialogoMomento(null,{lat:G.pos.lat,lon:G.pos.lon,ele:G.pos.ele,t:Date.now()/1000|0});if(ah)return avisar('Todavía no hay ubicación de GPS. Probá en un momento.');avisar('Todavía no hay GPS: tocá el lugar en el mapa.');elegirLugar('Tocá el lugar del momento').then(q=>q&&dialogoMomento(null,{...q,t:Date.now()/1000|0}))}
async function dialogoMomento(m,q){
  if(!A.p||(q&&grabando()&&A.p.id!==G.id))A.p=grabando()?await DB.leer('proyectos',G.id):null;if(!A.p)return avisar('Abrí un recorrido o empezá a grabar para marcar un momento.');
  const x=m?{...m}:{tipo:'nota',titulo:'',nota:'',...q};let foto=null;const ti=h('input',{maxlength:'60',value:x.titulo,placeholder:'Cascada, cruce, buena sombra…',autocomplete:'off'}),no=h('textarea',{maxlength:'500',value:x.nota||''}),vf=h('div'),actual=m?.foto&&A.medios.find(k=>k.id===m.foto);
  const ver=b=>vf.replaceChildren(h('img',{src:urlDe(b),alt:'',style:'max-width:100%;max-height:180px;border-radius:8px;display:block;margin-bottom:10px'}));if(actual?.mini)ver(actual.mini);
  const r=await dialogo(c=>[h('h2',{},m?'Editar momento':'Nuevo momento'),opciones(TIPOS.map(([k,n])=>[k,icoEl(k),h('span',{},n)]),x.tipo,k=>x.tipo=k,'tipos'),h('label.campo',{},'Qué es',ti),h('label.campo',{},'Nota',no),vf,h('div.fila',{},h('button',{type:'button',ico:'foto',onclick:async()=>{const f=(await pedirArchivos($('camara'),false))[0];if(f){foto=f;ver(f)}}},'Sacar foto'),h('button',{type:'button',onclick:async()=>{const f=(await pedirArchivos($('archivo'),false,'image/*,video/*'))[0];if(f){foto=f;if(/^image/.test(f.type))ver(f);else vf.textContent=f.name}}},'Elegir de la galería')),
    h('div.fila.pie',{},m&&h('button.mal',{onclick:()=>c('borrar')},'Borrar'),h('button',{onclick:()=>c()},'Cancelar'),h('button.fuerte',{onclick:()=>c('ok')},'Guardar'))]);
  if(!r)return;const p=A.p;
  if(r==='borrar'){p.momentos=p.momentos.filter(k=>k.id!==m.id);avisar('Momento borrado','Deshacer',async()=>{p.momentos.push(m);await guardarP();refrescar()},7)}
  else{x.titulo=ti.value.trim()||TIPOS.find(t=>t[0]===x.tipo)[1];x.nota=no.value.trim();if(x.ele==null)x.ele=await M.altitud(x.lat,x.lon).catch(()=>null);if(foto){try{const md=await sumarMedio(foto,{lat:x.lat,lon:x.lon,hora:x.t?x.t*1000:undefined,texto:x.titulo});x.foto=md.id}catch(e){avisar(e.message)}}
    x.lat=+(+x.lat).toFixed(6);x.lon=+(+x.lon).toFixed(6);if(m)Object.assign(m,x);else p.momentos.push({id:nuevoId(),...x})}
  await guardarP();refrescar();if(r==='ok'&&!m)avisar('Momento guardado')}
function refrescar(){if(!A.p)return;armarTraza();pintarEnMapa();if(A.vista==='detalle'||pc.matches&&!['zonas','ajustes','lista'].includes(A.vista))pintarDetalle();if(E3)pines3()}

/* ───────── Fotos y videos ───────── */
function pedirArchivos(i,varios,acepta){return new Promise(ok=>{i.value='';i.multiple=varios;if(acepta!=null)i.accept=acepta;i.onchange=()=>ok([...i.files]);i.oncancel=()=>ok([]);i.click()})}
async function achicar(b,lado,q=.86){const im=await createImageBitmap(b,{imageOrientation:'from-image'}),k=Math.min(1,lado/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.close();return new Promise((o,m)=>c.toBlob(x=>x?o(x):m(Error('foto')),'image/jpeg',q))}
function miniVideo(f){return new Promise(ok=>{const v=document.createElement('video'),fin=b=>{URL.revokeObjectURL(v.src);ok(b)};v.muted=v.playsInline=true;v.preload='auto';v.onloadeddata=()=>{v.currentTime=Math.min(.5,(v.duration||1)/3)};v.onseeked=()=>{const k=Math.min(1,400/Math.max(v.videoWidth,v.videoHeight)),c=document.createElement('canvas');c.width=v.videoWidth*k;c.height=v.videoHeight*k;c.getContext('2d').drawImage(v,0,0,c.width,c.height);c.toBlob(fin,'image/jpeg',.8)};v.onerror=()=>fin(null);setTimeout(()=>fin(null),8000);v.src=URL.createObjectURL(f)})}
async function sumarMedio(f,mas={}){
  const meta=await leerMedio(f,A.p.huso),video=meta.tipo==='video';let blob=f,mini;
  if(video)mini=await miniVideo(f);else{try{mini=await achicar(f,400,.8);if(!ajustes.original||f.type==='image/heic')blob=await achicar(f,2400)}catch{throw Error(`No se pudo abrir ${f.name}. Si es HEIC, pasala a JPG.`)}}
  const m={id:nuevoId(),proyecto:A.p.id,tipo:meta.tipo,blob:new Blob([blob],{type:blob.type||(video?'video/mp4':'image/jpeg')}),mini,nombre:f.name,texto:'',hora:meta.hora,lat:meta.lat,lon:meta.lon,...Object.fromEntries(Object.entries(mas).filter(([,v])=>v!=null))};
  try{await DB.guardar('medios',m)}catch{throw Error('No hay lugar para guardar más. Revisá el espacio en Ajustes.')}A.medios.push(m);return m}
async function sumarFotos(fs){if(!fs.length)return;DB.fijar();let ok=0,sin=0;const quitar=avisar(`Agregando ${fs.length===1?'1 archivo':fs.length+' archivos'}…`,'',null,0);for(const f of fs){try{const m=await sumarMedio(f);ubicarMedio(m);ok++;if(!m.x)sin++}catch(e){avisar(e.message,'',null,8)}}quitar();refrescar();if(ok)avisar((ok===1?'1 agregada':ok+' agregadas')+(sin?`. ${sin===1?'Una no trae':sin+' no traen'} hora ni GPS: abrila${sin>1?'s':''} para ubicarla${sin>1?'s':''} en el mapa`:''),'',null,7)}
async function elegirArchivo(q){const fs=await pedirArchivos($('archivo'),true,q==='fotos'?'image/*,video/*':'');if(q==='fotos')sumarFotos(fs);else importar(fs)}
async function importar(fs){
  let ult;for(const f of fs){try{if(/^(image|video)\//.test(f.type)){if(A.p){await sumarFotos([f]);continue}throw Error('Para agregar fotos, primero abrí un recorrido.')}
      for(const p of await leerArchivo(f)){const ms=p.medios||[];delete p.medios;for(const m of ms){if(m.tipo==='foto')m.mini=await achicar(m.blob,400,.8).catch(()=>null);else m.mini=await miniVideo(m.blob);await DB.guardar('medios',m)}
        p.nombre=String(p.nombre||'Recorrido').slice(0,80);p.momentos=(p.momentos||[]).filter(m=>isFinite(m.lat)&&isFinite(m.lon)).map(m=>({...m,id:m.id||nuevoId(),titulo:String(m.titulo||'Punto').slice(0,60),nota:String(m.nota||''),tipo:TIPOS.some(t=>t[0]===m.tipo)?m.tipo:'nota'}));p.capas=p.capas||[];p.huso=isFinite(p.huso)?p.huso:husoLocal();
        if(p.puntos.length&&p.puntos.filter(x=>x[2]!=null).length<p.puntos.length*.5)await alturasPara(p);await DB.guardarProyecto(p);ult=p;miniatura(p)}}catch(e){avisar(`${f.name}: ${e.message}`,'',null,9)}}
  if(ult){await abrir(ult.id);avisar('Recorrido importado')}}
async function alturasPara(p){let hay=0;const q=[];for(const x of p.puntos){const e=await M.altitud(x[0],x[1]).catch(()=>null);if(e!=null)hay++;q.push([x[0],x[1],e??x[2],x[3],x[4]||0])}if(hay)p.puntos=p.horaEstimada?ponerHoras(q,q[0][3]):q}

/* Visor de fotos */
let vi=0,z=1,dx=0,dy=0;const dedos=new Map();
function visor(i){vi=(i+A.medios.length)%A.medios.length;const m=A.medios[vi],v=$('visor');v.hidden=false;z=1;dx=dy=0;dedos.clear();const e=m.tipo==='video'?h('video',{src:urlDe(m.blob),controls:true,playsinline:true,autoplay:true}):h('img',{src:urlDe(m.blob),alt:m.texto||'Foto del recorrido',draggable:'false'});$('v-caja').replaceChildren(e);
  poner($('v-pie'),h('p',{},h('b',{},m.seg!=null&&A.T?`${etiqueta(m)}, a ${Math.round(A.T.en(m.seg).ele)} m`:etiqueta(m)),m.texto?` ${m.texto}`:''),A.medios.length>1&&h('button',{onclick:()=>visor(vi-1)},'Anterior'),A.medios.length>1&&h('button',{onclick:()=>visor(vi+1)},'Siguiente'),
    h('button',{onclick:async()=>{cerrarVisor();ir('mapa');const q=await elegirLugar('Tocá el lugar de la foto');if(!q)return;m.lat=q.lat;m.lon=q.lon;if(A.T&&(!m.hora||Math.abs(m.hora/1000-A.T.T0)>A.T.DUR+43200))m.hora=undefined;await guardarMedio(m);refrescar();avisar('Foto ubicada')}},m.x?'Cambiar lugar':'Ubicar en el mapa'),
    h('button',{onclick:()=>{cerrarVisor();entregar(m.blob,m.nombre||'foto.jpg')}},'Compartir'),h('button',{onclick:async()=>{cerrarVisor();await DB.borrar('medios',m.id);A.medios=A.medios.filter(k=>k!==m);refrescar();avisar('Borrada','Deshacer',async()=>{await guardarMedio(m);A.medios.push(m);refrescar()},7)}},'Borrar'),h('button',{onclick:cerrarVisor},'Cerrar'));
  if(m.seg!=null&&E3){andar(false);mover(m.seg)}}
const guardarMedio=({x,seg,...m})=>DB.guardar('medios',m),cerrarVisor=()=>{$('visor').hidden=true;$('v-caja').replaceChildren()};
{const c=$('v-caja'),ap=()=>{const e=c.firstChild;if(!e||e.tagName==='VIDEO')return;z=Math.min(8,Math.max(1,z));const mx=c.clientWidth*(z-1)/2,my=c.clientHeight*(z-1)/2;dx=Math.min(mx,Math.max(-mx,dx));dy=Math.min(my,Math.max(-my,dy));e.style.transform=`translate(${dx}px,${dy}px) scale(${z})`},ac=(f,x,y)=>{const r=c.getBoundingClientRect(),X=x-r.left-r.width/2,Y=y-r.top-r.height/2,n=Math.min(8,Math.max(1,z*f)),k=n/z;dx=X-(X-dx)*k;dy=Y-(Y-dy)*k;z=n;ap()};let ini=null,tap=0;
  c.onpointerdown=e=>{if(c.firstChild?.tagName==='VIDEO')return;c.setPointerCapture(e.pointerId);dedos.set(e.pointerId,[e.clientX,e.clientY]);ini=dedos.size===1?[e.clientX,e.clientY,1]:[0,0,0]};
  c.onpointermove=e=>{const a=dedos.get(e.pointerId);if(!a)return;const n=[e.clientX,e.clientY];if(dedos.size===1){if(z>1){dx+=n[0]-a[0];dy+=n[1]-a[1];ap()}}else{const o=[...dedos].find(([k])=>k!==e.pointerId)[1],d0=Math.hypot(a[0]-o[0],a[1]-o[1]);if(d0)ac(Math.hypot(n[0]-o[0],n[1]-o[1])/d0,(n[0]+o[0])/2,(n[1]+o[1])/2)}dedos.set(e.pointerId,n)};
  c.onpointerup=c.onpointercancel=e=>{if(!dedos.delete(e.pointerId)||dedos.size||!ini?.[2])return;const mx=e.clientX-ini[0],my=e.clientY-ini[1];if(Math.hypot(mx,my)<10){const n=Date.now();if(n-tap<350){z>1?(z=1,ap()):ac(2.5,e.clientX,e.clientY);tap=0}else tap=n}else if(z===1&&Math.abs(mx)>60&&Math.abs(mx)>Math.abs(my)*1.5)visor(vi+(mx<0?1:-1))};
  c.addEventListener('wheel',e=>{e.preventDefault();ac(Math.exp(-e.deltaY*(e.deltaMode===1?33:1)*.002),e.clientX,e.clientY)},{passive:false})}
addEventListener('keydown',e=>{if($('visor').hidden)return;if(e.key==='Escape')cerrarVisor();if(e.key==='ArrowLeft')visor(vi-1);if(e.key==='ArrowRight')visor(vi+1)});

/* ───────── Exportar ───────── */
function dialogoExportar(){const p=A.p;let como='compartir';const manda=(f,ext)=>async()=>{$('dlg').close();const q=avisar('Armando el archivo…','',null,0);try{const r=await entregar(await f(),nombreArchivo(p,ext),como);if(r==='descargado')avisar(N?'Quedó en Descargas, carpeta Senderismo Comarcal':'Quedó en tus descargas')}catch(e){avisar('No se pudo armar el archivo: '+e.message)}finally{q()}},con=()=>({...p,puntos:puntosDe(p)});const peso=A.medios.reduce((a,m)=>a+m.blob.size,0);
  const op=(t,d,f,e)=>h('button.mom',{onclick:manda(f,e)},icoEl('compartir',20),h('span',{},h('b',{},t),h('span',{},d)));
  dialogo(c=>[h('h2',{},'Exportar'),N&&opciones([['compartir','Compartir'],['guardar','Guardar en Descargas']],como,v=>como=v),op('Proyecto con fotos (.zip)',`Para abrirlo en otro teléfono con Senderismo Comarcal, con momentos, fotos y videos.${peso?` Pesa unos ${megas(peso)}.`:''}`,()=>aProyecto(con(),A.medios),'zip'),op('GPX','Lo abre casi cualquier app de senderismo o reloj con GPS. Lleva el recorrido y los momentos.',async()=>aGPX(con()),'gpx'),op('KMZ','Para Google Earth, con las fotos adentro.',()=>aKMZ(con(),A.medios.map(m=>({...m,lat:m.x?.lat,lon:m.x?.lon}))),'kmz'),h('p.suave.chico',{style:'margin-top:12px'},'El archivo incluye tu recorrido completo, también donde empieza y termina.'),h('div.fila.pie',{},h('button',{onclick:()=>c()},'Cerrar'))])}

/* ───────── Mapas sin señal ───────── */
let bajando=null;
async function appGuardada(){if(N)return true;try{const r=await navigator.serviceWorker?.getRegistration();return!!r?.active&&(await caches.keys()).some(k=>k.startsWith('comarcal-'))}catch{return false}}
async function pintarZonas(){
  const zs=(await DB.todos('zonas')).sort((a,b)=>b.fecha-a.fecha),e=await DB.espacio(),app=await appGuardada();if(A.vista!=='zonas')return;const c=$('panel');
  c.replaceChildren(h('div.cab',{},h('h1',{},'Mapas sin señal')),h('p.suave',{style:'margin-bottom:16px'},'Descargá la zona antes de salir. En la montaña vas a tener la imagen satelital, el relieve, las curvas de nivel, los senderos y tu ubicación, sin internet.'),h('p.estado'+(app?'':'.falta'),{},app?'La app ya abre sin señal en este dispositivo.':'La app todavía no quedó guardada para abrir sin señal. Dejala abierta unos segundos con internet; si sigue así, abrila con Chrome.'),h('button.fuerte',{ico:'bajar',disabled:!!bajando,style:'width:100%;margin-bottom:18px',onclick:()=>marcar()},'Descargar una zona nueva'));
  if(bajando)c.append(h('div.hoja.zona',{},h('h2',{},bajando.nombre),bajando.barra,bajando.txt,h('div.fila',{},h('button',{onclick:()=>bajando.a.abort()},'Cancelar'))));
  for(const q of zs){const[w,al]=medidas(q.caja);c.append(h('div.hoja.zona',{},h('h2',{},q.nombre),h('p.suave',{},`${Math.round(w/1000)} × ${Math.round(al/1000)} km, ${megas(q.bytes||0)}`),(q.fallas>0||q.sinOSM)&&h('p.chico',{style:'color:var(--mal)'},[q.fallas>0&&`Faltaron ${q.fallas} partes de la imagen o el relieve.`,q.sinOSM&&'Faltaron los senderos.'].filter(Boolean).join(' ')),h('div.fila',{},h('button',{onclick:()=>{mapa.ver(q.caja,0);ir('mapa')}},'Ver'),(q.fallas>0||q.sinOSM)&&h('button',{disabled:!!bajando,onclick:()=>descargar(q)},'Completar'),h('button.mal',{onclick:async()=>{if(await preguntar('¿Borrar este mapa?',`"${q.nombre}" deja de estar disponible sin señal.`,'Borrar',{mal:true})){await M.borrarZona(q.id);pintarZonas()}}},'Borrar'))))}
  if(!zs.length&&!bajando)c.append(h('p.suave',{},'Todavía no hay ninguna zona descargada.'));if(e)c.append(h('p.suave.chico',{style:'margin-top:16px'},`Senderismo Comarcal ocupa ${megas(e.usado)} en este dispositivo.`))}
const cajaMarco=()=>{const r=$('recuadro').getBoundingClientRect(),m=$('mapa').getBoundingClientRect(),a=mapa.map.containerPointToLatLng([r.left-m.left,r.top-m.top]),b=mapa.map.containerPointToLatLng([r.right-m.left,r.bottom-m.top]);return{n:a.lat,s:b.lat,o:a.lng,e:b.lng}};
function marcar(nombre=''){
  if(!navigator.onLine)return avisar('Para descargar un mapa hace falta internet.');ir('mapa');document.body.classList.add('marcando');$('marco').hidden=false;$('z-nombre').value=nombre;if(G.pos)centrar();if(mapa.map.getZoom()>14)mapa.map.setZoom(13,{animate:false});
  const ver=()=>{const c=cajaMarco(),[w,al]=medidas(c),mucho=w*al>5e9;const p=mucho?null:M.pesar(c),ok=p&&p.n<=M.TOPE;$('z-info').textContent=ok?`Mové el mapa para que la zona entre en el recuadro. ${Math.round(w/1000)} × ${Math.round(al/1000)} km, unos ${megas(p.bytes)}.`:'Es demasiado grande para una sola descarga. Acercá el mapa.';$('z-si').disabled=!ok};
  const fin=()=>{mapa.map.off('moveend',ver);$('marco').hidden=true;document.body.classList.remove('marcando')};mapa.map.on('moveend',ver);ver();$('z-no').onclick=()=>{fin();ir('zonas')};$('z-si').onclick=()=>{const c=cajaMarco(),n=$('z-nombre').value.trim()||'Zona del '+new Date().toLocaleDateString('es-AR',{day:'numeric',month:'long'});fin();descargar({nombre:n,caja:c})}}
async function descargar(z){
  if(bajando)return avisar('Ya hay una descarga en marcha.');if(!navigator.onLine)return avisar('Para descargar un mapa hace falta internet.');DB.fijar();bajando={nombre:z.nombre,a:new AbortController(),barra:h('progress',{max:1,value:0}),txt:h('p.chico',{},'Empezando…')};ir('zonas');
  try{const r=await M.bajarZona(z,f=>{bajando.barra.value=f;bajando.txt.textContent=f<.995?`${Math.round(f*100)} %`:'Bajando los senderos…'},bajando.a.signal);bajando=null;avisar(r.fallas?`"${r.nombre}" quedó incompleta. Tocá Completar para bajar lo que falta.`:r.sinOSM?`"${r.nombre}" quedó lista, pero sin los senderos. Podés completarla después.`:`"${r.nombre}" lista para usar sin señal`,'',null,8);mapa.map.fire('moveend')}
  catch(e){bajando=null;avisar(e.name==='AbortError'?'Descarga cancelada':e.message,'',null,8)}if(A.vista==='zonas')pintarZonas()}
async function bajarPara(p){const T=new Traza(p.puntos,p.huso);if(await M.cubierta(T.caja))return avisar('El mapa de este recorrido ya está descargado.');const{cajaDe}=await import('./escena.js'),c=cajaDe(T.caja);if(M.lista(c).length>M.TOPE)return avisar('El recorrido es muy largo para una sola descarga. Bajá zonas más chicas desde "Sin señal".');descargar({nombre:p.nombre,caja:c})}

/* ───────── Ajustes ───────── */
let instalar=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();instalar=e;if(A.vista==='ajustes')pintarAjustes()});addEventListener('appinstalled',()=>{instalar=null});
async function pintarAjustes(){
  const e=await DB.espacio();if(A.vista!=='ajustes')return;const c=$('panel'),inst=matchMedia('(display-mode:standalone)').matches;poner(c,h('div.cab',{},h('h1',{},'Ajustes')),
    !N&&/Android/.test(navigator.userAgent)&&h('div.hoja.grupo',{},h('h2',{},'App para Android'),h('p',{},'Graba con el teléfono bloqueado y prende el GPS cada tanto, para que la batería dure. Los recorridos de acá se pasan con Exportar, Proyecto con fotos.'),h('a.boton',{href:'https://github.com/Juangithub123/recorrido-Laguna/releases/latest',target:'_blank',rel:'noopener'},'Descargar la app')),
    N&&h('div.hoja.grupo',{},h('h2',{},'GPS y batería'),...elegirRitmo(),await avisoBateria()),
    !N&&!inst&&h('div.hoja.grupo',{},h('h2',{},'Instalar la app'),h('p',{},instalar?'Queda en tu pantalla de inicio y abre aunque no haya señal.':'Desde el menú del navegador, elegí "Instalar" o "Agregar a la pantalla de inicio". Queda como una app y abre aunque no haya señal.'),instalar&&h('button.fuerte',{style:'margin-top:12px',onclick:async()=>{instalar.prompt();await instalar.userChoice;instalar=null;pintarAjustes()}},'Instalar')),
    h('div.hoja.grupo',{},h('h2',{},'Pantalla'),opciones([['auto','Según el sol'],['dia','Día'],['noche','Noche']],ajustes.tema,v=>{ajustar('tema',v);tema()}),!N&&llave('Mantenerla encendida al grabar',GPS.puedeBloquear()?'Sin esto, la pantalla se apaga y el GPS se corta.':'Este navegador no lo permite: subí el tiempo de apagado en los ajustes del teléfono.',ajustes.pantalla,v=>ajustar('pantalla',v))),
    !N&&h('div.hoja.grupo',{},h('h2',{},'Ahorro de energía'),h('p.suave.chico',{style:'margin:-8px 0 14px'},'Pantalla negra con lo esencial, sin mapa ni 3D, y el GPS prendido de a ratos.'),h('b',{},'Guardar un punto cada'),opciones([[15,'15 s'],[30,'30 s'],[60,'1 min'],[120,'2 min']],ajustes.cada,v=>ajustar('cada',v)),llave('Ofrecerlo con poca batería','Cuando baja del 25 % mientras grabás.',ajustes.ahorroAuto,v=>ajustar('ahorroAuto',v))),
    h('div.hoja.grupo',{},h('h2',{},'Guía'),rango('Avisar si me alejo más de',ajustes.desvio,20,150,10,v=>v+' m',v=>ajustar('desvio',v),'Bajo bosque cerrado el GPS puede errar 20 o 30 m.'),llave('Aviso con sonido','Además de la vibración.',ajustes.sonido,v=>ajustar('sonido',v))),
    h('div.hoja.grupo',{},h('h2',{},'Fotos y espacio'),llave('Guardar las fotos en tamaño original','Si no, se achican a 2400 píxeles.',ajustes.original,v=>ajustar('original',v)),e&&h('p',{},`Ocupa ${megas(e.usado)}. Quedan ${megas(Math.max(0,e.libre))} disponibles.`),e&&!e.fijo&&!N&&h('p.suave.chico',{style:'margin-top:6px'},'El navegador podría borrar estos datos si al dispositivo le falta lugar. Instalar la app ayuda a evitarlo. Exportá los recorridos que quieras conservar.')),
    h('div.hoja.grupo',{},h('h2',{},'Antes de salir'),h('p',{},'Senderismo Comarcal es una versión de prueba. El GPS puede fallar y la batería se termina: llevá también un mapa u otra forma de orientarte, y avisá a alguien por dónde vas.')),
    h('p.suave.chico',{},M.FUENTES.hd.cred,'. ',M.FUENTES.s2.cred,'. ',M.FUENTES.dem.cred,'. ',M.CRED_OSM,'.'))}

/* ───────── 3D ───────── */
let E3=null,armando=null,t=0,andando=false,mult=300,sigue=false,verMarcas=true,xt=null,exag=1,PS=[];const paisaje={on:!tactil,dens:tactil?25:55,dist:20,cerca:tactil?8:16};
function soltarTres(){andar(false);if(armando)armando.vale=false;armando=null;E3?.tirar();E3=null;PS=[];CL=[];$('pines').textContent='';$('linea').hidden=true;$('aqui').hidden=true;$('t-aviso').textContent='';t=0}
const esperarTres=()=>E3?Promise.resolve():armando?.promesa||Promise.reject();
function abrirTres(){
  if(E3){E3.medir();lineaTiempo();return}if(armando)return;const av=s=>{$('t-aviso').textContent=s};
  if(!A.T||A.T.LARGO<20){$('linea').hidden=true;$('t-aviso').replaceChildren(A.p?'Este recorrido todavía es muy corto para verlo en 3D.':'Elegí un recorrido para verlo en 3D.',h('button',{onclick:()=>ir('lista')},'Ver mis recorridos'));return}
  const yo=armando={vale:true},T=A.T,p=A.p;av('Armando la montaña…');
  yo.promesa=(async()=>{const{crearEscena,cajaDe}=await import('./escena.js'),caja=cajaDe(T.caja);let osm=await M.osmDe(caja).catch(()=>[]);if(!osm.length&&navigator.onLine&&Math.max(...medidas(caja))<3e4)osm=await Promise.race([M.bajarOSM(caja).catch(()=>[]),new Promise(o=>setTimeout(()=>o([]),9000))]);if(!yo.vale)throw 0;
    const e=await crearEscena($('tres'),T,{hd:ajustes.hd,curvas:ajustes.curvas,sombra:ajustes.sombra,exag,osm,lagunas:p.lagunas,aviso:s=>yo.vale&&av(s),primero:s=>{if(!yo.vale)return s.tirar();E3=s;pines3();lineaTiempo();mover(t)}});if(!yo.vale||!e){e?.tirar();throw 0}
    E3=e;armando=null;e.satelital(ajustes.base3==='sat');const otros=(await guardados()).filter(q=>q.id!==p.id&&q.puntos.length>1&&cruzan(res(q).caja,caja)).slice(0,30).map(q=>({p:q.puntos,color:mio(q)?COL.mio:COL.importado}));e.extras(otros,osm);verExtras();puntosClave(osm);$('t-credito').textContent=e.credito();if(paisaje.on&&ajustes.base3==='sat'&&e.tieneSat()){av('Plantando…');await new Promise(o=>setTimeout(o,60));ponerPaisaje()}av(e.cualSat()==='s2'&&navigator.onLine&&ajustes.hd?'No llegó la imagen nítida, se usa la de menor detalle.':'');if(e.cualSat()==='s2')setTimeout(()=>av(''),5000);mover(t)})();
  yo.promesa.catch(e=>{if(!yo.vale)return;armando=null;if(e)av(e.message||'No se pudo armar el 3D.')})}
function ponerPaisaje(){try{E3?.paisaje({...paisaje,on:paisaje.on&&ajustes.base3==='sat'})}catch(e){console.error(e);paisaje.on=false;avisar('El paisaje no entra en este equipo, quedó apagado.')}$('t-aviso').textContent='';if(E3)$('t-credito').textContent=E3.credito()}
function pines3(){for(const q of PS)q.b.remove();PS=[];for(const m of A.p.momentos){if(m.lat==null)continue;const b=h('button.pin3',{hidden:true,'aria-label':m.titulo,onclick:()=>{andar(false);if(m.seg!=null)mover(m.seg);avisar(m.titulo+(m.nota?': '+m.nota:''),'Editar',()=>dialogoMomento(m))}},h('span',{},m.titulo),h('i'));$('pines').append(b);PS.push({b,v:E3.punto(m.lat,m.lon),seg:m.seg??0})}
  A.medios.forEach((m,i)=>{if(!m.x)return;const b=h('button.pin3.ft',{hidden:true,'aria-label':'Foto '+etiqueta(m),onclick:()=>visor(i)},m.mini?h('img',{src:urlDe(m.mini),alt:''}):icoEl('video'));$('pines').append(b);PS.push({b,v:E3.punto(m.x.lat,m.x.lon),seg:m.seg??0,foto:1})});E3.ensuciar()}
let CL=[];const verExtras=()=>{E3?.verExtras(ajustes.otros,ajustes.senderos)};
function puntosClave(osm){CL=[];const o={refugio:0,cumbre:1,camping:2,mirador:3,fuente:4,paso:5},I={cumbre:'mirador',fuente:'agua',refugio:'refugio',camping:'campamento',mirador:'mirador'};for(const e of osm.filter(e=>e.k in o&&(e.n||e.k==='fuente')&&E3.adentro(e.g[0],e.g[1])).sort((a,b)=>o[a.k]-o[b.k]).slice(0,60)){const b=h('div.osm3.osm.'+e.k,{hidden:true},I[e.k]&&icoEl(I[e.k],14),h('span',{},[e.n,e.e&&e.e+' m'].filter(Boolean).join(' ')));$('pines').append(b);CL.push({b,v:E3.punto(e.g[0],e.g[1])})}}
function lineaTiempo(){$('linea').hidden=false;const s=$('perfil').querySelector('svg'),i=$('perfil').querySelector('input');xt=perfil(s,A.T,{marcas:A.p.momentos.map(m=>m.seg).filter(v=>v!=null)});i.max=A.T.DUR;i.oninput=()=>{andar(false);mover(+i.value)};$('t-rap').textContent=mult+'×';
  $('tira').replaceChildren(...A.medios.map((m,k)=>h('button',{'aria-label':'Foto '+etiqueta(m),onclick:()=>visor(k)},m.mini?h('img',{src:urlDe(m.mini),alt:''}):icoEl('video'),h('i',{},etiqueta(m)))));lectura();E3?.medir()}
function lectura(){const T=A.T,q=T.en(t),a=Math.max(0,t-150),b=Math.min(T.DUR,t+150),v=b>a?(T.en(b).d-T.en(a).d)/(b-a)*3.6:0;$('hora').textContent=T.hhmm(t);$('r-alt').textContent=Math.round(q.ele)+' m';$('r-dist').textContent=km(q.d);$('r-vel').textContent=v<.35?'Quieto':v.toFixed(1).replace('.',',')+' km/h';const i=$('perfil').querySelector('input');i.value=t;i.setAttribute('aria-valuetext',`${T.hhmm(t)}, ${Math.round(q.ele)} metros`);if(xt){document.getElementById('cpr')?.setAttribute('width',xt(t));document.getElementById('cur')?.setAttribute('transform',`translate(${xt(t)})`)}
  A.medios.forEach((m,k)=>$('tira').children[k]?.classList.toggle('act',m.seg!=null&&Math.abs(m.seg-t)<120))}
function mover(s){if(!A.T)return;t=Math.min(A.T.DUR,Math.max(0,s));lectura();if(!E3||E3.tomada)return;const a=sigue&&E3.lugar(E3.ahora());E3.ir(t);if(a){const d=E3.lugar(t).sub(a);E3.ctl.target.add(d);E3.cam.position.add(d)}}
function andar(v){if(v&&A.T&&t>=A.T.DUR)mover(0);andando=v;$('t-play').textContent=v?'Pausar':'Recorrer'}
let ant=0;function cuadro(ms){requestAnimationFrame(cuadro);const dt=Math.min(.1,(ms-ant)/1000);ant=ms;if(!E3||A.escena!=='tres'||G.ahorro||document.hidden||E3.tomada||(!pc.matches&&A.vista!=='tres'))return;if(andando){mover(t+dt*mult);if(t>=A.T.DUR)andar(false)}if(!E3.cuadro())return;
  const W=$('tres').clientWidth,H=$('tres').clientHeight,pon=(el,v,x)=>{const[a,b,ok]=E3.proyectar(v);el.hidden=!ok||x;if(ok)el.style.transform=`translate(${a*W}px,${b*H}px)`;return ok&&[a*W,b*H]};pon($('aqui'),E3.lugar(t));const oc=[];
  for(const q of[...PS].sort((a,b)=>Math.abs(a.seg-t)-Math.abs(b.seg-t))){if(!verMarcas){q.b.hidden=true;continue}const xy=pon(q.b,q.v);if(!xy)continue;q.w=q.b.offsetWidth||q.w||44;if(!q.foto)q.w=q.b.firstChild.offsetWidth||q.w;const cerca=oc.find(o=>Math.abs(o.x-xy[0])<(o.f&&q.foto?42:(o.w+q.w)/2+4)&&Math.abs(o.y-xy[1])<(o.f||q.foto?44:26));if(cerca){q.b.hidden=true;if(cerca.f&&q.foto)cerca.n++;continue}q.b.classList.toggle('ya',t>=q.seg-1);oc.push({x:xy[0],y:xy[1],f:q.foto,n:1,b:q.b,w:q.w})}
  for(const q of CL){const xy=verMarcas&&ajustes.senderos&&E3.visible(q.v)?pon(q.b,q.v):null;if(!xy||oc.some(o=>Math.abs(o.x-xy[0]-30)<96&&Math.abs(o.y-xy[1])<24)){q.b.hidden=true;continue}oc.push({x:xy[0]+30,y:xy[1]})}
  for(const o of oc)if(o.f){let u=o.b.querySelector('u');if(o.n>1){if(!u){u=h('u');o.b.append(u)}u.textContent=o.n}else u?.remove()}}
$('t-play').onclick=()=>andar(!andando);$('t-rap').onclick=e=>{mult={60:120,120:300,300:900,900:60}[mult];e.target.textContent=mult+'×'};
$('t-seguir').onclick=e=>{if(!E3)return;sigue=!sigue;e.currentTarget.setAttribute('aria-pressed',sigue);if(sigue){const n=E3.lugar(t),d=E3.cam.position.clone().sub(E3.ctl.target).setLength(13);E3.ctl.target.copy(n);E3.cam.position.copy(n).add(d);E3.ensuciar()}};
$('t-todo').onclick=()=>{sigue=false;$('t-seguir').setAttribute('aria-pressed',false);E3?.encuadre()};$('t-marcas').onclick=e=>{verMarcas=!verMarcas;e.currentTarget.setAttribute('aria-pressed',verMarcas);E3?.ensuciar()};
$('t-capas').onclick=()=>{const p=$('pop');if(!p.hidden)return cerrarPop();let rp=0;const plantar=()=>{clearTimeout(rp);rp=setTimeout(ponerPaisaje,60)};
  p.replaceChildren(h('b',{},'Fondo'),opciones([['sat','Satélite'],['topo','Topográfico']],ajustes.base3,v=>{ajustar('base3',v);E3?.satelital(v==='sat');if(paisaje.on)plantar()}),...relieveCtl(),llave('Otros recorridos y senderos','',ajustes.otros,v=>{ajustar('otros',v);verExtras()}),llave('Refugios, cumbres y agua','',ajustes.senderos,v=>{ajustar('senderos',v);verExtras()}),h('b',{},'Exagerar la altura'),opciones([[1,'Real'],[1.5,'1,5×'],[2,'2×']],exag,v=>{exag=v;const s=t;soltarTres();t=s;cerrarPop();abrirTres()}),llave('Árboles, rocas y agua','Simulados según la imagen y el relieve. Apagalo si va lento.',paisaje.on,v=>{paisaje.on=v;if(v)$('t-aviso').textContent='Plantando…';plantar()}),rango('Densidad',paisaje.dens,5,100,5,v=>v+' %',v=>{paisaje.dens=v;plantar()}),rango('Detalle 3D cerca',paisaje.cerca,0,35,1,v=>v?v+'':'no',v=>{paisaje.cerca=v;plantar()}));p.hidden=false;$('t-capas').setAttribute('aria-expanded',true)};
for(const n of['b-capas','t-capas'])$(n).addEventListener('click',e=>e.stopPropagation());$('escenario').addEventListener('pointerdown',e=>{if(!$('pop').hidden&&!e.target.closest('#pop,#b-capas,#t-capas'))cerrarPop()});

/* ───────── Video ───────── */
$('t-video').onclick=()=>{if(E3?.tieneSat())dialogoVideo();else avisar('Esperá a que termine de armarse la montaña.')};
const vid={preset:'orbita',formato:tactil?'9:16':'16:9',segundos:30,alto:720,luz:'hora',conDatos:true,conMomentos:true,conFotos:true,conTitulo:true};
async function dialogoVideo(){
  if(!E3)return;andar(false);const V=await import('./video.js'),p=A.p,T=A.T;let pre=null,vale=true,ab=null,cuadroV=0;const muestra=h('div.muestra'),barra=h('progress',{max:1,value:0,hidden:true}),txt=h('p.chico.suave',{},'Vista previa');
  const op=alto=>({...vid,alto,titulo:vid.conTitulo?p.nombre:'',medios:A.medios,momentos:p.momentos.filter(m=>m.seg!=null),sinHora:!!p.horaEstimada});
  const parar=()=>{cancelAnimationFrame(cuadroV);pre?.fin();pre=null};let turno=0;
  async function previa(){const mio=++turno;parar();const v=await V.preparar(E3,op(360));if(mio!==turno||!vale){v.fin();return}pre=v;muestra.replaceChildren(v.cv);const t0=performance.now();let ult=0;const paso=n=>{if(pre!==v)return;cuadroV=requestAnimationFrame(paso);if(n-ult<(tactil?66:32))return;ult=n;v.cuadro((Math.max(0,n-t0)/1000)%vid.segundos)};paso(t0)}
  let rb=0;const cambia=(k,v)=>{vid[k]=v;clearTimeout(rb);rb=setTimeout(previa,150)};
  const crear=h('button.fuerte',{onclick:async()=>{parar();turno++;ab=new AbortController();form.inert=true;crear.hidden=true;barra.hidden=false;barra.value=0;const t0=Date.now();try{const r=await V.grabar(E3,op(vid.alto),f=>{barra.value=f;const s=(Date.now()-t0)/f*(1-f)/1000;txt.textContent=`Creando el video, ${Math.round(f*100)} %${f>.04?`. Faltan ${dur(s)}`:''}. Dejá la app abierta.`},ab.signal,cv=>muestra.replaceChildren(cv));
      const nombre=nombreArchivo({nombre:p.nombre+' '+V.PRESETS[vid.preset][0]},r.ext);txt.textContent=`Listo, pesa ${megas(r.blob.size)}.`;muestra.replaceChildren(h('video',{src:urlDe(r.blob),controls:true,playsinline:true,style:'width:100%;max-height:46dvh;border-radius:8px;display:block'}));barra.hidden=true;poner(fila,h('button',{onclick:()=>$('dlg').close()},'Cerrar'),N&&h('button',{onclick:async()=>{await entregar(r.blob,nombre,'guardar');avisar('Quedó en Descargas, carpeta Senderismo Comarcal')}},'Guardar'),h('button.fuerte',{onclick:()=>entregar(r.blob,nombre)},N?'Compartir':tactil?'Compartir o guardar':'Descargar video'))}
    catch(e){if(!vale)return;txt.textContent=e.name==='AbortError'?'':'No se pudo crear el video: '+(e.message||'error del codificador')+'. Probá con menos calidad.';barra.hidden=true;crear.hidden=false}finally{form.inert=false;ab=null}}},'Crear video');
  const fila=h('div.fila.pie',{},h('button',{onclick:()=>ab?ab.abort():$('dlg').close()},'Cancelar'),crear);
  const form=h('div',{},h('b',{},'Cámara'),opciones(Object.entries(V.PRESETS).map(([k,[n,d]])=>[k,h('b',{},n),h('span',{},d)]),vid.preset,v=>cambia('preset',v),'presets'),h('b',{},'Formato'),opciones(Object.entries(V.FORMATOS).map(([k,f])=>[k,f[2]]),vid.formato,v=>cambia('formato',v)),rango('Duración',vid.segundos,10,90,5,v=>v+' s',v=>cambia('segundos',v)),h('b',{},'Calidad'),opciones([[720,'720p'],[1080,'1080p']],vid.alto,v=>vid.alto=v),h('b',{},'Luz'),opciones([['hora','Según la hora'],['dia','Siempre de día']],vid.luz,v=>cambia('luz',v)),llave('Título','',vid.conTitulo,v=>cambia('conTitulo',v)),llave('Datos y perfil','',vid.conDatos,v=>cambia('conDatos',v)),p.momentos.length>0&&llave('Momentos','',vid.conMomentos,v=>cambia('conMomentos',v)),A.medios.some(m=>m.tipo==='foto'&&m.seg!=null)&&llave('Fotos','Aparecen al pasar por su lugar',vid.conFotos,v=>cambia('conFotos',v)));
  const cierre=dialogo(()=>[h('h2',{},'Crear video'),h('div.dosv',{},h('div.muestra',{style:'display:block'},muestra,barra,txt,fila),form)],{ancho:true});previa();await cierre;vale=false;turno++;clearTimeout(rb);ab?.abort();parar();E3?.medir();mover(t)}

/* ───────── Arranque ───────── */
vestir();$('g-flecha').innerHTML=ico('flecha',30);for(const b of document.querySelectorAll('#barra button'))b.onclick=()=>ir(b.dataset.ir);
nombreBase();mapa=crearMapa($('mapa'),()=>noche);mapa.map.on('click',cerrarFicha);tema();mapa.base();setInterval(()=>{if(!document.hidden)tema()},300000);
mapa.map.on('dragstart',()=>{if(siguiendo){siguiendo=false;$('b-yo').setAttribute('aria-pressed',false)}});
mapa.map.on('contextmenu',e=>{if(document.body.classList.contains('marcando')||document.body.classList.contains('eligiendo'))return;const q={lat:e.latlng.lat,lon:e.latlng.lng};if(A.p)dialogoMomento(null,{...q,...(grabando()&&{t:Date.now()/1000|0})});else M.altitud(q.lat,q.lon).then(a=>avisar(`${q.lat.toFixed(5)}, ${q.lon.toFixed(5)}${a!=null?`, a ${Math.round(a)} m`:''}`))});
let mv=0;mapa.map.on('moveend',()=>{clearTimeout(mv);mv=setTimeout(async()=>{if(A.escena!=='mapa'||G.ahorro||document.body.classList.contains('marcando')||mapa.map.getZoom()<11)return;const c=mapa.caja();if(await M.cubierta(c)||!navigator.onLine)mapa.senderos(c,false);else mapa.mirar(c)},900)});
const conexion=()=>{mapa.base();if(!navigator.onLine)avisar('Sin conexión: se usan los mapas descargados.')};addEventListener('online',conexion);addEventListener('offline',conexion);
addEventListener('resize',()=>{pie();if(E3&&A.escena==='tres'&&!E3.tomada)lineaTiempo()});
document.addEventListener('dragover',e=>e.preventDefault());document.addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer.files.length)importar([...e.dataTransfer.files])});
window.launchQueue?.setConsumer(async q=>{const f=await Promise.all((q.files||[]).map(x=>x.getFile()));if(f.length)importar(f)});
(async()=>{
  try{await DB.todos('zonas')}catch{avisar('Este navegador no deja guardar datos (¿modo privado?). Los recorridos se van a perder al cerrar.','',null,0)}
  const zs=await DB.todos('zonas').catch(()=>[]);if(zs.length)mapa.ver(zs.sort((a,b)=>b.fecha-a.fecha)[0].caja,0);tablero();requestAnimationFrame(cuadro);
  if(await GPS.recuperar().catch(()=>false)){A.p=await DB.leer('proyectos',G.id);if(A.p){A.medios=await DB.mediosDe(G.id);armarTraza();pintarEnMapa();mapa.pintarVivo(G.puntos);siguiendo=true;$('b-yo').setAttribute('aria-pressed',true);const u=G.puntos[G.puntos.length-1];if(u)mapa.map.setView([u[0],u[1]],16);if(G.guia==='volver')volver();else if(G.guia){const g=await DB.leer('proyectos',G.guia);if(g){A.guia=new Guia(new Traza(g.puntos,g.huso),g.nombre,g.id);GPS.anotarGuia(g.id,g.puntos);pintarGuia(g.puntos);$('guia').hidden=false;$('g-1').textContent=g.nombre;$('g-2').textContent='Buscando tu ubicación…';if(G.pos)mirarGuia()}}ir('mapa');tablero();avisar(G.estado==='pausado'?'Hay un recorrido en pausa.':'Seguimos grabando tu recorrido.')}else{await GPS.terminar();ir('lista')}}
  else ir('lista');
  if(N){const abre=async()=>{const f=await recibido().catch(()=>null);if(f)importar([f])};N.addListener('recibido',abre);abre();versionNueva().then(v=>v&&avisar(`Hay una versión nueva (${v.nombre}).`,'Descargar',()=>open(v.url,'_blank'),15))}
  else if('serviceWorker'in navigator&&location.protocol.startsWith('http')){const r=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>null);const nueva=w=>{if(navigator.serviceWorker.controller&&!grabando())avisar('Hay una versión nueva.','Actualizar',()=>w.postMessage('ya'),0)};navigator.serviceWorker.ready.then(()=>{if(A.vista==='zonas')pintarZonas()});if(r?.waiting)nueva(r.waiting);r?.addEventListener('updatefound',()=>{const w=r.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed')nueva(w)})});let ya=false,habia=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(habia&&!ya&&!grabando()){ya=true;location.reload()}habia=true})}
})();
/* Botón "atrás" de Android: cierra lo que esté abierto. Devuelve false si no había nada */
function atras(){if($('dlg').open){$('dlg').close();return true}if(!$('visor').hidden){cerrarVisor();return true}if(!$('pop').hidden){cerrarPop();return true}if(!$('ficha').hidden){cerrarFicha();return true}if(document.body.classList.contains('eligiendo')){$('elegir').lastElementChild.click();return true}if(document.body.classList.contains('marcando')){$('z-no').click();return true}
  if(A.vista==='tres'&&A.p){ir('detalle');return true}if(A.vista!=='lista'&&!(A.vista==='mapa'&&grabando())){ir('lista');return true}return false}
window.comarcal={get E3(){return E3},A,G,atras};
