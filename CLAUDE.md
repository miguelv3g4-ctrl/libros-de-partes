# Libros de partes — mapa del proyecto

Leer esto antes de explorar: dice dónde está cada cosa para no gastar contexto buscando. Mantenerlo al día en el mismo commit cuando se agrega o mueve una sección.

## Qué es
- PWA de Miguel para su tablet Android (Lenovo, lápiz + teclado). Libros de partes de moldeo: hojas de notas por número de parte (PN) y secciones de validación.
- Separada de IMMD Academy y de monedas. Español simple.
- En línea: https://miguelv3g4-ctrl.github.io/libros-de-partes/ · repo `miguelv3g4-ctrl/libros-de-partes`, rama `main` (GitHub Pages publica solo al hacer push).
- JS puro, sin librerías ni build. Sin backend. La IA es Gemini con la llave de Miguel (ajustes de la app).

## Reglas
- **Set-Up = documento oficial:** en el Excel solo cambia la información de las celdas amarillas y de letra roja (más P20/P21 y las marcas de dibujos pedidas). Nunca el formato. Comparar contra el original en Excel antes de publicar.
- Cada publicación: subir `CACHE = 'ldp-vN'` en `sw.js` y agregar todo archivo nuevo a `PRECACHE`.
- Módulos: IIFE `(function(global){…})(typeof window!=='undefined'?window:null)`, `init(app)`, `abrir(pn)`, panel a pantalla completa con CSS prefijado, botones ≥ 44 px, IndexedDB propia, lógica pura en `module.exports={logica}` con su `*.test.js`.
- Cada sección tiene botón «💾 Guardar» (`guardarAhora`) además del guardado automático: lo pendiente se guarda ya, se espera la confirmación de IndexedDB y muestra «Guardado ✓» o «No se pudo guardar: …»; con cambios sin guardar dice «Guardar •». La hoja de notas usa su propio «Guardar hoja».
- Sin navegador automático: verificar con `node --check`, los `*.test.js` y Excel/PowerPoint por COM.

## Cómo se trabaja (equipo de agentes)
- **Opus** (sesión principal) entiende el pedido, decide el diseño, resuelve lo difícil y revisa el resultado (Excel y PowerPoint por COM, tests).
- **explorador** (Haiku) solo para lo que este mapa no dice. **programador** (Sonnet) escribe el código con instrucciones completas (`archivo:línea`, qué cambiar, cómo probar, «Tiempo estimado»).
- Piezas independientes = varios programadores a la vez, cada uno con archivos exclusivos (nunca dos en el mismo archivo). Cambios de una o dos líneas: Opus directo.

