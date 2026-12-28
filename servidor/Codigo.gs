// Recorrido de montaña · servidor de fotos, videos y momentos (Google Apps Script)
// Mismo sistema que el Fotolog FAA: la página manda los archivos ya comprimidos y este script los guarda en este Drive.
//
// INSTALAR (una sola vez): elegir la función "instalar" arriba, tocar Ejecutar y aceptar los permisos.
//   Crea la carpeta "Recorrido - fotos", la planilla "Recorrido - datos" y un código para subir.
//   El código queda en la pestaña "config" de la planilla; se puede cambiar ahí.
// Después: Implementar → Nueva implementación → Aplicación web (ejecutar como: yo · acceso: cualquier persona).
// Si se cambia este código: Implementar → Administrar implementaciones → lápiz → Nueva versión.
//
// Hay dos maneras de sumar material:
//   1. Desde la página (botón "Sumar fotos"): llega comprimido, con la hora y la ubicación ya leídas en el teléfono.
//   2. Dejando los originales en la carpeta de Drive: el script les lee la hora y la ubicación y los publica solo.

var CONF = {
  carpeta: 'Recorrido - fotos',
  planilla: 'Recorrido - datos',
  maxFotoKB: 1100,
  maxVideoMB: 25,       // Apps Script no recibe pedidos de más de 50 MB
  total: 1500,
  momentos: 300,
  porVuelta: 6          // archivos sueltos de la carpeta que revisa cada vez
};
var COLS = ['ID', 'Subido', 'Quién', 'Archivo', 'Tipo', 'Hora (UTC)', 'Latitud', 'Longitud', 'Texto', 'Estado', 'Token', 'Origen'];

function instalar() {
  carpeta(); hoja();
  var c = codigo();
  Logger.log('Listo. Código para subir fotos: ' + c + '  ·  Planilla: ' + libro().getUrl() + '  ·  Carpeta: ' + carpeta().getUrl());
}

function doGet(e) {
  var q = (e && e.parameter) || {}, out;
  try {
    if (q.op === 'lista') out = lista();
    else if (q.op === 'estado') out = estado(q);
    else out = { ok: false, err: 'op' };
  } catch (err) { out = { ok: false, err: 'script: ' + (err && err.message ? err.message : String(err)) }; }
  if (q.cb && /^[A-Za-z_$][A-Za-z0-9_$]{0,40}$/.test(q.cb)) {
    return ContentService.createTextOutput(q.cb + '(' + JSON.stringify(out) + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json(out);
}
function doPost(e) {
  var out;
  try {
    var b = JSON.parse(e.postData.contents);
    out = b.op === 'subir' ? subir(b) : b.op === 'editar' ? editar(b) : b.op === 'momento' ? momento(b) : { ok: false, err: 'op' };
  } catch (err) { out = { ok: false, err: 'script: ' + (err && err.message ? err.message : String(err)) }; }
  return json(out);
}
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------- Carpeta, planilla y código ----------
function props() { return PropertiesService.getScriptProperties(); }
function libro() {
  var id = props().getProperty('PLANILLA');
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.create(CONF.planilla); props().setProperty('PLANILLA', ss.getId());
  return ss;
}
function carpeta() {
  var id = props().getProperty('CARPETA');
  if (id) return DriveApp.getFolderById(id);
  var f = DriveApp.createFolder(CONF.carpeta); props().setProperty('CARPETA', f.getId());
  return f;
}
function hoja() {
  var ss = libro(), sh = ss.getSheetByName('fotos');
  if (!sh) { sh = ss.insertSheet('fotos'); sh.appendRow(COLS); sh.setFrozenRows(1); }
  return sh;
}
function codigo() {
  var ss = libro(), sh = ss.getSheetByName('config');
  if (!sh) {
    sh = ss.insertSheet('config');
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789', c = '';
    for (var i = 0; i < 8; i++) c += abc[Math.floor(Math.random() * abc.length)];
    sh.getRange('B1:B2').setNumberFormat('@');
    sh.getRange('A1:B1').setValues([['Código para subir', c]]);
  }
  return String(sh.getRange('B1').getValue()).trim();
}
function vale(c) { var k = codigo(); return !!(k && c && String(c).trim().toLowerCase() === k.toLowerCase()); }
function filas() {
  return hoja().getDataRange().getValues().slice(1).map(function (f, i) {
    return { id: String(f[0]), n: String(f[2]), file: String(f[3]), tipo: String(f[4]), hora: f[5] ? new Date(f[5]).getTime() : null,
      lat: f[6] === '' ? null : Number(f[6]), lon: f[7] === '' ? null : Number(f[7]), txt: String(f[8] || ''), st: String(f[9] || 'ok'), tok: String(f[10] || ''), fila: i + 2 };
  }).filter(function (f) { return f.id; });
}
// una planilla ejecuta como fórmula lo que empieza con = + - @
function texto(s, n) { return String(s || '').replace(/[\u0000-\u001f]/g, ' ').replace(/^[=+\-@\s]+/, '').slice(0, n); }
function numero(x, max) { if (x === null || x === undefined || x === '') return ''; var v = Number(x); return isFinite(v) && Math.abs(v) <= max ? v : ''; }
function fecha(ms) { var v = Number(ms); return v > 946684800000 && v < 4102444800000 ? new Date(v) : ''; }
function nuevoId() { return 'm' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }
function compartir(file) { try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); return true; } catch (e) { return false; } }

