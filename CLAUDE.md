# Para trabajar en este repo
- Sitio estático en GitHub Pages, sin paso de build. Hablar en español.
- El bloque de lectura de metadatos (desde `var HUSO`) está repetido en `fotos.js` y `servidor/Codigo.gs`: cambiar los dos.
- Si cambia `servidor/Codigo.gs`, Juan tiene que pegarlo en Apps Script y publicar una **nueva versión** de la misma implementación.
- Al cambiar `fotos.js`, `fotos.css`, `momentos.js`, `paisaje.js` o `config.js`, subir el número `?v=` en `index.html` (si no, el navegador usa la versión vieja).
- Nunca guardar acá el código del grupo ni otros secretos: el repo es público.

## App "Senderismo Comarcal" (carpeta `app/`, rama `app`)
- Se trabaja en la rama `app`. La página del grupo (raíz del repo) no se toca desde ahí.
- GitHub Pages publica solo `main`: para publicar la app, copiar la carpeta a main (`git checkout main && git checkout app -- app && git commit && git push`).
- Al cambiar cualquier archivo de `app/`, subir `VERSION` en `app/sw.js`; si hay archivos nuevos, sumarlos a su lista.
- Nada de servidores ni de subir datos de la gente. No descargar teselas de Esri para uso sin señal.
- `nativa/` es la app de Android (Capacitor). No se compila acá: lo hace GitHub Actions en cada push a `app`, con pruebas en emulador. Los resultados se leen en el registro de los trabajos.
- La clave de firma la tiene Juan y va en los secretos del repo. Nunca commitearla ni generar otra: cambiarla obliga a desinstalar.
