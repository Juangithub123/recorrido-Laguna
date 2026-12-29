/* Video del recorrido: la cámara la mueve un preset y cada cuadro se arma y se codifica en el dispositivo. */
import{km,fecha}from'./geo.js';
export const PRESETS={
  orbita:['Órbita','Gira alrededor de la montaña mientras avanza el trazo'],
  dron:['Dron','Sigue el punto desde atrás y arriba'],
  pov:['POV','A la altura de quien camina, mirando hacia adelante'],
  cenital:['Cenital','Desde arriba, como un mapa vivo'],
  panoramica:['Panorámica','Plano abierto que se acerca despacio'],
  resumen:['Resumen','Panorámica, dron y órbita en un solo video']};
export const FORMATOS={'16:9':[16,9,'Horizontal'],'9:16':[9,16,'Vertical'],'1:1':[1,1,'Cuadrado']};
const suave=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};

/* Recorrido suavizado cada 1/4 de unidad, para que la cámara no tiemble */
function carril(S,radio){
  const{THREE,PT}=S,D=[0];for(let i=1;i<PT.length;i++)D.push(D[i-1]+Math.hypot(PT[i].x-PT[i-1].x,PT[i].z-PT[i-1].z));const L=D[D.length-1]||1,n=Math.min(6000,Math.max(8,Math.ceil(L/.25))),p=[];let k=0;
  for(let i=0;i<=n;i++){const d=i/n*L;while(k<D.length-2&&D[k+1]<d)k++;p.push(PT[k].clone().lerp(PT[k+1]||PT[k],Math.min(1,(d-D[k])/((D[k+1]-D[k])||1))))}
  const v=Math.max(1,Math.round(radio/(L/n)));let a=p;for(let r=0;r<2;r++){const s=[new THREE.Vector3()];for(const q of a)s.push(s[s.length-1].clone().add(q));a=a.map((_,i)=>{const w=Math.min(v,i,n-i);return s[i+w+1].clone().sub(s[i-w]).divideScalar(2*w+1)})}
  return u=>{const x=Math.min(1,Math.max(0,u))*n,i=Math.min(n-1,x|0);return a[i].clone().lerp(a[i+1],x-i)}}

export function crearCamara(S,preset,aspecto){
  const{THREE,altura,W,H}=S,{c,r,az,ex}=S.encuadre(),fino=carril(S,.5),medio=carril(S,2.2),lento=carril(S,7),largo=S.PT.reduce((a,v,i)=>a+(i?v.distanceTo(S.PT[i-1]):0),0)||1,ang=aspecto<1?1.35:1,V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const arriba=(p,h)=>{const x=Math.min(W/2,Math.max(-W/2,p.x)),z=Math.min(H/2,Math.max(-H/2,p.z));let y=altura(x,z);for(const[a,b]of[[.5,0],[-.5,0],[0,.5],[0,-.5]])y=Math.max(y,altura(x+a,z+b));p.y=Math.max(p.y,y+h);return p};
  const orbita=(u,o,vueltas=.62)=>{const a=az-vueltas*Math.PI+o*vueltas*2*Math.PI,m=c.clone().lerp(lento(u),.35),R=r*.92;return[arriba(V(m.x+Math.sin(a)*R*.86,m.y+R*.5,m.z+Math.cos(a)*R*.86),1.2),m]};
  const hacia=(f,u,d)=>{const a=f(Math.max(0,u-d)),b=f(Math.min(1,u+d)),v=b.sub(a);v.y=0;return v.lengthSq()<1e-6?V(0,0,-1):v.normalize()};
  const dron=u=>{const p=medio(u),v=hacia(lento,u,Math.min(.2,6/largo)),q=p.clone().addScaledVector(v,-5.2*ang);q.y=p.y+3.1*ang;return[arriba(q,.9),p.clone().addScaledVector(v,1.2)]};
  const pov=u=>{const p=fino(u),v=hacia(medio,u,Math.min(.1,1.6/largo)),q=p.clone().addScaledVector(v,-.45);q.y=p.y+.2;const m=fino(Math.min(1,u+2/largo)).lerp(p.clone().addScaledVector(v,2.2),.55);m.y=Math.max(m.y,altura(m.x,m.z)+.1);return[arriba(q,.2),m]};
  const cenital=u=>{const p=medio(u),v=hacia(lento,u,Math.min(.2,8/largo)),a=Math.max(9,ex*.55)*ang;return[V(p.x-v.x*.8,p.y+a,p.z-v.z*.8+.4),p]};
  const pano=(u,o)=>{const a=az-.16+o*.32,R=r*(1.18-o*.42),m=c.clone().lerp(medio(u),o*.35);return[arriba(V(m.x+Math.sin(a)*R*.86,m.y+R*.44,m.z+Math.cos(a)*R*.86),1.2),m]};
  const mezcla=(A,B,f)=>[A[0].lerp(B[0],f),A[1].lerp(B[1],f)];
  return(u,o)=>{        // u: avance del recorrido; o: avance del video
    const q=preset==='pov'?pov(u):preset==='dron'?dron(u):preset==='cenital'?cenital(u):preset==='panoramica'?pano(u,o):preset==='resumen'?(o<.3?mezcla(pano(u,o/.3),dron(u),suave((o-.18)/.12)):o<.72?dron(u):mezcla(dron(u),orbita(u,(o-.72)/.28*.6+.35,.5),suave((o-.72)/.14))):orbita(u,o);
    S.cam.fov=preset==='pov'?62:aspecto<1?52:42;S.cam.near=preset==='pov'?.04:.1;S.cam.updateProjectionMatrix();S.cam.position.copy(q[0]);S.cam.up.set(0,1,0);S.cam.lookAt(q[1])}}

