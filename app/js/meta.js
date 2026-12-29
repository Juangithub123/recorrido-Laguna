/* Lee hora y ubicación de fotos (EXIF) y videos (MP4/MOV) sin subirlos a ningún lado. */
function horaDelNombre(n, huso) {   // IMG_20261227_171530.jpg, VID-..., PXL_20261227_201530123
  var m = String(n).match(/(20\d\d)[-_]?([01]\d)[-_]?([0-3]\d)[-_ T]+([0-2]\d)[-_.:]?([0-5]\d)[-_.:]?([0-5]\d)/);
  if (!m) return null;
  return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - (/^PXL/i.test(n) ? 0 : huso*36e5);   // los Pixel nombran en UTC
}
function leerFoto(b, huso) {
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
      var z = (str(e[0x9011]) || str(e[0x9010])).match(/([+-])(\d\d):?(\d\d)/), h = z ? (z[1] === '-' ? -1 : 1) * (+z[2] + z[3] / 60) : huso;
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

const bytes=async(f,a,b)=>new Uint8Array(await f.slice(a,b).arrayBuffer());
async function moov(f){                 // en los videos el índice puede estar al final: se salta de caja en caja sin leer todo
  let p=0;for(let i=0;i<60&&p+16<=f.size;i++){const c=new DataView(await f.slice(p,p+16).arrayBuffer());let n=c.getUint32(0);const t=String.fromCharCode(c.getUint8(4),c.getUint8(5),c.getUint8(6),c.getUint8(7));
    if(n===1)n=c.getUint32(8)*4294967296+c.getUint32(12);if(n===0)n=f.size-p;if(n<8)break;if(t==='moov')return bytes(f,p,p+Math.min(n,3e7));p+=n}
  return new Uint8Array()}
/* Devuelve {tipo, hora (ms) , lat, lon}. husoMin: minutos respecto de UTC si la foto no lo dice */
export async function leerMedio(f,husoMin){
  const video=/^video\//.test(f.type)||/\.(mp4|mov|m4v|webm|3gp)$/i.test(f.name),huso=husoMin/60;let m={};
  try{m=video?leerVideo(await moov(f)):leerFoto(await bytes(f,0,262144),huso)}catch{}
  if(!m.hora){const h=horaDelNombre(f.name,huso);if(h)m.hora=h}
  return{tipo:video?'video':'foto',...m}}
