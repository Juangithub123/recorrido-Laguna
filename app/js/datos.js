/* Todo queda en este dispositivo (IndexedDB). Nada se sube a ningún lado. */
let db;
const abrir=()=>db||(db=new Promise((ok,mal)=>{const q=indexedDB.open('senderismo-comarcal',1);
  q.onupgradeneeded=()=>{const d=q.result;d.createObjectStore('proyectos',{keyPath:'id'});d.createObjectStore('medios',{keyPath:'id'}).createIndex('proyecto','proyecto');
    d.createObjectStore('teselas');d.createObjectStore('zonas',{keyPath:'id'});d.createObjectStore('vivo',{autoIncrement:true});d.createObjectStore('estado')};
  q.onsuccess=()=>{q.result.onversionchange=()=>{q.result.close();db=null};ok(q.result)};q.onerror=()=>{db=null;mal(q.error)}}));
async function tx(almacen,modo,f){const d=await abrir();return new Promise((ok,mal)=>{const t=d.transaction(almacen,modo),r=f(t.objectStore(almacen));t.oncomplete=()=>ok(r&&'result'in r?r.result:undefined);t.onerror=t.onabort=()=>mal(t.error||Error('almacenamiento'))})}
export const leer=(a,k)=>tx(a,'readonly',s=>s.get(k));
export const todos=a=>tx(a,'readonly',s=>s.getAll());
export const claves=a=>tx(a,'readonly',s=>s.getAllKeys());
export const guardar=(a,v,k)=>tx(a,'readwrite',s=>k===undefined?s.put(v):s.put(v,k));
export const borrar=(a,k)=>tx(a,'readwrite',s=>s.delete(k));
export const vaciar=a=>tx(a,'readwrite',s=>s.clear());
export const varias=(a,ops)=>tx(a,'readwrite',s=>{for(const[k,v]of ops)v===undefined?s.delete(k):s.put(v,k)});
export const mediosDe=p=>tx('medios','readonly',s=>s.index('proyecto').getAll(p));
export const nuevoId=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);

export async function borrarProyecto(id){for(const m of await mediosDe(id))await borrar('medios',m.id);await borrar('proyectos',id)}
export async function guardarProyecto(p){p.modificado=Date.now();await guardar('proyectos',p);return p}

const DEF={tema:'auto',hd:true,base:'topo',base3:'sat',sombra:40,curvas:45,senderos:true,otros:true,desvio:40,cada:30,ritmo:30,pantalla:true,sonido:true,original:false,ahorroAuto:true};
let aj={...DEF};try{aj={...DEF,...JSON.parse(localStorage.getItem('comarcal-ajustes')||'{}')}}catch{}
export const ajustes=aj;
export const ajustar=(k,v)=>{aj[k]=v;try{localStorage.setItem('comarcal-ajustes',JSON.stringify(aj))}catch{}dispatchEvent(new CustomEvent('ajuste',{detail:k}))};
export async function espacio(){try{const e=await navigator.storage.estimate();return{usado:e.usage||0,libre:(e.quota||0)-(e.usage||0),fijo:await navigator.storage.persisted?.()}}catch{return null}}
export const fijar=()=>navigator.storage?.persist?.().catch(()=>false);
export const megas=b=>b<1048576?Math.max(1,Math.round(b/1024))+' KB':b<1073741824?(b/1048576).toFixed(b<1e7?1:0).replace('.',',')+' MB':(b/1073741824).toFixed(1).replace('.',',')+' GB';
