/* Paisaje: árboles, arbustos, troncos secos, rocas y agua puestos según la imagen satelital,
   la altura y la pendiente, iluminados por el mismo sol que el relieve.
   Es una simulación: no hay un inventario árbol por árbol.
   De lejos cada planta es un sprite; de cerca, tres planos cruzados con textura transparente. */
import{recortar}from'./escena.js';
let T3;
/* Especies: alto en unidades de escena (1 = 100 m; van algo más grandes que en la realidad) y ancho/alto */
const COIHUE=0,LENGA=1,CIPRES=2,PINO=3,ARBUSTO=4,SECO=5,PASTO=6,ALAMO=7;
const ALTO_E=[.25,.13,.22,.23,.07,.17,.035,.27],ANCHO_E=[.72,.95,.44,.5,1.35,.6,1.5,.28];

const azar=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const ruido=(x,z)=>{const h=(i,j)=>{let n=i*374761393+j*668265263|0;n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
  const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j,u=a*a*(3-2*a),v=b*b*(3-2*b);return(h(i,j)*(1-u)+h(i+1,j)*u)*(1-v)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*v};
const lienzo=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};

/* ───────── Texturas dibujadas acá (8 especies: fila de costado y fila desde arriba) ───────── */
function atlas(){
  const c=lienzo(1024,512),g=c.getContext('2d'),r=azar(7);
  const tono=(h,s,l,d=9)=>`hsl(${h+(r()-.5)*10},${s}%,${l+(r()-.5)*2*d}%)`;
  const hojas=(cx,cy,rx,ry,n,h,s,l,t=4)=>{for(let i=0;i<n;i++){const a=r()*6.283,q=Math.sqrt(r()),x=cx+Math.cos(a)*rx*q,y=cy+Math.sin(a)*ry*q;
    g.fillStyle=tono(h,s,l+(cy-y)/ry*7);g.beginPath();g.ellipse(x,y,t*(.6+r()*.7),t*(.35+r()*.4),r()*3.14,0,6.283);g.fill()}};
  const palo=(x0,y0,x1,y1,w,col)=>{g.strokeStyle=col;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke()};
  for(let e=0;e<8;e++){
    g.save();g.translate(e*128,0);g.beginPath();g.rect(3,3,122,250);g.clip();   // de costado: 128×256, base abajo
    if(e===COIHUE){palo(64,252,64,70,9,'#4a3a2c');for(const[y,w]of[[190,50],[158,58],[124,54],[92,44],[60,32],[38,18]]){hojas(64-w*.35+r()*8,y,w*.66,19,150,95,38,25);hojas(64+w*.35-r()*8,y-6,w*.66,19,150,95,38,26)}}
    if(e===LENGA){palo(64,252,64,150,11,'#5a4a3a');palo(64,190,35,120,6,'#5a4a3a');palo(64,180,94,110,6,'#5a4a3a');for(const[x,y,a,b]of[[64,70,46,50],[38,120,34,42],[90,118,34,42],[64,135,46,48],[64,185,38,28]])hojas(x,y,a,b,230,82,40,25,5)}
    if(e===CIPRES){palo(64,252,64,30,7,'#5b4334');for(let y=232;y>14;y-=9){const w=8+44*Math.min(1,(y-10)/170)*(y>210?.75:1);hojas(64,y,w,11,70,128,27,22,3.5)}}
    if(e===PINO){palo(64,252,64,20,8,'#4a3628');for(let y=214;y>20;y-=21){const w=7+52*(y-8)/215;for(let i=0;i<150;i++){const q=r()*2-1,x=64+q*w,yy=y+Math.abs(q)*13+(r()-.5)*13;g.fillStyle=tono(140,32,19);g.beginPath();g.ellipse(x,yy,4.5,2.2,q*.6,0,6.283);g.fill()}}}
    if(e===ARBUSTO){for(let i=0;i<70;i++){const q=r()*2-1,x=64+q*56,y=120+Math.abs(q)*70+r()*60;g.strokeStyle=tono(72,42,32);g.lineWidth=2.5;g.beginPath();g.moveTo(64+q*14,252);g.quadraticCurveTo(64+q*26,y-70,x,y);g.stroke();hojas(x,y,13,16,14,80,42,31)}hojas(64,215,46,36,200,88,38,24)}
    if(e===SECO){const col='#a89c8a';palo(64,252,60,26,9,col);palo(62,120,62,252,11,'#8d8271');for(let i=0;i<11;i++){const y=50+i*15+r()*8,l=(14+r()*36)*(i%2?1:-1),x=62+l,yy=y-12-r()*22;palo(62,y,x,yy,3.5,col);palo(62+l*.55,y-(y-yy)*.55,62+l*.7,yy-14,2,col)}}
    if(e===PASTO){for(let i=0;i<170;i++){const q=r()*2-1,x=64+q*48;g.strokeStyle=tono(48,38,47,12);g.lineWidth=2.6;g.beginPath();g.moveTo(x,253);g.quadraticCurveTo(x+q*8,190,64+q*62+(r()-.5)*14,110+Math.abs(q)*80+r()*55);g.stroke()}}
    if(e===ALAMO){palo(64,252,64,60,8,'#5a4c3c');for(let y=215;y>26;y-=13){const w=10+38*Math.sin(Math.PI*(y-6)/260);hojas(64,y,w,17,90,90,40,29)}}
    g.restore();
    g.save();g.translate(e*128,256);g.beginPath();g.rect(3,3,122,122);g.clip();   // desde arriba: 128×128
    if(e===SECO){for(let i=0;i<9;i++){const a=i*.7+r(),l=22+r()*36;palo(64,64,64+Math.cos(a)*l,64+Math.sin(a)*l,3,'#a89c8a')}}
    else if(e===PASTO){for(let i=0;i<110;i++){const a=r()*6.283,l=14+r()*44;palo(64,64,64+Math.cos(a)*l,64+Math.sin(a)*l,2,tono(48,38,47,12))}}
    else{const[h,s,l]=[[95,38,26],[82,40,26],[128,27,23],[140,32,21],[80,42,30],0,0,[90,40,29]][e];
      for(let i=0;i<13;i++){const a=r()*6.283,q=Math.sqrt(r())*34;hojas(64+Math.cos(a)*q,64+Math.sin(a)*q,26,26,75,h,s,l)}hojas(58,56,18,18,60,h,s,l+8)}
    g.restore()}
  const t=new T3.CanvasTexture(c);t.flipY=false;t.anisotropy=4;return t}

