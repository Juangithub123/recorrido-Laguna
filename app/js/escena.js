/* La montaña en 3D para cualquier recorrido. Se arma con lo guardado en el dispositivo o con internet. */
import{tesela,imagen,FUENTES,TONOS}from'./mapas.js';
import{R,mx,my,sol as solEn,agrandar,medidas}from'./geo.js';
import{crearPaisaje}from'./paisaje.js';
let libs;
const guion=u=>new Promise((ok,mal)=>{const s=document.createElement('script');s.src=u;s.onload=ok;s.onerror=()=>mal(Error('No se pudo cargar el 3D.'));document.head.append(s)});
export const librerias=()=>libs||(libs=(async()=>{for(const f of['three.min','OrbitControls','LineSegmentsGeometry','LineGeometry','LineMaterial','LineSegments2','Line2'])await guion(`lib/${f}.js`)})().catch(e=>{libs=null;throw e}));
/* Recorta un polígono [x,z] al bloque de montaña */
export function recortar(p,W,H){for(const[e,l,s]of[[0,-W/2,1],[0,W/2,-1],[1,-H/2,1],[1,H/2,-1]]){const o=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],A=(a[e]-l)*s>=0,B=(b[e]-l)*s>=0;if(A)o.push(a);if(A!==B){const f=(l-a[e])/(b[e]-a[e]);o.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f])}}p=o}
  if(p.length>2&&p[0][0]===p[p.length-1][0]&&p[0][1]===p[p.length-1][1])p=p.slice(0,-1);return p}
/* Altura aproximada del límite del bosque según la latitud, respecto de los 1500 m de la Comarca Andina */
const limite=lat=>{const a=Math.abs(lat),T=lat<0?[[0,3900],[25,3900],[42,1500],[55,600]]:[[0,3900],[30,3900],[45,2300],[60,1000],[70,250]];let i=0;while(i<T.length-2&&a>T[i+1][0])i++;return Math.max(200,T[i][1]+(T[i+1][1]-T[i][1])*Math.min(1,(a-T[i][0])/(T[i+1][0]-T[i][0])))/1500};
export function cajaDe(c){const[a,b]=medidas(c),g=agrandar(c,Math.max(1100,Math.max(a,b)*.24)),[w,h]=medidas(g),l=Math.max(w,h,3400),dx=(Math.max(w,l*.62)-w)/2,dy=(Math.max(h,l*.62)-h)/2,ky=1/111320,kx=ky/Math.cos((c.s+c.n)/2*R);return{s:g.s-dy*ky,n:g.n+dy*ky,o:g.o-dx*kx,e:g.e+dx*kx}}

const CIELO=[[-14,'#1c2740','#8fa3cf',.0,.62],[-6,'#3d4a6b','#a3acd0',.0,.62],[-1,'#8d7f9a','#c3b2c4',.05,.55],[4,'#dba287','#ffd9b8',.75,.5],[12,'#b9cfcf','#ffeedd',1.05,.52],[40,'#a3cbd8','#ffffff',1.2,.55]];

