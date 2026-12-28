/* Fotos y videos del recorrido. La página los achica en el teléfono y los manda al Apps Script (servidor/Codigo.gs),
   que los guarda en Drive. Cada uno se ubica por su GPS y, si no tiene, por la hora en que se sacó. */
{
const URL_S=window.SERVIDOR||'',$=i=>document.getElementById(i),FOTO_LADO=2048,FOTO_MAX=1000000,VIDEO_MAX=24e6,VIDEO_SEG=180;
const guarda={get:k=>{try{return localStorage.getItem('rec-'+k)||''}catch{return''}},set:(k,v)=>{try{localStorage.setItem('rec-'+k,v)}catch{}}};
const mini=(id,w)=>`https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`;
let F=[],activa=-1,vista=-1;

/* ── Servidor (mismo método que el Fotolog FAA) ── */
let nCb=0;
const pedir=q=>new Promise((ok,mal)=>{
  const cb='__r'+(++nCb)+Date.now(),s=document.createElement('script'),fin=()=>{clearTimeout(tm);delete window[cb];s.remove()},tm=setTimeout(()=>{fin();mal(Error('red'))},30000);
  window[cb]=j=>{fin();j&&j.ok?ok(j):mal(Error(j&&j.err||'error'))};s.onerror=()=>{fin();mal(Error('red'))};
  s.src=URL_S+'?'+new URLSearchParams({...q,cb});document.head.append(s)});
async function mandar(b){                // texto plano: Apps Script no acepta el pedido previo de permisos del navegador
  let r;try{r=await(await fetch(URL_S,{method:'POST',body:JSON.stringify(b)})).json()}catch(e){
    if(!b.token)throw Error('red');      // no se pudo leer la respuesta: preguntar si llegó
    for(let i=0;i<4;i++){await new Promise(o=>setTimeout(o,3000));try{return await pedir({op:'estado',token:b.token})}catch{}}throw Error('red')}
  if(!r.ok)throw Error(r.err||'error');return r}
const ERR={codigo:'El código no es correcto.','tamaño':'El archivo es demasiado grande.',lleno:'Se llegó al tope de archivos.',ocupado:'Hay varias subidas a la vez. Probá de nuevo.',formato:'Ese formato no se puede subir.',red:'No se pudo subir. Revisá la conexión.'};

/* ── Hora y ubicación ── */
var HUSO = -3;   // si la foto no dice su huso horario, se toma el de Argentina
function horaDelNombre(n) {   // IMG_20261227_171530.jpg, VID-..., PXL_20261227_201530123
  var m = String(n).match(/(20\d\d)[-_]?([01]\d)[-_]?([0-3]\d)[-_ T]+([0-2]\d)[-_.:]?([0-5]\d)[-_.:]?([0-5]\d)/);
  if (!m) return null;
  return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - (/^PXL/i.test(n) ? 0 : HUSO * 36e5);   // los Pixel nombran en UTC
}
function leerFoto(b) {
  var u8 = function (i) { return b[i] & 255; }, out = {};
  if (u8(0) !== 255 || u8(1) !== 216) return out;
  var p = 2;
  while (p + 4 < b.length && u8(p) === 255) {
    var mk = u8(p + 1), len = u8(p + 2) * 256 + u8(p + 3);
    if (mk === 0xE1 && u8(p + 4) === 69 && u8(p + 5) === 120 && u8(p + 6) === 105 && u8(p + 7) === 102) { exif(p + 10); break; }
    if (mk === 0xDA) break;
    p += 2 + len;
  }
  return out;
  function exif(T) {
    var le = u8(T) === 73;
    var n16 = function (i) { return le ? u8(i) + u8(i + 1) * 256 : u8(i) * 256 + u8(i + 1); };
    var n32 = function (i) { return le ? n16(i) + n16(i + 2) * 65536 : n16(i) * 65536 + n16(i + 2); };
    var ifd = function (o) { var r = {}; if (!o || T + o + 2 > b.length) return r; var n = n16(T + o); for (var i = 0; i < n; i++) { var q = T + o + 2 + i * 12; if (q + 12 > b.length) break; r[n16(q)] = q; } return r; };
    var str = function (q) { if (!q) return ''; var n = n32(q + 4), at = n > 4 ? T + n32(q + 8) : q + 8, s = ''; for (var i = 0; i < n && i < 40; i++) { var c = u8(at + i); if (!c) break; s += String.fromCharCode(c); } return s; };
    var rat = function (at) { var d = n32(at + 4); return d ? n32(at) / d : 0; };
    var gms = function (q) { if (!q) return null; var at = T + n32(q + 8); return rat(at) + rat(at + 8) / 60 + rat(at + 16) / 3600; };
    var a = ifd(n32(T + 4)), e = a[0x8769] ? ifd(n32(a[0x8769] + 8)) : {}, g = a[0x8825] ? ifd(n32(a[0x8825] + 8)) : {};
    var m = (str(e[0x9003]) || str(e[0x9004]) || str(a[0x132])).match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
    if (m && +m[1] > 2000) {
      var z = (str(e[0x9011]) || str(e[0x9010])).match(/([+-])(\d\d):?(\d\d)/), h = z ? (z[1] === '-' ? -1 : 1) * (+z[2] + z[3] / 60) : HUSO;
      out.hora = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - h * 36e5;
    }
    var la = gms(g[2]), lo = gms(g[4]);
    if (la !== null && lo !== null && (la || lo)) { out.lat = str(g[1]) === 'S' ? -la : la; out.lon = str(g[3]) === 'W' ? -lo : lo; }
  }
}
function leerVideo(b) {        // MP4/MOV: fecha en moov>mvhd y ubicación en udta>©xyz
  var u8 = function (i) { return b[i] & 255; }, n32 = function (i) { return ((u8(i) << 24) >>> 0) + (u8(i + 1) << 16) + (u8(i + 2) << 8) + u8(i + 3); }, out = {};
  var cajas = function (ini, fin, f) {
    var p = ini;
    while (p + 8 <= fin) {
      var n = n32(p), t = String.fromCharCode(u8(p + 4), u8(p + 5), u8(p + 6), u8(p + 7)), c = 8;
      if (n === 1) { n = n32(p + 8) * 4294967296 + n32(p + 12); c = 16; }
      if (n === 0) n = fin - p;
      if (n < c) break;
      f(t, p + c, Math.min(fin, p + n)); p += n;
    }
  };
  cajas(0, b.length, function (t, i, f) {
    if (t !== 'moov') return;
    cajas(i, f, function (t2, i2, f2) {
      if (t2 === 'mvhd') { var s = u8(i2) === 1 ? n32(i2 + 4) * 4294967296 + n32(i2 + 8) : n32(i2 + 4), ms = (s - 2082844800) * 1000; if (ms > 946684800000) out.hora = ms; }
      if (t2 === 'udta') cajas(i2, f2, function (t3, i3, f3) {
        if (t3 !== '\u00a9xyz') return;
        var s = ''; for (var k = i3 + 4; k < f3 && k < i3 + 60; k++) s += String.fromCharCode(u8(k));
        var m = s.match(/([+-]\d+\.?\d*)([+-]\d+\.?\d*)/); if (m && (+m[1] || +m[2])) { out.lat = +m[1]; out.lon = +m[2]; }
      });
    });
  });
  return out;
}

const cerca=(lat,lon)=>{let m=1e9,k=0;R3.P.forEach((p,i)=>{const d=(p[0]-lat)**2+((p[1]-lon)*.743)**2;if(d<m){m=d;k=i}});return[k,Math.sqrt(m)*111320]};
/* Devuelve {t, v, nota}: segundo del recorrido y punto en la montaña, o null si no hay cómo ubicarla */
function ubicar(f){
  let t=f.hora?f.hora/1000-R3.T0:null;const gps=f.lat!=null&&f.lon!=null&&Math.abs(f.lat+42.0085)<.06&&Math.abs(f.lon+71.6)<.08;
  if(t!=null&&(t<-12*3600||t>R3.DUR+12*3600))t=null;
  if(gps){const[k,d]=cerca(f.lat,f.lon);return{t:t==null?R3.P[k][3]:t,v:R3.punto(f.lat,f.lon,R3.P[k][2]),nota:d>150?'fuera del trazo':'',lejos:d>150}}
  if(t==null)return null;
  return{t,v:R3.lugar(Math.min(R3.DUR,Math.max(0,t))),nota:t<0?'antes de empezar a grabar':t>R3.DUR?'después de terminar':''}}
const tt=f=>Math.min(R3.DUR,Math.max(0,f.u.t));

/* ── Dibujo: pines en la montaña, tira de miniaturas y marcas en el perfil ── */
async function cargar(){
  const j=await pedir({op:'lista'});await R3.listo;$('pfotos').textContent='';$('fotos').textContent='';
  F=j.fotos.map(f=>({...f,u:ubicar(f)})).sort((a,b)=>(a.u?a.u.t:1e9)-(b.u?b.u.t:1e9));activa=-1;
  F.forEach((f,i)=>{
    const img=()=>{const g=new Image();g.alt='';g.loading='lazy';g.referrerPolicy='no-referrer';g.src=mini(f.file,200);return g},cl=f.tipo==='video'?' vid':'';
    const b=document.createElement('button'),s=document.createElement('span');b.className=cl;s.textContent=f.u?R3.hhmm(f.u.t):'¿hora?';b.append(img(),s);
    b.setAttribute('aria-label',(f.tipo==='video'?'Video':'Foto')+' '+s.textContent);b.onclick=()=>abrir(i);$('fotos').append(b);f.b=b;
    if(!f.u)return;const p=document.createElement('button');p.className='pf'+cl;p.hidden=true;p.append(img());p.setAttribute('aria-label',b.getAttribute('aria-label'));p.onclick=()=>abrir(i);$('pfotos').append(p);f.p=p});
  $('fotos').hidden=!F.length;R3.alPerfil();R3.sucio()}
R3.alDibujar=ocup=>{                     // si varias caen en el mismo lugar queda una, con la cantidad
  const vis=[],orden=activa<0?F:[F[activa],...F.filter((_,i)=>i!==activa)];
  for(const f of orden){if(!f.p)continue;const[x,y,z]=R3.px2(f.u.v),junto=vis.find(o=>Math.hypot(o.x-x,o.y-y)<46);
    if(junto&&z<1){junto.n++;f.p.hidden=true;continue}
    R3.poner(f.p,f.u.v,false);if(!f.p.hidden)vis.push({x,y,n:1,p:f.p})}
  for(const o of vis){let b=o.p.querySelector('b');if(o.n>1){if(!b){b=document.createElement('b');o.p.append(b)}b.textContent=o.n}else b?.remove()}};
R3.alPerfil=()=>{const s=$('svg');s.querySelectorAll('.mf').forEach(e=>e.remove());for(const f of F){if(!f.u)continue;const r=document.createElementNS('http://www.w3.org/2000/svg','rect');
  for(const[k,v]of Object.entries({class:'mf',x:R3.xt(tt(f))-1.5,y:R3.alto()-9,width:3,height:9,fill:'#fff'}))r.setAttribute(k,v);s.append(r)}};
R3.alMover=t=>{let k=-1;F.forEach((f,i)=>{if(f.u&&Math.abs(tt(f)-t)<150&&(k<0||Math.abs(tt(f)-t)<Math.abs(tt(F[k])-t)))k=i});if(k===activa)return;
  F[activa]?.b.setAttribute('aria-pressed',false);F[activa]?.p?.classList.remove('act');activa=k;const f=F[k];if(!f)return;
  f.b.setAttribute('aria-pressed',true);f.p?.classList.add('act');$('fotos').scrollTo({left:f.b.offsetLeft-$('fotos').offsetLeft-60})};

/* ── Visor ── */
const visor=document.createElement('div');visor.id='visor';visor.hidden=true;visor.setAttribute('role','dialog');visor.setAttribute('aria-label','Foto');
visor.innerHTML='<div id="vcaja"></div><div id="vpie"><div id="vtxt"></div><button id="v-a">Anterior</button><button id="v-s">Siguiente</button><button id="v-u">Ubicar acá</button><button id="v-o">Ocultar</button><button id="v-x" class="va">Cerrar</button></div>';document.body.append(visor);
function abrir(i){
  if(!F.length)return;const antes=R3.ahora();vista=(i+F.length)%F.length;const f=F[vista],c=$('vcaja');visor.hidden=false;c.textContent='';
  if(f.tipo==='video'){const e=document.createElement('iframe');e.src=`https://drive.google.com/file/d/${encodeURIComponent(f.file)}/preview`;e.allow='autoplay; fullscreen';e.title='Video';c.append(e)}
  else{const e=new Image();e.alt=f.txt||'Foto del recorrido';e.referrerPolicy='no-referrer';e.src=mini(f.file,1600);c.append(e)}
  const x=$('vtxt');x.textContent='';const b=document.createElement('b'),s=document.createElement('span');
  b.textContent=f.u?`${R3.hhmm(f.u.t)} · ${Math.round(R3.en(tt(f)).ele)} m`:'Sin hora';s.textContent=[f.u?.nota,f.n&&'por '+f.n].filter(Boolean).map(v=>' · '+v).join('')+(f.txt?' — '+f.txt:'');x.append(b,s);
  if(f.u&&!f.u.lejos)R3.ir(tt(f));
  const puede=!!guarda.get('codigo');$('v-o').hidden=!puede;$('v-u').hidden=!puede||!!f.u;$('v-u').textContent='Ubicar a las '+R3.hhmm(antes);$('v-u').dataset.t=antes;$('v-x').focus()}
const cerrar=()=>{visor.hidden=true;$('vcaja').textContent=''};
$('v-x').onclick=cerrar;$('v-a').onclick=()=>abrir(vista-1);$('v-s').onclick=()=>abrir(vista+1);
async function editar(q){const x=$('vtxt');try{await mandar({op:'editar',id:F[vista].id,codigo:guarda.get('codigo'),...q});cerrar();cargar().catch(()=>{})}catch(e){x.textContent=e.message==='red'?'No se pudo guardar. Revisá la conexión.':ERR[e.message]||e.message}}
$('v-u').onclick=e=>editar({hora:(R3.T0+ +e.target.dataset.t)*1000});
let seguro=0;$('v-o').onclick=e=>{if(Date.now()-seguro<4000){e.target.textContent='Ocultar';editar({ocultar:1})}else{seguro=Date.now();e.target.textContent='¿Seguro?';setTimeout(()=>e.target.textContent='Ocultar',4000)}};
addEventListener('keydown',e=>{if(visor.hidden)return;if(e.key==='Escape')cerrar();if(e.key==='ArrowLeft')abrir(vista-1);if(e.key==='ArrowRight')abrir(vista+1)});

/* ── Achicar ── */
const a64=b=>new Promise((ok,mal)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=mal;r.readAsDataURL(b)});
async function abrirImg(f){try{return await createImageBitmap(f,{imageOrientation:'from-image'})}catch{const g=new Image();g.src=URL.createObjectURL(f);await g.decode();return g}}
async function foto(f){
  const im=await abrirImg(f);let lado=FOTO_LADO;
  for(;;){const W=im.width,H=im.height,k=Math.min(1,lado/Math.max(W,H)),c=document.createElement('canvas');c.width=Math.round(W*k);c.height=Math.round(H*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    for(const q of[.88,.82,.75,.66]){const b=await new Promise(o=>c.toBlob(o,'image/jpeg',q));if(b&&b.size<=FOTO_MAX)return b}lado*=.8;if(lado<700)throw Error('tamaño')}}
async function video(f,avance){          // los chicos van como están; los grandes se regraban a 720p, en tiempo real
  const m=(f.type||'').split(';')[0];if(f.size<=VIDEO_MAX&&/^video\/(mp4|webm|quicktime|3gpp)$/.test(m))return{b:f,m};
  const v=document.createElement('video');v.playsInline=true;v.src=URL.createObjectURL(f);await new Promise((o,x)=>{v.onloadedmetadata=o;v.onerror=()=>x(Error('formato'))});
  if(!(v.duration<=VIDEO_SEG))throw Error('largo');if(!window.MediaRecorder)throw Error('grande');
  const k=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight)),c=document.createElement('canvas');c.width=2*Math.round(v.videoWidth*k/2);c.height=2*Math.round(v.videoHeight*k/2);
  const g=c.getContext('2d'),st=c.captureStream(30);let ac;try{ac=new AudioContext();const s=ac.createMediaElementSource(v),d=ac.createMediaStreamDestination();s.connect(d);await ac.resume();d.stream.getAudioTracks().forEach(t=>st.addTrack(t))}catch{v.muted=true}
  const tipo=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x)),rec=new MediaRecorder(st,{mimeType:tipo,videoBitsPerSecond:Math.min(3e6,VIDEO_MAX*8*.85/v.duration-1e5),audioBitsPerSecond:96000}),tr=[];
  rec.ondataavailable=e=>e.data.size&&tr.push(e.data);
  await new Promise((ok,mal)=>{const paso=()=>{if(v.ended)return;g.drawImage(v,0,0,c.width,c.height);avance(v.currentTime/v.duration);requestAnimationFrame(paso)};
    rec.onstop=ok;v.onended=()=>rec.stop();v.onerror=()=>mal(Error('formato'));document.addEventListener('visibilitychange',()=>document.hidden?(v.pause(),rec.state==='recording'&&rec.pause()):(rec.state==='paused'&&rec.resume(),v.paused&&!v.ended&&v.play()));
    v.play().then(()=>{rec.start(1000);paso()},mal)});
  ac?.close();const b=new Blob(tr,{type:tipo.split(';')[0]});if(b.size>VIDEO_MAX*1.04)throw Error('grande');return{b,m:b.type}}