## Mapa de archivos
| Archivo | Qué hace |
|---|---|
| `index.html` (~4000 líneas) | La hoja de notas: dibujo, lápiz, fotos, cámara, textos, voz, reuniones, Gemini (`gemini()` ~3089), Libros, ajustes, menú «Más» (`#menuMas`), lista de `init` de módulos (~3988), objeto `app` (~3968). Buscar secciones con Grep `/\* ----------`. |
| `agenda.js` | **Agenda de validaciones** (abre al iniciar). 5 etapas, 50 tareas. Botones por validación: Protocolo, Road map, Hoja de Set-Up. DB `ldp-agenda`. |
| `protocolo.js` | **Protocolos**: PDF → ficha con Gemini (`INSTR_PROT` en index.html). Varios por PN. `fichaPara(pn)`. DB `ldp-protocolo`. Migra las fichas viejas de la cara B. |
| `setup.js` + `plantillas/setup.xlsx` | **Hoja de Set-Up** → descarga el Excel oficial.  **Modo Arburg** (`__marca`, lo ponen las fotos 1.7.2/2.3.7 si dicen ARBURG): lecturas y unidades de pantalla solo para Arburg. 1.7.2 por casillas (`leerCeldas172` + `Logica.propuestas172`): V1–V3 (N/A si faltan etapas) y presión máxima de la fila p → Límite (K79). 2.3.7: presión de inyección (C79) = último valor de p4055 (`leerP4055`); tiempo de inyección (G90) = valor más repetido de t4018 (`leerT4018`). 1.9.2: temperaturas del cañón (`leerTemps192`): fila de ajuste → K81-K87, tolerancia → M81-M87, Zona 1 = junto a la punta (izquierda); zonas que no vienen → N/A (valor y ±). 1.7.3 (`leerCeldas173` + `propuestas173`): empaque, fila p → C87-C89 y fila t → C91-C93, etapa 1 = izquierda, N/A si faltan etapas. 1.8.2 (`leerEnfriamiento182`): tiempo de enfriamiento K89 = primera fila. Ciclo del proceso K91 = valor más alto de t4012 en la 2.3.7 (`leerT4012`, solo filas con hora t007). Transferencia G93 = 1.7.2, fila V, primera columna (valor real, cm³). Presión de cierre K93 = 1.4.2, sección derecha, valor a la izquierda de kN (`leerCierre142`). Temperatura de masa H128: Gemini lee la foto del termómetro de «1. Máquina» (nombre con melt/masa; `INSTR_MASA`). Caja controladora: Gemini lee las fotos «temp…» de «2. Caja» (`INSTR_CAJA`, `__probes`): Probe 1-11 → C100-C106/E100-E103 en °F, Probe 12+ → línea en Comentarios F109. `CAMPOS` (celdas), pares °C/°F, plano de boquilla, forma de agujero, barras en placa: 4 anillos arrastrables (`__barrasPos`). Botón **Autocompletar** (solo casillas vacías, marcadas «sugerido» en `valores.__sugeridos`): ficha del protocolo, `Agenda.validacionPara`, cavidades del Road map y, con Gemini, capturas y notas de las hojas. Botón **Máquinas**: base armada de las hojas guardadas (F25 → F26-F30, N25/N26); al escribir el número de máquina se autocompletan las vacías. Autocompletar lee temperatura y tiempo de secado del PDF de la ficha técnica (Datasheet de resina) con pdf.js desde CDN, sin IA (`leerSecado`). Plano de boquilla: lee medidas I57/I60/I61/I64 (PDF con pdf.js o imagen con OCR Tesseract.js, sin IA; `leerPlano`). TCU: Autocompletar lee con Gemini las fotos de «5. Calentador de agua» (`INSTR_TCU`, SET = 2.ª fila de la columna derecha) → `__tcus`; pastillas en Chiller fija/móvil (`__tcuFija`/`__tcuMovil`, por defecto 1.ª y 2.ª TCU). DB `ldp-setup`. Unidades de títulos = las de la pantalla de la máquina, sin botones ni conversión (UNIDADES; por defecto Arburg: bar, cm³/s, °C, cm³, kN; la 1.7.2 pone la suya en `__unidades`); es lo único del formato que cambia. El controlador del molde no cambia (°F con °C por fórmula). Peso de piezas: letra de cavidad `__letraCav` + P10 deciden qué campos C110-C125 se ven; el Excel reescribe los rótulos A110-A125 con la letra y deja vacías las filas que pasan de P10 (`aplicarRotulosCav`). |
| `roadmap.js` + `pptx-roadmap.js` + `plantillas/roadmap.pptx` | **Road map del molde**: cavidades sobre la foto del lado fijo → PowerPoint y PNG. Paso 1: **Reciclar** (copiar el mapa de otro PN guardado o subir/bajar copia `.roadmap.json`; `aplicarReciclado`). DB `ldp-roadmap`. |
| `validacion.js` | **Validación**: checklist de carpetas con fotos (hasta 200) → ZIP (incluye Set-Up, Road map aprobado, PROTOCOLO con PDF + ficha HTML + CSV vía `Protocolo.archivosZip` y CHECKLIST AGENDA vía `Agenda.archivosPara`). **Subir carpeta**: por punto («📁 Subir carpeta») o toda la validación (reparte sola por nombre de subcarpeta, con resumen; `showDirectoryPicker` o `webkitdirectory`); omite repetidas (crc+tamaño); botón «Revisar pantallas» en su1…su9 si existe `Pantallas.revisar`; en su1 también «✔ Verificar y nombrar» (`verificarPunto`: marca cada miniatura con sombra verde/roja según `r.verif`, guarda `r.nombreOriginal` al renombrar). Escritor ZIP propio (`armarZip`, `crc32`). DB `ldp-validacion`. |
| `pantallas.js` | **Revisar pantallas** (botón en Validación, puntos de fotos de la máquina): `Pantallas.revisar({pn,item,etiqueta,registros,borrar,renombrar})`. Repetidas sin internet (dHash 9x8 + 17x16 + gris 32x32) y árbol de menús/submenús leído con Gemini (faltantes con icono recortado y numeración del árbol «1.2, 3.1.4»). Botón «Ponerle nombre 1.1.1 a las capturas» (`nombresPorArbol`: `-a/-b` por título distinto, conserva el nombre si no se ubicó) → callback `renombrar(cambios)`. `Pantallas.verificar(opc)` (sin pantalla): nombra por COLOR en el navegador, sin Gemini (`leerPorColor`: botón hundido por bisel en 3 filas de una pantalla 962x770; `Logica.biselDe/nombrePorBisel/faltantesPorBisel`, constantes `ARBURG`; faltantes exactos por cantidad de botones); Gemini solo de respaldo para las no seguras; **exclusivo de Arburg**: `Logica.esArburg` (firma de la fila de grupos) decide; fotos de otras máquinas o de otra proporción no se tocan (cada máquina nueva tendrá su propio lector); repetidas = mismo nombre; `Logica.repetidasDe/marcasDe`; validacion.js resuelve choques con `-2` (`resolverNombres`). DB `ldp-pantallas`. |
| `archivo.js` | **Archivar libros**: `Archivo.archivar(pn,{borrar})` baja un libro terminado a un ZIP (datos de la app + copia legible) y lo limpia de la app; `Archivo.cargar(file)` lo vuelve a cargar; `tamanoDe(pn)`. Abre las bases IndexedDB de los demás módulos; pruebas en `archivo.test.js`. |
| `recorte.js` | Recortar/girar/achicar imágenes (toda la app). |
| `biblioteca.js`, `buscar.js`, `nombres.js`, `pestanas.js` | Libros y portadas, buscar en todo, nombres de archivos, pestañas de hojas abiertas. |
| `gestos.js`, `escritura.js`, `flujo.js`, `aumento.js`, `sellos.js`, `plantillas.js`, `audiohoja.js` | Lápiz y gestos, escritura a texto, texto que fluye, ventana de aumento, sellos, fondos de hoja, audio ligado a lo escrito. |
| `sync.js` + `servidor/` | **Sincronización entre aparatos** (window.Sync): motor puro `crearMotor` (probado en `sync.test.js`) + bases/servidor/pantalla. Sube/baja cambios por ruta `<db>/<store>/<clave>` a un Worker de Cloudflare (D1); blobs aparte por sha256; registros con autoincremento (`archivos`, `fichas`) llevan `uid`. Ganchos: cada módulo llama `Sync.pronto()` al guardar y escucha `ldp:datos`. Llave: abrir con `#sync=<llave>`; panel en Más → Sincronización; indicador ☁ (`#nube`). Hojas en carpeta del disco: `app.syncHojas` en index.html. DB propia `ldp-sync`. |
| `sw.js`, `manifest.webmanifest`, `iconos/` | Caché sin conexión, accesos directos. |
| `servidor/` | Worker de Cloudflare `libros-sync` (D1, sin R2) para sincronizar tablet y PC: `worker.js`, `schema-*.sql`, `wrangler.toml` (ids «PONER»), `worker.test.mjs` (D1 falso, sin wrangler), `LEEME.md` (cómo desplegar). La llave es secreto (`LLAVE_SHA256`), nunca en el repo. |
| `LEEME.txt` | Manual para Miguel. |

## Datos
- DB principal `libros-de-partes` (stores `paginas`, `ajustes`, `audios`, `reuniones`, `protocolos`) o carpeta real del disco si Miguel la escogió. Cada sección nueva usa su propia DB (ver tabla).
- Clave de PN: `clavePN` = trim + minúsculas.

## Comandos
- Node: `C:\Program Files\nodejs` (`$env:Path = "C:\Program Files\nodejs;" + $env:Path`).
- Probar: `node --check archivo.js`; `for t in *.test.js; do node $t; done`; script inline de index.html extraído a un .js y `node --check`.
- Publicar: commit en español → `git push` → esperar a que `sw.js` en línea muestre la versión nueva.

## Pendiente
- Autocompletar del Set-Up ya está hecho (v. setup.js); falta que Miguel lo pruebe en la tablet, sobre todo la lectura con Gemini.
- Nada se ha probado en la tablet desde v19: Miguel lo revisa.
