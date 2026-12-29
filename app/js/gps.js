/* Ubicación, grabación y guía. Cada punto se guarda apenas llega: si la app se cierra, el recorrido sigue ahí. */
import{leer,guardar,todos,vaciar,ajustes}from'./datos.js';
import{altitud}from'./mapas.js';
import{dist,rumbo}from'./geo.js';
import{N,aTexto}from'./nativo.js';
export const G={estado:'quieto',puntos:[],pos:null,error:'',inicio:0,largo:0,ahorro:false,rumbo:null,leidas:0,nativo:!!N};
const avisar=n=>dispatchEvent(new CustomEvent('gps',{detail:n}));
let vigia=null,reloj=null,quieren=false,bloqueo=null,corte=0,mirando=false;

let cola=Promise.resolve();
/* ── Pantalla encendida: los navegadores cortan el GPS con la pantalla bloqueada ── */
async function pantalla(){
  const hace=!N&&G.estado==='grabando'&&ajustes.pantalla&&document.visibilityState==='visible';
  try{if(hace&&!bloqueo){bloqueo=await navigator.wakeLock?.request('screen');bloqueo?.addEventListener('release',()=>{bloqueo=null})}else if(!hace&&bloqueo){await bloqueo.release();bloqueo=null}}catch{bloqueo=null}}
export const puedeBloquear=()=>'wakeLock'in navigator;

/* ── Lectura del GPS ── */
const OP={enableHighAccuracy:true,maximumAge:2000,timeout:30000};
function parar(){if(vigia!=null)navigator.geolocation.clearWatch(vigia);vigia=null;clearTimeout(reloj);reloj=null}
function arrancar(){
  parar();if(!('geolocation'in navigator)){G.error='Este dispositivo no tiene GPS disponible.';avisar('error');return}
  if(document.visibilityState!=='visible'&&!quieren)return;
  if(!N&&G.ahorro&&G.estado==='grabando'){const una=()=>navigator.geolocation.getCurrentPosition(p=>{llego(p);reloj=setTimeout(una,ajustes.cada*1000)},e=>{fallo(e);reloj=setTimeout(una,Math.min(ajustes.cada,20)*1000)},{...OP,maximumAge:0});una()}
  else vigia=navigator.geolocation.watchPosition(llego,fallo,OP)}
function fallo(e){G.error=e.code===1?'La ubicación está bloqueada. Permitila en los ajustes del navegador para este sitio.':e.code===3?'Buscando satélites… Ayuda estar a cielo abierto.':'Sin señal de GPS por ahora.';if(e.code===1)parar();avisar('error')}
async function llego(p){
  const c=p.coords;G.error='';G.pos={lat:c.latitude,lon:c.longitude,acc:c.accuracy||30,eleGPS:c.altitude,vel:c.speed,t:Math.round((p.timestamp>1e12&&Math.abs(p.timestamp-Date.now())<864e5?p.timestamp:Date.now())/1000)};
  if(c.heading!=null&&c.speed>.5)G.pos.rumbo=c.heading;
  const este=G.pos,e=await altitud(este.lat,este.lon).catch(()=>null);este.ele=e!=null?e:este.eleGPS;   // el relieve guardado es más parejo que la altura del GPS
  if(!N&&G.estado==='grabando')await sumar(este);avisar('pos')}
async function sumar(q){
  const u=G.puntos[G.puntos.length-1];if(q.acc>60)return;if(u&&q.t<=u[3])return;
  let k=0;if(u){const d=dist(u,[q.lat,q.lon]),dt=q.t-u[3];
    if(corte!==2&&d<Math.max(4,Math.min(20,q.acc*.45))&&dt<60)return;            // vaivén del GPS parado
    if(d/dt>15&&dt<120)return;                                                    // salto imposible a pie
    k=corte||(dt>Math.max(180,(N?ajustes.ritmo:ajustes.cada)*4)?1:0);if(k!==2)G.largo+=d}
  corte=0;const p=[+q.lat.toFixed(6),+q.lon.toFixed(6),q.ele!=null?Math.round(q.ele*10)/10:null,q.t,k];G.puntos.push(p);await guardar('vivo',p).catch(()=>{G.error='No se pudo guardar el punto: revisá el espacio libre.';avisar('error')})}