export async function crearEscena(caja,traza,op){
  await librerias();const THREE=window.THREE,movil=matchMedia('(pointer:coarse)').matches,aviso=op.aviso||(()=>{});
  const C=cajaDe(traza.caja),lat0=(C.s+C.n)/2,lon0=(C.o+C.e)/2,X0=mx(lon0),Y0=(my(C.n)+my(C.s))/2,M=40075016.686*Math.cos(lat0*R),ANCHO=(mx(C.e)-mx(C.o))*M,ALTO=(my(C.s)-my(C.n))*M;
  const K=90/Math.max(ANCHO,ALTO),Ky=K*op.exag,W=ANCHO*K,H=ALTO*K,px=lon=>(mx(lon)-X0)*M*K,pz=lat=>(my(lat)-Y0)*M*K;
  let ren;try{ren=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'})}catch{throw Error('Este navegador no puede mostrar 3D.')}
  ren.setPixelRatio(Math.min(devicePixelRatio,movil?1.5:2));ren.outputEncoding=THREE.sRGBEncoding;ren.shadowMap.enabled=true;ren.shadowMap.type=THREE.PCFSoftShadowMap;ren.shadowMap.autoUpdate=false;caja.prepend(ren.domElement);
  const esc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(42,1,.1,600),ctl=new THREE.OrbitControls(cam,ren.domElement);
  Object.assign(ctl,{enableDamping:true,dampingFactor:.08,maxPolarAngle:1.5,minDistance:1.2,maxDistance:200});
  const luz=new THREE.DirectionalLight(0xffffff,1),amb=new THREE.HemisphereLight(0xffffff,0x55604f,.6);luz.castShadow=true;const sm=movil?1024:2048;luz.shadow.mapSize.set(sm,sm);luz.shadow.normalBias=.25;luz.shadow.bias=-.0006;
  Object.assign(luz.shadow.camera,{left:-66,right:66,top:66,bottom:-66,near:1,far:290});esc.add(luz,luz.target,amb);
  let sucio=true,vivo=true,altura=null,terreno,tex=null,t=0,medioY=0,cual='';const cred=new Set();

  /* ── Mosaicos ── */
  async function mosaico(c,z,crudo,texto){
    const n=256*2**z,x0=Math.floor((X0-ANCHO/2/M)*n),y0=Math.floor((Y0-ALTO/2/M)*n),w=Math.ceil(ANCHO/M*n),h=Math.ceil(ALTO/M*n),cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d',{willReadFrequently:!!crudo}),cola=[];
    for(let x=x0>>8;x<=x0+w>>8;x++)for(let y=y0>>8;y<=y0+h>>8;y++)cola.push([x,y]);const T=cola.length;let ya=0,mal=0;
    const uno=async()=>{for(let q;(q=cola.pop())&&vivo;){const[x,y]=q;if(crudo){const b=await tesela(c,z,x,y);if(b){const im=await createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'});g.drawImage(im,x*256-x0,y*256-y0)}else mal++}
      else{const r=await imagen(c,z,x,y);if(r)g.drawImage(r.im,r.sx,r.sy,r.l,r.l,x*256-x0,y*256-y0,256,256);else mal++}aviso(`${texto} ${Math.round(++ya/T*100)} %`);if(c==='hd'&&mal>2)return}};
    await Promise.all(Array.from({length:8},uno));return{cv,g,w,h,mal:mal/T}}
  const nivel=(lado,max)=>{let z=max;while(z>7&&Math.max(ANCHO,ALTO)/M*256*2**z>lado)z--;return z};

  /* ── Relieve ── */
  async function relieve(){
    let m;for(let z=nivel(1100,FUENTES.dem.max);z>=8;z--){m=await mosaico('dem',z,true,'Armando el relieve…');if(m.mal<.02)break;if(!vivo)return}
    if(m.mal>.5)throw Object.assign(Error('No hay relieve guardado de esta zona. Conectate a internet o descargá el mapa antes de salir.'),{sinMapa:1});
    cred.add(FUENTES.dem.cred);const{g,w,h}=m,d=g.getImageData(0,0,w,h).data,E=new Float32Array(w*h);let ult=0;for(let i=0;i<E.length;i++)E[i]=d[i*4+3]?ult=d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768:ult;
    const leer=(u,v)=>{const x=Math.min(w-1.001,Math.max(0,u*w-.5)),y=Math.min(h-1.001,Math.max(0,v*h-.5)),i=x|0,j=y|0,a=x-i,b=y-j,k=j*w+i;return(E[k]*(1-a)+E[k+1]*a)*(1-b)+(E[k+w]*(1-a)+E[k+w+1]*a)*b};
    const nx=Math.round((movil?210:320)*Math.min(1,W/H)),nz=Math.round(nx*ALTO/ANCHO),geo=new THREE.PlaneGeometry(W,H,nx,nz).rotateX(-Math.PI/2),p=geo.attributes.position,Z=new Float32Array((nx+1)*(nz+1));let min=1e9,max=-1e9;
    for(let j=0,k=0;j<=nz;j++)for(let i=0;i<=nx;i++,k++){const e=leer(i/nx,j/nz);Z[k]=e;if(e<min)min=e;if(e>max)max=e}
    const piso=min;for(let k=0;k<Z.length;k++){Z[k]=(Z[k]-piso)*Ky+2;p.setY(k,Z[k])}geo.computeVertexNormals();
    altura=(x,z)=>{const u=Math.min(nx-.001,Math.max(0,(x/W+.5)*nx)),v=Math.min(nz-.001,Math.max(0,(z/H+.5)*nz)),i=u|0,j=v|0,a=u-i,b=v-j,s=nx+1,k=j*s+i;return a+b<=1?Z[k]+(Z[k+1]-Z[k])*a+(Z[k+s]-Z[k])*b:Z[k+s+1]+(Z[k+s]-Z[k+s+1])*(1-a)+(Z[k+1]-Z[k+s+1])*(1-b)};
    const T=TONOS.dia.map(([a,c])=>[a,new THREE.Color(c[0]/255,c[1]/255,c[2]/255).convertSRGBToLinear().multiplyScalar(.55)]),col=new Float32Array(p.count*3),q=new THREE.Color();
    for(let k=0;k<p.count;k++){const e=(Z[k]-2)/Ky+piso;let i=0;while(i<T.length-2&&e>T[i+1][0])i++;q.copy(T[i][1]).lerp(T[i+1][1],Math.min(1,Math.max(0,(e-T[i][0])/(T[i+1][0]-T[i][0]))));q.toArray(col,k*3)}geo.setAttribute('color',new THREE.BufferAttribute(col,3));
    const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),lado=Math.max(ANCHO,ALTO),[a1,a2]=lado<5000?[20,100]:lado<16000?[50,250]:[100,500];
    const u={curvas:{value:op.curvas/100},rel:{value:op.sombra/100},sat:{value:0},pasoC:{value:new THREE.Vector3(a1*Ky,a2*Ky,2-piso*Ky)}};
    mat.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
      s.vertexShader='varying float vE;varying vec3 vNo;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvE=position.y;vNo=normal;');
      s.fragmentShader=`varying float vE;varying vec3 vNo;uniform float curvas,rel,sat;uniform vec3 pasoC;
float cv(float p){float e=(vE-pasoC.z)/p,w=fwidth(e);return (1.-smoothstep(0.,1.4,abs(fract(e-.5)-.5)/w))*(1.-smoothstep(.25,.6,w))*smoothstep(.0002,.002,w);}
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
{float l=dot(normalize(vNo),vec3(-.5,.7071,-.5))-.7071;diffuseColor.rgb*=clamp(1.+l*rel*(l<0.?1.5:1.1),.15,1.9);
float k=curvas*max(cv(pasoC.x)*.3,cv(pasoC.y)*.65);diffuseColor.rgb=mix(diffuseColor.rgb,sat>.5?vec3(1.,.82,.6):vec3(.26,.09,.025),sat>.5?k:min(1.,k*1.5+.12*cv(pasoC.y)));}`)};
    terreno=new THREE.Mesh(geo,mat);terreno.userData=u;terreno.castShadow=terreno.receiveShadow=true;esc.add(terreno);
    const v=[],borde=[];for(let i=0;i<=nx;i++)borde.push(i);for(let j=1;j<=nz;j++)borde.push(j*(nx+1)+nx);for(let i=nx-1;i>=0;i--)borde.push(nz*(nx+1)+i);for(let j=nz-1;j>=0;j--)borde.push(j*(nx+1));
    for(let i=1;i<borde.length;i++){const a=borde[i-1],b=borde[i],A=[p.getX(a),p.getY(a),p.getZ(a)],B=[p.getX(b),p.getY(b),p.getZ(b)];v.push(...A,...B,A[0],0,A[2],...B,B[0],0,B[2],A[0],0,A[2])}
    const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(v,3));sg.computeVertexNormals();esc.add(new THREE.Mesh(sg,new THREE.MeshLambertMaterial({color:new THREE.Color('#5b4a3c').convertSRGBToLinear(),side:THREE.DoubleSide})))}
  async function satelite(){
    const lado=Math.min(ren.capabilities.maxTextureSize,movil?2600:5200);let m=null;
    if(op.hd&&navigator.onLine){m=await mosaico('hd',nivel(lado,FUENTES.hd.max),false,'Bajando la imagen satelital…');if(m.mal>.02)m=null;else{cred.add(FUENTES.hd.cred);cual='hd'}}
    if(!m&&vivo){m=await mosaico('s2',nivel(lado,FUENTES.s2.max),false,'Abriendo la imagen satelital…');if(m.mal>.3)return false;cred.add(FUENTES.s2.cred);cual='s2'}
    if(!vivo||!m)return false;tex=new THREE.CanvasTexture(m.cv);tex.encoding=THREE.sRGBEncoding;tex.anisotropy=ren.capabilities.getMaxAnisotropy();satelital(true);return true}
  function satelital(si){if(si&&!tex)return;const m=terreno.material;m.map=si?tex:null;m.vertexColors=!si;m.needsUpdate=true;terreno.userData.sat.value=si?1:0;for(const l of linea||[])l.material.color.set(si?0xffffff:0x17332a);send?.material.color.set(si?0xffe9bd:0x8a2f16);verAgua();sucio=true}

  /* ── Trazo: los recorridos muy largos se dibujan con hasta 3000 puntos ── */
  let linea,hecho,PT,QT;
  function trazo(){
    const cada=Math.ceil(traza.P.length/3000),Q=traza.P.filter((_,i)=>i%cada===0||i===traza.P.length-1);QT=Q.map(p=>p[3]);
    PT=Q.map(p=>{const x=px(p[1]),z=pz(p[0]);return new THREE.Vector3(x,altura(x,z)+.08,z)});const pos=PT.flatMap(v=>[v.x,v.y,v.z]);
    const hacer=(color,ancho,o,prof)=>{const g=new THREE.LineGeometry();g.setPositions(pos);const l=new THREE.Line2(g,new THREE.LineMaterial({color,linewidth:ancho,transparent:true,opacity:o,depthTest:prof}));l.renderOrder=prof?2:3;esc.add(l);return l};
    linea=[hacer(0xffffff,2.5,.9,true),hacer(0xffffff,1.5,.35,false)];hecho=[hacer(0xff5a1f,5,1,true),hacer(0xff7a48,2.5,.5,false)];hecho[0].renderOrder=4}
  /* ── Otros recorridos y senderos del mapa, apoyados sobre el relieve ── */
  let mas=[],send=null,rios=[];const verAgua=()=>{for(const l of rios)l.visible=verS&&!paisaje?.cfg.on};let verS=true;const dentro=(x,z)=>Math.abs(x)<W/2&&Math.abs(z)<H/2;
  function extras(otros,osm){
    const seg=(l,paso,alto)=>{const s=[];let a=null;for(const[lat,lon]of l){const x=px(lon),z=pz(lat);if(!dentro(x,z)){a=null;continue}if(a){const d=Math.hypot(x-a[0],z-a[1]);if(d<paso)continue;const n=Math.min(40,Math.ceil(d/.5));let u=a;for(let i=1;i<=n;i++){const q=[a[0]+(x-a[0])*i/n,a[1]+(z-a[1])*i/n];s.push(u[0],altura(u[0],u[1])+alto,u[1],q[0],altura(q[0],q[1])+alto,q[1]);u=q}}a=[x,z]}return s};
    const hacer=(s,color,ancho,op)=>{if(!s.length)return null;const g=new THREE.LineSegmentsGeometry();g.setPositions(s);const l=new THREE.LineSegments2(g,new THREE.LineMaterial({color,linewidth:ancho,transparent:true,opacity:op}));l.material.resolution.set(caja.clientWidth,caja.clientHeight);l.renderOrder=1;esc.add(l);return l};
    for(const o of otros){const s=seg(o.p,.12,.07);mas.push(hacer(s,0xffffff,5,.7),hacer(s,o.color,3,1))}mas=mas.filter(Boolean);
    const t=[];for(const e of osm)if(e.k==='sendero'||e.k==='huella'){const l=[];for(let i=0;i<e.g.length;i+=2)l.push([e.g[i],e.g[i+1]]);t.push(...seg(l,.1,.05))}send=hacer(t,0xffe9bd,1.6,.8);if(t.length)cred.add('Senderos y agua: © OpenStreetMap');
    for(const[k,a]of[['rio',3.5],['arroyo',1.8]]){const s=[];for(const e of osm)if(e.k===k){const l=[];for(let i=0;i<e.g.length;i+=2)l.push([e.g[i],e.g[i+1]]);s.push(...seg(l,.05,.05))}const l=hacer(s,0x3f9cc8,a,.95);if(l)rios.push(l)}verAgua();satelital(!!terreno.material.map)}
  const punto=(lat,lon)=>{const x=px(lon),z=pz(lat);return new THREE.Vector3(x,altura(x,z)+.08,z)},lugar=s=>{const q=traza.en(s);return punto(q.lat,q.lon)};

  /* ── Luz según la hora ── */
  let ultSol=1e9,fija=null,paisaje=null;
  function iluminar(s){
    const S=solEn(traza.T0+s,lat0,lon0);if(fija!=null){S.alt=fija;const h=Math.hypot(S.e,S.n)||1;S.e=lat0<0?.6*h:-.6*h;S.n=lat0<0?.8*h:-.8*h}
    if(Math.abs(S.alt-ultSol)<.25)return false;ultSol=S.alt;let i=0;while(i<CIELO.length-2&&S.alt>CIELO[i+1][0])i++;const a=CIELO[i],b=CIELO[i+1],f=Math.min(1,Math.max(0,(S.alt-a[0])/(b[0]-a[0]))),mz=k=>new THREE.Color(a[k]).lerp(new THREE.Color(b[k]),f);
    esc.background=mz(1);luz.color=mz(2).convertSRGBToLinear();luz.intensity=a[3]+(b[3]-a[3])*f;amb.color=mz(2).convertSRGBToLinear();amb.intensity=(a[4]+(b[4]-a[4])*f)*1.25;
    const al=Math.max(S.alt,1.5)*R,h=Math.hypot(S.e,S.n)||1e-6,q=Math.cos(al)/h;luz.target.position.set(0,medioY,0);luz.position.set(S.e*q*130,medioY+Math.sin(al)*130,-S.n*q*130);ren.shadowMap.needsUpdate=true;paisaje?.sol();return true}
  function ir(s){t=Math.min(traza.DUR,Math.max(0,s));if(!PT)return;let a=0,b=QT.length-1;while(b-a>1){const m=a+b>>1;QT[m]<=t?a=m:b=m}for(const l of hecho)l.geometry.instanceCount=Math.max(1,a+1);iluminar(t);sucio=true}

  /* ── Cámara ── */
  function encuadre(){
    const xs=PT.map(v=>v.x),zs=PT.map(v=>v.z),mn=a=>a.reduce((x,y)=>Math.min(x,y)),mxi=a=>a.reduce((x,y)=>Math.max(x,y)),c=new THREE.Vector3((mn(xs)+mxi(xs))/2,0,(mn(zs)+mxi(zs))/2);c.y=altura(c.x,c.z);
    const alto=PT.reduce((a,b)=>b.y>a.y?b:a),bajo=PT.reduce((a,b)=>b.y<a.y?b:a),dx=bajo.x-alto.x,dz=bajo.z-alto.z,n=Math.hypot(dx,dz),az=n>2?Math.atan2(dx/n+.15,dz/n+.75):.6;   // desde abajo, mirando la ladera
    const ex=Math.max(8,Math.hypot(mxi(xs)-mn(xs),mxi(zs)-mn(zs))*.5),l=caja.clientWidth/caja.clientHeight||1,r=ex*(l<1?1.9/Math.max(.55,l):1.9)+6;
    ctl.target.copy(c);cam.position.set(c.x+Math.sin(az)*r*.82,c.y+r*.55,c.z+Math.cos(az)*r*.82);ctl.update();sucio=true;return{c,r,az,ex}}
  function medir(w=caja.clientWidth,h=caja.clientHeight,estilo=true){if(!w||!h)return;ren.setSize(w,h,estilo);cam.aspect=w/h;cam.updateProjectionMatrix();for(const l of[...(linea||[]),...(hecho||[]),...mas,...(send?[send]:[]),...rios])l.material.resolution.set(w,h);sucio=true}
  const dibujar=()=>{paisaje?.antes();ren.render(esc,cam)};
  const obs=new ResizeObserver(()=>{if(!S.tomada)medir()});

  const S={THREE,esc,cam,ctl,ren,W,H,K,traza,tomada:false,credito:()=>[...cred].join(' · '),ir,ahora:()=>t,encuadre,medir,dibujar,lugar,punto,get altura(){return altura},get PT(){return PT},ensuciar:()=>{sucio=true},satelital,tieneSat:()=>!!tex,cualSat:()=>cual,
    capa(k,v){if(!terreno)return;terreno.userData[k].value=v/100;sucio=true},
    luzFija(alt){fija=alt;ultSol=1e9;iluminar(t);sucio=true},
    paisaje(cfg){if(!tex)return false;if(!paisaje){if(!cfg.on)return true;paisaje=crearPaisaje({esc,cam,altura,terreno,img:tex.image,PT,luz,amb,px,pz,K,Ky,W,H,movil,osm:op.osm||[],lagunas:op.lagunas,bosque:limite(lat0),sucio:()=>{sucio=true},trazo:()=>({linea,hecho})},{...cfg});if(op.osm?.length)cred.add('Senderos y agua: © OpenStreetMap')}Object.assign(paisaje.cfg,cfg);paisaje.aplicar();verAgua();sucio=true;return true},
    extras,verExtras(o,s){for(const l of mas)l.visible=o;if(send)send.visible=s;verS=s;verAgua();sucio=true},adentro:(lat,lon)=>dentro(px(lon),pz(lat)),
    visible(v){const c=cam.position,n=24;for(let i=1;i<n;i++){const f=i/n,x=v.x+(c.x-v.x)*f,z=v.z+(c.z-v.z)*f;if(!dentro(x,z))break;if(altura(x,z)>v.y+.25+(c.y-v.y)*f)return false}return true},
    sombraYa:()=>paisaje?.yaSombra(),
    proyectar(v){const p=v.clone().project(cam);return[(p.x+1)/2,(1-p.y)/2,p.z<1&&Math.abs(p.x)<1.08&&Math.abs(p.y)<1.08]},
    cuadro(){if(S.tomada)return false;ctl.update();if(!sucio)return false;sucio=false;dibujar();return true},
    tirar(){vivo=false;obs.disconnect();ctl.dispose();paisaje?.tirar();esc.traverse(o=>{o.geometry?.dispose();for(const m of[].concat(o.material||[])){m.map?.dispose?.();m.dispose?.()}});tex?.dispose();ren.dispose();ren.forceContextLoss?.();ren.domElement.remove()}};
  try{await relieve();if(!vivo)return null;trazo();medioY=altura(0,0);medir();encuadre();ir(0);obs.observe(caja);op.primero?.(S);await satelite().catch(()=>{});aviso('');return vivo?S:null}catch(e){S.tirar();throw e}
}
