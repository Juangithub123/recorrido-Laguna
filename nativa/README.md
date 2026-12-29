# App de Android

Envuelve la carpeta `app/` con Capacitor y suma lo que el navegador no puede: grabar con el teléfono bloqueado, con el intervalo de GPS que se elija.

- `Grabacion.java`: servicio que mide. Con 20 s o más, prende el GPS, guarda una lectura buena y lo apaga hasta la próxima.
- `Registro.java`: archivo donde queda cada punto apenas llega. `Guia.java`: distancia al sendero. `Campo.java`: puente con la web.
- Del lado web, todo pasa por `app/js/nativo.js` y la sección "App de Android" de `app/js/gps.js`.

## Compilar y publicar
Cada cambio en la rama `app` corre `.github/workflows/android.yml`: compila, prueba en emuladores de Android 12 y 15 (`prueba/emulador.py`) y, si están los secretos `CLAVE_BASE64` y `CLAVE_PASS`, firma y publica el APK en Releases.

La clave de firma no está en el repo. Si se pierde, los que ya instalaron la app tienen que desinstalarla para actualizar, y eso borra sus recorridos.
