"""Prueba en un emulador de Android: graba con la pantalla bloqueada, corta el GPS entre lecturas, avisa desvíos,
sobrevive a que cierren la app, y exporta e importa archivos."""
import json, os, re, subprocess, sys, threading, time, urllib.request
import websocket
PK = 'ar.comarca.senderismo'
os.makedirs('resultado', exist_ok=True)
fallas = []
def adb(*a, t=60, ok=True):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=t)
    if ok and r.returncode: print('  adb', a[:4], r.stderr.decode()[:200])
    return r.stdout.decode(errors='replace')
sh = lambda c, **k: adb('shell', c, **k)
def foto(n):
    with open(f'resultado/{n}.png', 'wb') as f: f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
def ver(n, si, extra=''):
    print(('BIEN  ' if si else 'FALLA ') + n, extra, flush=True)
    if not si: fallas.append(n)

class Pagina:
    def __init__(s):
        for _ in range(40):
            try:
                pid = sh(f'pidof {PK}').strip().split()[0]
                adb('forward', 'tcp:9333', f'localabstract:webview_devtools_remote_{pid}')
                j = json.load(urllib.request.urlopen('http://127.0.0.1:9333/json', timeout=5))
                u = [x for x in j if x['type'] == 'page' and 'localhost' in x['url']][0]['webSocketDebuggerUrl']
                s.ws = websocket.create_connection(u, suppress_origin=True, timeout=90); s.i = 0
                return
            except Exception as e: err = e; time.sleep(1)
        raise err
    def js(s, c):
        s.i += 1
        s.ws.send(json.dumps({'id': s.i, 'method': 'Runtime.evaluate', 'params': {'expression': c, 'awaitPromise': True, 'returnByValue': True, 'userGesture': True}}))
        while True:
            try: r = json.loads(s.ws.recv())
            except Exception as x:
                print('  LA PÁGINA NO RESPONDE a', c[:80], x); print(adb('logcat', '-d', '-b', 'crash')[-3500:]); raise
            if r.get('id') == s.i:
                if 'exceptionDetails' in r['result']: print('  JS', json.dumps(r['result']['exceptionDetails'])[:400])
                return r['result']['result'].get('value')
    def tocar(s, texto, dentro='document', espera=1.0):
        r = s.js(f"(()=>{{const b=[...{dentro}.querySelectorAll('button')].filter(b=>b.offsetParent||b.getClientRects().length).find(b=>b.textContent.trim().startsWith({json.dumps(texto)})||b.getAttribute('aria-label')==={json.dumps(texto)});b?.click();return !!b}})()")
        if not r: print('  no encontré el botón', texto)
        time.sleep(espera); return r

ej = json.load(open('app/ejemplo.json'))['puntos']
donde = {'i': 0, 'fijo': None, 'sigue': True}
def caminar():
    k = 0
    while donde['sigue']:
        la, lo, e = donde['fijo'] or ej[min(len(ej) - 1, int(donde['i']))][:3]
        subprocess.run(['adb', 'emu', 'geo', 'fix', str(lo + (k % 2) * 1e-6), str(la), str(e)], capture_output=True)
        k += 1; donde['i'] += .35; time.sleep(1)
csv = lambda: [l for l in sh(f'run-as {PK} cat files/recorrido.csv', ok=False).splitlines() if l and l[0] in 'PMC']
prefs = lambda: sh(f'run-as {PK} cat shared_prefs/grabacion.xml', ok=False)
def gps_activo():      # ¿la app tiene un pedido de GPS abierto ahora?
    d = sh('dumpsys location'); m = re.search(r'gps provider:(.*?)(?=\n  \w+ provider:|\Z)', d, re.S)
    return PK in re.sub(r'(?s)(historical|last|event log|Event Log).*', '', m[1]) if m else None

sh('settings put secure location_mode 3'); sh('settings put global stay_on_while_plugged_in 0'); sh('settings put system screen_off_timeout 1800000')
print(adb('install', '-r', '-g', sys.argv[1], t=180).strip())
threading.Thread(target=caminar, daemon=True).start()
sh(f'am start -n {PK}/.MainActivity'); time.sleep(8)
p = Pagina(); print('WebView', p.js('navigator.userAgent')); ver('modo nativo', p.js('comarcal.G.nativo') is True)
foto('1-inicio'); print('márgenes:', p.js("(()=>{const r=e=>{const b=document.querySelector(e).getBoundingClientRect();return [b.top,b.bottom].map(Math.round)},s=getComputedStyle(document.documentElement);return JSON.stringify({alto:innerHeight,ancho:innerWidth,arriba:s.getPropertyValue('--safe-area-inset-top'),abajo:s.getPropertyValue('--safe-area-inset-bottom'),barra:r('#barra'),titulo:r('h1'),desborda:document.documentElement.scrollWidth})})()")); p.tocar('Abrir el ejemplo', espera=4); foto('2-detalle')
print('video:', p.js("(async()=>{if(!window.VideoEncoder)return 'sin VideoEncoder';const r=[];for(const c of ['avc1.640028','avc1.42001f','vp09.00.40.08'])r.push(c+' '+(await VideoEncoder.isConfigSupported({codec:c,width:1280,height:720,framerate:30,bitrate:6e6})).supported);return r.join()})()"))
p.tocar('Seguir como guía', espera=4); foto('3-guia')
p.tocar('Grabar recorrido', espera=6); foto('4-empezar')
p.js("(()=>{const i=document.querySelector('dialog input[type=number]');i.value='20';i.onchange({target:i})})()")
p.tocar('Empezar', 'document.getElementById("dlg")', 4)
ver('servicio en marcha', 'grabando' in prefs(), prefs()[-400:] if 'grabando' not in prefs() else '')
time.sleep(25); foto('5-grabando'); n = p.js('comarcal.G.puntos.length'); ver('la app muestra los puntos', (n or 0) >= 1, n)