/* ── Ver mi ubicación sin grabar ── */
export function ubicar(si=true){mirando=si;if(G.estado==='grabando')return;si?arrancar():parar()}
/* ── Grabar ── */
const anotar=()=>guardar('estado',{estado:G.estado,inicio:G.inicio,id:G.id,guia:G.guia,leidas:G.leidas},'grabacion');
export async function empezar(id){await vaciar('vivo');if(N)await N.empezar({intervalo:ajustes.ritmo,desvio:ajustes.desvio,sonido:ajustes.sonido,guia:aTexto(guiaPuntos)});Object.assign(G,{estado:'grabando',puntos:[],inicio:Date.now()/1000|0,largo:0,id,leidas:0,encendido:0});corte=0;await anotar();arrancar();pantalla();avisar('estado')}
export async function pausar(){if(N){await N.pausar();await sincronizar()}G.estado='pausado';corte=2;await anotar();if(!mirando)parar();else arrancar();pantalla();avisar('estado')}
export async function seguir(){if(N)await N.seguir();G.estado='grabando';corte=2;await anotar();arrancar();pantalla();avisar('estado')}
export async function terminar(){const p=G.puntos;if(N){G.estado='quieto';await cola;await N.terminar();await N.vaciar()}   // primero el estado: si no, parecería que Android cortó el servicio y lo volvería a prender
  Object.assign(G,{estado:'quieto',puntos:[],largo:0,ahorro:false});await guardar('estado',null,'grabacion');mirando?arrancar():parar();pantalla();avisar('estado');return p}
export const limpiarVivo=()=>vaciar('vivo');
export function ahorrar(si){G.ahorro=si;if(G.estado==='grabando')arrancar();avisar('ahorro')}
let guiaPuntos=null;
export async function anotarGuia(id,puntos=null){G.guia=id;guiaPuntos=puntos;if(N)await N.ajustar({guia:aTexto(puntos)}).catch(()=>{});if(G.estado!=='quieto')await anotar()}
/* ── App de Android: el servicio graba solo y acá se traen los puntos cuando la app está a la vista ── */
export const sincronizar=()=>N?cola=cola.then(traer).catch(e=>console.error(e)):Promise.resolve();
async function traer(){
  if(G.estado==='quieto')return;const r=await N.leer({desde:G.leidas});G.encendido=r.desde?r.encendido/Math.max(1,Date.now()/1000-r.desde):0;G.error=r.error||'';let nuevos=0;
  for(const l of r.lineas){G.leidas++;const[t,la,lo,e,h,m]=l.split(',');if(t==='C'){corte=2;continue}
    const q={lat:+la,lon:+lo,acc:+m,eleGPS:e?+e:null,t:+h},a=await altitud(q.lat,q.lon).catch(()=>null);q.ele=a??q.eleGPS;
    if(t==='M'){dispatchEvent(new CustomEvent('marca',{detail:q}));continue}
    if(!G.pos||q.t>=G.pos.t)G.pos=q;await sumar(q);nuevos++}
  if(r.lineas.length)await anotar();
  if((r.estado==='pausado'||r.estado==='grabando')&&r.estado!==G.estado){G.estado=r.estado;if(r.estado==='pausado')corte=2;await anotar();avisar('estado')}
  if(r.estado==='parado'&&G.estado==='grabando'&&!r.lineas.length)await N.empezar({continuar:true,intervalo:ajustes.ritmo});   // Android lo había cerrado
  avisar(G.error||!G.pos?'error':'pos')}
