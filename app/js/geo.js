/* Cuentas sobre el recorrido: distancias, tiempos, alturas y sol.
   Un punto es [lat, lon, altura, hora(s desde 1970), corte?]. corte: 1 = hueco sin GPS, 2 = pausa. */
export const R=Math.PI/180;
export const mx=l=>(l+180)/360, my=l=>(1-Math.asinh(Math.tan(l*R))/Math.PI)/2;
export const lonDe=x=>x*360-180, latDe=y=>Math.atan(Math.sinh(Math.PI*(1-2*y)))/R;
export const dist=(a,b)=>6371008.8*Math.hypot((b[1]-a[1])*R*Math.cos((a[0]+b[0])/2*R),(b[0]-a[0])*R);
export const rumbo=(a,b)=>(Math.atan2((b[1]-a[1])*Math.cos(a[0]*R),b[0]-a[0])/R+360)%360;
export const NOMBRE_RUMBO=g=>['norte','noreste','este','sudeste','sur','sudoeste','oeste','noroeste'][Math.round(g/45)%8];
export const km=m=>m<1000?Math.round(m)+' m':(m/1000).toFixed(m<1e5?1:0).replace('.',',')+' km';
export const dur=s=>{s=Math.max(0,Math.round(s));const h=s/3600|0,m=(s%3600)/60|0;return h?`${h} h ${String(m).padStart(2,'0')}`:m?`${m} min`:`${s} s`};
export const husoLocal=()=>-new Date().getTimezoneOffset();
export const fecha=(t,huso)=>new Date((t+huso*60)*1000).toLocaleDateString('es-AR',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'});

/* Posición del sol (fórmulas aproximadas NOAA). t en segundos desde 1970 */
export function sol(t,lat,lon){
  const n=t/86400-10957.5,g=(357.528+.9856003*n)*R,q=280.46+.9856474*n,l=(q+1.915*Math.sin(g)+.02*Math.sin(2*g))*R,e=23.439*R;
  const ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)),dec=Math.asin(Math.sin(e)*Math.sin(l)),H=((280.46062+360.98564737*n+lon)%360)*R-ra,f=lat*R;
  return{alt:Math.asin(Math.sin(f)*Math.sin(dec)+Math.cos(f)*Math.cos(dec)*Math.cos(H))/R,
    e:-Math.cos(dec)*Math.sin(H),n:Math.cos(f)*Math.sin(dec)-Math.sin(f)*Math.cos(dec)*Math.cos(H)}}