/* ───────── Sombreador de las plantas ───────── */
const VERT=`
attribute vec3 iPos;attribute vec3 iDat;attribute vec3 iCol;
#ifdef CERCA
attribute vec2 cara;
#endif
uniform float distMax,W,H;uniform vec3 sunDir;uniform sampler2D sombra;
varying vec2 vUv;varying vec3 vN,vTinte;varying float vSol;
void main(){
  float h=iDat.x,esp=iDat.y,w=iDat.x*iDat.z;
  vec3 medio=iPos+vec3(0.,h*.5,0.),haciaCam=cameraPosition-medio;
  float d=length(haciaCam),f=1.-smoothstep(distMax*.85,distMax,d);h*=f;w*=f;
  vec3 V=haciaCam/d,wp,n;vec2 uv;
#ifdef CERCA
  float giro=fract(sin(dot(iPos.xz,vec2(12.9898,78.233)))*43758.5453)*6.2832,c=cos(giro),s=sin(giro);
  vec3 p=vec3(position.x*c-position.z*s,position.y,position.x*s+position.z*c);
  wp=iPos+vec3(p.x*w,p.y*h,p.z*w);
  n=normalize(vec3(p.x*1.8,p.y-.3,p.z*1.8)+V*.45);
  uv=vec2((esp+cara.x+.5)/8.,cara.y>.5?.5+(position.z+.5)*.25:(1.-position.y)*.5);
#else
  vec3 R=normalize(vec3(V.z,0.,-V.x)+vec3(1e-5,0.,0.)),U=cross(V,R);
  if(V.y>.8){
    wp=iPos+vec3(0.,h*.6,0.)+(R*position.x+U*(position.y-.5))*w;
    uv=vec2((esp+position.x+.5)/8.,.5+(1.-position.y)*.25);
  }else{
    U=normalize(mix(vec3(0.,1.,0.),U,.6));
    wp=iPos+vec3(0.,h*.5,0.)+R*position.x*w+U*(position.y-.5)*h;
    uv=vec2((esp+position.x+.5)/8.,(1.-position.y)*.5);
  }
  n=normalize(R*position.x*1.8+vec3(0.,(position.y-.3)*1.3,0.)+V*.7);
#endif
  vUv=uv;vN=n;vTinte=iCol*2.;
  vSol=texture2D(sombra,vec2(iPos.x/W+.5,iPos.z/H+.5)).r;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;
const FRAG=`
uniform sampler2D atlas;uniform vec3 sunDir,sunCol,skyCol,gndCol;
varying vec2 vUv;varying vec3 vN,vTinte;varying float vSol;
void main(){
  vec4 t=texture2D(atlas,vUv);
  vec2 dx=dFdx(vUv*vec2(1024.,512.)),dy=dFdy(vUv*vec2(1024.,512.));
  float nivel=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
  if(t.a*(1.+nivel*.35)<.5)discard;
  vec3 n=normalize(vN),alb=pow(max(t.rgb*vTinte,0.),vec3(2.2));
  float dif=max(0.,(dot(n,sunDir)+.35)/1.35);
  vec3 c=alb*(sunCol*dif*vSol+mix(gndCol,skyCol,n.y*.5+.5));
  gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.);
}`;

function cruzados(){                    // dos planos verticales cruzados y uno horizontal para la copa
  const p=[],cara=[],ind=[];
  const q=(v,arriba)=>{const b=p.length/3;p.push(...v);for(const u of[-.5,.5,.5,-.5])cara.push(u,arriba);ind.push(b,b+1,b+2,b,b+2,b+3)};
  q([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],0);
  q([0,0,-.5,0,0,.5,0,1,.5,0,1,-.5],0);
  q([-.5,.6,-.5,.5,.6,-.5,.5,.6,.5,-.5,.6,.5],1);
  const g=new T3.InstancedBufferGeometry();
  g.setAttribute('position',new T3.Float32BufferAttribute(p,3));g.setAttribute('cara',new T3.Float32BufferAttribute(cara,2));g.setIndex(ind);return g}
function plano(){const g=new T3.InstancedBufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));g.setIndex([0,1,2,0,2,3]);return g}

function roca(){
  const g=new T3.IcosahedronGeometry(1,0),p=g.attributes.position,memo={},r=azar(11);
  for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(3)).join();const f=memo[k]||(memo[k]=[.65+r()*.7,.45+r()*.45,.65+r()*.7]);p.setXYZ(i,p.getX(i)*f[0],p.getY(i)*f[1],p.getZ(i)*f[2])}
  g.computeVertexNormals();return g}

/* E: lo que arma escena.js. cfg: {on, dens, dist, cerca} */
export function crearPaisaje(E,cfg){
  T3=window.THREE;const{esc,cam,altura,terreno,img,PT,luz,amb,px,pz,K,Ky,W,H,movil}=E,exag=Ky/K;
  let listo=false,grupo,losas=[],uni,matCerca,matLejos,matTerreno,sombraTex,solPrevio=null,relojSombra=0;
  const original=terreno.material;

  /* ───── Lectura de la imagen y del mapa de agua ───── */
  function leer(){
    const cw=Math.round(1090*Math.sqrt(W/H)),ch=Math.round(cw*H/W),c=lienzo(cw,ch),g=c.getContext('2d',{willReadFrequently:true});
    g.drawImage(img,0,0,cw,ch);const d=g.getImageData(0,0,cw,ch).data;
    // suavizado 3×3 y textura (desvío de la luminancia)
    const R=new Uint8Array(cw*ch),G=new Uint8Array(cw*ch),B=new Uint8Array(cw*ch),SD=new Uint8Array(cw*ch);
    for(let y=1;y<ch-1;y++)for(let x=1;x<cw-1;x++){let r=0,gg=0,b=0,l=0,l2=0;
      for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const k=((y+j)*cw+x+i)*4,v=.3*d[k]+.59*d[k+1]+.11*d[k+2];r+=d[k];gg+=d[k+1];b+=d[k+2];l+=v;l2+=v*v}
      const k=y*cw+x;R[k]=r/9;G[k]=gg/9;B[k]=b/9;SD[k]=Math.min(255,Math.sqrt(Math.max(0,l2/9-(l/9)**2)))}
    // máscara: rojo = agua, verde = ribera, azul = sendero
    const aX=x=>(x/W+.5)*cw,aY=z=>(z/H+.5)*ch,mpp=W/K/cw;
    const mascara=(color,dibujar)=>{g.clearRect(0,0,cw,ch);g.strokeStyle=g.fillStyle=color;g.lineCap=g.lineJoin='round';dibujar();const m=g.getImageData(0,0,cw,ch).data,o=new Uint8Array(cw*ch);for(let i=0;i<o.length;i++)o[i]=m[i*4+3]>60;return o};
    const trazar=pts=>{g.beginPath();pts.forEach(([x,z],i)=>i?g.lineTo(aX(x),aY(z)):g.moveTo(aX(x),aY(z)));g.stroke()};
    const de=(k,pol)=>E.osm.filter(e=>e.k===k&&!e.pol===!pol).map(e=>puntos(e.g)),rios=de('rio'),arroyos=de('arroyo');
    const lagunas=[...de('agua',1).map(l=>recortar(l,W,H)).filter(l=>l.length>2),...(E.lagunas||[]).map(([la,lo,a,b])=>Array.from({length:14},(_,i)=>{const t=i/14*6.283,q=1+.14*Math.sin(t*3+a);return[px(lo)+Math.cos(t)*a*K*q,pz(la)+Math.sin(t)*b*K*q]}))];
    const agua=mascara('#000',()=>{g.lineWidth=Math.max(2,40/mpp);rios.forEach(trazar);g.lineWidth=Math.max(1.5,10/mpp);arroyos.forEach(trazar);for(const l of lagunas){g.lineWidth=Math.max(1.5,12/mpp);trazar([...l,l[0]]);g.fill()}});
    const ribera=mascara('#000',()=>{g.lineWidth=150/mpp;rios.forEach(trazar)});
    const sendero=mascara('#000',()=>{g.lineWidth=Math.max(2.5,18/mpp);trazar(PT.map(v=>[v.x,v.z]))});
    return{cw,ch,R,G,B,SD,agua,ribera,sendero,rios,arroyos,lagunas}}
  function puntos(a){const o=[];for(let i=0;i<a.length;i+=2)o.push([px(a[i+1]),pz(a[i])]);return o}

  /* ───── Reparto de plantas y rocas ───── */
  function repartir(I){
    const{cw,ch,R,G,B,SD,agua,ribera,sendero}=I,r=azar(2027),paso=movil?.16:.115,LOSA=6;
    const nx=Math.ceil(W/LOSA),nz=Math.ceil(H/LOSA),T=Array.from({length:nx*nz},()=>({p:[],r:[]}));
    const clase=new Uint8Array(cw*ch*4);
    for(let k=0;k<cw*ch;k++){const lum=.3*R[k]+.59*G[k]+.11*B[k];                       // para el grano del suelo
      clase[k*4]=lum>85&&G[k]<=R[k]+6?255:0;clase[k*4+1]=lum<=85&&G[k]>=R[k]-3?255:0;clase[k*4+2]=agua[k]?255:0;clase[k*4+3]=255}
    for(let z0=-H/2+paso;z0<H/2-paso;z0+=paso)for(let x0=-W/2+paso;x0<W/2-paso;x0+=paso){
      const x=x0+(r()-.5)*paso*.95,z=z0+(r()-.5)*paso*.95,k=Math.min(ch-1,(z/H+.5)*ch|0)*cw+Math.min(cw-1,(x/W+.5)*cw|0);
      if(agua[k])continue;
      const y=altura(x,z),e=y/Ky/E.bosque,dx=(altura(x+.15,z)-altura(x-.15,z))/.3,dz=(altura(x,z+.15)-altura(x,z-.15))/.3,pend=Math.atan(Math.hypot(dx,dz)/exag)*57.3;
      const cr=R[k],cg=G[k],cb=B[k],lum=.3*cr+.59*cg+.11*cb,sd=SD[k],mancha=ruido(x*2.2,z*2.2),m2=ruido(x*.9+40,z*.9);
      const arbol=()=>e>1130?LENGA:e>780?(m2<.82?COIHUE:CIPRES):e>430?(m2+(pend>32?.18:0)<.6?COIHUE:CIPRES):ribera[k]?(m2<.5?ALAMO:COIHUE):(lum<52&&m2>.45?PINO:m2<.3?CIPRES:m2<.42?ALAMO:COIHUE);
      let esp=-1,piedra=0,tam=1;const u=r();
      if(pend>44){if(u<.1)esp=ARBUSTO;if(r()<.35)piedra=1.3}
      else if(lum<84&&cg>=cr-3){if(u<.9)esp=arbol();else if(u<.96)esp=ARBUSTO}                    // bosque
      else if(lum<84){if(u<(e>900?.2:.45))esp=ARBUSTO;else if(u<.55&&e<=900)esp=CIPRES;if(e>900&&r()<.14)piedra=1}
      else if(cg>cr+9){if(sd<11){if(u<.22*mancha+.04){esp=PASTO}}else{if(u<.3)esp=arbol();else if(u<.6)esp=ARBUSTO}}  // chacra o matorral verde
      else if(cg>cr-2&&e<1100&&(e>430||sd>14)){if(u<.3)esp=ARBUSTO;else if(u<.4)esp=arbol();else if(u<.45&&e>430)esp=SECO}
      else if(e>1080){if(u<mancha*.55)esp=PASTO;else if(u>.975){esp=ARBUSTO;tam=.6}if(r()<.14+(m2>.55?.22:0))piedra=1.4}   // roca de la cumbre
      else if(e<430){if(ribera[k]){if(r()<.12)piedra=.5;else if(u<.04)esp=ARBUSTO}else if(sd>24&&u<.07)esp=arbol();else if(u<.04*mancha)esp=PASTO}
      else{if(u<.3)esp=SECO;else if(u<.3+.3*mancha)esp=ARBUSTO;else if(u>.985)esp=CIPRES;if(r()<.05)piedra=.8}            // zona quemada
      const losa=T[Math.min(nz-1,(z+H/2)/LOSA|0)*nx+Math.min(nx-1,(x+W/2)/LOSA|0)];
      if(esp>=0&&!sendero[k]){
        const ref=esp===SECO?[118,110,94]:esp===PASTO?[125,115,80]:[50,58,37],luz_=.88+r()*.26;
        const th=[cr,cg,cb].map((c,i)=>Math.round(127.5*luz_*Math.min(1.4,Math.max(.72,1+(c/ref[i]-1)*.45))));
        losa.p.push([x,y-.006,z,ALTO_E[esp]*tam*(.7+r()*.6),esp,ANCHO_E[esp]*(.85+r()*.3),...th])}
      if(piedra)losa.r.push([x+(r()-.5)*.06,z+(r()-.5)*.06,(.018+r()**3*.09)*piedra,r()*6.283,Math.min(255,cr*1.08),Math.min(255,cg*1.08),Math.min(255,cb*1.1)])}
    return{T,nx,nz,LOSA,clase,r}}

  /* ───── Sombra de la montaña sobre las plantas ───── */
  const SW=240,SH=Math.round(SW*H/W),sombras=new Uint8Array(SW*SH);let alturas,techo=0;
  function sombrear(){
    const s=uni.sunDir.value,hz=Math.hypot(s.x,s.z)||1e-6,paso=.45,dx=s.x/hz*paso,dz=s.z/hz*paso,dy=s.y/hz*paso;
    for(let j=0;j<SH;j++)for(let i=0;i<SW;i++){let x=((i+.5)/SW-.5)*W,z=((j+.5)/SH-.5)*H,y=alturas[j*SW+i]+.22,luzq=1;
      for(let n=0;n<220;n++){x+=dx;z+=dz;y+=dy;if(y>techo||x<-W/2||x>W/2||z<-H/2||z>H/2)break;
        const t=altura(x,z)-y;if(t>0){luzq=Math.min(luzq,Math.max(0,1-t/.25));if(!luzq)break}}
      sombras[j*SW+i]=luzq*255}
    sombraTex.needsUpdate=true;sucio()}
  const sucio=()=>E.sucio();

  function sol(){                        // copia el sol y el cielo del relieve
    if(!listo)return;
    const dir=luz.position.clone().sub(luz.target.position).normalize();uni.sunDir.value.copy(dir);
    uni.sunCol.value.copy(luz.color).multiplyScalar(luz.intensity);uni.skyCol.value.copy(amb.color).multiplyScalar(amb.intensity);uni.gndCol.value.copy(amb.groundColor).multiplyScalar(amb.intensity);
    if(!cfg.on)return;
    if(!solPrevio||solPrevio.angleTo(dir)>.02){clearTimeout(relojSombra);relojSombra=setTimeout(()=>{solPrevio=uni.sunDir.value.clone();sombrear()},solPrevio?120:0)}}

  /* ───── Relieve con grano: roca, suelo de bosque, chacra ───── */
  function sueloConGrano(clase,cw,ch){
    const tex=new T3.DataTexture(clase,cw,ch,T3.RGBAFormat);tex.magFilter=tex.minFilter=T3.LinearFilter;tex.needsUpdate=true;
    const mat=new T3.MeshPhongMaterial({vertexColors:original.vertexColors,map:original.map,side:T3.DoubleSide,specular:0x000000});
    const antes=original.onBeforeCompile;
    mat.onBeforeCompile=s=>{antes(s);s.uniforms.uClase={value:tex};s.uniforms.uTam={value:new T3.Vector2(W,H)};
      s.vertexShader='varying vec3 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;');
      s.fragmentShader=`varying vec3 vW;uniform sampler2D uClase;uniform vec2 uTam;