print('— pantalla bloqueada —'); sh('input keyevent 26'); time.sleep(3)
ver('pantalla apagada', 'mWakefulness=Awake' not in sh('dumpsys power | grep mWakefulness='))
a = len(csv()); t0 = time.time(); act = []
while time.time() - t0 < 125: act.append(gps_activo()); time.sleep(1.5)
b = len(csv()); ver('graba bloqueado, uno cada 20 s', 5 <= b - a <= 8, f'{b - a} puntos en 125 s')
ver('apaga el GPS entre lecturas', 0 < sum(map(bool, act)) < len(act) * .6, f'prendido en {sum(map(bool, act))} de {len(act)} muestras')
h = [int(l.split(',')[4]) for l in csv() if l[0] == 'P']; print('  separación entre puntos (s):', [y - x for x, y in zip(h, h[1:])])

print('— reposo profundo (Doze) —'); sh('dumpsys battery unplug'); print('  ', sh('dumpsys deviceidle force-idle').strip()); a = len(csv()); time.sleep(75); b = len(csv())
print(f'  {b - a} puntos en 75 s con reposo forzado (en la montaña solo pasa si el teléfono está quieto un rato largo)'); sh('dumpsys deviceidle unforce'); sh('dumpsys battery reset'); time.sleep(25)
c = len(csv()); ver('sigue después del reposo', c > b, f'{c - b} más')

print('— desvío —'); q = ej[int(donde['i'])]; donde['fijo'] = (q[0] + .004, q[1] + .004, q[2]); time.sleep(50)
nt = sh('dumpsys notification --noredact'); m = re.search(r'Est[áa]s a \d+ m del sendero', nt); ver('avisa el desvío bloqueado', bool(m), m and m[0]); donde['fijo'] = None; time.sleep(30)

print('— la app cerrada desde recientes —'); sh('input keyevent 224'); sh('wm dismiss-keyguard'); time.sleep(2)
tid = re.search(r'(?:taskId=|Task\{\S+ #)(\d+)[^\n]*' + PK, sh('dumpsys activity activities')); sh('input keyevent 3'); time.sleep(1)
if tid: sh(f'am stack remove {tid[1]}', ok=False)
time.sleep(3); a = len(csv()); time.sleep(50); b = len(csv()); ver('sigue grabando sin la app abierta', b - a >= 1, f'{b - a} puntos en 50 s')