/* Plan de tiempo: el trazo avanza parejo por distancia y se detiene un momento en cada foto */
export function plan(S,{segundos,fotos}){
  const T=S.traza,ini=1,fin=1.6,util=Math.max(2,segundos-ini-fin),cada=1.7,max=Math.floor(util*.5/cada);let f=fotos.map(x=>({...x,u:T.LARGO?T.en(x.t).d/T.LARGO:0})).sort((a,b)=>a.u-b.u);
  if(f.length>max)f=Array.from({length:max},(_,i)=>f[Math.floor((i+.5)*f.length/max)]);const anda=util-f.length*cada;let s=ini;const P=[];let u=0;for(const x of f){s+=(x.u-u)*anda;P.push({...x,de:s,a:s+cada});s+=cada;u=x.u}
  return{fotos:P,en(seg){if(seg<ini)return 0;let s=ini,u=0;for(const x of P){const b=s+(x.u-u)*anda;if(seg<b)return u+(seg-s)/anda;if(seg<b+cada)return x.u;s=b+cada;u=x.u}return Math.min(1,u+(seg-s)/anda)}}}

export async function preparar(S,o){
  const[a,b]=FORMATOS[o.formato],corto=o.alto,esc=corto/Math.min(a,b),w=Math.round(a*esc/2)*2,h=Math.round(b*esc/2)*2,cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d',{alpha:false}),T=S.traza,L=T.LARGO||1,q=Math.min(w,h)/720;
  const fotos=[];if(o.conFotos)for(const m of o.medios){if(m.tipo!=='foto'||m.seg==null)continue;try{fotos.push({t:m.seg,im:await createImageBitmap(m.blob,{imageOrientation:'from-image',resizeWidth:Math.min(1400,w),resizeQuality:'high'}),texto:m.texto||''})}catch{}}
  const P=plan(S,{segundos:o.segundos,fotos});S.tomada=true;const antes={r:S.ren.getPixelRatio(),e:S.ctl.enabled,fov:S.cam.fov,near:S.cam.near};S.ctl.enabled=false;S.ren.setPixelRatio(1);S.medir(w,h,false);const camara=crearCamara(S,o.preset,w/h);S.luzFija(o.luz==='dia'?38:null);
  const fnt=(p,t)=>`${p} ${Math.round(t*q)}px Overpass,"Segoe UI",sans-serif`,{min,max}=T.resumen(),marg=36*q;await Promise.all([400,600,800].map(p=>document.fonts.load(`${p} 20px Overpass`).catch(()=>{})));
  const sombra=(si=1)=>{g.shadowColor=si?'rgba(0,0,0,.65)':'transparent';g.shadowBlur=si?12*q:0};let ult=-9;
  function cuadro(seg){
    const u=P.en(seg),e=T.aDist(u*L);S.ir(e.t);if(Math.abs(e.t-ult)>240){ult=e.t;S.sombraYa()}camara(u,Math.min(1,seg/o.segundos));S.dibujar();g.globalAlpha=1;sombra(0);g.drawImage(S.ren.domElement,0,0,w,h);
    const pr=S.proyectar(S.punto(e.lat,e.lon));if(pr[2]&&o.preset!=='pov'){g.beginPath();g.arc(pr[0]*w,pr[1]*h,11*q,0,7);g.fillStyle='#fff';g.fill();g.beginPath();g.arc(pr[0]*w,pr[1]*h,7.5*q,0,7);g.fillStyle='#ff5a1f';g.fill()}
    /* momentos cercanos en el tiempo */
    if(o.conMomentos){g.font=fnt(600,20);g.textAlign='center';g.textBaseline='middle';const oc=[];for(const m of o.momentos){const md=T.en(m.seg).d/L,d=u-md;if(d<-.005||d>(o.preset==='orbita'||o.preset==='panoramica'||o.preset==='resumen'?2:.06))continue;const p=S.proyectar(S.punto(m.lat,m.lon));if(!p[2])continue;const x=p[0]*w,y=p[1]*h-34*q,tw=g.measureText(m.titulo).width/2+10*q;if(oc.some(k=>Math.abs(k[0]-x)<k[2]+tw&&Math.abs(k[1]-y)<32*q))continue;oc.push([x,y,tw]);
      g.globalAlpha=suave((d+.005)*60);g.fillStyle='#fff';g.fillRect(x-q,y,2*q,34*q);g.beginPath();g.roundRect(x-tw,y-15*q,tw*2,30*q,5*q);g.fillStyle='#f3f6f1';g.fill();g.fillStyle='#17231f';g.fillText(m.titulo,x,y+1.5*q)}g.globalAlpha=1}
    /* foto */
    const f=P.fotos.find(x=>seg>=x.de&&seg<x.a);if(f){const k=suave((seg-f.de)/.3)*suave((f.a-seg)/.3),mw=w*(w<h?.8:.5),mh=h*(w<h?.46:.66),z=Math.min(mw/f.im.width,mh/f.im.height)*(.94+.06*k),iw=f.im.width*z,ih=f.im.height*z,x=(w-iw)/2,y=(h-ih)/2-h*.03;g.globalAlpha=k;sombra();g.fillStyle='#fff';g.fillRect(x-8*q,y-8*q,iw+16*q,ih+16*q);sombra(0);g.drawImage(f.im,x,y,iw,ih);if(f.texto){g.font=fnt(600,22);g.textAlign='center';sombra();g.fillStyle='#fff';g.fillText(f.texto.slice(0,60),w/2,y+ih+34*q);sombra(0)}g.globalAlpha=1}
    /* datos y perfil */
    if(o.conDatos){g.textBaseline='alphabetic';g.textAlign='left';const ph=54*q,py=h-marg,pw=w-marg*2,yy=v=>py-(v-min)/Math.max(60,max-min)*ph;const gr=g.createLinearGradient(0,h-190*q,0,h);gr.addColorStop(0,'rgba(10,20,15,0)');gr.addColorStop(1,'rgba(10,20,15,.72)');g.fillStyle=gr;g.fillRect(0,h-190*q,w,190*q);
      const forma=()=>{g.beginPath();g.moveTo(marg,py+6*q);for(let i=0;i<=120;i++)g.lineTo(marg+pw*i/120,yy(T.aDist(L*i/120).ele));g.lineTo(marg+pw,py+6*q);g.closePath()};forma();g.fillStyle='rgba(255,255,255,.3)';g.fill();g.save();g.beginPath();g.rect(marg,0,pw*u,h);g.clip();forma();g.fillStyle='#ff7a48';g.fill();g.restore();
      sombra();g.fillStyle='#fff';g.font=fnt(800,34);const by=py-ph-18*q,hh=o.sinHora?km(u*L):T.hhmm(e.t);g.fillText(hh,marg,by);const x0=marg+g.measureText(hh).width+18*q;g.font=fnt(600,21);g.fillText(`${o.sinHora?'':km(u*L)+'   '}${Math.round(e.ele)} m`,x0,by-1*q);sombra(0)}
    /* título al empezar */
    const k=o.titulo?suave((3-seg)/.6):0;if(k>0){g.globalAlpha=k;g.textAlign='left';g.textBaseline='top';sombra();g.fillStyle='#fff';let tm=50;g.font=fnt(800,tm);while(g.measureText(o.titulo).width>w-marg*2&&tm>22){tm-=2;g.font=fnt(800,tm)}g.fillText(o.titulo,marg,marg);if(!o.sinHora){g.font=fnt(400,24);g.fillText(fecha(T.T0,T.huso),marg,marg+tm*1.15*q)}sombra(0);g.globalAlpha=1}
    g.textAlign='right';g.textBaseline='bottom';g.font=fnt(400,10.5);sombra();g.fillStyle='rgba(255,255,255,.85)';g.fillText(S.credito(),w-8*q,h-5*q,w-16*q);sombra(0)}
  return{cv,w,h,cuadro,fin(){fotos.forEach(f=>f.im.close());S.tomada=false;S.ctl.enabled=antes.e;S.cam.fov=antes.fov;S.cam.near=antes.near;S.ren.setPixelRatio(antes.r);S.luzFija(null);S.medir();S.encuadre()}}}