/* ── Datos del archivo original, antes de achicarlo (al achicar se pierden) ── */
async function datos(f){
  const esV=/^video\//.test(f.type);let d={};
  try{if(!esV)d=leerFoto(new Uint8Array(await f.slice(0,524288).arrayBuffer()));
    else for(let p=0,n=0;p+8<f.size&&n<200;n++){const h=new DataView(await f.slice(p,p+16).arrayBuffer());let l=h.getUint32(0);const t=String.fromCharCode(...[4,5,6,7].map(i=>h.getUint8(i)));if(l===1)l=h.getUint32(8)*4294967296+h.getUint32(12);if(!l)l=f.size-p;if(l<8)break;
      if(t==='moov'){d=leerVideo(new Uint8Array(await f.slice(p,p+Math.min(l,3e7)).arrayBuffer()));break}p+=l}}catch{}
  if(!d.hora)d.hora=horaDelNombre(f.name);
  if(!d.hora&&!/-WA\d/.test(f.name)){const t=f.lastModified/1000-R3.T0;if(t>-4*3600&&t<R3.DUR){d.hora=f.lastModified;d.aprox=true}}
  return d}

/* ── Formulario para subir ── */
const sub=document.createElement('div');sub.id='subir';sub.hidden=true;sub.setAttribute('role','dialog');sub.setAttribute('aria-label','Sumar fotos');
sub.innerHTML=`<form><h2>Sumar fotos y videos</h2><p>Elegí los originales de la galería: traen la hora, y con eso se ubican solos. Los que llegaron por WhatsApp no la traen; a esos ponesela vos.</p>
<div class="dos"><label>Tu nombre<input id="s-q" type="text" maxlength="20" autocomplete="off"></label><label>Código del grupo<input id="s-c" type="text" maxlength="30" autocomplete="off" autocapitalize="none" spellcheck="false" required></label></div>
<label>Fotos y videos<input id="s-f" type="file" accept="image/*,video/*" multiple></label><div id="s-l" style="display:grid;gap:10px"></div><p id="s-m" role="status"></p>
<div class="bot"><button class="va" id="s-ok" disabled>Subir</button><button type="button" id="s-x">Cerrar</button></div></form>`;document.body.append(sub);
let L=[],subiendo=false;
$('b-foto').onclick=()=>{$('s-q').value=guarda.get('quien');$('s-c').value=guarda.get('codigo');sub.hidden=false};
$('s-x').onclick=()=>{if(subiendo){$('s-m').textContent='Todavía se está subiendo. Esperá a que termine.';return}sub.hidden=true;L=[];$('s-l').textContent='';$('s-f').value='';$('s-m').textContent='';$('s-ok').disabled=true};
const DIA=Math.floor((R3.T0-10800)/86400)*86400+10800;    // medianoche argentina del día del recorrido
$('s-f').onchange=async e=>{
  const fs=[...e.target.files];e.target.value='';
  for(const f of fs){
    const o={f,esV:/^video\//.test(f.type),token:Date.now().toString(36)+Math.random().toString(36).slice(2,8)},r=document.createElement('div');r.className='fila';
    const im=document.createElement(o.esV?'i':'img');if(!o.esV){im.alt='';im.src=URL.createObjectURL(f)}
    const x=document.createElement('div'),n=document.createElement('div'),s=document.createElement('small'),h=document.createElement('input');n.textContent=f.name;n.style.cssText='overflow:hidden;text-overflow:ellipsis;white-space:nowrap';h.type='time';h.setAttribute('aria-label','Hora de '+f.name);x.append(n,s);r.append(im,x,h);$('s-l').append(r);
    o.d=await datos(f);o.s=s;o.h=h;const dice=()=>{const u=ubicar(o.d);s.className=u?'':'mal';s.textContent=u?(o.d.lat!=null&&!u.nota?'Con GPS':u.nota?u.nota[0].toUpperCase()+u.nota.slice(1):`${Math.round(R3.en(Math.min(R3.DUR,Math.max(0,u.t))).ele)} m de altura`)+(o.d.aprox?', hora aproximada':''):o.d.hora?'Es de otro día: poné la hora':'No trae la hora: ponela vos'};
    const u0=ubicar(o.d);if(u0)h.value=R3.hhmm(u0.t);dice();h.oninput=()=>{if(!h.value)return;const[a,b]=h.value.split(':');o.d={...o.d,hora:(DIA+a*3600+b*60)*1000,aprox:false};dice()};L.push(o)}
  $('s-ok').disabled=!L.length;$('s-ok').textContent=L.length?`Subir ${L.length}`:'Subir'};
sub.querySelector('form').onsubmit=async e=>{
  e.preventDefault();if(subiendo||!L.length)return;const codigo=$('s-c').value.trim(),quien=$('s-q').value.trim();guarda.set('quien',quien);subiendo=true;$('s-ok').disabled=true;let bien=0,corta=false;
  for(const o of[...L]){if(corta)break;o.s.className='';try{
      let b,m='image/jpeg';if(o.esV){const r=await video(o.f,p=>o.s.textContent=`Achicando el video… ${Math.round(p*100)}% (dejá esta pantalla abierta)`);b=r.b;m=r.m}else{o.s.textContent='Achicando…';b=await foto(o.f)}
      o.s.textContent=`Subiendo (${b.size>1e6?(b.size/1e6).toFixed(1).replace('.',',')+' MB':Math.round(b.size/1e3)+' KB'})…`;
      await mandar({op:'subir',codigo,quien,tipo:o.esV?'video':'foto',mime:m,datos:await a64(b),hora:o.d.hora||'',lat:o.d.lat??'',lon:o.d.lon??'',token:o.token});
      guarda.set('codigo',codigo);o.s.textContent='Listo';L.splice(L.indexOf(o),1);bien++}
    catch(x){o.s.className='mal';o.s.textContent={largo:'Dura más de 3 minutos: dejalo en la carpeta de Drive.',grande:'No se pudo achicar en este teléfono: dejalo en la carpeta de Drive.'}[x.message]||ERR[x.message]||'No se pudo abrir este archivo.';if(x.message==='codigo'){corta=true;$('s-c').focus()}}}
  subiendo=false;$('s-ok').disabled=!L.length;$('s-ok').textContent=L.length?`Reintentar ${L.length}`:'Subir';$('s-m').textContent=bien?`${bien===1?'Se subió 1':'Se subieron '+bien}.`:'';if(bien)cargar().catch(()=>{})};

/* ── Arranque ── */
if(URL_S){$('b-foto').hidden=false;const ver=()=>cargar().catch(()=>{});ver();setInterval(()=>{if(!document.hidden&&visor.hidden&&sub.hidden)ver()},180000)}
}
