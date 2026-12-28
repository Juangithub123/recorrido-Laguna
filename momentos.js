/* Tocar el sendero lleva el punto ahí. Con el servidor actualizado, además se cargan momentos que ve todo el grupo. */
{
const $=i=>document.getElementById(i),R3=window.R3;
const fin=t=>Math.min(R3.DUR,Math.max(0,t));
const AR=3*3600,DIA=Math.floor((R3.T0-AR)/86400)*86400+AR;            // medianoche argentina del día del recorrido
const aSeg=h=>{const[a,b]=h.split(':').map(Number);let t=DIA+a*3600+b*60-R3.T0;if(t<-43200)t+=86400;return t};
let servidor=false,firma='',edita=null,tBase=0,hBase='',token='',reloj,seguro=0;

/* ── Tocar el sendero ── */
const aca=$('b-aca');let ini=null;
const esconder=()=>{aca.hidden=true;clearTimeout(reloj)};
R3.listo.then(()=>{
  const c=R3.lienzo;
  c.addEventListener('pointerdown',e=>{ini=e.isPrimary&&e.button===0?{x:e.clientX,y:e.clientY,a:Date.now()}:null});
  c.addEventListener('pointerup',e=>{
    if(!ini||!e.isPrimary||Date.now()-ini.a>600||Math.hypot(e.clientX-ini.x,e.clientY-ini.y)>8)return;
    const r=c.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,t=R3.cerca(x,y);if(t==null)return esconder();
    R3.ir(t);if(!servidor)return;
    aca.textContent='+ Momento a las '+R3.hhmm(t);aca.hidden=false;aca.style.left=Math.min(r.width-110,Math.max(110,x))+'px';aca.style.top=Math.max(64,y)+'px';
    aca.onclick=()=>abrir(null,t);clearTimeout(reloj);reloj=setTimeout(esconder,7000)});
  R3.controles.addEventListener('start',esconder)});
$('t').addEventListener('input',esconder);$('play').addEventListener('click',esconder);

/* ── Los que vienen del servidor ── */
R3.alLista=j=>{
  if(!j.momentos)return;servidor=true;$('b-mom').hidden=false;
  const f=JSON.stringify(j.momentos);if(f===firma)return;firma=f;
  R3.momentos(j.momentos.map(m=>({id:m.id,t:fin(m.hora/1000-R3.T0),titulo:m.titulo,nota:[m.nota,m.n&&'por '+m.n].filter(Boolean).join(' · ')||'momento del grupo',dato:m})))};

/* ── Formulario ── */
const dlg=document.createElement('div');dlg.id='mom';dlg.hidden=true;dlg.setAttribute('role','dialog');dlg.setAttribute('aria-labelledby','m-h');
dlg.innerHTML=`<form><h2 id="m-h"></h2>
<label>Qué pasó<input id="m-t" type="text" maxlength="40" required autocomplete="off"></label>
<label>Detalle (opcional)<input id="m-n" type="text" maxlength="120" autocomplete="off"></label>
<label>Hora<input id="m-ho" type="time" required></label>
<div class="dos"><label>Tu nombre<input id="m-q" type="text" maxlength="20" autocomplete="off"></label><label>Código del grupo<input id="m-c" type="text" maxlength="30" required autocomplete="off" autocapitalize="none" spellcheck="false"></label></div>
<p id="m-m" role="status"></p>
<div class="bot"><button class="va" id="m-ok">Guardar</button><button type="button" id="m-x">Cerrar</button><button type="button" id="m-b">Borrar</button></div></form>`;document.body.append(dlg);
function abrir(m,t){
  esconder();edita=m;tBase=Math.round(m?m.t:t);hBase=R3.hhmm(tBase);token=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  $('m-h').textContent=m?'Editar momento':'Nuevo momento';$('m-t').value=m?m.titulo:'';$('m-n').value=m?m.dato.nota:'';$('m-ho').value=hBase;
  $('m-q').value=R3.srv.guarda.get('quien');$('m-q').parentElement.hidden=!!m;$('m-c').value=R3.srv.guarda.get('codigo');$('m-m').textContent='';
  $('m-b').hidden=!m;$('m-b').textContent='Borrar';seguro=0;$('m-ok').disabled=false;dlg.hidden=false;$('m-t').focus()}
const cerrar=()=>{dlg.hidden=true};
async function guardar(q){
  const codigo=$('m-c').value.trim();if(!codigo){$('m-m').textContent='Falta el código del grupo.';$('m-c').focus();return}
  $('m-ok').disabled=$('m-b').disabled=true;$('m-m').textContent='Guardando…';
  try{
    await R3.srv.mandar({op:'momento',codigo,...q});R3.srv.guarda.set('codigo',codigo);cerrar();
    if(!q.ocultar)R3.ir(q.hora/1000-R3.T0+1);
    R3.srv.cargar().catch(()=>{})}
  catch(e){$('m-m').textContent=e.message==='red'?'No se pudo guardar. Revisá la conexión.':R3.srv.ERR[e.message]||e.message}
  $('m-ok').disabled=$('m-b').disabled=false}
dlg.querySelector('form').onsubmit=e=>{
  e.preventDefault();const h=$('m-ho').value,t=h===hBase?tBase:aSeg(h);
  if(t<-60||t>R3.DUR+60){$('m-m').textContent=`El recorrido fue de ${R3.hhmm(0)} a ${R3.hhmm(R3.DUR)}.`;return}
  const quien=$('m-q').value.trim();if(!edita)R3.srv.guarda.set('quien',quien);
  guardar({...(edita?{id:edita.id}:{token,quien}),titulo:$('m-t').value.trim(),nota:$('m-n').value.trim(),hora:Math.round((R3.T0+fin(t))*1000)})};
$('m-x').onclick=cerrar;
$('m-b').onclick=e=>{if(Date.now()-seguro<4000)guardar({id:edita.id,ocultar:1});else{seguro=Date.now();e.target.textContent='¿Seguro?';setTimeout(()=>e.target.textContent='Borrar',4000)}};
addEventListener('keydown',e=>{if(!dlg.hidden&&e.key==='Escape')cerrar()});
R3.alEditar=m=>abrir(m);$('b-mom').onclick=()=>abrir(null,R3.ahora());
}
