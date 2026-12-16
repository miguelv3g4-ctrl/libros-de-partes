# Servidor de sincronización (libros-sync)

Worker de Cloudflare con D1 (gratis, sin R2) que deja a la tablet y a la computadora ver los mismos datos. Un solo usuario. Guarda registros (JSON, gana el cambio más nuevo: `ts`, y en empate el aparato mayor) y archivos grandes («blobs», verificados por sha256, partidos en partes de 1 MB).

## Desplegar (en esta carpeta `servidor/`)
1. Crear las 5 bases y copiar cada `database_id` a `wrangler.toml` (reemplaza `PONER`):
   `npx wrangler d1 create libros-meta` y `libros-blobs-0`, `libros-blobs-1`, `libros-blobs-2`, `libros-blobs-3`.
2. Crear las tablas:
   `npx wrangler d1 execute libros-meta --remote --file schema-meta.sql`
   y para cada `libros-blobs-N`: `npx wrangler d1 execute libros-blobs-N --remote --file schema-blobs.sql`.
3. Poner la llave: elegir una llave larga y aleatoria, calcular su sha256 en hex y guardarlo:
   `npx wrangler secret put LLAVE_SHA256` (pegar el sha256, no la llave).
4. `npx wrangler deploy`.
5. Conectar cada aparato abriendo la app con `#sync=<llave>`.

## Límites gratis
- D1: 500 MB por base. Los blobs se reparten en 4 bases: unos 2 GB en total.
- 100 000 filas escritas por día (cada parte de 1 MB y cada registro cuenta).
- Cuerpo JSON máx. 5 MB; archivo máx. 25 MB.

## Si se llena
- `POST /limpiar` (misma llave): borra los blobs que ningún registro vivo usa (ignora los subidos hace menos de 1 hora) y vacía el `datos` de registros borrados hace más de 30 días. Responde `{blobsBorrados, bytesLiberados}`. La app lo llama después de archivar un libro.
- `GET /estado` muestra registros, blobs y bytes.
- Opciones: (1) borrar blobs viejos que ya no usa ningún registro; (2) crear más bases de blobs (cambiar `% 4` en `elegirBase` y agregar bindings; los blobs ya guardados guardan su `base`); (3) pasar al plan de pago de Workers/D1.

## Probar sin Cloudflare
`node servidor/worker.test.mjs` (usa una base D1 falsa en memoria).