// ---------- Subir desde la página ----------
function subir(b) {
  if (!vale(b.codigo)) return { ok: false, err: 'codigo' };
  var video = b.tipo === 'video', dat = String(b.datos || '');
  var mime = video ? (/^video\/(mp4|webm|quicktime|3gpp)$/.test(b.mime) ? b.mime : '') : 'image/jpeg';
  if (!mime) return { ok: false, err: 'formato' };
  if (!dat || dat.length > (video ? CONF.maxVideoMB * 1024 : CONF.maxFotoKB) * 1400) return { ok: false, err: 'tamaño' };
  var tok = texto(b.token, 24);
  var ya = tok && filas().filter(function (f) { return f.tok === tok; })[0];
  if (ya) return { ok: true, id: ya.id };
  var id = nuevoId(), ext = { 'image/jpeg': 'jpg', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/3gpp': '3gp' }[mime];
  // el archivo se guarda fuera del turno, para que varias personas puedan subir a la vez
  if (hoja().getLastRow() > CONF.total) return { ok: false, err: 'lleno' };
  var file = carpeta().createFile(Utilities.newBlob(Utilities.base64Decode(dat), mime, id + '.' + ext));
  file.setDescription('recorrido:' + id);     // marca para que el repaso de la carpeta no lo cuente dos veces
  compartir(file);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) { file.setTrashed(true); return { ok: false, err: 'ocupado' }; }
  try {
    hoja().appendRow([id, new Date(), texto(b.quien, 20), file.getId(), video ? 'video' : 'foto', fecha(b.hora), numero(b.lat, 90), numero(b.lon, 180), texto(b.texto, 200), 'ok', tok, 'página']);
  } finally { lock.releaseLock(); }
  return { ok: true, id: id };
}
function estado(q) {
  var igual = function (x) { return x.tok === String(q.token); };
  var f = q.token && (filas().filter(igual)[0] || momentos().filter(igual)[0]);
  return f ? { ok: true, id: f.id } : { ok: false, err: 'no' };
}

// ---------- Lista ----------
function lista() {
  try { repasar(); } catch (e) { Logger.log(e); }
  var ms = momentos().filter(function (m) { return m.st === 'ok'; }).map(function (m) {
    return { id: m.id, n: m.n, hora: m.hora, titulo: m.titulo, nota: m.nota };
  });
  return { ok: true, momentos: ms, fotos: filas().filter(function (f) { return f.st === 'ok'; }).map(function (f) {
    return { id: f.id, n: f.n, file: f.file, tipo: f.tipo, hora: f.hora, lat: f.lat, lon: f.lon, txt: f.txt };
  }) };
}
// Cambiar la hora o el texto, u ocultar (no borra el archivo del Drive)
function editar(q) {
  if (!vale(q.codigo)) return { ok: false, err: 'codigo' };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, err: 'ocupado' };
  try {
    var f = filas().filter(function (x) { return x.id === q.id; })[0], sh = hoja();
    if (!f) return { ok: false, err: 'no' };
    if (q.hora) sh.getRange(f.fila, 6, 1, 3).setValues([[fecha(q.hora), '', '']]);   // si se ubica a mano, manda la hora
    if (q.texto !== undefined) sh.getRange(f.fila, 9).setValue(texto(q.texto, 200));
    if (q.ocultar) sh.getRange(f.fila, 10).setValue('oculta');
    return { ok: true };
  } finally { lock.releaseLock(); }
}

