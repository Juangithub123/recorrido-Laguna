# Senderismo Comarcal

App web instalable para registrar recorridos, llevar mapas sin señal, ubicar fotos y momentos, y verlos en 3D. Todo queda en el dispositivo de cada persona (IndexedDB): no hay servidor ni cuenta.

- `js/main.js`: pantallas y lógica general. `js/ui.js`, `js/iconos.js`, `estilo.css`: interfaz.
- `js/datos.js`: almacenamiento y ajustes. `js/geo.js`: cuentas (distancia, desnivel, dificultad, sol).
- `js/mapas.js`: teselas, relieve, curvas de nivel, OpenStreetMap y descarga de zonas. `js/mapa2d.js`: mapa de campo (Leaflet).
- `js/gps.js`: ubicación, grabación, guía y ahorro de energía.
- `js/formatos.js`: GPX, KML, KMZ, TCX, GeoJSON y proyecto `.zip`. `js/meta.js`: hora y GPS de fotos y videos.
- `js/escena.js`, `js/paisaje.js`: 3D (three.js). `js/video.js`: cámaras y exportación a MP4.
- `sw.js`: hace que abra sin señal.

## Límites conocidos
- El navegador corta el GPS con la pantalla bloqueada o con otra app adelante. Para grabar con el teléfono bloqueado está la app de Android (carpeta `nativa/`).
- La imagen de Esri no se puede guardar para usar sin señal (lo prohíben sus condiciones): solo se ve en línea. Sin señal se usa Sentinel-2 cloudless 2024 de EOX, con licencia CC BY-NC-SA 4.0 (uso no comercial, con atribución).