if(N)N.addListener('novedad',()=>{if(document.visibilityState==='visible')sincronizar()});
/* Si la app se cerró grabando, retoma */
export async function recuperar(){
  const e=await leer('estado','grabacion').catch(()=>null);if(!e||e.estado==='quieto')return false;const p=await todos('vivo');
  Object.assign(G,{estado:e.estado,inicio:e.inicio,id:e.id,guia:e.guia,leidas:e.leidas||0,puntos:p,largo:p.reduce((a,q,i)=>a+(i&&q[4]!==2?dist(p[i-1],q):0),0)});corte=e.estado==='pausado'?2:0;const u=p[p.length-1];if(u&&!G.pos)G.pos={lat:u[0],lon:u[1],ele:u[2],t:u[3],acc:15};if(e.estado==='grabando')arrancar();pantalla();avisar('estado');await sincronizar();return true}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){if(G.estado==='grabando'||mirando)arrancar();pantalla();sincronizar()}else if(N||G.estado!=='grabando')parar()});
addEventListener('ajuste',e=>{if(e.detail==='pantalla')pantalla();if(N&&['ritmo','desvio','sonido'].includes(e.detail))N.ajustar({intervalo:ajustes.ritmo,desvio:ajustes.desvio,sonido:ajustes.sonido});if(e.detail==='cada'&&G.ahorro)arrancar()});

/* ── Brújula (hacia dónde apunta el teléfono) ── */
let conBrujula=false,ultB=0;
export async function brujula(){
  if(conBrujula)return;conBrujula=true;const D=window.DeviceOrientationEvent;if(!D)return;
  try{if(D.requestPermission&&await D.requestPermission()!=='granted')return}catch{return}
  const f=e=>{const a=e.webkitCompassHeading??(e.absolute&&e.alpha!=null?360-e.alpha:null);if(a==null||G.ahorro)return;const n=Date.now();if(n-ultB<200)return;ultB=n;G.rumbo=(a+(screen.orientation?.angle||0))%360;avisar('rumbo')};
  addEventListener('ondeviceorientationabsolute'in window?'deviceorientationabsolute':'deviceorientation',f)}

/* ── Guía: cuánto falta y si te fuiste del sendero ── */
export class Guia{
  constructor(traza,nombre,id){Object.assign(this,{traza,nombre,id,d:null,fuera:false,malas:0,ultimo:0})}
  mirar(q){
    let c=this.d!=null?this.traza.cercano(q.lat,q.lon,this.d-250,this.d+700):{sep:1e12};if(c.sep>70){const g=this.traza.cercano(q.lat,q.lon);if(g.sep<c.sep-15)c=g}   // en idas y vueltas no salta de un tramo al otro
    this.d=c.d;const lim=ajustes.desvio+Math.min(30,q.acc*.5);let alarma=false;
    if(c.sep>lim)this.malas++;else{this.malas=0;if(c.sep<ajustes.desvio)this.fuera=false}
    if(this.malas>=(G.ahorro?1:2)){this.fuera=true;if(Date.now()-this.ultimo>6e4){this.ultimo=Date.now();alarma=true}}
    const ad=this.traza.aDist(Math.min(this.traza.LARGO,c.d+40));
    return this.info={sep:c.sep,falta:this.traza.LARGO-c.d,sube:this.traza.desnivel(c.i+1).sube,fuera:this.fuera,alarma,lat:c.lat,lon:c.lon,rumbo:this.fuera?rumbo([q.lat,q.lon],[c.lat,c.lon]):rumbo([q.lat,q.lon],[ad.lat,ad.lon]),llego:this.traza.LARGO-c.d<30&&c.sep<40}}
}
let audio;export function alarma(){navigator.vibrate?.([400,150,400,150,400]);if(!ajustes.sonido)return;try{audio=audio||new AudioContext();audio.resume();for(const[i,f]of[880,660,880].entries()){const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.28;o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.5,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+.24);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.25)}}catch{}}
export const prepararSonido=()=>{try{audio=audio||new AudioContext();audio.resume()}catch{}};