export class Traza{
  constructor(puntos,huso=husoLocal()){
    let p=puntos.filter(q=>isFinite(q[0])&&isFinite(q[1])&&Math.abs(q[0])<=85&&Math.abs(q[1])<=180);
    if(p.length===1)p=[p[0],[p[0][0],p[0][1],p[0][2],(p[0][3]||0)+1]];
    this.huso=huso;this.T0=p[0]?.[3]||0;let ult=0;
    this.P=p.map(q=>{ult=Math.max(ult,(q[3]||0)-this.T0);return[q[0],q[1],isFinite(q[2])&&q[2]!=null?q[2]:null,ult,q[4]||0]});
    let e=this.P.find(q=>q[2]!=null)?.[2]??0;for(const q of this.P){if(q[2]==null)q[2]=e;else e=q[2]}
    this.D=[0];for(let i=1;i<this.P.length;i++)this.D.push(this.D[i-1]+(this.P[i][4]===2?0:dist(this.P[i-1],this.P[i])));
    this.DUR=this.P.length?this.P[this.P.length-1][3]:0;this.LARGO=this.D[this.D.length-1]||0;
    const la=this.P.map(q=>q[0]),lo=this.P.map(q=>q[1]),min=a=>a.reduce((x,y)=>Math.min(x,y),1e9),max=a=>a.reduce((x,y)=>Math.max(x,y),-1e9);
    this.caja={s:min(la),n:max(la),o:min(lo),e:max(lo)}}
  buscar(v,f){let a=0,b=this.P.length-1;while(b-a>1){const m=a+b>>1;f(m)<=v?a=m:b=m}return a}
  mezcla(i,f){const a=this.P[i],b=this.P[i+1]||a;return{i,f,lat:a[0]+(b[0]-a[0])*f,lon:a[1]+(b[1]-a[1])*f,ele:a[2]+(b[2]-a[2])*f,t:a[3]+(b[3]-a[3])*f,d:this.D[i]+((this.D[i+1]??this.D[i])-this.D[i])*f}}
  en(t){const i=this.buscar(t,m=>this.P[m][3]),a=this.P[i][3],b=(this.P[i+1]||this.P[i])[3];return this.mezcla(i,b>a?Math.min(1,Math.max(0,(t-a)/(b-a))):0)}
  aDist(d){const i=this.buscar(d,m=>this.D[m]),a=this.D[i],b=this.D[i+1]??a;return this.mezcla(i,b>a?Math.min(1,Math.max(0,(d-a)/(b-a))):0)}
  /* Punto del recorrido más cercano, opcionalmente solo entre dos distancias */
  cercano(lat,lon,desde=-1,hasta=1e12){const kx=111320*Math.cos(lat*R),ky=111320;let m={sep:1e12};
    for(let i=0;i<this.P.length-1;i++){if(this.D[i+1]<desde||this.D[i]>hasta)continue;const a=this.P[i],b=this.P[i+1],ax=(a[1]-lon)*kx,ay=(a[0]-lat)*ky,dx=(b[1]-a[1])*kx,dy=(b[0]-a[0])*ky,L=dx*dx+dy*dy,f=L?Math.min(1,Math.max(0,-(ax*dx+ay*dy)/L)):0,s=Math.hypot(ax+dx*f,ay+dy*f);if(s<m.sep)m={sep:s,i,f}}
    return m.i==null?m:{...this.mezcla(m.i,m.f),sep:m.sep}}
  /* Subida y bajada acumuladas, ignorando vaivenes menores a 8 m */
  desnivel(i0=0,i1=this.P.length-1){let sube=0,baja=0,r=this.P[i0]?.[2]??0;for(let i=i0;i<=i1;i++){const d=this.P[i][2]-r;if(d>8){sube+=d;r+=d}else if(d<-8){baja-=d;r+=d}}return{sube,baja}}
  resumen(){const{sube,baja}=this.desnivel();let mov=0,min=1e9,max=-1e9;for(let i=0;i<this.P.length;i++){const e=this.P[i][2];min=Math.min(min,e);max=Math.max(max,e);if(i){const dt=this.P[i][3]-this.P[i-1][3];if(dt>0&&!this.P[i][4]&&(this.D[i]-this.D[i-1])/dt>.14)mov+=dt}}
    return{largo:this.LARGO,dur:this.DUR,mov,sube,baja,min,max}}
  hhmm(t){return new Date((this.T0+t+this.huso*60)*1000).toISOString().slice(11,16)}
}
/* A un recorrido sin horas (una ruta dibujada, un KML) se le estima el ritmo: 4 km/h más 1 h cada 500 m de subida */
export function ponerHoras(p,inicio){let t=inicio;return p.map((q,i)=>{if(i){const a=p[i-1],d=q[4]===2?0:dist(a,q);t+=d/1.11+Math.max(0,(q[2]||0)-(a[2]||0))*7.2}return[q[0],q[1],q[2],Math.round(t),q[4]||0]})}
export const contiene=(b,lat,lon)=>lat>=b.s&&lat<=b.n&&lon>=b.o&&lon<=b.e;
export const cruzan=(a,b)=>a.s<=b.n&&a.n>=b.s&&a.o<=b.e&&a.e>=b.o;
export const agrandar=(b,m)=>{const dy=m/111320,dx=dy/Math.cos((b.s+b.n)/2*R);return{s:b.s-dy,n:b.n+dy,o:b.o-dx,e:b.e+dx}};
export const medidas=b=>[dist([(b.s+b.n)/2,b.o],[(b.s+b.n)/2,b.e]),dist([b.s,b.o],[b.n,b.o])];
/* Dificultad estimada: cada 100 m de subida pesan como 1 km, y cada 250 m de bajada también */
export const dificultad=(largo,sube,baja=0)=>{const e=largo/1000+sube/100+baja/250;return e<8?['facil','Fácil']:e<17?['media','Moderada']:['dura','Exigente']};
