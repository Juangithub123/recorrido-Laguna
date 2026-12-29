/* Lo que solo existe en la app de Android. En el navegador, N es null y todo sigue como siempre. */
const C=window.Capacitor;
export const N=C?.isNativePlatform?.()?C.Plugins.Campo:null;
export const PASO=[[5,'5 s'],[15,'15 s'],[30,'30 s'],[60,'1 min'],[120,'2 min'],[300,'5 min'],[600,'10 min']];
export const cada=s=>s<60?`${s} s`:s%60?`${s/60|0} min ${s%60} s`:`${s/60} min`;
/* Qué significa un intervalo caminando a unos 3 km/h */
export const explicar=s=>{const m=s*.83;return`Caminando, un punto cada ${m<100?Math.max(5,Math.round(m/5)*5):Math.round(m/50)*50} m. `+(s<20?'El GPS queda siempre prendido: es lo que más gasta.':s<=60?'Entre punto y punto el GPS se apaga. Buen equilibrio.':'Gasta muy poco, pero el trazo corta las curvas'+(s>=120?' y el aviso de desvío puede demorar.':'.'))};
const b64=b=>new Promise((ok,mal)=>{const r=new FileReader();r.onload=()=>ok(r.result.slice(r.result.indexOf(',')+1));r.onerror=()=>mal(r.error);r.readAsDataURL(b)});
async function escribir(blob,nombre){const T=3*262144;for(let i=0;i===0||i<blob.size;i+=T)await N.escribir({nombre,datos:await b64(blob.slice(i,i+T)),nuevo:i===0})}
export async function compartir(blob,nombre){await escribir(blob,nombre);await N.compartir({nombre,mime:blob.type});return'compartido'}
export async function descargar(blob,nombre){await escribir(blob,nombre);await N.guardar({nombre,mime:blob.type});return'descargado'}
export async function recibido(){const r=await N.recibido();if(!r.ruta)return null;const b=await(await fetch(C.convertFileSrc(r.ruta)+'?'+Date.now())).blob();return new File([b],r.nombre,{type:b.type})}
export const aTexto=p=>p?p.map(q=>q[0].toFixed(6)+','+q[1].toFixed(6)).join(';'):'';
/* La última versión publicada en GitHub. Las etiquetas son android-<número> */
export async function publicada(){try{const r=await fetch('https://api.github.com/repos/Juangithub123/recorrido-Laguna/releases/latest');if(!r.ok)return null;const j=await r.json(),apk=j.assets.find(a=>a.name.endsWith('.apk')),c=+j.tag_name.split('-')[1];return apk&&c?{codigo:c,nombre:'1.0.'+c,url:apk.browser_download_url}:null}catch{return null}}
export async function versionNueva(){const[v,p]=await Promise.all([N.version(),publicada()]);return p&&p.codigo>v.codigo?p:null}