float hs(vec3 p){p=fract(p*.3183+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float rd(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float octava(vec3 p,float f){float k=1.-smoothstep(.25,.8,length(fwidth(p*f)));return (rd(p*f)-.5)*k;}
`+s.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
vec3 cl=texture2D(uClase,vec2(vW.x/uTam.x+.5,vW.z/uTam.y+.5)).rgb;
float roc=cl.r,veg=cl.g;
vec3 pr=vW*vec3(1.,roc>.5?2.6:1.,1.);
float grano=octava(pr,7.)+octava(pr,18.)*.6+octava(pr,45.)*.4;
diffuseColor.rgb*=1.+grano*(.22+roc*.3+veg*.1)*(1.-cl.b);
float relieveG=grano*(.012+roc*.04+veg*.02)*(1.-cl.b);`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);float det=dot(dpx,r1);
vec3 gr=sign(det)*(dFdx(relieveG)*r1+dFdy(relieveG)*r2);normal=normalize(abs(det)*normal-gr);}`)};
    mat.customProgramCacheKey=()=>'suelo-grano';return mat}

  /* ───── Agua ───── */
  function olas(){
    const n=128,c=lienzo(n,n),g=c.getContext('2d'),d=g.createImageData(n,n),a=6.283/n;
    const h=(x,y)=>Math.sin(a*(3*x+y))+Math.sin(a*(2*y-x)*3)*.5+Math.sin(a*(5*x-4*y))*.35;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){const v=new T3.Vector3(h(x-1,y)-h(x+1,y),h(x,y-1)-h(x,y+1),1.6).normalize(),i=(y*n+x)*4;d.data[i]=v.x*127+128;d.data[i+1]=v.y*127+128;d.data[i+2]=v.z*127+128;d.data[i+3]=255}
    g.putImageData(d,0,0);const t=new T3.CanvasTexture(c);t.wrapS=t.wrapT=T3.RepeatWrapping;return t}
  function aguas(I){
    const pos=[],uv=[],ind=[],v=(x,z)=>{pos.push(x,altura(x,z)+.035,z);uv.push(x*2.2,z*2.2);return pos.length/3-1};
    const cinta=(pts,ancho)=>{const d=[];pts=pts.filter(p=>Math.abs(p[0])<W/2&&Math.abs(p[1])<H/2);if(pts.length<2)return;for(let i=1;i<pts.length;i++){const[a,b]=[pts[i-1],pts[i]],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.15));for(let j=i>1?1:0;j<=n;j++)d.push([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n])}
      let prev;for(let i=0;i<d.length;i++){const a=d[Math.max(0,i-1)],b=d[Math.min(d.length-1,i+1)],L=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/L*ancho/2,nz=(b[0]-a[0])/L*ancho/2;
        const f=[v(d[i][0]+nx,d[i][1]+nz),v(d[i][0],d[i][1]),v(d[i][0]-nx,d[i][1]-nz)];if(prev)for(let k=0;k<2;k++)ind.push(prev[k],f[k],prev[k+1],prev[k+1],f[k],f[k+1]);prev=f}};
    I.rios.forEach(p=>cinta(p,Math.max(.12,30*K)));I.arroyos.forEach(p=>cinta(p,Math.max(.045,7*K)));
    for(const l of I.lagunas){const al=l.map(p=>altura(p[0],p[1])).sort((a,b)=>a-b),y=al[al.length>>1]+.03,b0=pos.length/3;for(const p of l){pos.push(p[0],y,p[1]);uv.push(p[0]*2.2,p[1]*2.2)}
      for(const c of T3.ShapeUtils.triangulateShape(l.map(p=>new T3.Vector2(p[0],p[1])),[]))ind.push(b0+c[0],b0+c[1],b0+c[2])}
    const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T3.Float32BufferAttribute(uv,2));g.setIndex(ind);g.computeVertexNormals();
    const nor=g.attributes.normal;for(let i=0;i<nor.count;i++)if(nor.getY(i)<0)nor.setXYZ(i,-nor.getX(i),-nor.getY(i),-nor.getZ(i));
    const mat=new T3.MeshPhongMaterial({color:new T3.Color('#2f6a70').convertSRGBToLinear(),specular:0x59666c,shininess:110,normalMap:olas(),normalScale:new T3.Vector2(.45,.45),transparent:true,opacity:.9,side:T3.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
    const m=new T3.Mesh(g,mat);m.receiveShadow=true;m.renderOrder=1;return m}

  /* ───── Armado ───── */
  function armar(){
    const I=leer(),P=repartir(I),{T,r}=P;
    alturas=new Float32Array(SW*SH);for(let j=0;j<SH;j++)for(let i=0;i<SW;i++){const h=altura(((i+.5)/SW-.5)*W,((j+.5)/SH-.5)*H);alturas[j*SW+i]=h;if(h>techo)techo=h}
    sombras.fill(255);sombraTex=new T3.DataTexture(sombras,SW,SH,T3.LuminanceFormat);sombraTex.magFilter=sombraTex.minFilter=T3.LinearFilter;sombraTex.unpackAlignment=1;sombraTex.needsUpdate=true;
    uni={atlas:{value:atlas()},sombra:{value:sombraTex},W:{value:W},H:{value:H},distMax:{value:cfg.dist*10},sunDir:{value:new T3.Vector3(0,1,0)},sunCol:{value:new T3.Color()},skyCol:{value:new T3.Color()},gndCol:{value:new T3.Color()}};
    const material=defines=>new T3.ShaderMaterial({uniforms:uni,defines,vertexShader:VERT,fragmentShader:FRAG,side:T3.DoubleSide});
    matCerca=material({CERCA:1});matLejos=material({});
    grupo=new T3.Group();
    const geoC=cruzados(),geoL=plano(),geoR=roca(),matR=new T3.MeshPhongMaterial({color:0xffffff,flatShading:true,specular:0x111111,shininess:12});
    const dummy=new T3.Object3D(),col=new T3.Color();
    const mezclar=a=>{for(let i=a.length-1;i>0;i--){const j=r()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};  // orden al azar: bajar la densidad ralea parejo
    for(let n=0;n<T.length;n++){
      const t=T[n],x=(n%P.nx+.5)*P.LOSA-W/2,z=((n/P.nx|0)+.5)*P.LOSA-H/2,losa={n:t.p.length,nr:t.r.length,centro:new T3.Vector3(x,altura(x,z),z),radio:P.LOSA*.75};
      if(!losa.n&&!losa.nr)continue;
      if(losa.n){mezclar(t.p);const ip=new Float32Array(losa.n*3),idat=new Float32Array(losa.n*3),ic=new Uint8Array(losa.n*3);let lo=1e9,hi=-1e9;
        t.p.forEach((q,i)=>{ip.set(q.slice(0,3),i*3);idat.set(q.slice(3,6),i*3);ic.set(q.slice(6,9),i*3);lo=Math.min(lo,q[1]);hi=Math.max(hi,q[1])});
        const at=[['iPos',new T3.InstancedBufferAttribute(ip,3)],['iDat',new T3.InstancedBufferAttribute(idat,3)],['iCol',new T3.InstancedBufferAttribute(ic,3,true)]];
        losa.centro.y=(lo+hi)/2;losa.radio=Math.hypot(P.LOSA*.72,(hi-lo)/2+.4);
        const hacer=(base,mat)=>{const g=new T3.InstancedBufferGeometry();for(const k in base.attributes)g.setAttribute(k,base.attributes[k]);g.setIndex(base.index);for(const[k,a]of at)g.setAttribute(k,a);g.boundingSphere=new T3.Sphere(losa.centro,losa.radio);const m=new T3.Mesh(g,mat);m.visible=false;grupo.add(m);return m};
        losa.cerca=hacer(geoC,matCerca);losa.lejos=hacer(geoL,matLejos)}
      if(losa.nr){mezclar(t.r);const g=geoR.clone();g.boundingSphere=new T3.Sphere(losa.centro,losa.radio);
        const m=new T3.InstancedMesh(g,matR,losa.nr);
        t.r.forEach(([x,z,s,giro,cr,cg,cb],i)=>{dummy.position.set(x,altura(x,z)+s*.1,z);dummy.scale.setScalar(s);dummy.rotation.set(0,giro,0);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);m.setColorAt(i,col.setRGB(cr/255,cg/255,cb/255).convertSRGBToLinear())});
        m.receiveShadow=true;m.frustumCulled=false;losa.rocas=m;grupo.add(m)}
      losas.push(losa)}
    grupo.add(aguas(I));
    esc.add(grupo);
    matTerreno=sueloConGrano(P.clase,I.cw,I.ch);
    listo=true;
  }

  /* ───── En cada cuadro: qué losa va cerca, lejos o afuera ───── */
  function antes(){
    if(!listo||!cfg.on)return;
    const dist=cfg.dist*10,cerca=cfg.cerca,f=cfg.dens/100;
    for(const l of losas){
      const d=Math.max(0,cam.position.distanceTo(l.centro)-l.radio),ve=d<dist,c=d<cerca;
      if(l.cerca){const n=Math.round(l.n*f);l.cerca.geometry.instanceCount=l.lejos.geometry.instanceCount=n;l.cerca.visible=ve&&c&&n>0;l.lejos.visible=ve&&!c&&n>0}
      if(l.rocas){l.rocas.count=Math.round(l.nr*Math.min(1,f*1.6));l.rocas.visible=ve&&l.rocas.count>0}}}

  /* ───── Encender y apagar ───── */
  const fantasma=on=>{const g=E.trazo();g.linea[1].material.opacity=on?.7:.35;g.hecho[1].material.opacity=on?.85:.5};   // que el sendero se vea a través del bosque
  function vista(mat){const m=terreno.material;mat.map=m.map;mat.vertexColors=m.vertexColors;mat.needsUpdate=true;terreno.material=mat}
  function aplicar(){if(cfg.on&&!listo)armar();if(!listo)return;grupo.visible=cfg.on;vista(cfg.on?matTerreno:original);fantasma(cfg.on);uni.distMax.value=cfg.dist*10;if(cfg.on)sol();sucio()}
  function tirar(){clearTimeout(relojSombra);if(!listo)return;grupo.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()});uni.atlas.value.dispose();sombraTex.dispose();esc.remove(grupo)}
  return{antes,sol,aplicar,tirar,cfg,cuantas:()=>losas.reduce((a,l)=>a+l.n,0),yaSombra(){clearTimeout(relojSombra);if(listo&&cfg.on){solPrevio=uni.sunDir.value.clone();sombrear()}}}
}
