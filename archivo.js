// Archivo de libros: descarga un libro terminado (todo lo de un número de parte) en un ZIP y lo limpia de la app;
// después se puede volver a cargar ese ZIP y todo reaparece. Sirve para no gastar memoria de la tablet.
// JS puro, sin dependencias. Exporta window.Archivo (y module.exports en Node, solo la lógica pura en .logica).
// No toca el código de los otros módulos: abre sus bases IndexedDB directamente.
(function (global) {
  'use strict';

  var FORMATO = 'ldp-libro', VERSION = 1;
  var BASE_PRINCIPAL = 'libros-de-partes';

  /* ============================== Lógica pura ============================== */
  function claveDe(pn) { return String(pn == null ? '' : pn).trim().toLowerCase(); }
  function limpiarNombreApp(pn) {
    var s = String(pn == null ? '' : pn).trim().replace(/[\\\/:*?"<>|]/g, '-').replace(/[\x00-\x1f]/g, '');
    s = s.replace(/[. ]+$/, '');
    return s || 'sin-nombre';
  }
  // igual que clavePN de index.html y protocolo.js
  function clavePN(pn) { return limpiarNombreApp(pn).replace(/\s+/g, ' ').toLowerCase().trim(); }
  function mismoPN(a, b) {
    if (a == null || b == null) return false;
    var x = claveDe(a), y = claveDe(b);
    if (!x || !y) return false;
    return x === y || clavePN(a) === clavePN(b);
  }

  // cómo se escribe cada almacén: kp = keyPath, auto = autoIncrement; sin kp = clave aparte
  var META = {
    'ldp-agenda/validaciones': { kp: 'id' },
    'ldp-roadmap/mapas': { kp: 'clave' },
    'ldp-protocolo/fichas': { kp: 'id', auto: true },
    'ldp-validacion/archivos': { kp: 'id', auto: true }
  };
  function metaDe(base, store) { return META[base + '/' + store] || {}; }

  // clave de lecturas/huellas: «pn|item|id» (el pn puede traer «|», por eso se cuenta desde el final)
  function partesClaveLectura(k) {
    k = String(k);
    var i = k.lastIndexOf('|'), j = i > 0 ? k.lastIndexOf('|', i - 1) : -1;
    if (i < 0 || j < 0) return null;
    return { pn: k.slice(0, j), item: k.slice(j + 1, i), id: k.slice(i + 1) };
  }
  function pnDeClaveLectura(k) { var p = partesClaveLectura(k); return p ? p.pn : null; }
  // cambia el id de archivo (último pedazo) según mapa {idViejo: idNuevo}; si no hay mapa, queda igual
  function remapearClaveLectura(k, mapa) {
    var p = partesClaveLectura(k);
    if (!p || !mapa || mapa[p.id] == null) return k;
    return p.pn + '|' + p.item + '|' + mapa[p.id];
  }
  function pnDeClavePagina(k) { k = String(k); var i = k.lastIndexOf('|'); return i < 0 ? k : k.slice(0, i); }
  function numDeClavePagina(k) { k = String(k); var n = parseInt(k.slice(k.lastIndexOf('|') + 1), 10); return isNaN(n) ? null : n; }

  // ¿este registro pertenece a ese PN?  (clave y datos tal como están guardados)
  function pertenece(base, store, clave, datos, pn) {
    var d = datos && typeof datos === 'object' ? datos : {};
    switch (base + '/' + store) {
      case 'ldp-agenda/validaciones': return mismoPN(d.pn, pn);
      case 'ldp-setup/hojas': return mismoPN(clave, pn) || mismoPN(d.pn, pn);
      case 'ldp-roadmap/mapas': return mismoPN(clave, pn) || mismoPN(d.pn, pn);
      case 'ldp-protocolo/fichas': return mismoPN(d.pn, pn) || mismoPN(d.pnTexto, pn);
      case 'ldp-validacion/archivos': return mismoPN(d.pn, pn);
      case 'ldp-validacion/estado': return mismoPN(clave, pn);
      case 'ldp-pantallas/lecturas':
      case 'ldp-pantallas/huellas': return mismoPN(pnDeClaveLectura(clave), pn);
      case BASE_PRINCIPAL + '/paginas': return mismoPN(pnDeClavePagina(clave), pn) || mismoPN(d.pn, pn);
      case BASE_PRINCIPAL + '/reuniones': return mismoPN(d.pn, pn);
      default: return false;
    }
  }

  // almacenes que se escanean (los demás, pdfs y audios, se sacan a partir de estos)
  var FUENTES = [
    { base: 'ldp-agenda', store: 'validaciones' },
    { base: 'ldp-setup', store: 'hojas' },
    { base: 'ldp-roadmap', store: 'mapas' },
    { base: 'ldp-protocolo', store: 'fichas', indice: 'pn', valor: clavePN },
    { base: 'ldp-validacion', store: 'archivos', indice: 'pn', valor: claveDe },
    { base: 'ldp-validacion', store: 'estado' },
    { base: 'ldp-pantallas', store: 'lecturas' },
    { base: BASE_PRINCIPAL, store: 'paginas' },
    { base: BASE_PRINCIPAL, store: 'reuniones' }
  ];

  /* ---- sha256 / bytes ---- */
  function hex(u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += (u8[i] < 16 ? '0' : '') + u8[i].toString(16); return s; }
  async function sha256Hex(bytes) {
    var g = typeof globalThis !== 'undefined' ? globalThis : global;
    if (g && g.crypto && g.crypto.subtle) return hex(new Uint8Array(await g.crypto.subtle.digest('SHA-256', bytes)));
    if (typeof require === 'function') return require('crypto').createHash('sha256').update(bytes).digest('hex');
    throw new Error('Este navegador no puede calcular huellas (hace falta HTTPS)');
  }
  function esBlob(v) { return typeof Blob !== 'undefined' && v instanceof Blob; }
  function esU8(v) { return typeof Uint8Array !== 'undefined' && v instanceof Uint8Array; }
  function esAB(v) { return typeof ArrayBuffer !== 'undefined' && v instanceof ArrayBuffer; }
  function leerBytes(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return new Promise(function (ok, mal) { var fr = new FileReader(); fr.onload = function () { ok(new Uint8Array(fr.result)); }; fr.onerror = function () { mal(fr.error); }; fr.readAsArrayBuffer(blob); });
  }
  function vl() {
    if (global && global.Validacion && global.Validacion.logica) return global.Validacion.logica;
    if (typeof require === 'function') return require('./validacion.js').logica;
    throw new Error('Falta validacion.js');
  }

  /* ---- Blobs dentro de JSON anidado ---- */
  // ctx.blobs: Map sha -> {datos (Blob o Uint8Array), tam, crc}. Devuelve el valor sin Blobs: {"$blob":sha, forma, tipo, tam, nombre?}
  async function codificar(v, ctx) {
    if (v == null || typeof v !== 'object') return v;
    var bytes = null, forma = null, ref = v;
    if (esBlob(v)) { bytes = await leerBytes(v); forma = (typeof File !== 'undefined' && v instanceof File) ? 'file' : 'blob'; }
    else if (esU8(v)) { bytes = v; forma = 'u8'; }
    else if (esAB(v)) { bytes = new Uint8Array(v); forma = 'ab'; ref = bytes; }
    if (forma) {
      var sha = await sha256Hex(bytes);
      if (!ctx.blobs.has(sha)) ctx.blobs.set(sha, { datos: (forma === 'blob' || forma === 'file') ? v : bytes, tam: bytes.length, crc: vl().crc32(bytes) });
      var o = { $blob: sha, forma: forma, tipo: v.type || '', tam: bytes.length };
      if (forma === 'file') { o.nombre = v.name; o.mod = v.lastModified; }
      return o;
    }
    if (v instanceof Date) return { $fecha: isNaN(v.getTime()) ? null : v.toISOString() };
    if (Array.isArray(v)) { var a = []; for (var i = 0; i < v.length; i++) a.push(await codificar(v[i], ctx)); return a; }
    var r = {}, ks = Object.keys(v);
    for (var k = 0; k < ks.length; k++) { var x = await codificar(v[ks[k]], ctx); if (x !== undefined) r[ks[k]] = x; }
    return r;
  }
  // leerBlob(sha) -> Promise<Uint8Array> (ya verificado)
  async function decodificar(v, leerBlob) {
    if (v == null || typeof v !== 'object') return v;
    if (Array.isArray(v)) { var a = []; for (var i = 0; i < v.length; i++) a.push(await decodificar(v[i], leerBlob)); return a; }
    if (typeof v.$blob === 'string') {
      var b = await leerBlob(v.$blob);
      if (v.forma === 'u8') return b;
      if (v.forma === 'ab') return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
      if (v.forma === 'file' && typeof File !== 'undefined') return new File([b], v.nombre || 'archivo', { type: v.tipo || '', lastModified: v.mod || Date.now() });
      return new Blob([b], { type: v.tipo || '' });
    }
    if (Object.prototype.hasOwnProperty.call(v, '$fecha')) return v.$fecha == null ? new Date(NaN) : new Date(v.$fecha);
    var r = {}, ks = Object.keys(v);
    for (var k = 0; k < ks.length; k++) r[ks[k]] = await decodificar(v[ks[k]], leerBlob);
    return r;
  }
  function shasDe(v, set) {
    set = set || {};
    if (v && typeof v === 'object') {
      if (typeof v.$blob === 'string') set[v.$blob] = true;
      else Object.keys(v).forEach(function (k) { shasDe(v[k], set); });
    }
    return set;
  }

  // regs = [{base, store, clave, datos}] -> {registros (sin Blobs), blobs (Map)}
  async function empaquetar(regs, alProgreso) {
    var ctx = { blobs: new Map() }, out = [];
    for (var i = 0; i < regs.length; i++) {
      var r = regs[i];
      out.push({ base: r.base, store: r.store, clave: r.clave, datos: await codificar(r.datos, ctx) });
      if (alProgreso) alProgreso('Preparando datos…', (i + 1) / regs.length);
    }
    return { registros: out, blobs: ctx.blobs };
  }

  function armarManifiesto(pn, registros, ahora) {
    return { formato: FORMATO, version: VERSION, pn: String(pn).trim(), fecha: new Date(ahora == null ? Date.now() : ahora).toISOString(), registros: registros };
  }
  function validarManifiesto(m) {
    if (!m || typeof m !== 'object' || m.formato !== FORMATO) throw new Error('Este archivo no es un libro archivado de Libros de partes');
    if (typeof m.version !== 'number' || m.version > VERSION) throw new Error('Este libro se archivó con una versión más nueva de la app');
    if (!m.pn || !Array.isArray(m.registros)) throw new Error('El archivo del libro está incompleto');
    m.registros.forEach(function (r) {
      if (!r || typeof r.base !== 'string' || typeof r.store !== 'string' || r.clave === undefined) throw new Error('El archivo del libro está dañado');
    });
    return m;
  }

  function dosDigitos(n) { return (n < 10 ? '0' : '') + n; }
  function fechaTxt(d) { d = d || new Date(); return d.getFullYear() + '-' + dosDigitos(d.getMonth() + 1) + '-' + dosDigitos(d.getDate()); }
  function nombreZip(pn, d) { return 'Libro ' + limpiarNombreApp(pn).replace(/\s+/g, ' ') + ' ' + fechaTxt(d) + '.zip'; }
  function leame(pn, fecha) {
    return 'Libro ' + pn + ' — archivado el ' + fecha + '\r\n\r\n' +
      'Este archivo se puede volver a cargar en Libros de partes con ‘Cargar libro archivado’.\r\n\r\n' +
      'Qué hay adentro:\r\n' +
      ' - datos-app\\  : copia exacta de los datos de la app (no abrir ni cambiar). La app la usa para volver a cargar el libro.\r\n' +
      ' - V-...\\      : las carpetas de la validación con sus fotos y archivos, el Excel de Set-Up, el Road map y los PDF, para usarlos en la computadora.\r\n';
  }

  // bytes aproximados de un valor (para «liberará 340 MB»)
  function medir(v) {
    if (v == null) return 0;
    if (typeof v === 'string') return v.length;
    if (typeof v !== 'object') return 8;
    if (esBlob(v)) return v.size;
    if (esU8(v)) return v.length;
    if (esAB(v)) return v.byteLength;
    if (Array.isArray(v)) { var s = 0; for (var i = 0; i < v.length; i++) s += medir(v[i]); return s; }
    var t = 0; Object.keys(v).forEach(function (k) { t += k.length + medir(v[k]); });
    return t;
  }

  /* ---- lectura de ZIP perezosa (no infla ni copia lo que no se pide) ---- */
  // fuente = {tam, leer(ini, fin) -> Promise<Uint8Array>}
  function fuenteDeBytes(bytes) { return { tam: bytes.length, leer: function (a, b) { return Promise.resolve(bytes.subarray(a, b)); } }; }
  function fuenteDeBlob(blob) {
    return { tam: blob.size, leer: function (a, b) { return leerBytes(blob.slice(a, b)); } };
  }
  function fuenteDe(x) {
    if (esBlob(x)) return fuenteDeBlob(x);
    if (esU8(x)) return fuenteDeBytes(x);
    if (esAB(x)) return fuenteDeBytes(new Uint8Array(x));
    throw new Error('No se pudo leer el archivo');
  }
  // inflar(Uint8Array) -> Uint8Array | Promise (solo para ZIP hechos por otros programas; los nuestros van sin compresión)
  async function listarZip(fuente, inflar) {
    var tam = fuente.tam;
    if (tam < 22) throw new Error('El archivo no es un ZIP válido');
    var ini0 = Math.max(0, tam - 22 - 65535), cola = await fuente.leer(ini0, tam);
    var dvc = new DataView(cola.buffer, cola.byteOffset, cola.byteLength), fin = -1;
    for (var i = cola.length - 22; i >= 0; i--) { if (dvc.getUint32(i, true) === 0x06054b50) { fin = i; break; } }
    if (fin < 0) throw new Error('El archivo no es un ZIP válido');
    var cuantas = dvc.getUint16(fin + 10, true), tamC = dvc.getUint32(fin + 12, true), offC = dvc.getUint32(fin + 16, true);
    var cen = await fuente.leer(offC, offC + tamC), dv = new DataView(cen.buffer, cen.byteOffset, cen.byteLength), dec = new TextDecoder('utf-8');
    var out = [], p = 0;
    for (var k = 0; k < cuantas; k++) {
      if (p + 46 > cen.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error('El ZIP está dañado');
      var metodo = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true), comp = dv.getUint32(p + 20, true), real = dv.getUint32(p + 24, true);
      var nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      var ruta = dec.decode(cen.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + el + cl;
      out.push(entradaZip(fuente, inflar, ruta, metodo, crc, comp, real, off));
    }
    return out;
  }
  function entradaZip(fuente, inflar, ruta, metodo, crc, comp, real, off) {
    return {
      ruta: ruta, dir: ruta.slice(-1) === '/', tam: real, crc: crc,
      leer: async function () {
        var cab = await fuente.leer(off, off + 30), d = new DataView(cab.buffer, cab.byteOffset, cab.byteLength);
        if (d.getUint32(0, true) !== 0x04034b50) throw new Error('El ZIP está dañado');
        var ini = off + 30 + d.getUint16(26, true) + d.getUint16(28, true);
        var crudo = await fuente.leer(ini, ini + comp);
        if (metodo === 0) return crudo;
        if (metodo === 8) { if (!inflar) throw new Error('El ZIP usa una compresión no compatible'); return inflar(crudo); }
        throw new Error('El ZIP usa una compresión no compatible');
      }
    };
  }
  var RUTA_MANIFIESTO = 'datos-app/manifiesto.json', PREF_BLOBS = 'datos-app/blobs/';
  // abre el ZIP, valida el manifiesto y devuelve {manifiesto, leerBlob(sha) verificado, entradas}
  async function abrirLibro(fuente, inflar) {
    var entradas = await listarZip(fuente, inflar), porRuta = {};
    entradas.forEach(function (e) { porRuta[e.ruta] = e; });
    var em = porRuta[RUTA_MANIFIESTO];
    if (!em) throw new Error('Este archivo no es un libro archivado de Libros de partes (falta datos-app/manifiesto.json)');
    var bytes = await em.leer();
    if (vl().crc32(bytes) !== em.crc) throw new Error('El archivo del libro está dañado (no coincide la suma de control)');
    var m;
    try { m = JSON.parse(new TextDecoder('utf-8').decode(bytes)); } catch (e) { throw new Error('El manifiesto del libro está dañado'); }
    validarManifiesto(m);
    var faltan = Object.keys(shasDe(m.registros)).filter(function (s) { return !porRuta[PREF_BLOBS + s]; });
    if (faltan.length) throw new Error('Al archivo del libro le faltan ' + faltan.length + ' pieza(s): está incompleto');
    async function leerBlob(sha) {
      var e = porRuta[PREF_BLOBS + sha], b = await e.leer();
      if (await sha256Hex(b) !== sha) throw new Error('Una pieza del libro está dañada y no se puede cargar');
      return b;
    }
    return { manifiesto: m, leerBlob: leerBlob, entradas: entradas };
  }

  /* ---- reunir, borrar y reponer registros sobre un «almacén» ----
     almacen = { escanear(base, store, pista, filtro) -> [{clave, datos}], claves(base, store) -> [clave],
                 leer(base, store, clave) -> datos|undefined, escribir(base, store, clave, datos) -> clave final, borrar(base, store, clave) }
     hojas   = adaptador opcional {listar(pn), leer(pn,n), escribir(pn,n,h), borrar(pn,n)} (cuando las hojas viven en una carpeta del disco) */
  function hojasActivas(hojas) { return !!hojas && (typeof hojas.activo === 'function' ? hojas.activo() : hojas.activo !== false); }

  async function recolectar(alm, pn, hojas) {
    var out = [], i, j;
    for (i = 0; i < FUENTES.length; i++) {
      var f = FUENTES[i];
      var pista = f.indice ? { indice: f.indice, valor: f.valor(pn) } : null;
      var lista = await alm.escanear(f.base, f.store, pista, function (clave, datos) { return pertenece(f.base, f.store, clave, datos, pn); });
      for (j = 0; j < lista.length; j++) out.push({ base: f.base, store: f.store, clave: lista[j].clave, datos: lista[j].datos });
    }
    if (hojasActivas(hojas)) {   // hojas en carpeta del disco: no están en IndexedDB
      var vistas = {};
      out.forEach(function (r) { if (r.store === 'paginas') vistas[r.clave] = true; });
      var nums = await hojas.listar(pn);
      for (j = 0; j < nums.length; j++) {
        var clave = clavePN(pn) + '|' + nums[j];
        if (vistas[clave]) continue;
        out.push({ base: BASE_PRINCIPAL, store: 'paginas', clave: clave, datos: await hojas.leer(pn, nums[j]) });
      }
    }
    // PDF de cada ficha de protocolo (misma clave que la ficha)
    var fichas = out.filter(function (r) { return r.store === 'fichas'; });
    for (j = 0; j < fichas.length; j++) {
      var pdf = await alm.leer('ldp-protocolo', 'pdfs', fichas[j].clave);
      if (pdf != null) out.push({ base: 'ldp-protocolo', store: 'pdfs', clave: fichas[j].clave, datos: pdf });
    }
    // audios de la app que las hojas nombran (los audios no guardan su PN)
    var textoHojas = '';
    out.forEach(function (r) { if (r.store === 'paginas') { try { textoHojas += JSON.stringify(r.datos) + '\n'; } catch (e) { /* nada */ } } });
    if (textoHojas) {
      var nombres = await alm.claves(BASE_PRINCIPAL, 'audios');
      for (j = 0; j < nombres.length; j++) {
        if (typeof nombres[j] === 'string' && textoHojas.indexOf(nombres[j]) >= 0) {
          var au = await alm.leer(BASE_PRINCIPAL, 'audios', nombres[j]);
          if (au != null) out.push({ base: BASE_PRINCIPAL, store: 'audios', clave: nombres[j], datos: au });
        }
      }
    }
    return out;
  }

  async function borrarRegistros(alm, regs, pn, hojas) {
    var i;
    for (i = 0; i < regs.length; i++) {
      var r = regs[i];
      if (r.store === 'paginas' && hojasActivas(hojas)) { var n = numDeClavePagina(r.clave); if (n != null) await hojas.borrar(pn, n); }
      await alm.borrar(r.base, r.store, r.clave);
    }
    // las huellas (caché de «Revisar pantallas») no se archivan, pero se limpian
    var hu = await alm.escanear('ldp-pantallas', 'huellas', null, function (clave, datos) { return pertenece('ldp-pantallas', 'huellas', clave, datos, pn); });
    for (i = 0; i < hu.length; i++) await alm.borrar('ldp-pantallas', 'huellas', hu[i].clave);
  }

  // repone los registros del manifiesto. Devuelve {escritos, bases}. Si algo falla, deshace lo que alcanzó a escribir.
  async function restaurar(alm, man, leerBlob, hojas, alProgreso) {
    var regs = man.registros, hechos = [], idsFicha = {}, idsArch = {}, bases = {}, usaHojas = hojasActivas(hojas);
    function prioridad(r) {
      if (r.store === 'fichas' || r.store === 'archivos') return 1;
      if (r.store === 'pdfs' || r.store === 'lecturas') return 2;
      return 0;
    }
    var orden = regs.map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) { return (prioridad(a.r) - prioridad(b.r)) || (a.i - b.i); });
    try {
      for (var q = 0; q < orden.length; q++) {
        var r = orden[q].r, datos = await decodificar(r.datos, leerBlob), meta = metaDe(r.base, r.store), clave = r.clave, final = undefined;
        if (r.store === 'paginas' && usaHojas) {
          var n = numDeClavePagina(r.clave);
          if (n == null) throw new Error('Una hoja del libro no tiene número');
          await hojas.escribir(man.pn, n, datos); hechos.push({ hoja: true, n: n }); final = clave;
        } else if (r.store === 'pdfs') {
          if (idsFicha[r.clave] == null) continue;      // PDF sin su ficha: se omite
          clave = idsFicha[r.clave];
        } else if (r.store === 'lecturas') {
          clave = remapearClaveLectura(r.clave, idsArch);
        }
        if (final === undefined) {
          if (meta.auto && datos && typeof datos === 'object') delete datos[meta.kp];   // id nuevo; el uid (si viene) se conserva
          final = await alm.escribir(r.base, r.store, clave, datos);
          hechos.push({ base: r.base, store: r.store, clave: final });
        }
        if (r.store === 'fichas') idsFicha[r.clave] = final;
        if (r.store === 'archivos') idsArch[r.clave] = final;
        bases[r.base] = true;
        if (alProgreso) alProgreso('Cargando…', (q + 1) / orden.length);
      }
    } catch (e) {
      for (var h = hechos.length - 1; h >= 0; h--) {
        try { if (hechos[h].hoja) await hojas.borrar(man.pn, hechos[h].n); else await alm.borrar(hechos[h].base, hechos[h].store, hechos[h].clave); } catch (e2) { /* mejor esfuerzo */ }
      }
      throw e;
    }
    return { escritos: hechos.length, bases: Object.keys(bases) };
  }

  var Logica = {
    FORMATO: FORMATO, VERSION: VERSION, META: META, FUENTES: FUENTES, RUTA_MANIFIESTO: RUTA_MANIFIESTO, PREF_BLOBS: PREF_BLOBS,
    claveDe: claveDe, clavePN: clavePN, mismoPN: mismoPN, metaDe: metaDe, pertenece: pertenece,
    partesClaveLectura: partesClaveLectura, pnDeClaveLectura: pnDeClaveLectura, remapearClaveLectura: remapearClaveLectura,
    pnDeClavePagina: pnDeClavePagina, numDeClavePagina: numDeClavePagina,
    sha256Hex: sha256Hex, codificar: codificar, decodificar: decodificar, shasDe: shasDe, empaquetar: empaquetar,
    armarManifiesto: armarManifiesto, validarManifiesto: validarManifiesto, nombreZip: nombreZip, fechaTxt: fechaTxt, leame: leame, medir: medir,
    fuenteDe: fuenteDe, fuenteDeBytes: fuenteDeBytes, listarZip: listarZip, abrirLibro: abrirLibro,
    recolectar: recolectar, borrarRegistros: borrarRegistros, restaurar: restaurar
  };

  /* ============================== Interfaz (solo navegador) ============================== */
  var Archivo = { logica: Logica };
  if (global && global.document) (function () {
    var doc = global.document, app = null;

    function toast(t, ms) { try { if (app && app.toast) app.toast(t, ms); } catch (e) { /* nada */ } }
    function preguntar(texto) {
      if (app && typeof app.confirmar === 'function') return Promise.resolve(app.confirmar(texto));
      return Promise.resolve(global.confirm(texto));
    }
    function avisarDatos(bases) {
      try { global.dispatchEvent(new CustomEvent('ldp:datos', { detail: { bases: bases } })); } catch (e) { /* nada */ }
    }
    function inflarNavegador(bytes) {
      return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
    }

    /* ---- almacén sobre IndexedDB (abre las bases de los otros módulos) ---- */
    var SCHEMA = {
      'ldp-agenda': { ver: 1, stores: [['validaciones', { keyPath: 'id' }]] },
      'ldp-setup': { ver: 1, stores: [['hojas'], ['plantilla']] },
      'ldp-roadmap': { ver: 1, stores: [['mapas', { keyPath: 'clave' }]] },
      'ldp-protocolo': { ver: 1, stores: [['fichas', { keyPath: 'id', autoIncrement: true }, 'pn'], ['pdfs']] },
      'ldp-validacion': { ver: 1, stores: [['archivos', { keyPath: 'id', autoIncrement: true }, 'pn'], ['estado']] },
      'ldp-pantallas': { ver: 1, stores: [['lecturas'], ['huellas']] },
      'libros-de-partes': { ver: 2, stores: [['paginas'], ['ajustes'], ['audios'], ['reuniones'], ['protocolos']] }
    };
    var dbs = {};
    function abrirBase(base) {
      if (dbs[base]) return dbs[base];
      var sc = SCHEMA[base];
      function abrir(conVersion) {
        return new Promise(function (ok, mal) {
          var rq = conVersion ? global.indexedDB.open(base, sc.ver) : global.indexedDB.open(base);
          rq.onupgradeneeded = function () {
            var db = rq.result;
            sc.stores.forEach(function (s) {
              if (db.objectStoreNames.contains(s[0])) return;
              var os = db.createObjectStore(s[0], s[1]);
              if (s[2]) os.createIndex(s[2], s[2], { unique: false });
            });
          };
          rq.onsuccess = function () { ok(rq.result); };
          rq.onerror = function () { mal(rq.error); };
        });
      }
      dbs[base] = abrir(true).catch(function (e) {
        if (e && e.name === 'VersionError') return abrir(false);   // otra parte de la app ya la subió de versión
        throw e;
      });
      dbs[base].catch(function () { delete dbs[base]; });
      return dbs[base];
    }
    // fn(objectStore | null) devuelve una función que da el resultado cuando la transacción termina
    function conStore(base, store, modo, fn) {
      return abrirBase(base).then(function (db) {
        return new Promise(function (ok, mal) {
          if (!db.objectStoreNames.contains(store)) {
            if (modo === 'readonly') { ok(fn(null)()); return; }
            mal(new Error('Falta ' + base + '/' + store)); return;
          }
          var t = db.transaction(store, modo), res = fn(t.objectStore(store));
          t.oncomplete = function () { ok(res()); };
          t.onerror = t.onabort = function () { mal(t.error || new Error('Error en la base de datos')); };
        });
      });
    }
    var almacenIDB = {
      escanear: function (base, store, pista, filtro) {
        var lista = [];
        return conStore(base, store, 'readonly', function (os) {
          if (!os) return function () { return []; };
          var cur;
          try { cur = pista && pista.indice && os.indexNames.contains(pista.indice) ? os.index(pista.indice).openCursor(global.IDBKeyRange.only(pista.valor)) : os.openCursor(); }
          catch (e) { cur = os.openCursor(); }
          cur.onsuccess = function () {
            var c = cur.result;
            if (!c) return;
            if (filtro(c.primaryKey, c.value)) lista.push({ clave: c.primaryKey, datos: c.value });
            c.continue();
          };
          return function () { return lista; };
        });
      },
      claves: function (base, store) {
        return conStore(base, store, 'readonly', function (os) { if (!os) return function () { return []; }; var q = os.getAllKeys(); return function () { return q.result; }; });
      },
      leer: function (base, store, clave) {
        return conStore(base, store, 'readonly', function (os) { if (!os) return function () { return undefined; }; var q = os.get(clave); return function () { return q.result; }; });
      },
      escribir: function (base, store, clave, datos) {
        var m = metaDe(base, store);
        return conStore(base, store, 'readwrite', function (os) {
          var rq = m.kp && m.auto ? os.add(datos) : (m.kp ? os.put(datos) : os.put(datos, clave));
          return function () { return rq.result; };
        });
      },
      borrar: function (base, store, clave) {
        return conStore(base, store, 'readwrite', function (os) { os.delete(clave); return function () { return undefined; }; });
      }
    };
    Archivo._almacen = almacenIDB;

    function hojas() { return Archivo._hojas || null; }

    /* ---- descarga ---- */
    function descargarBlob(blob, nombre) {
      var a = doc.createElement('a'), u = URL.createObjectURL(blob);
      a.href = u; a.download = nombre; a.style.display = 'none';
      doc.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    }

    /* ---- copia legible para la computadora ---- */
    async function bytesDe(blob) { return blob instanceof Uint8Array ? blob : leerBytes(blob); }
    async function extraDe(ruta, blob) {
      var b = await bytesDe(blob);
      return { ruta: ruta, datos: b, crc: vl().crc32(b), tam: b.length, fecha: Date.now() };
    }
    async function entradasLegibles(pn, regs, avisos) {
      var V, out = [];
      try { V = vl(); } catch (e) { avisos.push('Sin copia legible: falta validacion.js'); return out; }
      var lista = regs.filter(function (r) { return r.store === 'archivos'; }).map(function (r) { return r.datos; }).filter(function (d) { return d && d.blob; });
      for (var i = 0; i < lista.length; i++) {
        if (lista[i].crc == null || lista[i].tam == null) { var b = await leerBytes(lista[i].blob); lista[i] = Object.assign({}, lista[i], { crc: V.crc32(b), tam: b.length }); }
      }
      var est = regs.filter(function (r) { return r.store === 'estado'; })[0];
      var raiz = V.limpiarNombre(est && est.datos && est.datos.raiz) || V.raizPorDefecto(pn);
      var extras = [];
      try {
        if (global.SetUp && global.SetUp.xlsxPara) { var su = await global.SetUp.xlsxPara(pn); if (su && su.blob) extras.push(await extraDe(V.rutaSetUp(raiz, su.nombre), su.blob)); }
      } catch (e) { avisos.push('Sin Excel de Set-Up en la copia legible'); }
      try {
        if (global.Roadmap && global.Roadmap.archivosPara) { var rms = await global.Roadmap.archivosPara(pn); for (var q = 0; q < rms.length; q++) extras.push(await extraDe(raiz + '/ROAD MAP/' + V.limpiarNombre(rms[q].nombre), rms[q].blob)); }
      } catch (e) { avisos.push('Sin Road map en la copia legible'); }
      try {
        if (global.Protocolo && global.Protocolo.archivosPara) { var ps = await global.Protocolo.archivosPara(pn); for (var w = 0; w < ps.length; w++) extras.push(await extraDe(raiz + '/Protocolos/' + V.limpiarNombre(ps[w].nombre), ps[w].blob)); }
      } catch (e) { avisos.push('Sin PDF de protocolo en la copia legible'); }
      return V.entradasDe(raiz, lista, extras);
    }

    /* ---- archivar ---- */
    Archivo.archivar = async function (pn, op) {
      op = op || {};
      var prog = typeof op.alProgreso === 'function' ? op.alProgreso : function () { };
      pn = String(pn == null ? '' : pn).trim();
      if (!pn) throw new Error('Falta el número de parte');
      if (!global.indexedDB) throw new Error('Este navegador no guarda datos locales');
      prog('Reuniendo los datos…', 0);
      var alm = almacenIDB, regs = await recolectar(alm, pn, hojas());
      if (!regs.length) { toast('No hay datos guardados de ' + pn); return { ok: false, motivo: 'vacio' }; }
      var emp = await empaquetar(regs, function (t, f) { prog(t, 0.4 * f); });
      var ahora = new Date(), man = armarManifiesto(pn, emp.registros, ahora.getTime()), enc = new TextEncoder();
      var avisos = [], entradas = [], V = vl();
      var mb = enc.encode(JSON.stringify(man));
      entradas.push({ ruta: RUTA_MANIFIESTO, datos: mb, crc: V.crc32(mb), tam: mb.length, fecha: ahora.getTime() });
      emp.blobs.forEach(function (info, sha) { entradas.push({ ruta: PREF_BLOBS + sha, datos: info.datos, crc: info.crc, tam: info.tam, fecha: ahora.getTime() }); });
      var lm = enc.encode(leame(pn, fechaTxt(ahora)));
      entradas.push({ ruta: 'LEAME.txt', datos: lm, crc: V.crc32(lm), tam: lm.length, fecha: ahora.getTime() });
      if (!op.sinCopiaLegible) {
        prog('Armando la copia para la computadora…', 0.5);
        (await entradasLegibles(pn, regs, avisos)).forEach(function (e) { entradas.push(e); });
      }
      prog('Armando el archivo…', 0.8);
      var blob = new Blob(V.armarZip(entradas), { type: 'application/zip' });
      // comprobar que el ZIP recién armado se puede leer de vuelta antes de ofrecerlo (y mucho antes de borrar nada)
      var chequeo = await abrirLibro(fuenteDeBlob(blob), null);
      if (chequeo.manifiesto.registros.length !== man.registros.length) throw new Error('El archivo armado no coincide con lo guardado');
      var nombre = nombreZip(pn, ahora);
      descargarBlob(blob, nombre);
      prog('Listo', 1);
      var res = { ok: true, nombre: nombre, tamano: blob.size, registros: regs.length, borrado: false, avisos: avisos };
      if (op.borrar) {
        var si = await preguntar('¿Ya guardó el archivo? Se borrará el libro ' + pn + ' de la app y de la nube');
        if (si) {
          if (global) global.__ldpPermitirBorrados = Date.now() + 15 * 60000;   // que la sincronización mande estos borrados aunque sean muchos
          await borrarRegistros(alm, regs, pn, hojas());
          res.borrado = true;
          avisarDatos(Object.keys(regs.reduce(function (m, r) { m[r.base] = 1; return m; }, {})));
          toast('Libro ' + pn + ' archivado y borrado de la app');
        } else toast('Archivo descargado. No se borró nada de la app');
      } else toast('Archivo ' + nombre + ' descargado');
      return res;
    };

    /* ---- cargar ---- */
    Archivo.cargar = async function (file, op) {
      op = op || {};
      var prog = typeof op.alProgreso === 'function' ? op.alProgreso : function () { };
      if (!file) throw new Error('Falta el archivo');
      if (!global.indexedDB) throw new Error('Este navegador no guarda datos locales');
      prog('Revisando el archivo…', 0);
      var libro = await abrirLibro(fuenteDe(file), inflarNavegador), man = libro.manifiesto, pn = man.pn, alm = almacenIDB;
      var existentes = await recolectar(alm, pn, hojas());
      if (existentes.length) {
        var si = await preguntar('Ya hay datos de ' + pn + '. ¿Reemplazar con el archivo?');
        if (!si) return { ok: false, cancelado: true };
        // antes de borrar lo actual, comprobar que todas las piezas del archivo se leen bien
        var shas = Object.keys(shasDe(man.registros));
        for (var i = 0; i < shas.length; i++) { await libro.leerBlob(shas[i]); prog('Comprobando el archivo…', 0.3 * (i + 1) / shas.length); }
        await borrarRegistros(alm, existentes, pn, hojas());
      }
      var r = await restaurar(alm, man, libro.leerBlob, hojas(), function (t, f) { prog(t, 0.3 + 0.7 * f); });
      avisarDatos(r.bases);
      toast('Libro ' + pn + ' cargado');
      return { ok: true, pn: pn, registros: r.escritos, bases: r.bases, reemplazo: existentes.length > 0 };
    };
    // abre el selector de archivos y carga el ZIP elegido (para el botón «Cargar libro archivado»)
    Archivo.elegirYCargar = function (op) {
      return new Promise(function (ok, mal) {
        var inp = doc.createElement('input'); inp.type = 'file'; inp.accept = '.zip,application/zip'; inp.style.display = 'none';
        inp.addEventListener('change', function () {
          var f = inp.files && inp.files[0]; inp.remove();
          if (!f) { ok({ ok: false, cancelado: true }); return; }
          Archivo.cargar(f, op).then(ok, function (e) { toast('No se pudo cargar: ' + (e && e.message || e), 6000); mal(e); });
        });
        doc.body.appendChild(inp); inp.click();
      });
    };

    Archivo.tamanoDe = async function (pn) {
      pn = String(pn == null ? '' : pn).trim();
      if (!pn || !global.indexedDB) return 0;
      var regs = await recolectar(almacenIDB, pn, hojas());
      var t = 0; regs.forEach(function (r) { t += medir(r.datos); });
      return t;
    };
    Archivo.init = function (a) { app = a || null; };
  })();
  else {
    Archivo.init = function () { };
    Archivo.tamanoDe = function () { return Promise.resolve(0); };
  }

  if (global) global.Archivo = Archivo;
  if (typeof module !== 'undefined' && module.exports) module.exports = { logica: Logica };
})(typeof window !== 'undefined' ? window : null);
