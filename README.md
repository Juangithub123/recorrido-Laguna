# Recorrido de montaña · 27 de diciembre de 2026

Página con el recorrido GPS sobre el relieve 3D, una línea de tiempo y las fotos y videos del grupo ubicados solos.

- `index.html`: la montaña, el trazo y la línea de tiempo. Los momentos están en la lista `MOMENTOS`.
- `fotos.js` y `fotos.css`: subir, ubicar y mostrar las fotos.
- `paisaje.js`: árboles, rocas, agua y grano del suelo, simulados a partir de la imagen satelital y el relieve.
- `momentos.js`: tocar el sendero y cargar momentos, que quedan en la pestaña `momentos` de la planilla.
- `config.js`: dirección del Apps Script (termina en `/exec`).
- `servidor/`: el Apps Script que guarda todo en Google Drive.

## Cómo se ubica cada foto
1. Por su GPS, si lo trae y cae en la zona.
2. Si no, por la hora en que se sacó, comparada con la hora del recorrido.
3. Si no trae hora (WhatsApp la borra), se elige a mano.

## Dos maneras de sumar
- **Desde la página**, botón "Sumar fotos": se achican en el teléfono (fotos hasta 1 MB, videos hasta 24 MB) y piden el código del grupo.
- **Dejando los originales en la carpeta "Recorrido - fotos" de Drive**: aparecen solas la próxima vez que alguien abre la página.

El código está en la pestaña `config` de la planilla "Recorrido - datos". No va en este repo.

## Instalar el servidor (una vez)
1. Abrir el proyecto de Apps Script, elegir la función `instalar`, tocar Ejecutar y aceptar los permisos.
2. Implementar → Nueva implementación → Aplicación web · Ejecutar como: yo · Acceso: cualquier persona.
3. Copiar la dirección que termina en `/exec` en `config.js`.

Relieve: Terrain Tiles (Mapzen, SRTM/USGS). Imagen: Esri, Maxar, Earthstar Geographics. Agua: © OpenStreetMap.