// ---------- Momentos ----------
function hojaMomentos() {
  var ss = libro(), sh = ss.getSheetByName('momentos');
  if (!sh) { sh = ss.insertSheet('momentos'); sh.appendRow(['ID', 'Subido', 'Quién', 'Hora (UTC)', 'Título', 'Nota', 'Estado', 'Token']); sh.setFrozenRows(1); }
  return sh;
}
function momentos() {
  return hojaMomentos().getDataRange().getValues().slice(1).map(function (f, i) {
    return { id: String(f[0]), n: String(f[2]), hora: f[3] ? new Date(f[3]).getTime() : null, titulo: String(f[4]), nota: String(f[5]), st: String(f[6] || 'ok'), tok: String(f[7] || ''), fila: i + 2 };
  }).filter(function (m) { return m.id && m.hora; });
}
// el apóstrofo hace que la planilla guarde como texto algo como "17:05" en vez de convertirlo
function comoTexto(s, n) { var t = texto(s, n); return t ? "'" + t : ''; }
// sin id: crea; con id: cambia o borra (la fila queda, marcada como oculta)
function momento(q) {
  if (!vale(q.codigo)) return { ok: false, err: 'codigo' };
  if (!q.ocultar && !texto(q.titulo, 40)) return { ok: false, err: 'titulo' };
  if (!q.ocultar && !fecha(q.hora)) return { ok: false, err: 'hora' };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, err: 'ocupado' };
  try {
    var sh = hojaMomentos(), todos = momentos();
    if (q.id) {
      var m = todos.filter(function (x) { return x.id === q.id; })[0];
      if (!m) return { ok: false, err: 'no' };
      if (q.ocultar) sh.getRange(m.fila, 7).setValue('oculto');
      else sh.getRange(m.fila, 4, 1, 3).setValues([[fecha(q.hora), comoTexto(q.titulo, 40), comoTexto(q.nota, 120)]]);
      return { ok: true, id: m.id };
    }
    var tok = texto(q.token, 24), ya = tok && todos.filter(function (x) { return x.tok === tok; })[0];
    if (ya) return { ok: true, id: ya.id };
    if (todos.length >= CONF.momentos) return { ok: false, err: 'lleno' };
    var id = nuevoId();
    sh.appendRow([id, new Date(), comoTexto(q.quien, 20), fecha(q.hora), comoTexto(q.titulo, 40), comoTexto(q.nota, 120), 'ok', tok]);
    return { ok: true, id: id };
  } finally { lock.releaseLock(); }
}

// ---------- Archivos dejados a mano en la carpeta de Drive ----------
function repasar() {
  var c = CacheService.getScriptCache();
  if (c.get('repaso')) return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(500)) return;
  try {
    c.put('repaso', '1', 60);
    var ya = {}; filas().forEach(function (f) { ya[f.file] = 1; });
    var it = carpeta().getFiles(), n = 0;
    while (it.hasNext() && n < CONF.porVuelta) {
      var f = it.next(), id = f.getId(), m = String(f.getMimeType());
      if (ya[id] || /^recorrido:/.test(f.getDescription() || '')) continue;
      var video = /^video\//.test(m);
      if (!video && !/^image\//.test(m)) continue;
      n++;
      var d = {};
      try { if (f.getSize() < 45e6) { var by = f.getBlob().getBytes(); d = video ? leerVideo(by) : leerFoto(by); } } catch (e) {}
      if (!d.hora) d.hora = horaDelNombre(f.getName());
      compartir(f);
      hoja().appendRow([nuevoId(), new Date(), '', id, video ? 'video' : 'foto', fecha(d.hora), numero(d.lat, 90), numero(d.lon, 180), texto(f.getName().match(/^(IMG|VID|PXL|DSC|MVIMG|\d{8})/i) ? '' : f.getName().replace(/\.\w+$/, ''), 200), 'ok', '', 'carpeta']);
    }
    if (n === CONF.porVuelta) c.remove('repaso');   // quedaron más: seguir en la próxima visita
  } finally { lock.releaseLock(); }
}

// ===== lectura de hora y ubicación (igual en la página: bloque "METADATOS" de index.html) =====
var HUSO = -3;   // si la foto no dice su huso horario, se toma el de Argentina
function horaDelNombre(n) {   // IMG_20261227_171530.jpg, VID-..., PXL_20261227_201530123
  var m = String(n).match(/(20\d\d)[-_]?([01]\d)[-_]?([0-3]\d)[-_ T]+([0-2]\d)[-_.:]?([0-5]\d)[-_.:]?([0-5]\d)/);
  if (!m) return null;
  return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - (/^PXL/i.test(n) ? 0 : HUSO * 36e5);   // los Pixel nombran en UTC
}
function leerFoto(b) {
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
      var z = (str(e[0x9011]) || str(e[0x9010])).match(/([+-])(\d\d):?(\d\d)/), h = z ? (z[1] === '-' ? -1 : 1) * (+z[2] + z[3] / 60) : HUSO;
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
// ===== fin de lectura =====