print('— marcar desde la notificación —'); sh('cmd statusbar expand-notifications'); time.sleep(3); foto('6-notificacion')
def boton(t):
    sh('uiautomator dump /sdcard/v.xml'); x = sh('cat /sdcard/v.xml'); m = re.search(r'text="' + t + r'"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x, re.I)
    if m: a, b, c, d = map(int, m.groups()); sh(f'input tap {(a + c) // 2} {(b + d) // 2}'); return True
    return False
ok = boton('Marcar este punto')
if not ok:       # en algunas versiones la notificación viene plegada
    m = re.findall(r'content-desc="Expand"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', sh('cat /sdcard/v.xml'))
    if m: a, b, c, d = map(int, m[-1]); sh(f'input tap {(a + c) // 2} {(b + d) // 2}'); time.sleep(2); foto('6b-notificacion'); ok = boton('Marcar este punto')
    if not ok: print('  textos:', re.findall(r'(?:text|content-desc)="([^"]+)"', sh('cat /sdcard/v.xml'))[:50])
time.sleep(20); ver('marca un punto', any(l[0] == 'M' for l in csv()), '' if ok else 'no se vio el botón'); sh('cmd statusbar collapse')

print('— volver a la app —'); sh(f'am start -n {PK}/.MainActivity'); time.sleep(9); p = Pagina(); time.sleep(5)
e = p.js('({e:comarcal.G.estado,n:comarcal.G.puntos.length,m:comarcal.A.p?.momentos.length,on:comarcal.G.encendido,km:comarcal.G.largo})'); foto('7-vuelta')
ver('recupera todo', e and e['e'] == 'grabando' and e['n'] >= 10, json.dumps(e)); ver('el punto marcado aparece', e and (e.get('m') or 0) >= 1)
p.tocar('Ahorro de energía', espera=2); foto('8-ahorro'); p.tocar('Listo', 'document.getElementById("dlg")')
p.tocar('Pausar', espera=3); a = len(csv()); time.sleep(30); ver('la pausa no graba', len([l for l in csv()[a:] if l[0] == 'P']) == 0); p.tocar('Seguir grabando', espera=25)
p.tocar('Terminar', espera=1); p.tocar('Terminar y guardar', 'document.getElementById("dlg")', 6); foto('9-terminado')
ver('queda guardado', (p.js('comarcal.A.p?.puntos.length') or 0) >= 10, p.js('comarcal.A.p?.puntos.length')); ver('el servicio se apaga', 'Grabacion' not in sh(f'dumpsys activity services {PK} | grep ServiceRecord', ok=False)); ver('el GPS queda libre', not gps_activo())

print('— archivos —'); p.tocar('Exportar'); p.tocar('Guardar en Descargas', 'document.getElementById("dlg")', .5); p.tocar('GPX', 'document.getElementById("dlg")', 5)
f = sh('ls "/sdcard/Download/Senderismo Comarcal/"', ok=False).strip(); ver('guarda en Descargas', '.gpx' in f, f)
p.tocar('Exportar'); p.tocar('Compartir', 'document.getElementById("dlg")', .5); p.tocar('GPX', 'document.getElementById("dlg")', 4); foto('10-compartir'); ver('abre Compartir', 'hooser' in sh('dumpsys activity activities | grep -i -E "resumed"'))
antes = p.js("import('./js/datos.js').then(d=>d.claves('proyectos')).then(k=>k.length)")
def boton_parcial(t):
    sh('uiautomator dump /sdcard/v.xml'); x = sh('cat /sdcard/v.xml'); m = re.search(r'text="[^"]*' + t + r'[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x, re.I)
    if m: a, b, c, d = map(int, m.groups()); sh(f'input tap {(a + c) // 2} {(b + d) // 2}'); return True
    return False
el = boton_parcial('Abrir recorrido') or boton_parcial('Senderismo')      # se la comparte a sí misma: prueba la salida y la entrada
if not el: sh('input swipe 540 1900 540 600 300'); time.sleep(1.5); el = boton_parcial('Abrir recorrido') or boton_parcial('Senderismo')
time.sleep(5); print('  después de elegir:', sh('dumpsys activity activities | grep -E "ResumedActivity" | head -2').strip()[:200])
if 'hooser' in sh('dumpsys activity activities | grep -E "ResumedActivity"'): boton_parcial('Abrir recorrido'); time.sleep(4); print('  segundo toque:', sh('dumpsys activity activities | grep -E "ResumedActivity" | head -1').strip()[:200])
p = Pagina(); d = antes
for _ in range(15):
    d = p.js("import('./js/datos.js').then(d=>d.claves('proyectos')).then(k=>k.length)")
    if d != antes: break
    time.sleep(2)
ver('recibe un GPX compartido', d == antes + 1, f'{antes} → {d}' + ('' if el else ' (no apareció en la lista)')); foto('11-importado')
if d != antes + 1: print('  avisos:', p.js("document.getElementById('avisos').innerText")); print('\n'.join(l[:240] for l in adb('logcat', '-d').splitlines() if re.search(r'recibido|START u0|/entrada|FileProvider', l))[-2500:]); print('  textos:', re.findall(r'text="([^"]+)"', sh('cat /sdcard/v.xml'))[:40]); sh('input keyevent 4'); time.sleep(2)
p.tocar('Ver en 3D', espera=1); t = time.time()
while time.time() - t < 90 and not p.js('!!comarcal.E3?.tieneSat()'): time.sleep(2)
ver('3D', p.js('!!comarcal.E3?.tieneSat()') is True, f'{time.time() - t:.0f} s'); time.sleep(4); foto('12-3d')
sh('input keyevent 4'); time.sleep(1.5); ver('botón atrás', p.js('comarcal.A.vista') == 'detalle', p.js('comarcal.A.vista'))
cr = adb('logcat', '-d', '-b', 'crash'); ver('sin cierres inesperados', PK not in cr, cr[:1500]); open('resultado/recorrido.csv', 'w').write('\n'.join(csv())); open('resultado/log.txt', 'w').write(adb('logcat', '-d')[-400000:])
donde['sigue'] = False; print('\nRESULTADO:', 'todo bien' if not fallas else 'fallaron ' + ', '.join(fallas)); sys.exit(bool(fallas))