const pausa=()=>new Promise(o=>setTimeout(o));
async function codificador(w,h,fps,tasa){
  if(!('VideoEncoder'in window))return null;
  for(const[codec,mux]of[['avc1.640028','avc'],['avc1.4d0028','avc'],['avc1.42e028','avc'],['avc1.42e01f','avc'],['avc1.42001f','avc'],['vp09.00.40.08','vp9'],['av01.0.08M.08','av1']])for(const hw of['no-preference','prefer-software']){const c={codec,width:w,height:h,framerate:fps,bitrate:tasa,hardwareAcceleration:hw,...(mux==='avc'&&{avc:{format:'avc'}})};try{if((await VideoEncoder.isConfigSupported(c)).supported)return{c,mux}}catch{}}return null}
export async function grabar(S,o,avance,señal,alPreparar){
  const V=await preparar(S,o),fps=30,N=Math.round(o.segundos*fps),tasa=V.w*V.h>1.5e6?11e6:6e6;alPreparar?.(V.cv);
  try{const K=await codificador(V.w,V.h,fps,tasa);
    if(K){const{Muxer,ArrayBufferTarget}=await import('../lib/mp4-muxer.js'),m=new Muxer({target:new ArrayBufferTarget(),video:{codec:K.mux,width:V.w,height:V.h,frameRate:fps},fastStart:'in-memory'});let er=null;const enc=new VideoEncoder({output:(c,d)=>m.addVideoChunk(c,d),error:e=>{er=e}});enc.configure(K.c);
      for(let i=0;i<N;i++){if(señal.aborted){enc.close();throw new DOMException('','AbortError')}if(er)throw er;V.cuadro(i/fps);const f=new VideoFrame(V.cv,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});enc.encode(f,{keyFrame:i%60===0});f.close();avance((i+1)/N);while(enc.encodeQueueSize>4)await pausa();await pausa()}
      await enc.flush();enc.close();if(er)throw er;m.finalize();return{blob:new Blob([m.target.buffer],{type:'video/mp4'}),ext:'mp4'}}
    if(!window.MediaRecorder||!V.cv.captureStream)throw Error('Este navegador no puede crear videos. Probá con Chrome.');   // plan B: en tiempo real
    const st=V.cv.captureStream(0),tr=st.getVideoTracks()[0],mime=['video/mp4','video/webm;codecs=vp9','video/webm'].find(t=>MediaRecorder.isTypeSupported(t)),rec=new MediaRecorder(st,{mimeType:mime,videoBitsPerSecond:tasa}),ch=[];rec.ondataavailable=e=>ch.push(e.data);const fin=new Promise(o=>rec.onstop=o);rec.start();const t0=performance.now();
    for(let i=0;i<N;i++){if(señal.aborted){rec.stop();throw new DOMException('','AbortError')}V.cuadro(i/fps);tr.requestFrame?.();avance((i+1)/N);const falta=t0+(i+1)*1000/fps-performance.now();await new Promise(o=>setTimeout(o,Math.max(0,falta)))}
    rec.stop();await fin;return{blob:new Blob(ch,{type:mime}),ext:mime.includes('mp4')?'mp4':'webm'}}
  finally{V.fin()}}
