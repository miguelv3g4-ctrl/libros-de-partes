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

  // a partir de los registros guardados arma las entradas del ZIP: carpetas primero y luego archivos
  // extras (opcional) = [{ruta, datos, crc, tam, fecha}] se agregan al final (p. ej. el Excel de Set-Up)
  function entradasDe(raiz, registros, extras) {
    var out = carpetasDe(raiz).map(function (r) { return { ruta: r, dir: true }; });
    ITEMS.forEach(function (it) {
      var lista = registros.filter(function (r) { return r.item === it.id; }).sort(function (a, b) { return (a.orden - b.orden) || ((a.id || 0) - (b.id || 0)); });
      var nombres;
      if (it.sec === 'su') {
        nombres = lista.map(function (r, i) {
          var ext = /jpe?g/i.test(r.tipo || '') ? 'jpg' : ((/\.([A-Za-z0-9]{1,5})$/.exec(r.nombre || '') || [])[1] || 'jpg');
          return nombreFoto(i + 1, ext);
        });
      } else nombres = dedupe(lista.map(function (r) { return limpiarNombre(r.nombre) || 'archivo'; }));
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

  var Logica = {
    ITEMS: ITEMS, TOPE_POR_PUNTO: TOPE_POR_PUNTO, TOPE_ZIP: TOPE_ZIP, itemPorId: itemPorId, claveDe: claveDe, crc32: crc32, raizPorDefecto: raizPorDefecto,
    limpiarNombre: limpiarNombre, rutaDe: rutaDe, nombreFoto: nombreFoto, dedupe: dedupe, carpetasDe: carpetasDe, armarZip: armarZip, entradasDe: entradasDe, rutaSetUp: rutaSetUp, fechaDos: fechaDos
  };

  /* =================== Interfaz (solo en el navegador) =================== */
  var Validacion = { logica: Logica };
  if (global && global.document) (function () {
    var doc = global.document;
    var app = null, raiz = null, cssPuesto = false, cuerpo = null;
    var pnAct = '', desdeBib = false, registros = [], estadoPn = null, ocupado = false, armando = false;
    var abiertos = {}, verTodas = {}, urls = [], contOrden = 0, dbp = null, persistido = false;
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
      '.val-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}' +
      '.val-mini{position:relative;height:110px;border-radius:10px;background:#eceef1 center/cover no-repeat;border:1px solid rgba(15,23,42,.1);overflow:hidden}' +
      '.val-mini.fi{display:flex;align-items:center;justify-content:center;padding:6px 6px 26px;text-align:center;font-size:12px;line-height:15px;word-break:break-word;color:#1f2430}' +
      '.val-x{position:absolute;top:2px;right:2px;width:44px;height:44px;border:0;border-radius:50%;background:transparent;display:flex;align-items:flex-start;justify-content:flex-end;padding:0;cursor:pointer;touch-action:manipulation}' +
      '.val-x span{width:26px;height:26px;border-radius:50%;background:rgba(15,20,30,.72);color:#fff;font-size:18px;line-height:26px;text-align:center;display:block}' +
      '.val-ed{position:absolute;top:2px;left:2px;width:44px;height:44px;border:0;border-radius:50%;background:transparent;display:flex;align-items:flex-start;justify-content:flex-start;padding:0;cursor:pointer;touch-action:manipulation}' +
      '.val-ed span{width:26px;height:26px;border-radius:50%;background:rgba(15,20,30,.72);color:#fff;font-size:15px;line-height:26px;text-align:center;display:block}' +
      '.val-pie{margin-top:22px;display:flex;flex-direction:column;gap:8px;align-items:flex-start}' +
      '.val-esp{font-size:12px;color:#5f6877}';

    function ponerCss() {
      if (cssPuesto) return;
      var s = doc.createElement('style'); s.id = 'val-css'; s.textContent = CSS; doc.head.appendChild(s); cssPuesto = true;
    }
    function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function aviso(t, ms) { try { if (app && app.toast) app.toast(t, ms); } catch (e) { /* nada */ } }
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
          t.oncomplete = function () { ok(r && r.result); };
          t.onerror = t.onabort = function () { mal(t.error || new Error('Error en la base')); };
        });
      });
    }
    function leerRegistros(pn) { return pedir('archivos', 'readonly', function (s) { return s.index('pn').getAll(claveDe(pn)); }); }
    function leerEstado(pn) { return pedir('estado', 'readonly', function (s) { return s.get(claveDe(pn)); }); }
    function guardarEstado() { return pedir('estado', 'readwrite', function (s) { return s.put(estadoPn, claveDe(pnAct)); }); }
    function guardarRegistro(r) { return pedir('archivos', 'readwrite', function (s) { return s.add(r); }); }
    function actualizarRegistro(r) { return pedir('archivos', 'readwrite', function (s) { return s.put(r); }); }
    function borrarRegistro(id) { return pedir('archivos', 'readwrite', function (s) { return s.delete(id); }); }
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
        nuevo.blob = blob; nuevo.tipo = 'image/jpeg'; nuevo.crc = crc; nuevo.tam = tam;
        await actualizarRegistro(nuevo);
        if (pnLocal === pnAct) { registros = await leerRegistros(pnAct); pintar(); }
        aviso('Foto recortada');
      } catch (e) { aviso('No se pudo guardar el recorte'); }
      finally { ocupado = false; }
    }
    function mostrarMsg(t) { if (!msgAvance) return; msgAvance.textContent = t || ''; msgAvance.style.display = t ? 'block' : 'none'; }
    function cuantos(id) { return registros.filter(function (r) { return r.item === id; }).length; }

    async function agregarArchivos(item, files) {
      if (!files.length) return;
      if (ocupado) { aviso('Espere a que termine de guardar lo anterior'); return; }
      var cabe = TOPE_POR_PUNTO - cuantos(item.id);
      if (cabe <= 0) { aviso('Este punto ya tiene el tope de ' + TOPE_POR_PUNTO + ' archivos'); return; }
      var avisoTope = '';
      if (files.length > cabe) { avisoTope = 'Solo cabían ' + cabe + ' más; el tope es ' + TOPE_POR_PUNTO + ' por punto'; files = files.slice(0, cabe); }
      ocupado = true;
      var pnLocal = pnAct, miTok = tok, guardados = 0, fallos = 0;
      if (!persistido && global.navigator && navigator.storage && navigator.storage.persist) { persistido = true; try { navigator.storage.persist(); } catch (e) { /* nada */ } }
      if (estadoPn.noAplica && estadoPn.noAplica[item.id]) { delete estadoPn.noAplica[item.id]; try { await guardarEstado(); } catch (e) { /* nada */ } }
      try {
        for (var i = 0; i < files.length; i++) {
          mostrarMsg('Guardando ' + (i + 1) + ' de ' + files.length + '…');
          await respirar();
          if (miTok !== tok) break;
          var f = files[i], nombre = limpiarNombre(f.name) || 'archivo', blob = f, tipo = f.type || 'application/octet-stream';
          if (/^image\//.test(tipo) || /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(nombre)) {
            var p = await procesarImagen(f); blob = p.blob; tipo = p.tipo;
            if (p.conv) nombre = (nombre.replace(/\.[^.\/]*$/, '') || 'foto') + '.jpg';
          }
          try {
            var bytes = await leerBytes(blob), crc = crc32(bytes), tam = bytes.length; bytes = null;
            await guardarRegistro({ pn: claveDe(pnLocal), item: item.id, nombre: nombre, tipo: tipo, blob: blob, crc: crc, tam: tam, fecha: Date.now(), orden: ++contOrden });
            guardados++;
          } catch (e) { fallos++; if (e && e.name === 'QuotaExceededError') { aviso('Se acabó el espacio en la tablet. Descargue el ZIP y vacíe esta validación.', 6000); break; } }
          if (miTok === tok && (i % 5 === 4)) { registros = await leerRegistros(pnLocal); }
        }
      } finally {
        ocupado = false; mostrarMsg('');
      }
      if (miTok !== tok) return;
      registros = await leerRegistros(pnLocal);
      abiertos[item.id] = true;
      pintar();
      aviso(avisoTope || (guardados + (guardados === 1 ? ' archivo guardado' : ' archivos guardados') + (fallos ? ' · ' + fallos + ' no se pudieron guardar' : '')), avisoTope ? 5000 : 2500);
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

    function fila(it) {
      var n = cuantos(it.id), na = !!(estadoPn.noAplica && estadoPn.noAplica[it.id]), abierto = !!abiertos[it.id];
      var f = el('div', 'val-fila'), h = el('div', 'val-fh');
      h.setAttribute('role', 'button'); h.setAttribute('aria-expanded', abierto ? 'true' : 'false');
      var m = el('span', 'val-marca' + (na ? ' na' : (n ? ' ok' : '')), na ? 'N/A' : (n ? '✓' : ''));
      m.setAttribute('aria-label', na ? 'No aplica' : (n ? 'Listo' : 'Falta'));
      var nom = el('div', 'val-nom', it.etiqueta);
      var cnt = el('div', 'val-cnt', n ? (it.sec === 'su' ? n + (n === 1 ? ' foto' : ' fotos') : n + (n === 1 ? ' archivo' : ' archivos')) : (na ? 'No aplica' : (it.opcional ? 'Opcional' : 'Falta')));
      var acc = el('div', 'val-acc');
      var bA = el('button', 'val-btn az peq', '+ Agregar'); bA.addEventListener('click', function () { elegir(it, false); });
      acc.appendChild(bA);
      if (it.sec === 'su') { var bC = el('button', 'val-btn peq', '📷 Cámara'); bC.setAttribute('aria-label', 'Cámara'); bC.addEventListener('click', function () { elegir(it, true); }); acc.appendChild(bC); }
      if (!it.opcional) {
        var bN = el('button', 'val-btn peq', na ? 'Sí aplica' : 'No aplica');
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
      var max = verTodas[it.id] ? lista.length : 60, g = el('div', 'val-gal');
      lista.slice(0, max).forEach(function (r) {
        var t = el('div', 'val-mini');
        if (esImagen(r)) { var u = URL.createObjectURL(r.blob); urls.push(u); t.style.backgroundImage = 'url("' + u + '")'; t.title = r.nombre; }
        else { t.classList.add('fi'); t.textContent = r.nombre; t.title = r.nombre; }
        var x = el('button', 'val-x'); x.setAttribute('aria-label', 'Borrar ' + r.nombre); x.appendChild(el('span', '', '×'));
        x.addEventListener('click', async function () {
          if (!global.confirm('¿Borrar «' + r.nombre + '»?')) return;
          try { await borrarRegistro(r.id); registros = await leerRegistros(pnAct); pintar(); } catch (e) { aviso('No se pudo borrar'); }
        });
        if (esImagen(r) && global.Recorte) {
          var ed = el('button', 'val-ed'); ed.setAttribute('aria-label', 'Recortar ' + r.nombre); ed.appendChild(el('span', '', '✂'));
          ed.addEventListener('click', function () { recortarFoto(r); });
          t.appendChild(ed);
        }
        t.appendChild(x); g.appendChild(t);
      });
      d.appendChild(g);
      if (lista.length > max) {
        var v = el('button', 'val-btn peq', 'Ver todas (' + lista.length + ')'); v.style.marginTop = '10px';
        v.addEventListener('click', function () { verTodas[it.id] = true; pintar(); });
        d.appendChild(v);
      }
      return d;
    }

    function pintar() {
      if (!raiz) return;
      var y = cuerpo ? cuerpo.scrollTop : 0;
      soltarUrls();
      raiz.innerHTML = '';
      var pnTxt = estadoPn.pn || pnAct;
      var cab = el('div', 'val-cab');
      var bAt = el('button', 'val-btn', '‹ Atrás'); bAt.addEventListener('click', atras);
      cab.appendChild(bAt); cab.appendChild(el('h2', '', 'Validación · ' + pnTxt));

      var b1 = el('div', 'val-bloque');
      var campo = el('div', 'val-campo'), lb = el('label', '', 'Nombre de la carpeta'), inp = el('input', 'val-in');
      inp.type = 'text'; inp.value = estadoPn.raiz || Logica.raizPorDefecto(pnAct); inp.id = 'val-raiz-nombre'; lb.htmlFor = inp.id; inp.setAttribute('autocomplete', 'off');
      inp.addEventListener('input', function () { estadoPn.raiz = inp.value; guardarEstado().catch(function () { /* nada */ }); });
      campo.appendChild(lb); campo.appendChild(inp);
      var av = el('div', 'val-av'); refAv = el('b'); var br = el('div', 'val-barra'); refBarra = el('i'); br.appendChild(refBarra); av.appendChild(refAv); av.appendChild(br);
      b1.appendChild(campo); b1.appendChild(av);

      var b2 = el('div', 'val-bloque');
      bZip = el('button', 'val-btn az', 'Descargar ZIP'); bZip.addEventListener('click', descargar);
      b2.appendChild(bZip);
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
        try { await borrarTodo(pnAct); registros = []; estadoPn = { pn: pnTxt, raiz: '', noAplica: {} }; abiertos = {}; verTodas = {}; pintar(); aviso('Validación vaciada'); } catch (e) { aviso('No se pudo vaciar'); }
      });
      refEsp = el('div', 'val-esp');
      pie.appendChild(bV); pie.appendChild(refEsp); cuerpo.appendChild(pie);
      var hold = el('div', 'val-hold'); hold.style.display = 'none';
      raiz.appendChild(cab); raiz.appendChild(b1); raiz.appendChild(b2); raiz.appendChild(msgAvance); raiz.appendChild(cuerpo); raiz.appendChild(hold);
      if (ocupado) mostrarMsg('Guardando…');
      pintarBotonesZip(); pintarAvance(); pintarEspacio();
      cuerpo.scrollTop = y;
    }

    function cerrar() { tok++; soltarUrls(); if (raiz) { raiz.style.display = 'none'; raiz.innerHTML = ''; } cuerpo = null; msgAvance = null; }
    function atras() {
      var pn = pnAct, vuelve = desdeBib;
      cerrar();
      if (vuelve && global.Biblioteca && global.Biblioteca.abrir) global.Biblioteca.abrir(pn);
    }

    Validacion.init = function (a) {
      app = a; ponerCss();
      if (!raiz) { raiz = el('div'); raiz.id = 'val-raiz'; doc.body.appendChild(raiz); }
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
  })();

  if (global) global.Validacion = Validacion;
  if (typeof module !== 'undefined' && module.exports) module.exports = Validacion;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
