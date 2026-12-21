// Validación por número de parte: checklist de fotos/archivos y ZIP propio (STORE) con el árbol de carpetas de la computadora.
// JS puro, sin dependencias. Exporta window.Validacion (y module.exports en Node, solo la lógica pura en .logica).
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  // carpeta = nombre EXACTO de la carpeta en el ZIP; etiqueta = lo que se ve en pantalla
  var ITEMS = [
    { id: 'datasheet', sec: 'doc', carpeta: 'Datasheet de resina', etiqueta: 'Datasheet de resina' },
    { id: 'documentacion', sec: 'doc', carpeta: 'documentacion', etiqueta: 'Documentación' },
    { id: 'guia', sec: 'doc', carpeta: 'Guía de trabajo', etiqueta: 'Guía de trabajo' },
    { id: 'manuales', sec: 'doc', carpeta: 'Manuales o instructivos adicionales', etiqueta: 'Manuales o instructivos adicionales' },
    { id: 'defectos', sec: 'doc', carpeta: 'Presentaciones de defectos', etiqueta: 'Presentaciones de defectos' },
    { id: 'entrega', sec: 'doc', carpeta: 'Reporte de entrega de proceso EMAR', etiqueta: 'Reporte de entrega de proceso EMAR' },
    { id: 'dimensional', sec: 'doc', carpeta: 'Reporte dimensional EMAR', etiqueta: 'Reporte dimensional EMAR' },
    { id: 'roadmap', sec: 'doc', carpeta: 'ROAD MAP', etiqueta: 'Road map' },
    { id: 'sueltos', sec: 'doc', carpeta: null, etiqueta: 'Archivos sueltos (por ejemplo el Excel EMAR prototipo)', opcional: true },
    { id: 'su1', sec: 'su', carpeta: '1. Maquina', etiqueta: '1. Máquina' },
    { id: 'su2', sec: 'su', carpeta: '2. Caja controladora', etiqueta: '2. Caja controladora' },
    { id: 'su3', sec: 'su', carpeta: '3. Secador Portatil', etiqueta: '3. Secador portátil' },
    { id: 'su4', sec: 'su', carpeta: '4. Bomba Hidráulica', etiqueta: '4. Bomba hidráulica' },
    { id: 'su5', sec: 'su', carpeta: '5. Calentador de agua', etiqueta: '5. Calentador de agua' },
    { id: 'su6', sec: 'su', carpeta: '6. Fotos finales pieza validacion', etiqueta: '6. Fotos finales de la pieza (validación)' },
    { id: 'su7', sec: 'su', carpeta: '7. Reporte de Validacion EMAR', etiqueta: '7. Reporte de validación EMAR' },
    { id: 'su8', sec: 'su', carpeta: '8. Documentacion Adicional', etiqueta: '8. Documentación adicional' },
    { id: 'su9', sec: 'su', carpeta: '9. Camara', etiqueta: '9. Cámara' }
  ];
  var TOPE_POR_PUNTO = 200;
  var TOPE_ZIP = 3.9 * 1024 * 1024 * 1024;
  var CARPETA_SETUP = 'set up';

  function itemPorId(id) { for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i]; return null; }
  function claveDe(pn) { return String(pn || '').trim().toLowerCase(); }

  var TABLA = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes, previo) {
    var c = ((previo || 0) ^ 0xFFFFFFFF) >>> 0;
    for (var i = 0; i < bytes.length; i++) c = TABLA[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  // quita los caracteres prohibidos en Windows y los puntos/espacios del final
  function limpiarNombre(s) {
    return String(s == null ? '' : s).replace(/[\\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
  }
  function raizPorDefecto(pn) {
    var p = limpiarNombre(pn);
    if (!p) return 'V-';
    return /^v-/i.test(p) ? p : 'V-' + p;
  }
  function nombreFoto(n, ext) { var s = String(n); while (s.length < 3) s = '0' + s; return 'foto-' + s + '.' + (ext || 'jpg'); }
  // nombres repetidos -> "x (2).ext", "x (3).ext" (sin distinguir mayúsculas, como Windows)
  function dedupe(nombres) {
    var usados = {}, out = [];
    nombres.forEach(function (nom) {
      var base = nom, ext = '', p = nom.lastIndexOf('.');
      if (p > 0) { base = nom.slice(0, p); ext = nom.slice(p); }
      var cand = nom, n = 1;
      while (usados[cand.toLowerCase()]) { n++; cand = base + ' (' + n + ')' + ext; }
      usados[cand.toLowerCase()] = true; out.push(cand);
    });
    return out;
  }
  // Renombrado en un punto: cambios [{id, nombre}], registros = todos los del punto.
  // Si un nombre nuevo choca con uno que no se renombra (o con otro nuevo), se le agrega «-2», «-3»… antes de la extensión.
  function resolverNombres(cambios, registros) {
    var ids = {}, usados = {}, out = [];
    cambios.forEach(function (c) { ids[c.id] = true; });
    registros.forEach(function (r) { if (!ids[r.id]) usados[String(r.nombre).toLowerCase()] = true; });
    cambios.forEach(function (c) {
      var nom = String(c.nombre), base = nom, ext = '', p = nom.lastIndexOf('.');
      if (p > 0) { base = nom.slice(0, p); ext = nom.slice(p); }
      var cand = nom, n = 1;
      while (usados[cand.toLowerCase()]) { n++; cand = base + '-' + n + ext; }
      usados[cand.toLowerCase()] = true; out.push({ id: c.id, nombre: cand });
    });
    return out;
  }
  function rutaDe(raiz, itemId, nombreArchivo) {
    var r = limpiarNombre(raiz) || 'V-', it = itemPorId(itemId), f = limpiarNombre(nombreArchivo);
    if (!it) throw new Error('Punto desconocido: ' + itemId);
    if (it.carpeta === null) return r + '/' + f;
    if (it.sec === 'su') return r + '/' + CARPETA_SETUP + '/' + r + '/' + it.carpeta + '/' + f;
    return r + '/' + it.carpeta + '/' + f;
  }
  // todas las carpetas del árbol (también las vacías), de la más externa a la más interna
  function carpetasDe(raiz) {
    var r = limpiarNombre(raiz) || 'V-', out = [r + '/'];
    ITEMS.forEach(function (it) { if (it.sec === 'doc' && it.carpeta) out.push(r + '/' + it.carpeta + '/'); });
    out.push(r + '/' + CARPETA_SETUP + '/', r + '/' + CARPETA_SETUP + '/' + r + '/');
    ITEMS.forEach(function (it) { if (it.sec === 'su') out.push(r + '/' + CARPETA_SETUP + '/' + r + '/' + it.carpeta + '/'); });
    return out;
  }

  /* ---- ZIP (STORE, sin ZIP64) ---- */
  function fechaDos(ms) {
    var d = new Date(ms || Date.now());
    if (isNaN(d)) d = new Date();
    var y = d.getFullYear(); if (y < 1980) y = 1980; if (y > 2107) y = 2107;
    return { fecha: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), hora: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1) };
  }
  function utf8(s) { return new TextEncoder().encode(s); }
  function tamDe(d) { return d == null ? 0 : (d.size != null ? d.size : d.length); }

  // entradas = [{ruta, datos (Uint8Array|Blob), crc, tam, fecha}] y [{ruta:'x/', dir:true}]
  // devuelve el array de partes (Uint8Array y los datos tal cual) para new Blob(partes) o Buffer.concat
  function armarZip(entradas) {
    if (entradas.length > 65534) throw new Error('Demasiados archivos para un ZIP');
    var partes = [], central = [], pos = 0, centralTam = 0;
    entradas.forEach(function (e) {
      var esDir = !!e.dir, ruta = e.ruta;
      if (esDir && ruta.slice(-1) !== '/') ruta += '/';
      var nombre = utf8(ruta);
      var tam = esDir ? 0 : (e.tam != null ? e.tam : tamDe(e.datos));
      var crc = esDir ? 0 : (e.crc >>> 0);
      var dos = fechaDos(e.fecha);
      if (tam > 0xFFFFFFFE || pos > 0xFFFFFFFE) throw new Error('El ZIP es demasiado grande');
      // campo extra Info-ZIP Unicode Path (0x7075): versión 1 + CRC del nombre + nombre UTF-8
      var ex = new Uint8Array(4 + 5 + nombre.length), dx = new DataView(ex.buffer);
      dx.setUint16(0, 0x7075, true); dx.setUint16(2, 5 + nombre.length, true); ex[4] = 1; dx.setUint32(5, crc32(nombre), true); ex.set(nombre, 9);
      var h = new Uint8Array(30 + nombre.length + ex.length), v = new DataView(h.buffer);
      v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true);
      v.setUint16(10, dos.hora, true); v.setUint16(12, dos.fecha, true); v.setUint32(14, crc, true); v.setUint32(18, tam, true); v.setUint32(22, tam, true);
      v.setUint16(26, nombre.length, true); v.setUint16(28, ex.length, true);
      h.set(nombre, 30); h.set(ex, 30 + nombre.length);
      var c = new Uint8Array(46 + nombre.length + ex.length), w = new DataView(c.buffer);
      w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true); w.setUint16(10, 0, true);
      w.setUint16(12, dos.hora, true); w.setUint16(14, dos.fecha, true); w.setUint32(16, crc, true); w.setUint32(20, tam, true); w.setUint32(24, tam, true);
      w.setUint16(28, nombre.length, true); w.setUint16(30, ex.length, true); w.setUint16(32, 0, true); w.setUint16(34, 0, true); w.setUint16(36, 0, true);
      w.setUint32(38, esDir ? 0x10 : 0, true); w.setUint32(42, pos, true);
      c.set(nombre, 46); c.set(ex, 46 + nombre.length);
      partes.push(h); if (!esDir && tam > 0) partes.push(e.datos);
      central.push(c); centralTam += c.length;
      pos += h.length + tam;
    });
    if (pos + centralTam > 0xFFFFFFFE) throw new Error('El ZIP es demasiado grande');
    var fin = new Uint8Array(22), f = new DataView(fin.buffer);
    f.setUint32(0, 0x06054b50, true); f.setUint16(8, entradas.length, true); f.setUint16(10, entradas.length, true);
    f.setUint32(12, centralTam, true); f.setUint32(16, pos, true);
    return partes.concat(central, [fin]);
  }

  // registros de un punto, en el orden del ZIP
  function ordenDe(registros, itemId) {
    return (registros || []).filter(function (r) { return r.item === itemId; }).sort(function (a, b) { return (a.orden - b.orden) || ((a.id || 0) - (b.id || 0)); });
  }
  // nombres de archivo con los que salen en el ZIP (lista ya ordenada con ordenDe)
  function nombresDe(it, lista) {
    if (it.sec === 'su') {
      return lista.map(function (r, i) {
        var ext = /jpe?g/i.test(r.tipo || '') ? 'jpg' : ((/\.([A-Za-z0-9]{1,5})$/.exec(r.nombre || '') || [])[1] || 'jpg');
        return nombreFoto(i + 1, ext);
      });
    }
    return dedupe(lista.map(function (r) { return limpiarNombre(r.nombre) || 'archivo'; }));
  }
  // Bitácora: árbol de carpetas tal como queda en el ZIP (sin la carpeta raíz).
  // → [{ carpeta, items:[{ id, etiqueta, carpeta, opcional, noAplica, listo, archivos:[{nombre, tipo, blob, tam, fecha}] }] }]
  // docs: una rama por carpeta (los 'sueltos' van en una rama de carpeta '' = la raíz); Set-Up: una rama «set up» con una subcarpeta por punto
  function ramasDe(registros, estado) {
    var na = (estado && estado.noAplica) || {}, ramas = [], su = { carpeta: CARPETA_SETUP, items: [] };
    ITEMS.forEach(function (it) {
      var lista = ordenDe(registros, it.id), nombres = nombresDe(it, lista);
      var item = {
        id: it.id, etiqueta: it.etiqueta, carpeta: it.carpeta, opcional: !!it.opcional, noAplica: !!na[it.id], listo: !!na[it.id] || lista.length > 0,
        archivos: lista.map(function (r, i) { return { nombre: nombres[i], tipo: r.tipo || '', blob: r.blob, tam: r.tam != null ? r.tam : tamDe(r.blob), fecha: r.fecha }; })
      };
      if (it.sec === 'su') su.items.push(item);
      else ramas.push({ carpeta: it.carpeta === null ? '' : it.carpeta, items: [item] });
    });
    ramas.push(su);
    return ramas;
  }

  // a partir de los registros guardados arma las entradas del ZIP: carpetas primero y luego archivos
  // extras (opcional) = [{ruta, datos, crc, tam, fecha}] se agregan al final (p. ej. el Excel de Set-Up)
  function entradasDe(raiz, registros, extras) {
    var out = carpetasDe(raiz).map(function (r) { return { ruta: r, dir: true }; });
    ITEMS.forEach(function (it) {
      var lista = ordenDe(registros, it.id);
      var nombres = nombresDe(it, lista);
      lista.forEach(function (r, i) { out.push({ ruta: rutaDe(raiz, it.id, nombres[i]), datos: r.blob, crc: r.crc, tam: r.tam, fecha: r.fecha }); });
    });
    (extras || []).forEach(function (x) { out.push({ ruta: x.ruta, datos: x.datos, crc: x.crc, tam: x.tam, fecha: x.fecha }); });
    return out;
  }
  // ruta de un archivo suelto dentro de «R/set up/R/» (junto a las carpetas 1. Maquina…)
  function rutaSetUp(raiz, nombreArchivo) {
    var r = limpiarNombre(raiz) || 'V-';
    return r + '/' + CARPETA_SETUP + '/' + r + '/' + limpiarNombre(nombreArchivo);
  }

  /* ---- subir carpetas ---- */
  // «1. Máquina» = «1. Maquina» = «1.maquina»: sin acentos, sin mayúsculas, sin espacios dobles, «N.» siempre con un espacio
  function normalizarCarpeta(s) {
    s = String(s == null ? '' : s);
    try { s = s.normalize('NFD'); } catch (e) { /* nada */ }
    s = s.replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    s = s.replace(/^(\d+)\s*\.\s*/, '$1. ');
    return s.replace(/[\s.]+$/, '');
  }
  var POR_CARPETA = null;
  function tablaCarpetas() {
    if (POR_CARPETA) return POR_CARPETA;
    POR_CARPETA = {};
    ITEMS.forEach(function (it) {
      if (it.id === 'sueltos') return;
      [it.carpeta, it.etiqueta].forEach(function (n) { if (n) { var k = normalizarCarpeta(n); if (!POR_CARPETA[k]) POR_CARPETA[k] = it; } });
    });
    return POR_CARPETA;
  }
  function itemDeCarpeta(nombre) { var k = normalizarCarpeta(nombre); return k ? (tablaCarpetas()[k] || null) : null; }

  // orden natural: 1, 2, 10 (no 1, 10, 2); sin mayúsculas
  function compararNatural(a, b) {
    var x = String(a).toLowerCase().split(/(\d+)/), y = String(b).toLowerCase().split(/(\d+)/);
    var n = Math.min(x.length, y.length);
    for (var i = 0; i < n; i++) {
      if (x[i] === y[i]) continue;
      if (i % 2 === 1) { var d = Number(x[i]) - Number(y[i]); if (d) return d < 0 ? -1 : 1; }
      else return x[i] < y[i] ? -1 : 1;
    }
    if (x.length !== y.length) return x.length < y.length ? -1 : 1;
    a = String(a); b = String(b);
    return a === b ? 0 : (a < b ? -1 : 1);
  }
  // compara dos rutas (listas de partes) parte por parte
  function compararRutas(pa, pb) {
    var n = Math.min(pa.length, pb.length);
    for (var i = 0; i < n; i++) { var c = compararNatural(pa[i], pb[i]); if (c) return c; }
    return pa.length - pb.length;
  }

  // a qué punto va un archivo según su ruta relativa (partes = carpetas y al final el archivo). nombreRaiz = carpeta escogida (opcional).
  // La carpeta que coincide más cerca de la raíz manda; lo que está dentro de ella le pertenece.
  function asignarRuta(partes, nombreRaiz) {
    partes = (partes || []).filter(function (p) { return p !== '' && p != null; });
    var dirs = partes.slice(0, -1);
    if (nombreRaiz) dirs = [nombreRaiz].concat(dirs);
    for (var i = 0; i < dirs.length; i++) { var it = itemDeCarpeta(dirs[i]); if (it) return { item: it.id, carpeta: dirs[i] }; }
    if (partes.length <= 1) return { item: 'sueltos', carpeta: '' };
    return { item: null, carpeta: dirs[dirs.length - 1] };
  }

  var BASURA = /^(thumbs\.db|desktop\.ini|\.ds_store|~\$.*|\..*)$/i;
  function esBasura(nombre) { return BASURA.test(String(nombre || '')); }
  function esImagenNombre(nombre, tipo) { return /^image\//.test(tipo || '') || /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(String(nombre || '')); }
  // ¿el punto acepta este archivo? Los de fotos solo imágenes; los de documentos, todo menos archivos basura
  function aceptaArchivo(item, nombre, tipo) {
    if (esBasura(nombre)) return false;
    return item.sec === 'su' ? esImagenNombre(nombre, tipo) : true;
  }

  // archivos = [{ partes:[...], tipo? }] → { puntos:{id:[archivo…] ordenados}, sinPunto:{carpeta:n}, noAceptados:{id:n} }
  function repartir(archivos, nombreRaiz) {
    var rep = { puntos: {}, sinPunto: {}, noAceptados: {} };
    (archivos || []).forEach(function (a) {
      var partes = a.partes || [], nombre = partes[partes.length - 1];
      if (esBasura(nombre)) return;
      var r = asignarRuta(partes, nombreRaiz);
      if (!r.item) { rep.sinPunto[r.carpeta] = (rep.sinPunto[r.carpeta] || 0) + 1; return; }
      var it = itemPorId(r.item);
      if (!aceptaArchivo(it, nombre, a.tipo)) { rep.noAceptados[it.id] = (rep.noAceptados[it.id] || 0) + 1; return; }
      (rep.puntos[it.id] = rep.puntos[it.id] || []).push(a);
    });
    for (var id in rep.puntos) rep.puntos[id].sort(function (a, b) { return compararRutas(a.partes, b.partes); });
    return rep;
  }
  function resumenTexto(rep) {
    var lin = [], total = 0;
    ITEMS.forEach(function (it) {
      var n = (rep.puntos[it.id] || []).length; if (!n) return;
      total += n;
      lin.push(it.etiqueta + ': ' + n + (it.sec === 'su' ? (n === 1 ? ' imagen' : ' imágenes') : (n === 1 ? ' archivo' : ' archivos')));
    });
    var sp = Object.keys(rep.sinPunto).sort(compararNatural);
    sp.forEach(function (c) { lin.push('Sin punto: carpeta ' + c + ' (' + rep.sinPunto[c] + ', se ignora)'); });
    var na = 0; for (var k in rep.noAceptados) na += rep.noAceptados[k];
    if (na) lin.push('Sin imagen en puntos de fotos: ' + na + ' (se ignoran)');
    if (!lin.length) lin.push('No se encontró nada para subir.');
    return { total: total, texto: lin.join('\n') };
  }

  // repetidos: mismo punto, mismo crc y mismo tamaño
  function claveDup(itemId, crc, tam) { return itemId + '|' + (crc >>> 0) + '|' + tam; }
  function clavesDe(registros, itemId) {
    var set = {};
    (registros || []).forEach(function (r) { if (r.item === itemId) set[claveDup(r.item, r.crc, r.tam)] = true; });
    return set;
  }
  function esRepetido(claves, itemId, crc, tam) { return !!claves[claveDup(itemId, crc, tam)]; }

  // regla de avance (la misma de la pantalla): un punto NO opcional cuenta listo si es «no aplica» o tiene ≥1 archivo
  // → { listos, tot, items:[{id, etiqueta, listo, noAplica, n, opcional}] } (items incluye los opcionales, que no cuentan en el total)
  function avanceDe(registros, estado) {
    var na = (estado && estado.noAplica) || {}, listos = 0, tot = 0, items = [];
    ITEMS.forEach(function (it) {
      var n = (registros || []).filter(function (r) { return r.item === it.id; }).length;
      var listo = !!na[it.id] || n > 0;
      if (!it.opcional) { tot++; if (listo) listos++; }
      items.push({ id: it.id, etiqueta: it.etiqueta, listo: listo, noAplica: !!na[it.id], n: n, opcional: !!it.opcional });
    });
    return { listos: listos, tot: tot, items: items };
  }

  var Logica = {
    avanceDe: avanceDe, ramasDe: ramasDe, ordenDe: ordenDe, nombresDe: nombresDe,
    ITEMS: ITEMS, TOPE_POR_PUNTO: TOPE_POR_PUNTO, TOPE_ZIP: TOPE_ZIP, itemPorId: itemPorId, claveDe: claveDe, crc32: crc32, raizPorDefecto: raizPorDefecto,
    limpiarNombre: limpiarNombre, rutaDe: rutaDe, nombreFoto: nombreFoto, dedupe: dedupe, resolverNombres: resolverNombres, carpetasDe: carpetasDe, armarZip: armarZip, entradasDe: entradasDe, rutaSetUp: rutaSetUp, fechaDos: fechaDos,
    normalizarCarpeta: normalizarCarpeta, itemDeCarpeta: itemDeCarpeta, compararNatural: compararNatural, compararRutas: compararRutas, asignarRuta: asignarRuta,
    aceptaArchivo: aceptaArchivo, esImagenNombre: esImagenNombre, repartir: repartir, resumenTexto: resumenTexto, claveDup: claveDup, clavesDe: clavesDe, esRepetido: esRepetido,
    etiquetaGuardar: function (sucio, reciente) { return sucio ? '💾 Guardar •' : (reciente ? '💾 Guardado ✓' : '💾 Guardar'); },
    // sección cerrada a mano (botón «Cerrar sección»): estado.cerradas[clave] = marca de tiempo
    estaCerrada: function (estado, clave) { return !!(estado && estado.cerradas && clave && estado.cerradas[clave]); }
  };

  /* =================== Interfaz (solo en el navegador) =================== */
  var Validacion = { logica: Logica };
  if (global && global.document) (function () {
    var doc = global.document;
    var app = null, raiz = null, cssPuesto = false, cuerpo = null;
    var pnAct = '', desdeBib = false, registros = [], estadoPn = null, ocupado = false, armando = false;
    var abiertos = {}, verTodas = {}, urls = [], contOrden = 0, dbp = null, persistido = false;
    // papelera: lo borrado mientras la app está abierta, para devolverlo con «Devolver lo borrado» (solo en memoria; no toca la base)
    var papelera = [];
    var msgAvance = null, tok = 0;

    var CSS = '' +
      '#val-raiz{position:fixed;inset:0;z-index:120;display:none;flex-direction:column;background:linear-gradient(160deg,#f8f5ef 0%,#efeadf 100%);color:#1f2430;font-family:system-ui,"Segoe UI",Roboto,sans-serif;font-size:16px}' +
      '#val-raiz *{box-sizing:border-box}' +
      '.val-cab{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 16px;background:rgba(255,255,255,.9);border-bottom:1px solid rgba(15,23,42,.08)}' +
      '.val-cab h2{margin:0;font-size:22px;font-weight:600;flex:1 1 200px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.val-btn{min-height:44px;min-width:44px;padding:0 16px;border-radius:14px;border:1px solid rgba(15,23,42,.12);background:#fff;color:#1f2430;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation;display:inline-flex;align-items:center;justify-content:center;gap:6px}' +
      '.val-btn.az{background:#2F6FED;border-color:#2F6FED;color:#fff}' +
      '.val-btn.pel{color:#b91c1c;border-color:#e7b4b4}' +
      '.val-btn[disabled]{opacity:.5}' +
      '.val-btn:active{transform:scale(.97)}' +
      '.val-btn.peq{min-height:44px;padding:0 12px;font-size:14px;font-weight:600}' +
      '.val-bloque{padding:10px 16px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;background:rgba(255,255,255,.55);border-bottom:1px solid rgba(15,23,42,.06)}' +
      '.val-campo{display:flex;align-items:center;gap:8px;flex:1 1 320px;min-width:0}' +
      '.val-campo label{font-weight:600;white-space:nowrap}' +
      '.val-in{flex:1 1 auto;min-width:0;min-height:44px;border-radius:12px;border:1px solid rgba(15,23,42,.18);padding:0 12px;font:inherit;background:#fff;color:#1f2430}' +
      '.val-av{flex:1 1 260px;min-width:200px}' +
      '.val-av b{display:block;margin-bottom:4px}' +
      '.val-barra{height:12px;border-radius:7px;background:#dfe3ea;overflow:hidden}' +
      '.val-barra i{display:block;height:100%;background:#15803d;width:0;transition:width .2s}' +
      '.val-msg{padding:8px 16px;background:#fff7d6;color:#7a5b00;font-weight:600;display:none}' +
      '.val-cuerpo{flex:1 1 auto;overflow:auto;padding:8px 16px 28px;-webkit-overflow-scrolling:touch;touch-action:pan-y}' +
      '.val-sec{margin:18px 0 8px;font-size:18px;font-weight:700;color:#1d4fb8}' +
      '.val-fila{background:#fff;border-radius:14px;box-shadow:0 1px 2px rgba(15,23,42,.06);margin-bottom:8px;overflow:hidden}' +
      '.val-fh{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 12px;min-height:56px;cursor:pointer}' +
      '.val-marca{width:34px;height:34px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;border:2px solid #9aa3b2;color:#9aa3b2;background:#fff}' +
      '.val-marca.ok{background:#15803d;border-color:#15803d;color:#fff;font-size:18px}' +
      '.val-marca.na{background:#e5e7eb;border-color:#9aa3b2;color:#4b5563}' +
      '.val-nom{flex:1 1 200px;min-width:0;font-weight:600;line-height:20px}' +
      '.val-cnt{color:#5f6877;font-size:14px;white-space:nowrap}' +
      '.val-acc{display:flex;gap:8px;flex-wrap:wrap;align-items:center}' +
      '.val-det{padding:6px 12px 12px;border-top:1px solid rgba(15,23,42,.06)}' +
      '.val-vacio{color:#5f6877;padding:6px 0}' +
      '.val-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;padding:6px 6px 8px}' +
      '.val-zoom{position:fixed;z-index:99999;background:#fff;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.45);overflow:hidden;pointer-events:none;display:flex;flex-direction:column}' +
      '.val-zoom .val-zi{flex:1;background-color:#eceef1;background-repeat:no-repeat}' +
      '.val-zoom .val-zn{padding:6px 10px;font-size:14px;line-height:18px;color:#1f2430;word-break:break-word;border-top:1px solid rgba(15,23,42,.1)}' +
      '.val-falt{margin:2px 6px 10px;font-size:17px;font-weight:600;color:#b42318}.val-falt.ok{color:#17683a}' +
      '.val-mini.vok{box-shadow:0 0 0 3px #1f9d55,0 4px 14px rgba(31,157,85,.55)}' +
      '.val-mini.vrep{box-shadow:0 0 0 3px #d12f2f,0 4px 14px rgba(209,47,47,.55)}' +
      '.val-fr{position:absolute;left:0;right:0;bottom:0;padding:2px 5px;background:rgba(15,20,30,.78);color:#fff;font-size:13px;line-height:16px;white-space:normal;word-break:break-word}' +
      '.val-fr b{background:#d12f2f;border-radius:4px;padding:0 4px;margin-right:4px;font-size:11px}' +
      '.val-mini{position:relative;height:150px;border-radius:10px;background:#eceef1 center/cover no-repeat;border:1px solid rgba(15,23,42,.1);overflow:hidden}' +
      '.val-mini.fi{display:flex;align-items:center;justify-content:center;padding:6px 6px 26px;text-align:center;font-size:12px;line-height:15px;word-break:break-word;color:#1f2430}' +
      '.val-mini.val-falta{display:flex;align-items:center;justify-content:center;text-align:center;font-size:22px;font-weight:700;color:#b42318;background:#fff1f0;border:2px dashed #d12f2f}' +
      '.val-x{position:absolute;top:2px;right:2px;width:44px;height:44px;border:0;border-radius:50%;background:transparent;display:flex;align-items:flex-start;justify-content:flex-end;padding:0;cursor:pointer;touch-action:manipulation}' +
      '.val-x span{width:26px;height:26px;border-radius:50%;background:rgba(15,20,30,.72);color:#fff;font-size:18px;line-height:26px;text-align:center;display:block}' +
      '.val-ed{position:absolute;top:2px;left:2px;width:44px;height:44px;border:0;border-radius:50%;background:transparent;display:flex;align-items:flex-start;justify-content:flex-start;padding:0;cursor:pointer;touch-action:manipulation}' +
      '.val-gi{left:40px}.val-gi span{font-size:17px}' +
      '.val-ed span{width:26px;height:26px;border-radius:50%;background:rgba(15,20,30,.72);color:#fff;font-size:15px;line-height:26px;text-align:center;display:block}' +
      '.val-pie{margin-top:22px;display:flex;flex-direction:column;gap:8px;align-items:flex-start}' +
      '.val-esp{font-size:12px;color:#5f6877}';

    function ponerCss() {
      if (cssPuesto) return;
      var s = doc.createElement('style'); s.id = 'val-css'; s.textContent = CSS; doc.head.appendChild(s); cssPuesto = true;
    }
    function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function aviso(t, ms) { try { if (app && app.toast) app.toast(t, ms); } catch (e) { /* nada */ } }
    // Zoom al pasar el mouse o el lápiz (hover) sobre una miniatura: lupa flotante que sigue al puntero. Usa la misma URL de la miniatura.
    var zoomEl = null;
    if (global.addEventListener) global.addEventListener('scroll', function () { quitarZoom(); }, true);
    function quitarZoom() { if (zoomEl && zoomEl.parentNode) zoomEl.parentNode.removeChild(zoomEl); zoomEl = null; }
    function ponerZoom(t, url, nombre) {
      function mover(e) {
        if (!zoomEl) return;
        var rc = t.getBoundingClientRect(), fx = Math.max(0, Math.min(1, (e.clientX - rc.left) / (rc.width || 1))), fy = Math.max(0, Math.min(1, (e.clientY - rc.top) / (rc.height || 1)));
        void fx; void fy;   // la imagen completa, sin lupa
      }
      t.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch') return;
        quitarZoom();
        var W = global.innerWidth, H = global.innerHeight, rc = t.getBoundingClientRect();
        var w = Math.min(Math.round(W * 0.45), Math.round((rc.width || 190) * 2.2)), derecha = W - rc.right - 8, izquierda = rc.left - 8;
        var lado = derecha >= w ? 'd' : (izquierda >= w ? 'i' : (derecha >= izquierda ? 'd' : 'i'));
        if (lado === 'd' && derecha < w) w = Math.max(240, derecha); else if (lado === 'i' && izquierda < w) w = Math.max(240, izquierda);
        var h = Math.min(Math.round(w * 0.75) + 30, H - 24);
        var x = lado === 'd' ? rc.right + 8 : rc.left - 8 - w; x = Math.max(4, Math.min(x, W - w - 4));
        var y = Math.max(8, Math.min(rc.top + rc.height / 2 - h / 2, H - h - 8));
        var z = el('div', 'val-zoom'), zi = el('div', 'val-zi'), zn = el('div', 'val-zn', nombre);
        z.style.left = x + 'px'; z.style.top = y + 'px'; z.style.width = w + 'px'; z.style.height = h + 'px';
        zi.style.backgroundImage = 'url("' + url + '")'; zi.style.backgroundSize = 'contain'; zi.style.backgroundPosition = 'center';
        z.appendChild(zi); z.appendChild(zn); doc.body.appendChild(z); zoomEl = z; mover(e);
      });
      t.addEventListener('pointermove', mover);
      t.addEventListener('pointerleave', quitarZoom);
      t.addEventListener('pointercancel', quitarZoom);
    }
    function soltarUrls() { urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* nada */ } }); urls = []; }
    function respirar() { return new Promise(function (r) { setTimeout(r, 0); }); }
    function esImagen(r) { return /^image\//.test(r.tipo || ''); }

    /* ---- IndexedDB propia ---- */
    function abrirDb() {
      if (dbp) return dbp;
      dbp = new Promise(function (ok, mal) {
        var q = global.indexedDB.open('ldp-validacion', 1);
        q.onupgradeneeded = function () {
          var d = q.result;
          if (!d.objectStoreNames.contains('archivos')) { var s = d.createObjectStore('archivos', { keyPath: 'id', autoIncrement: true }); s.createIndex('pn', 'pn', { unique: false }); }
          if (!d.objectStoreNames.contains('estado')) d.createObjectStore('estado');
        };
        q.onsuccess = function () { ok(q.result); };
        q.onerror = function () { dbp = null; mal(q.error); };
      });
      return dbp;
    }
    function pedir(store, modo, fn) {
      return abrirDb().then(function (d) {
        return new Promise(function (ok, mal) {
          var t = d.transaction(store, modo), r = fn(t.objectStore(store));
          t.oncomplete = function () { if (modo === 'readwrite' && global.Sync) global.Sync.pronto(); ok(r && r.result); };
          t.onerror = t.onabort = function () { mal(t.error || new Error('Error en la base')); };
        });
      });
    }
    function leerRegistros(pn) { return pedir('archivos', 'readonly', function (s) { return s.index('pn').getAll(claveDe(pn)); }); }
    function leerEstado(pn) { return pedir('estado', 'readonly', function (s) { return s.get(claveDe(pn)); }); }
    function guardarEstado() { return pedir('estado', 'readwrite', function (s) { return s.put(estadoPn, claveDe(pnAct)); }); }
    function guardarRegistro(r) { if (!r.uid && global.Sync && global.Sync.nuevoUid) r.uid = global.Sync.nuevoUid(); return pedir('archivos', 'readwrite', function (s) { return s.add(r); }); }
    function actualizarRegistro(r) { return pedir('archivos', 'readwrite', function (s) { return s.put(r); }); }
    function borrarRegistro(id) { return pedir('archivos', 'readwrite', function (s) { return s.delete(id); }); }
    function aPapelera(pn, regs, estado) {
      if (!regs.length && !estado) return;
      papelera.push({ pn: claveDe(pn), regs: regs.slice(), estado: estado ? JSON.parse(JSON.stringify(estado)) : null });
      if (papelera.length > 30) papelera.shift();
    }
    function loteDe(pn) { var k = claveDe(pn); for (var i = papelera.length - 1; i >= 0; i--) if (papelera[i].pn === k) return i; return -1; }
    // vuelve a poner el último lote borrado de este número de parte, con el mismo id y uid (la sincronización lo sube otra vez)
    async function devolver() {
      var i = loteDe(pnAct); if (i < 0) return;
      var lote = papelera[i];
      try {
        if (lote.regs.length) await pedir('archivos', 'readwrite', function (s) { lote.regs.forEach(function (r) { s.put(r); }); });
        if (lote.estado) { estadoPn = lote.estado; await guardarEstado(); }
        papelera.splice(i, 1);
        registros = await leerRegistros(pnAct); pintar();
        aviso(lote.regs.length === 1 ? 'Se devolvió «' + lote.regs[0].nombre + '»' : 'Se devolvieron ' + lote.regs.length + ' archivos');
      } catch (e) { aviso('No se pudo devolver'); }
    }
    function borrarTodo(pn) {
      return leerRegistros(pn).then(function (lista) {
        return pedir('archivos', 'readwrite', function (s) { lista.forEach(function (r) { s.delete(r.id); }); }).then(function () {
          return pedir('estado', 'readwrite', function (s) { return s.delete(claveDe(pn)); });
        });
      });
    }

    /* ---- guardar archivos ---- */
    function leerBytes(blob) {
      if (blob.arrayBuffer) return blob.arrayBuffer().then(function (b) { return new Uint8Array(b); });
      return new Promise(function (ok, mal) { var fr = new FileReader(); fr.onload = function () { ok(new Uint8Array(fr.result)); }; fr.onerror = function () { mal(fr.error); }; fr.readAsArrayBuffer(blob); });
    }
    // achica a 2000 px de lado mayor y JPEG 0,85; si no se puede decodificar, queda el original
    async function procesarImagen(file) {
      var bmp = null;
      try {
        bmp = await createImageBitmap(file);
        var w = bmp.width, h = bmp.height, m = Math.max(w, h), k = m > 2000 ? 2000 / m : 1;
        var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
        var cv = doc.createElement('canvas'); cv.width = cw; cv.height = ch;
        var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cw, ch); cx.drawImage(bmp, 0, 0, cw, ch);
        var blob = await new Promise(function (ok) { cv.toBlob(ok, 'image/jpeg', 0.85); });
        cv.width = cv.height = 0;
        if (!blob) throw new Error('sin imagen');
        return { blob: blob, tipo: 'image/jpeg', conv: true };
      } catch (e) {
        return { blob: file, tipo: file.type || 'application/octet-stream', conv: false };
      } finally { if (bmp && bmp.close) { try { bmp.close(); } catch (e2) { /* nada */ } } }
    }
    // recorta (y opcionalmente achica) la foto; el registro conserva id, nombre y orden
    async function recortarFoto(r) {
      if (ocupado) { aviso('Espere a que termine de guardar lo anterior'); return; }
      var res;
      try { res = await global.Recorte.abrir(r.blob, { titulo: 'Recortar foto', conTamano: true, fondo: '#fff' }); }
      catch (e) { aviso('No se pudo abrir la foto'); return; }
      if (!res) return;
      var pnLocal = pnAct;
      ocupado = true;
      try {
        var blob = await new Promise(function (ok) { res.canvas.toBlob(ok, 'image/jpeg', 0.85); });
        res.canvas.width = res.canvas.height = 0;
        if (!blob) throw new Error('sin imagen');
        var bytes = await leerBytes(blob), crc = crc32(bytes), tam = bytes.length; bytes = null;
        var nuevo = {}; for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k)) nuevo[k] = r[k];
        nuevo.blob = blob; nuevo.tipo = 'image/jpeg'; nuevo.crc = crc; nuevo.tam = tam; delete nuevo.verif;
        await actualizarRegistro(nuevo);
        if (pnLocal === pnAct) { registros = await leerRegistros(pnAct); pintar(); }
        aviso('Foto recortada');
      } catch (e) { aviso('No se pudo guardar el recorte'); }
      finally { ocupado = false; }
    }
    // gira la foto 90° a la derecha y la guarda girada (queda así en la Bitácora, el ZIP y la nube); el registro conserva id, nombre y orden
    async function girarFoto(r) {
      if (ocupado) { aviso('Espere a que termine de guardar lo anterior'); return; }
      var pnLocal = pnAct;
      ocupado = true;
      try {
        var img;
        try { img = await global.createImageBitmap(r.blob, { imageOrientation: 'from-image' }); } catch (e1) { img = await global.createImageBitmap(r.blob); }
        var cv = doc.createElement('canvas'); cv.width = img.height; cv.height = img.width;
        var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
        cx.translate(cv.width, 0); cx.rotate(Math.PI / 2); cx.drawImage(img, 0, 0);
        if (img.close) img.close();
        var blob = await new Promise(function (ok) { cv.toBlob(ok, 'image/jpeg', 0.92); });
        cv.width = cv.height = 0;
        if (!blob) throw new Error('sin imagen');
        var bytes = await leerBytes(blob), crc = crc32(bytes), tam = bytes.length; bytes = null;
        var nuevo = {}; for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k)) nuevo[k] = r[k];
        nuevo.blob = blob; nuevo.tipo = 'image/jpeg'; nuevo.crc = crc; nuevo.tam = tam; delete nuevo.verif;
        await actualizarRegistro(nuevo);
        if (pnLocal === pnAct) { registros = await leerRegistros(pnAct); pintar(); }
        aviso('Foto girada');
      } catch (e) { aviso('No se pudo girar la foto'); }
      finally { ocupado = false; }
    }
    function mostrarMsg(t) { if (!msgAvance) return; msgAvance.textContent = t || ''; msgAvance.style.display = t ? 'block' : 'none'; }
    function cuantos(id) { return registros.filter(function (r) { return r.item === id; }).length; }

    // lotes = [{ item, files:[File…] }]. Un solo camino de guardado para «Agregar», «Subir carpeta» y «Subir carpeta de la validación».
    async function guardarLotes(lotes) {
      lotes = lotes.filter(function (l) { return l.files.length; });
      if (!lotes.length) return;
      if (ocupado) { aviso('Espere a que termine de guardar lo anterior'); return; }
      ocupado = true;
      var pnLocal = pnAct, miTok = tok, guardados = 0, fallos = 0, fuera = 0, repetidas = 0, hecho = 0, sinEspacio = false;
      var total = 0; lotes.forEach(function (l) { total += l.files.length; });
      if (!persistido && global.navigator && navigator.storage && navigator.storage.persist) { persistido = true; try { navigator.storage.persist(); } catch (e) { /* nada */ } }
      try {
        for (var li = 0; li < lotes.length && !sinEspacio && miTok === tok; li++) {
          var item = lotes[li].item, files = lotes[li].files;
          if (estadoPn.noAplica && estadoPn.noAplica[item.id]) { delete estadoPn.noAplica[item.id]; try { await guardarEstado(); } catch (e) { /* nada */ } }
          var claves = Logica.clavesDe(registros, item.id), hay = cuantos(item.id);
          for (var i = 0; i < files.length; i++) {
            hecho++;
            mostrarMsg('Subiendo ' + hecho + ' de ' + total + '…');
            await respirar();
            if (miTok !== tok) break;
            if (hay >= TOPE_POR_PUNTO) { fuera += files.length - i; hecho += files.length - i - 1; break; }
            var f = files[i], nombre = limpiarNombre(f.name) || 'archivo', blob = f, tipo = f.type || 'application/octet-stream';
            if (/^image\//.test(tipo) || /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(nombre)) {
              var p = await procesarImagen(f); blob = p.blob; tipo = p.tipo;
              if (p.conv) nombre = (nombre.replace(/\.[^.\/]*$/, '') || 'foto') + '.jpg';
            }
            try {
              var bytes = await leerBytes(blob), crc = crc32(bytes), tam = bytes.length; bytes = null;
              if (Logica.esRepetido(claves, item.id, crc, tam)) { repetidas++; continue; }
              await guardarRegistro({ pn: claveDe(pnLocal), item: item.id, nombre: nombre, tipo: tipo, blob: blob, crc: crc, tam: tam, fecha: Date.now(), orden: ++contOrden });
              claves[Logica.claveDup(item.id, crc, tam)] = true; hay++;
              guardados++;
            } catch (e) { fallos++; if (e && e.name === 'QuotaExceededError') { aviso('Se acabó el espacio en la tablet. Descargue el ZIP y vacíe esta validación.', 6000); sinEspacio = true; break; } }
            if (miTok === tok && (hecho % 5 === 0)) { registros = await leerRegistros(pnLocal); }
          }
        }
      } finally {
        ocupado = false; mostrarMsg('');
      }
      if (miTok !== tok) return;
      registros = await leerRegistros(pnLocal);
      lotes.forEach(function (l) { abiertos[l.item.id] = true; });
      pintar();
      var txt = fuera ? 'Se agregaron ' + guardados + '; quedaron fuera ' + fuera + ' por el tope de ' + TOPE_POR_PUNTO
        : guardados + (guardados === 1 ? ' archivo guardado' : ' archivos guardados');
      if (repetidas) txt += ' · repetidas omitidas: ' + repetidas;
      if (fallos) txt += ' · ' + fallos + ' no se pudieron guardar';
      aviso(txt, (fuera || repetidas || fallos) ? 6000 : 2500);
    }
    function agregarArchivos(item, files) {
      if (!files.length) return Promise.resolve();
      if (!ocupado && cuantos(item.id) >= TOPE_POR_PUNTO) { aviso('Este punto ya tiene el tope de ' + TOPE_POR_PUNTO + ' archivos'); return Promise.resolve(); }
      return guardarLotes([{ item: item, files: files }]);
    }

    // lee una carpeta entera del disco → { nombre, archivos:[{ file, partes, tipo }] } (partes relativas a la carpeta escogida) o null si se cancela
    async function recorrerDir(dir, prefijo, out) {
      var it = dir.entries();
      for (;;) {
        var r = await it.next(); if (r.done) break;
        var nombre = r.value[0], h = r.value[1];
        if (h.kind === 'directory') await recorrerDir(h, prefijo.concat([nombre]), out);
        else { var file = await h.getFile(); out.push({ file: file, partes: prefijo.concat([nombre]), tipo: file.type || '' }); }
      }
    }
    function leerCarpeta() {
      if (typeof global.showDirectoryPicker === 'function') {
        return (async function () {
          var dir;
          try { dir = await global.showDirectoryPicker({ mode: 'read' }); } catch (e) { return null; }
          var out = [];
          mostrarMsg('Leyendo la carpeta…');
          try { await recorrerDir(dir, [], out); } catch (e) { mostrarMsg(''); aviso('No se pudo leer la carpeta'); return null; }
          mostrarMsg('');
          return { nombre: dir.name, archivos: out };
        })();
      }
      return new Promise(function (ok) {
        var hold = raiz.querySelector('.val-hold'); if (hold) hold.innerHTML = '';
        var inp = doc.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.setAttribute('webkitdirectory', ''); inp.setAttribute('directory', '');
        inp.addEventListener('change', function () {
          var fs = Array.prototype.slice.call(inp.files || []); inp.value = ''; if (hold) hold.innerHTML = '';
          if (!fs.length) { ok(null); return; }
          var nombre = '', out = fs.map(function (f) {
            var ps = String(f.webkitRelativePath || f.name).split('/');
            if (ps.length > 1) { nombre = nombre || ps[0]; ps = ps.slice(1); }
            return { file: f, partes: ps, tipo: f.type || '' };
          });
          ok({ nombre: nombre, archivos: out });
        });
        inp.addEventListener('cancel', function () { if (hold) hold.innerHTML = ''; ok(null); });
        if (hold) hold.appendChild(inp);
        inp.click();
      });
    }
    // «Subir carpeta» de un punto: todo lo que acepte, de la carpeta y sus subcarpetas, en orden natural
    async function subirCarpetaPunto(item) {
      if (ocupado) { aviso('Espere a que termine de guardar lo anterior'); return; }
      var c = await leerCarpeta(); if (!c) return;
      var lista = c.archivos.filter(function (a) { return Logica.aceptaArchivo(item, a.partes[a.partes.length - 1], a.tipo); });
      lista.sort(function (a, b) { return Logica.compararRutas(a.partes, b.partes); });
      if (!lista.length) { aviso(item.sec === 'su' ? 'La carpeta no tiene imágenes' : 'La carpeta no tiene archivos'); return; }
      await guardarLotes([{ item: item, files: lista.map(function (a) { return a.file; }) }]);
    }
    // «Subir carpeta de la validación»: reparte sola cada subcarpeta a su punto, con resumen para confirmar
    async function subirCarpetaValidacion() {
      if (ocupado) { aviso('Espere a que termine de guardar lo anterior'); return; }
      var c = await leerCarpeta(); if (!c) return;
      var rep = Logica.repartir(c.archivos, c.nombre), res = Logica.resumenTexto(rep);
      if (!res.total) { aviso('No se encontró ninguna carpeta que corresponda a un punto de la lista', 6000); global.alert('Carpeta «' + c.nombre + '»\n\n' + res.texto); return; }
      if (!global.confirm('Carpeta «' + c.nombre + '»\n\n' + res.texto + '\n\n¿Subir esto?')) return;
      var lotes = [];
      ITEMS.forEach(function (it) { var l = rep.puntos[it.id]; if (l && l.length) lotes.push({ item: it, files: l.map(function (a) { return a.file; }) }); });
      await guardarLotes(lotes);
    }

    function elegir(item, camara) {
      var hold = raiz.querySelector('.val-hold'); if (hold) hold.innerHTML = '';
      var inp = doc.createElement('input'); inp.type = 'file';
      if (camara) { inp.accept = 'image/*'; inp.setAttribute('capture', 'environment'); } else { inp.multiple = true; if (item.sec === 'su') inp.accept = 'image/*'; }
      inp.addEventListener('change', function () { var fs = Array.prototype.slice.call(inp.files || []); inp.value = ''; if (hold) hold.innerHTML = ''; agregarArchivos(item, fs); });
      if (hold) hold.appendChild(inp);
      inp.click();
    }

    /* ---- ZIP ---- */
    function nombreRaiz() { return limpiarNombre(estadoPn && estadoPn.raiz) || Logica.raizPorDefecto(pnAct); }
    async function construirZip() {
      var lista = await leerRegistros(pnAct), total = 0;
      lista.forEach(function (r) { total += r.tam || 0; });
      if (total > Logica.TOPE_ZIP) { aviso('Hay más de 3,9 GB: no cabe en un solo ZIP. Quite algunos archivos.', 6000); return null; }
      var r = nombreRaiz();
      var extras = [];
      if (global.SetUp && global.SetUp.xlsxPara) {
        try {
          var su = await global.SetUp.xlsxPara(pnAct);
          if (su && su.blob) { var sb = await leerBytes(su.blob); extras.push({ ruta: Logica.rutaSetUp(r, su.nombre), datos: sb, crc: crc32(sb), tam: sb.length, fecha: Date.now() }); }
        } catch (e) { /* sin hoja de Set-Up en el ZIP */ }
      }
      if (global.Roadmap && global.Roadmap.archivosPara) {
        try {
          var rms = await global.Roadmap.archivosPara(pnAct);
          for (var q = 0; q < rms.length; q++) { var rb = await leerBytes(rms[q].blob); extras.push({ ruta: limpiarNombre(r) + '/ROAD MAP/' + limpiarNombre(rms[q].nombre), datos: rb, crc: crc32(rb), tam: rb.length, fecha: Date.now() }); }
        } catch (e) { /* el ZIP sale igual, sin el road map */ }
      }
      // protocolo (PDF, ficha y CSV) y checklist de la agenda
      var mas = [['PROTOCOLO', global.Protocolo && global.Protocolo.archivosZip], ['CHECKLIST AGENDA', global.Agenda && global.Agenda.archivosPara]];
      for (var mi = 0; mi < mas.length; mi++) {
        if (!mas[mi][1]) continue;
        try {
          var arch = await mas[mi][1](pnAct);
          for (var ai = 0; ai < arch.length; ai++) { var ab = await leerBytes(arch[ai].blob); extras.push({ ruta: limpiarNombre(r) + '/' + mas[mi][0] + '/' + limpiarNombre(arch[ai].nombre), datos: ab, crc: crc32(ab), tam: ab.length, fecha: Date.now() }); }
        } catch (e) { /* el ZIP sale igual, sin esto */ }
      }
      return { r: r, blob: new Blob(Logica.armarZip(Logica.entradasDe(r, lista, extras)), { type: 'application/zip' }) };
    }
    async function descargar() {
      if (armando) return;
      armando = true; pintarBotonesZip();
      try {
        mostrarMsg('Armando el ZIP…'); await respirar();
        var z = await construirZip();
        if (!z) return;
        var u = URL.createObjectURL(z.blob), a = doc.createElement('a');
        a.href = u; a.download = z.r + '.zip'; doc.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
        aviso('ZIP listo: ' + z.r + '.zip', 3500);
      } catch (e) { aviso('No se pudo armar el ZIP: ' + (e && e.message || e), 5000); }
      finally { armando = false; mostrarMsg(''); pintarBotonesZip(); }
    }
    async function compartir() {
      if (armando) return;
      armando = true; pintarBotonesZip();
      try {
        mostrarMsg('Armando el ZIP…'); await respirar();
        var z = await construirZip();
        if (!z) return;
        mostrarMsg('');
        await navigator.share({ files: [new File([z.blob], z.r + '.zip', { type: 'application/zip' })] });
      } catch (e) { if (!e || e.name !== 'AbortError') aviso('No se pudo compartir. Use Descargar ZIP.', 5000); }
      finally { armando = false; mostrarMsg(''); pintarBotonesZip(); }
    }
    var bZip = null, bComp = null;
    function pintarBotonesZip() { if (bZip) { bZip.disabled = armando; bZip.textContent = armando ? 'Armando el ZIP…' : 'Descargar ZIP'; } if (bComp) bComp.disabled = armando; }
    function puedeCompartir() {
      try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [new File([''], 'x.zip', { type: 'application/zip' })] })); } catch (e) { return false; }
    }

    /* ---- pantalla ---- */
    var refAv = null, refBarra = null, refEsp = null;
    function avance() {
      var listos = 0, tot = 0;
      ITEMS.forEach(function (it) { if (it.opcional) return; tot++; if ((estadoPn.noAplica && estadoPn.noAplica[it.id]) || cuantos(it.id) > 0) listos++; });
      return { listos: listos, tot: tot };
    }
    function pintarAvance() {
      var a = avance();
      if (refAv) refAv.textContent = a.listos + ' de ' + a.tot + ' listos';
      if (refBarra) refBarra.style.width = Math.round(100 * a.listos / a.tot) + '%';
    }
    function pintarEspacio() {
      if (!refEsp) return;
      if (!(navigator.storage && navigator.storage.estimate)) { refEsp.textContent = ''; return; }
      navigator.storage.estimate().then(function (e) {
        if (!refEsp) return;
        var mb = function (n) { return n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : Math.round(n / 1048576) + ' MB'; };
        refEsp.textContent = 'Espacio usado en la tablet: ' + mb(e.usage || 0) + (e.quota ? ' de ' + mb(e.quota) : '');
      }).catch(function () { /* nada */ });
    }

    function revisarPantallas(it) {
      var lista = registros.filter(function (r) { return r.item === it.id; }).sort(function (a, b) { return (a.orden - b.orden) || (a.id - b.id); });
      if (!lista.length) { aviso('Todavía no hay fotos en este punto'); return; }
      var pnLocal = pnAct;
      global.Pantallas.revisar({
        pn: pnLocal, item: it.id, etiqueta: it.etiqueta,
        registros: lista.map(function (r) { return { id: r.id, nombre: r.nombre, blob: r.blob, tipo: r.tipo }; }),
        borrar: async function (ids) {
          aPapelera(pnLocal, lista.filter(function (r) { return ids.indexOf(r.id) >= 0; }));
          for (var i = 0; i < ids.length; i++) await borrarRegistro(ids[i]);
          if (pnLocal === pnAct) { registros = await leerRegistros(pnAct); pintar(); }
        },
        renombrar: renombrarPunto(pnLocal, it)
      });
    }
    // renombra fotos de un punto (resuelve choques con «-2»); guarda el nombre de antes en nombreOriginal la primera vez
    function renombrarPunto(pnLocal, it) {
      return async function (cambios) {
        var delPunto = (await leerRegistros(pnLocal)).filter(function (r) { return r.item === it.id; });
        var finales = Logica.resolverNombres(cambios, delPunto), porId = {};
        finales.forEach(function (c) { porId[c.id] = c.nombre; });
        for (var i = 0; i < delPunto.length; i++) {
          var r = delPunto[i];
          if (porId[r.id] !== undefined && porId[r.id] !== r.nombre) { if (!r.nombreOriginal) r.nombreOriginal = r.nombre; r.nombre = porId[r.id]; await actualizarRegistro(r); }
        }
        if (pnLocal === pnAct) { registros = await leerRegistros(pnAct); pintar(); }
        return finales;
      };
    }
    // «Verificar y nombrar»: repetidas (rojo) y no repetidas (verde) + nombres 1.1.1; guarda r.verif en cada foto
    var verificando = false, textoVerif = '';   // textoVerif: avance actual (el botón se vuelve a crear al repintar)
    async function verificarPunto(it, boton) {
      if (verificando) { aviso('Ya se está verificando: ' + (textoVerif || 'espere un momento'), 5000); return; }
      var lista = registros.filter(function (r) { return r.item === it.id; }).sort(function (a, b) { return (a.orden - b.orden) || (a.id - b.id); });
      if (!lista.length) { aviso('Todavía no hay fotos en este punto'); return; }
      var pnLocal = pnAct, txt = boton.textContent;
      verificando = true; textoVerif = 'Verificando…'; boton.disabled = true; boton.textContent = textoVerif; aviso('Verificando ' + lista.length + ' fotos…', 5000);
      try {
        var res = await global.Pantallas.verificar({
          pn: pnLocal, item: it.id, etiqueta: it.etiqueta,
          registros: lista.map(function (r) { return { id: r.id, nombre: r.nombre, blob: r.blob, tipo: r.tipo, orden: r.orden }; }),
          renombrar: renombrarPunto(pnLocal, it),
          alProgreso: function (t) { if (!t) return; textoVerif = t; var b = doc.getElementById('val-bverif'); if (b) b.textContent = t; }
        });
        if (!res) { aviso('No se pudo verificar'); return; }
        if (!Object.keys(res.marcas || {}).length && !res.sinNombres && res.sinPantalla) { aviso('Ninguna de las ' + res.sinPantalla + ' fotos es una pantalla Arburg; se dejaron como estaban', 6000); return; }
        if (!Object.keys(res.marcas || {}).length && !res.sinNombres) { aviso('No se pudo terminar la verificación; toque de nuevo', 6000); return; }
        var fecha = Date.now();
        var actuales = (await leerRegistros(pnLocal)).filter(function (r) { return r.item === it.id; });
        for (var i = 0; i < actuales.length; i++) {
          var r = actuales[i], m = res.marcas[r.id];
          if (!m) { if (r.verif) { delete r.verif; await actualizarRegistro(r); } continue; } // nada viejo pegado
          var nv = m.estado ? { estado: m.estado, de: m.de, fecha: fecha } : null;
          var antes = r.verif ? r.verif.estado + '|' + r.verif.de : '', ahora = nv ? nv.estado + '|' + nv.de : '';
          if (antes === ahora && (r.verif || !nv)) continue;
          if (nv) { if (nv.de === undefined) delete nv.de; r.verif = nv; } else delete r.verif;
          await actualizarRegistro(r);
        }
        if (pnLocal === pnAct && res.faltan) { if (!estadoPn.faltan) estadoPn.faltan = {}; estadoPn.faltan[it.id] = res.faltan; try { await guardarEstado(); } catch (e0) { /* nada */ } }
        if (pnLocal === pnAct) { registros = await leerRegistros(pnAct); abiertos[it.id] = true; pintar(); }
        var ok = Object.keys(res.marcas).filter(function (k) { return res.marcas[k].estado === 'ok'; }).length;
        if (res.sinNombres) aviso('Para verificar repetidas y ponerles nombre 1.1.1 hace falta la llave de Gemini (en Ajustes)', 8000);
        else aviso((ok + res.repetidas) + ' fotos verificadas: ' + res.repetidas + ' repetidas (en rojo), ' + res.renombradas + ' renombradas' + (res.sinLeer ? '; ' + res.sinLeer + ' sin poder leer' : '') + (res.sinPantalla ? '; ' + res.sinPantalla + ' no son Arburg y quedan igual' : ''), 8000);
      } catch (e) { aviso('No se pudo verificar: ' + ((e && e.message) || e), 6000); }
      finally { verificando = false; textoVerif = ''; var b2 = doc.getElementById('val-bverif'); if (b2) { b2.disabled = false; b2.textContent = txt; } }
    }
    function fila(it) {
      var n = cuantos(it.id), na = !!(estadoPn.noAplica && estadoPn.noAplica[it.id]), abierto = !!abiertos[it.id];
      var f = el('div', 'val-fila'), h = el('div', 'val-fh');
      h.setAttribute('role', 'button'); h.setAttribute('aria-expanded', abierto ? 'true' : 'false');
      var m = el('span', 'val-marca' + (na ? ' na' : (n ? ' ok' : '')), na ? 'N/A' : (n ? '✓' : ''));
      m.setAttribute('aria-label', na ? 'No aplica' : (n ? 'Listo' : 'Falta'));
      var nom = el('div', 'val-nom', it.etiqueta);
      var cnt = el('div', 'val-cnt', n ? (it.sec === 'su' ? n + (n === 1 ? ' foto' : ' fotos') : n + (n === 1 ? ' archivo' : ' archivos')) : (na ? 'No lleva archivos' : (it.opcional ? 'Opcional' : 'Falta')));
      var acc = el('div', 'val-acc');
      var bA = el('button', 'val-btn az peq', '+ Agregar'); bA.addEventListener('click', function () { elegir(it, false); });
      acc.appendChild(bA);
      var bF = el('button', 'val-btn peq', '📁 Subir carpeta'); bF.addEventListener('click', function () { subirCarpetaPunto(it); }); acc.appendChild(bF);
      if (it.sec === 'su' && it.id !== 'su1' && global.Pantallas && typeof global.Pantallas.revisar === 'function') {
        var bR = el('button', 'val-btn peq', 'Revisar pantallas');
        bR.addEventListener('click', function () { revisarPantallas(it); });
        acc.appendChild(bR);
      }
      if (it.id === 'su1' && global.Pantallas && typeof global.Pantallas.verificar === 'function') {
        var bV = el('button', 'val-btn peq', verificando ? textoVerif : '✔ Verificar y nombrar (Arburg)'); bV.id = 'val-bverif'; if (verificando) bV.disabled = true;
        bV.addEventListener('click', function () { verificarPunto(it, bV); });
        acc.appendChild(bV);
      }
      if (it.sec === 'su') { var bC = el('button', 'val-btn peq', '📷 Cámara'); bC.setAttribute('aria-label', 'Cámara'); bC.addEventListener('click', function () { elegir(it, true); }); acc.appendChild(bC); }
      if (!it.opcional) {
        var bN = el('button', 'val-btn peq', na ? '↩ Sí lleva archivos' : '🚫 No lleva archivos'); bN.title = na ? 'Volver a pedir archivos en este punto' : 'Marcar que este punto no lleva archivos ni fotos';
        bN.addEventListener('click', async function () {
          if (!estadoPn.noAplica) estadoPn.noAplica = {};
          if (estadoPn.noAplica[it.id]) delete estadoPn.noAplica[it.id]; else estadoPn.noAplica[it.id] = true;
          try { await guardarEstado(); } catch (e) { /* nada */ }
          pintar();
        });
        acc.appendChild(bN);
      }
      h.appendChild(m); h.appendChild(nom); h.appendChild(cnt); h.appendChild(acc);
      h.addEventListener('click', function (e) { if (e.target.closest('button')) return; abiertos[it.id] = !abiertos[it.id]; pintar(); });
      f.appendChild(h);
      if (abierto) f.appendChild(detalle(it, n));
      return f;
    }
    function detalle(it, n) {
      var d = el('div', 'val-det');
      if (!n) { d.appendChild(el('div', 'val-vacio', 'Todavía no hay archivos aquí.')); return d; }
      var lista = registros.filter(function (r) { return r.item === it.id; }).sort(function (a, b) { return (a.orden - b.orden) || (a.id - b.id); });
      var max = verTodas[it.id] ? 1e9 : 60, g = el('div', 'val-gal');
      var fl = estadoPn.faltan && estadoPn.faltan[it.id];
      if (fl) { var pf = el('div', 'val-falt' + (fl.length ? '' : ' ok'), fl.length ? 'Faltan: ' + fl.join(', ') : 'No falta ninguna pantalla'); d.appendChild(pf); }
      // ya verificado: orden numérico (1.1.2 < 1.1.10), cada repetida justo después de su original, y un cuadro rojo vacío donde falta una pantalla del consecutivo
      var elementos = lista.map(function (r) { return { r: r }; });
      if (lista.some(function (r) { return r.verif; })) {
        var clave = function (txt) { var m = /^(\d+(?:\.\d+)*)/.exec(String(txt || '')); return m ? m[1].split('.').map(Number) : null; };
        var cmpC = function (x, y) { for (var i = 0; i < Math.max(x.length, y.length); i++) { var d = (x[i] === undefined ? -1 : x[i]) - (y[i] === undefined ? -1 : y[i]); if (d) return d; } return 0; };
        elementos.forEach(function (e) { e.k = clave(e.r.nombre); });
        var esRep = function (r) { return r.verif && r.verif.estado === 'repetida' ? 1 : 0; };
        elementos.sort(function (a, b) { if (a.k && b.k) return cmpC(a.k, b.k) || (esRep(a.r) - esRep(b.r)) || ((a.r.orden - b.r.orden) || (a.r.id - b.r.id)); if (a.k) return -1; if (b.k) return 1; return (a.r.orden - b.r.orden) || (a.r.id - b.r.id); });
        (fl || []).forEach(function (et) {
          var k = clave(et), pos = elementos.length;
          if (k) for (var i = 0; i < elementos.length; i++) { if (!elementos[i].k || cmpC(elementos[i].k, k) > 0) { pos = i; break; } }
          elementos.splice(pos, 0, { falta: et, k: k });
        });
      }
      elementos.slice(0, max).forEach(function (e) {
        if (e.falta) { var h = el('div', 'val-mini val-falta', 'Falta ' + e.falta); g.appendChild(h); return; }
        var r = e.r;
        var t = el('div', 'val-mini');
        if (esImagen(r)) {
          var u = URL.createObjectURL(r.blob); urls.push(u); t.style.backgroundImage = 'url("' + u + '")'; ponerZoom(t, u, r.nombre);
          var vs = r.verif && r.verif.estado;
          if (vs === 'ok') t.classList.add('vok'); else if (vs === 'repetida') t.classList.add('vrep');
          var fr = el('div', 'val-fr', r.nombre);
          if (vs === 'repetida') fr.insertBefore(el('b', '', 'Repetida'), fr.firstChild);
          t.appendChild(fr);
        }
        else { t.classList.add('fi'); t.textContent = r.nombre; t.title = r.nombre; }
        var x = el('button', 'val-x'); x.setAttribute('aria-label', 'Borrar ' + r.nombre); x.appendChild(el('span', '', '×'));
        x.addEventListener('click', async function () {
          if (!global.confirm('¿Borrar «' + r.nombre + '»?')) return;
          try { aPapelera(pnAct, [r]); await borrarRegistro(r.id); registros = await leerRegistros(pnAct); pintar(); aviso('Borrada. Si fue un error, toque «↶ Devolver» arriba.', 4000); } catch (e) { aviso('No se pudo borrar'); }
        });
        if (esImagen(r) && global.Recorte) {
          var ed = el('button', 'val-ed'); ed.setAttribute('aria-label', 'Recortar ' + r.nombre); ed.appendChild(el('span', '', '✂'));
          ed.addEventListener('click', function () { recortarFoto(r); });
          t.appendChild(ed);
        }
        if (esImagen(r) && global.createImageBitmap) {
          var gi = el('button', 'val-ed val-gi'); gi.setAttribute('aria-label', 'Girar ' + r.nombre + ' a la derecha'); gi.title = 'Girar a la derecha'; gi.appendChild(el('span', '', '↻'));
          gi.addEventListener('click', function (ev) { ev.stopPropagation(); girarFoto(r); });
          t.appendChild(gi);
        }
        t.appendChild(x); g.appendChild(t);
      });
      d.appendChild(g);
      if (elementos.length > max) {
        var v = el('button', 'val-btn peq', 'Ver todas (' + elementos.length + ')'); v.style.marginTop = '10px';
        v.addEventListener('click', function () { verTodas[it.id] = true; pintar(); });
        d.appendChild(v);
      }
      return d;
    }

    function pintar() {
      if (!raiz) return;
      var y = cuerpo ? cuerpo.scrollTop : 0;
      quitarZoom(); soltarUrls();
      raiz.innerHTML = '';
      var pnTxt = estadoPn.pn || pnAct;
      var cab = el('div', 'val-cab');
      var bAt = el('button', 'val-btn', '‹ Atrás'); bAt.addEventListener('click', atras);
      cab.appendChild(bAt); cab.appendChild(el('h2', '', 'Validación · ' + pnTxt));
      botonG = el('button', 'val-btn', Logica.etiquetaGuardar(pendG > 0 || ocupado, recienG)); botonG.type = 'button'; botonG.setAttribute('aria-label', 'Guardar información'); botonG.addEventListener('click', guardarAhora);
      cab.appendChild(botonG);
      if (global.Secciones) cab.appendChild(global.Secciones.barra('validacion', pnTxt, cerrar, 'val-btn'));

      var b1 = el('div', 'val-bloque');
      var campo = el('div', 'val-campo'), lb = el('label', '', 'Nombre de la carpeta'), inp = el('input', 'val-in');
      inp.type = 'text'; inp.value = estadoPn.raiz || Logica.raizPorDefecto(pnAct); inp.id = 'val-raiz-nombre'; lb.htmlFor = inp.id; inp.setAttribute('autocomplete', 'off');
      inp.addEventListener('input', function () { estadoPn.raiz = inp.value; recienG = false; pendG++; refrescarG(); guardarEstado().catch(function () { /* nada */ }).then(function () { pendG--; refrescarG(); }); });
      campo.appendChild(lb); campo.appendChild(inp);
      var av = el('div', 'val-av'); refAv = el('b'); var br = el('div', 'val-barra'); refBarra = el('i'); br.appendChild(refBarra); av.appendChild(refAv); av.appendChild(br);
      b1.appendChild(campo); b1.appendChild(av);

      var b2 = el('div', 'val-bloque');
      bZip = el('button', 'val-btn az', 'Descargar ZIP'); bZip.addEventListener('click', descargar);
      b2.appendChild(bZip);
      var bCV = el('button', 'val-btn', '📁 Subir carpeta de la validación'); bCV.addEventListener('click', subirCarpetaValidacion); b2.appendChild(bCV);
      var iL = loteDe(pnAct);
      // siempre visible; gris mientras no haya nada borrado que devolver
      var bDv;
      if (iL >= 0) {
        var nL = papelera.filter(function (l) { return l.pn === claveDe(pnAct); }).length, lt = papelera[iL];
        bDv = el('button', 'val-btn', '↶ Devolver' + (lt.regs.length === 1 ? ' «' + lt.regs[0].nombre + '»' : ' ' + lt.regs.length + ' archivos') + (nL > 1 ? ' · ' + nL + ' veces' : ''));
        bDv.style.borderColor = '#2F6FED'; bDv.style.color = '#2F6FED';
        bDv.addEventListener('click', devolver);
      } else { bDv = el('button', 'val-btn', '↶ Devolver'); bDv.disabled = true; bDv.title = 'Nada borrado todavía'; }
      bDv.setAttribute('aria-label', 'Devolver lo último que se borró'); b2.appendChild(bDv);
      bComp = null;
      if (puedeCompartir()) { bComp = el('button', 'val-btn', 'Compartir'); bComp.addEventListener('click', compartir); b2.appendChild(bComp); }

      msgAvance = el('div', 'val-msg');
      cuerpo = el('div', 'val-cuerpo');
      cuerpo.appendChild(el('div', 'val-sec', 'Documentos'));
      ITEMS.filter(function (i) { return i.sec === 'doc'; }).forEach(function (i) { cuerpo.appendChild(fila(i)); });
      cuerpo.appendChild(el('div', 'val-sec', 'Set up · solo fotos'));
      ITEMS.filter(function (i) { return i.sec === 'su'; }).forEach(function (i) { cuerpo.appendChild(fila(i)); });
      var pie = el('div', 'val-pie');
      var bV = el('button', 'val-btn pel', 'Vaciar esta validación');
      bV.addEventListener('click', async function () {
        if (!global.confirm('Se borran todas las fotos y archivos de la validación de ' + pnTxt + ' en esta tablet. Descargue el ZIP antes. ¿Continuar?')) return;
        try { aPapelera(pnAct, registros, estadoPn); await borrarTodo(pnAct); registros = []; estadoPn = { pn: pnTxt, raiz: '', noAplica: {} }; abiertos = {}; verTodas = {}; pintar(); aviso('Validación vaciada'); } catch (e) { aviso('No se pudo vaciar'); }
      });
      refEsp = el('div', 'val-esp');
      pie.appendChild(bV); pie.appendChild(refEsp); cuerpo.appendChild(pie);
      var hold = el('div', 'val-hold'); hold.style.display = 'none';
      raiz.appendChild(cab); raiz.appendChild(b1); raiz.appendChild(b2); raiz.appendChild(msgAvance); raiz.appendChild(cuerpo); raiz.appendChild(hold);
      if (ocupado) mostrarMsg('Guardando…');
      pintarBotonesZip(); pintarAvance(); pintarEspacio();
      cuerpo.scrollTop = y;
    }

    // botón «Guardar»: las fotos y el estado se guardan al momento; esto escribe el estado actual y espera la confirmación
    var botonG = null, pendG = 0, recienG = false, recienT = null;
    function refrescarG() { if (botonG && botonG.isConnected) botonG.textContent = Logica.etiquetaGuardar(pendG > 0 || ocupado, recienG); }
    function guardarAhora() {
      try { var a = doc.activeElement; if (a && a !== doc.body && a.blur) a.blur(); } catch (e) { /* nada */ }
      if (!estadoPn || !pnAct) return Promise.resolve(false);
      return guardarEstado().then(function () {
        recienG = true; clearTimeout(recienT);
        recienT = setTimeout(function () { recienG = false; refrescarG(); }, 3000);
        refrescarG(); aviso('Guardado ✓', 2500); return true;
      }).catch(function (e) { refrescarG(); aviso('No se pudo guardar: ' + (e && e.message || e), 5000); return false; });
    }
    function cerrar() { if (estadoPn && pnAct) guardarEstado().catch(function () { /* nada */ }); tok++; quitarZoom(); soltarUrls(); if (raiz) { raiz.style.display = 'none'; raiz.innerHTML = ''; } cuerpo = null; msgAvance = null; }
    Validacion.guardarAhora = guardarAhora;
    function atras() {
      var pn = pnAct, vuelve = desdeBib;
      cerrar();
      if (vuelve && global.Biblioteca && global.Biblioteca.abrir) global.Biblioteca.abrir(pn);
      else if (global.Secciones && global.Secciones.inicio) global.Secciones.inicio();
    }

    Validacion.init = function (a) {
      app = a; ponerCss();
      if (!raiz) {
        raiz = el('div'); raiz.id = 'val-raiz'; doc.body.appendChild(raiz);
        // llegaron cambios de otro aparato (o se cargó/borró un libro archivado)
        global.addEventListener('ldp:datos', function (ev) {
          var b = ev.detail && ev.detail.bases;
          if (!b || (b.indexOf('ldp-validacion') < 0 && b.indexOf('ldp-protocolo') < 0) || !raiz || raiz.style.display !== 'flex' || !pnAct) return;
          if (ocupado || armando || pendG > 0) { aviso('Llegaron cambios de otro aparato; guarde y vuelva a abrir para verlos', 6000); return; }
          Promise.all([leerRegistros(pnAct), leerEstado(pnAct)]).then(function (r) {
            if (ocupado || pendG > 0) return;
            registros = r[0]; estadoPn = r[1] || { pn: pnAct, raiz: '', noAplica: {} }; if (!estadoPn.noAplica) estadoPn.noAplica = {};
            contOrden = registros.reduce(function (m, x) { return Math.max(m, x.orden || 0); }, 0); pintar();
          }).catch(function () { /* nada */ });
        });
      }
    };
    Validacion.abrir = async function (pn, desdeBiblioteca) {
      if (!raiz) return;
      if (!String(pn || '').trim()) { aviso('Escriba primero el número de parte'); return; }
      if (!global.indexedDB) { aviso('Este navegador no puede guardar la validación'); return; }
      tok++;
      pnAct = String(pn).trim(); desdeBib = !!desdeBiblioteca; abiertos = {}; verTodas = {};
      try {
        registros = await leerRegistros(pnAct);
        estadoPn = (await leerEstado(pnAct)) || { pn: pnAct, raiz: '', noAplica: {} };
      } catch (e) { aviso('No se pudo abrir la validación: ' + (e && e.message || e), 5000); return; }
      if (!estadoPn.noAplica) estadoPn.noAplica = {};
      contOrden = registros.reduce(function (m, r) { return Math.max(m, r.orden || 0); }, 0);
      raiz.style.display = 'flex';
      pintar();
    };
    Validacion.cerrar = cerrar;
    // Bitácora: avance de fotos/archivos de un PN sin abrir la pantalla; primeras = hasta 4 blobs de imagen por punto
    Validacion.avancePara = async function (pn) {
      if (!String(pn || '').trim() || !global.indexedDB) return null;
      var regs = await leerRegistros(pn), est = await leerEstado(pn);
      var av = avanceDe(regs, est);
      av.items.forEach(function (it) {
        var lista = regs.filter(function (r) { return r.item === it.id && r.blob && esImagen(r); }).sort(function (a, b) { return (a.orden - b.orden) || ((a.id || 0) - (b.id || 0)); });
        it.primeras = lista.slice(0, 4).map(function (r) { return r.blob; });
      });
      return av;
    };
    // Secciones cerradas a mano de un PN: { protocolo|agenda|validacion|setup|roadmap|notas: ts }; se guarda en el registro «estado»
    Validacion.cerradasPara = async function (pn) {
      if (!String(pn || '').trim() || !global.indexedDB) return {};
      var est = await leerEstado(pn), out = {}, c = (est && est.cerradas) || {};
      Object.keys(c).forEach(function (k) { if (c[k]) out[k] = c[k]; });
      return out;
    };
    Validacion.cerrarSeccion = async function (pn, clave, cerrarla) {
      if (!String(pn || '').trim() || !clave || !global.indexedDB) return null;
      var est = (await leerEstado(pn)) || { pn: String(pn).trim(), raiz: '', noAplica: {} };
      if (!est.cerradas) est.cerradas = {};
      if (cerrarla) est.cerradas[clave] = Date.now(); else delete est.cerradas[clave];
      await pedir('estado', 'readwrite', function (s) { return s.put(est, claveDe(pn)); });
      // si esa validación está abierta, se actualiza también en memoria para que un guardado posterior no lo pise
      if (estadoPn && pnAct && claveDe(pnAct) === claveDe(pn)) estadoPn.cerradas = Object.assign({}, est.cerradas);
      try { global.dispatchEvent(new CustomEvent('ldp:local', { detail: { bases: ['ldp-validacion'] } })); } catch (e) { /* nada */ }
      return est.cerradas;
    };
    // Bitácora: contenido completo (blobs) de las carpetas, con los nombres del ZIP; lee con la misma base (ldp-validacion v1)
    Validacion.contenidoPara = async function (pn) {
      if (!String(pn || '').trim() || !global.indexedDB) return { listos: 0, tot: 0, ramas: [] };
      var regs = await leerRegistros(pn), est = await leerEstado(pn);
      var av = avanceDe(regs, est);
      return { listos: av.listos, tot: av.tot, ramas: ramasDe(regs, est) };
    };
  })();

  if (global) global.Validacion = Validacion;
  if (typeof module !== 'undefined' && module.exports) module.exports = Validacion;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
