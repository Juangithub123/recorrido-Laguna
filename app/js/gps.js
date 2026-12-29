/* Ubicación, grabación y guía. Cada punto se guarda apenas llega: si la app se cierra, el recorrido sigue ahí. */
import{leer,guardar,todos,vaciar,ajustes}from'./datos.js';
import{altitud}from'./mapas.js';
import{dist,rumbo}from'./geo.js';
export const G={estado:'quieto',puntos:[],pos:null,error:'',inicio:0,largo:0,ahorro:false,rumbo:null,largoGPS:0};
const avisar=n=>dispatchEvent(new CustomEvent('gps',{detail:n}));
let vigia=null,reloj=null,quieren=false,bloqueo=null,corte=0,mirando=false;

/* ── Pantalla encendida: los navegadores cortan el GPS con la pantalla bloqueada ── */
async function pantalla(){
  const hace=G.estado==='grabando'&&ajustes.pantalla&&document.visibilityState==='visible';
  try{if(hace&&!bloqueo){bloqueo=await navigator.wakeLock?.request('screen');bloqueo?.addEventListener('release',()=>{bloqueo=null})}else if(!hace&&bloqueo){await bloqueo.release();bloqueo=null}}catch{bloqueo=null}}
export const puedeBloquear=()=>'wakeLock'in navigator;

/* ── Lectura del GPS ── */
const OP={enableHighAccuracy:true,maximumAge:2000,timeout:30000};
function parar(){if(vigia!=null)navigator.geolocation.clearWatch(vigia);vigia=null;clearTimeout(reloj);reloj=null}
function arrancar(){
  parar();if(!('geolocation'in navigator)){G.error='Este dispositivo no tiene GPS disponible.';avisar('error');return}
  if(document.visibilityState!=='visible'&&!quieren)return;
  if(G.ahorro&&G.estado==='grabando'){const una=()=>navigator.geolocation.getCurrentPosition(p=>{llego(p);reloj=setTimeout(una,ajustes.cada*1000)},e=>{fallo(e);reloj=setTimeout(una,Math.min(ajustes.cada,20)*1000)},{...OP,maximumAge:0});una()}
  else vigia=navigator.geolocation.watchPosition(llego,fallo,OP)}
function fallo(e){G.error=e.code===1?'La ubicación está bloqueada. Permitila en los ajustes del navegador para este sitio.':e.code===3?'Buscando satélites… Ayuda estar a cielo abierto.':'Sin señal de GPS por ahora.';if(e.code===1)parar();avisar('error')}
async function llego(p){
  const c=p.coords;G.error='';G.pos={lat:c.latitude,lon:c.longitude,acc:c.accuracy||30,eleGPS:c.altitude,vel:c.speed,t:Math.round((p.timestamp>1e12&&Math.abs(p.timestamp-Date.now())<864e5?p.timestamp:Date.now())/1000)};
  if(c.heading!=null&&c.speed>.5)G.pos.rumbo=c.heading;
  const este=G.pos,e=await altitud(este.lat,este.lon).catch(()=>null);este.ele=e!=null?e:este.eleGPS;   // el relieve guardado es más parejo que la altura del GPS
  if(G.estado==='grabando')await sumar(este);avisar('pos')}
async function sumar(q){
  const u=G.puntos[G.puntos.length-1];if(q.acc>60)return;if(u&&q.t<=u[3])return;
  let k=0;if(u){const d=dist(u,[q.lat,q.lon]),dt=q.t-u[3];
    if(corte!==2&&d<Math.max(4,Math.min(20,q.acc*.45))&&dt<60)return;            // vaivén del GPS parado
    if(d/dt>15&&dt<120)return;                                                    // salto imposible a pie
    k=corte||(dt>Math.max(180,ajustes.cada*4)?1:0);if(k!==2)G.largo+=d}
  corte=0;const p=[+q.lat.toFixed(6),+q.lon.toFixed(6),q.ele!=null?Math.round(q.ele*10)/10:null,q.t,k];G.puntos.push(p);await guardar('vivo',p).catch(()=>{G.error='No se pudo guardar el punto: revisá el espacio libre.';avisar('error')})}

/* ── Ver mi ubicación sin grabar ── */
export function ubicar(si=true){mirando=si;if(G.estado==='grabando')return;si?arrancar():parar()}
/* ── Grabar ── */
const anotar=()=>guardar('estado',{estado:G.estado,inicio:G.inicio,id:G.id,guia:G.guia},'grabacion');
export async function empezar(id){await vaciar('vivo');Object.assign(G,{estado:'grabando',puntos:[],inicio:Date.now()/1000|0,largo:0,id});corte=0;await anotar();arrancar();pantalla();avisar('estado')}
export async function pausar(){G.estado='pausado';corte=2;await anotar();if(!mirando)parar();else arrancar();pantalla();avisar('estado')}
export async function seguir(){G.estado='grabando';corte=2;await anotar();arrancar();pantalla();avisar('estado')}
export async function terminar(){const p=G.puntos;Object.assign(G,{estado:'quieto',puntos:[],largo:0,ahorro:false});await guardar('estado',null,'grabacion');mirando?arrancar():parar();pantalla();avisar('estado');return p}
export const limpiarVivo=()=>vaciar('vivo');
export function ahorrar(si){G.ahorro=si;if(G.estado==='grabando')arrancar();avisar('ahorro')}
export async function anotarGuia(id){G.guia=id;if(G.estado!=='quieto')await anotar()}
/* Si la app se cerró grabando, retoma */
export async function recuperar(){
  const e=await leer('estado','grabacion').catch(()=>null);if(!e||e.estado==='quieto')return false;const p=await todos('vivo');
  Object.assign(G,{estado:e.estado,inicio:e.inicio,id:e.id,guia:e.guia,puntos:p,largo:p.reduce((a,q,i)=>a+(i&&q[4]!==2?dist(p[i-1],q):0),0)});corte=e.estado==='pausado'?2:0;if(e.estado==='grabando')arrancar();pantalla();avisar('estado');return true}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){if(G.estado==='grabando'||mirando)arrancar();pantalla()}else if(G.estado!=='grabando')parar()});
addEventListener('ajuste',e=>{if(e.detail==='pantalla')pantalla();if(e.detail==='cada'&&G.ahorro)arrancar()});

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
