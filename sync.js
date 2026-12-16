// Sincronización entre aparatos (tablet y computadora) con el servidor `libros-sync` (Cloudflare Workers + D1).
// JS puro, sin dependencias. Exporta window.Sync (y module.exports en Node: .logica y .crearMotor, que se prueban en sync.test.js).
// Contrato del servidor: servidor/ (rutas `<db>/<store>/<clave>`, datos = JSON del registro con cada Blob reemplazado por {"$blob": sha256, tipo, tam}).
// No se sincroniza: la llave de Gemini, localStorage, `ajustes` (permiso de carpeta y borradores), `huellas`, `plantilla`.
(function (global) {
  'use strict';

  var URL_SERVIDOR = 'https://libros-sync.immd-academy.workers.dev';
  var K_LLAVE = 'ldp.sync.llave', K_URL = 'ldp.sync.url', K_APARATO = 'ldp.sync.aparato';
  var UMBRAL_DATA = 2000;                 // un texto «data:…;base64,…» más largo que esto se manda como archivo aparte
  var MAX_BLOB = 24 * 1024 * 1024;        // el servidor acepta hasta 25 MB por archivo
  var LOTE_N = 50, LOTE_BYTES = 3 * 1024 * 1024;

  /* =================== Lógica pura (se prueba en Node) =================== */
  var Logica = (function () {
    var G = typeof globalThis !== 'undefined' ? globalThis : {};

    function ruta(db, store, clave) { return db + '/' + store + '/' + encodeURIComponent(String(clave)); }
    function partesRuta(r) {
      var i = r.indexOf('/'), j = i < 0 ? -1 : r.indexOf('/', i + 1);
      if (i < 0 || j < 0) return null;
      var c = r.slice(j + 1);
      try { c = decodeURIComponent(c); } catch (e) { /* queda como viene */ }
      return { db: r.slice(0, i), store: r.slice(i + 1, j), clave: c, id: r.slice(0, j) };
    }

    function esBlob(v) { return typeof Blob !== 'undefined' && v instanceof Blob; }
    function esDataUrl(s) { return typeof s === 'string' && s.length > UMBRAL_DATA && s.charCodeAt(0) === 100 && /^data:[^,]*;base64,/.test(s.slice(0, 300)); }

    function bytesAB64(u8) {
      var s = '', n = 0x8000;
      for (var i = 0; i < u8.length; i += n) s += String.fromCharCode.apply(null, u8.subarray(i, i + n));
      return btoa(s);
    }
    function b64ABytes(b) {
      var s = atob(b), u = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      return u;
    }
    function partesDataUrl(s) { var i = s.indexOf(','); return { tipo: s.slice(5, i).replace(/;base64$/, ''), b64: s.slice(i + 1) }; }

    async function sha256Hex(datos) {
      var u8;
      if (typeof datos === 'string') u8 = new TextEncoder().encode(datos);
      else if (esBlob(datos)) u8 = new Uint8Array(await datos.arrayBuffer());
      else u8 = datos;
      var subtle = G.crypto && G.crypto.subtle;
      if (!subtle) throw new Error('Este navegador no permite sincronizar (falta la función de seguridad)');
      var h = new Uint8Array(await subtle.digest('SHA-256', u8)), s = '';
      for (var i = 0; i < h.length; i++) s += (h[i] < 16 ? '0' : '') + h[i].toString(16);
      return s;
    }
    function uuid() {
      if (G.crypto && G.crypto.randomUUID) return G.crypto.randomUUID();
      var b = new Uint8Array(16); G.crypto.getRandomValues(b);
      var h = Array.prototype.map.call(b, function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('');
      return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    }

    // JSON con las claves en orden: la firma no depende del orden en que se guardaron
    function canonico(v) {
      if (v === null) return 'null';
      var t = typeof v;
      if (t === 'string' || t === 'boolean') return JSON.stringify(v);
      if (t === 'number') return isFinite(v) ? String(v) : 'null';
      if (t !== 'object') return undefined;
      if (Array.isArray(v)) return '[' + v.map(function (x) { var s = canonico(x); return s === undefined ? 'null' : s; }).join(',') + ']';
      var ks = Object.keys(v).sort(), out = [];
      ks.forEach(function (k) { var s = canonico(v[k]); if (s !== undefined) out.push(JSON.stringify(k) + ':' + s); });
      return '{' + out.join(',') + '}';
    }
    function firmaDe(datos) { return sha256Hex(canonico(datos)); }

    // Reemplaza cada Blob/File (y cada «data:» largo) por {$blob, tipo, tam}. ctx = { ruta, cacheSha:Map, retener:boolean }
    // → { datos, blobs: Map sha → Blob (o null si es un «data:» que no se retuvo) }
    async function extraer(valor, ctx) {
      var blobs = new Map(), cache = ctx.cacheSha || new Map();
      async function rec(x, camino) {
        if (typeof x === 'string') {
          if (!esDataUrl(x)) return x;
          var k = (ctx.ruta || '') + '|' + camino + '|' + x.length + '|' + x.slice(0, 40) + '|' + x.slice(-40);
          var pd = partesDataUrl(x), sha = cache.get(k), bytes = null;
          if (!sha) { bytes = b64ABytes(pd.b64); sha = await sha256Hex(bytes); cache.set(k, sha + ':' + bytes.length); sha = sha + ':' + bytes.length; }
          var dos = sha.split(':'), shaH = dos[0], tam = Number(dos[1]);
          if (tam > MAX_BLOB) { var e = new Error('Un archivo es demasiado grande para sincronizar'); e.grande = true; throw e; }
          if (ctx.retener) { if (!bytes) bytes = b64ABytes(pd.b64); blobs.set(shaH, new Blob([bytes], { type: pd.tipo })); }
          else if (!blobs.has(shaH)) blobs.set(shaH, null);
          return { $blob: shaH, tipo: pd.tipo, tam: tam, url: 1 };
        }
        if (x === null || typeof x !== 'object') return x;
        if (esBlob(x)) {
          if (x.size > MAX_BLOB) { var e2 = new Error('Un archivo es demasiado grande para sincronizar'); e2.grande = true; throw e2; }
          var kb = (ctx.ruta || '') + '|' + camino + '|' + x.size + '|' + x.type + '|' + (x.name || '') + '|' + (x.lastModified || '');
          var sh = cache.get(kb);
          if (!sh) { sh = await sha256Hex(x); cache.set(kb, sh); }
          blobs.set(sh, x);
          var d = { $blob: sh, tipo: x.type || '', tam: x.size };
          if (typeof x.name === 'string' && x.name) d.nombre = x.name;
          return d;
        }
        if (x instanceof Date) return { $fecha: x.getTime() };
        if (Array.isArray(x)) { var a = []; for (var i = 0; i < x.length; i++) a.push(await rec(x[i], camino + '.' + i)); return a; }
        var o = {}, ks = Object.keys(x);
        for (var j = 0; j < ks.length; j++) o[ks[j]] = await rec(x[ks[j]], camino + '.' + ks[j]);
        return o;
      }
      if (cache.size > 20000) cache.clear();
      var datos = await rec(valor, '');
      return { datos: datos, blobs: blobs };
    }

    // lista de {$blob, tipo, tam…} dentro de unos datos
    function recolectar(datos, out) {
      out = out || [];
      if (datos === null || typeof datos !== 'object') return out;
      if (Array.isArray(datos)) { datos.forEach(function (x) { recolectar(x, out); }); return out; }
      if (typeof datos.$blob === 'string') { out.push(datos); return out; }
      Object.keys(datos).forEach(function (k) { recolectar(datos[k], out); });
      return out;
    }

    // al revés de extraer: obtener(desc) devuelve el Blob de cada descriptor
    async function reponer(datos, obtener) {
      async function rec(x) {
        if (x === null || typeof x !== 'object') return x;
        if (Array.isArray(x)) { var a = []; for (var i = 0; i < x.length; i++) a.push(await rec(x[i])); return a; }
        if (typeof x.$blob === 'string') {
          var b = await obtener(x);
          if (x.url) return 'data:' + x.tipo + ';base64,' + bytesAB64(new Uint8Array(await b.arrayBuffer()));
          if (x.nombre && typeof File !== 'undefined') return new File([b], x.nombre, { type: x.tipo || '' });
          return b;
        }
        if (typeof x.$fecha === 'number' && Object.keys(x).length === 1) return new Date(x.$fecha);
        var o = {}, ks = Object.keys(x);
        for (var j = 0; j < ks.length; j++) o[ks[j]] = await rec(x[ks[j]]);
        return o;
      }
      return rec(datos);
    }

    // rutas del manifiesto (vivas) que ya no existen en el aparato, dentro de los almacenes que se leyeron bien
    function planBorrados(manifiesto, rutasLocales, prefijos) {
      var out = [];
      Object.keys(manifiesto).forEach(function (r) {
        var m = manifiesto[r];
        if (!m || m.borrado || rutasLocales.has(r)) return;
        for (var i = 0; i < prefijos.length; i++) if (r.indexOf(prefijos[i]) === 0) { out.push(r); return; }
      });
      return out;
    }
    // protección: si de golpe «desaparecen» muchos, algo raro pasó (cambió el modo de guardado, se limpiaron datos…): no se mandan
    function demasiadosBorrados(nBorrar, nVivos) { return nBorrar > 20 && nBorrar > nVivos * 0.5; }
    function contarVivos(manifiesto, prefijos) {
      var n = 0;
      Object.keys(manifiesto).forEach(function (r) {
        var m = manifiesto[r]; if (!m || m.borrado) return;
        for (var i = 0; i < prefijos.length; i++) if (r.indexOf(prefijos[i]) === 0) { n++; return; }
      });
      return n;
    }

    // lotes de cambios para /cambios (por cantidad y por tamaño del JSON)
    function lotes(cambios) {
      var out = [], act = [], bytes = 0;
      cambios.forEach(function (c) {
        var t = JSON.stringify(c).length;
        if (act.length && (act.length >= LOTE_N || bytes + t > LOTE_BYTES)) { out.push(act); act = []; bytes = 0; }
        act.push(c); bytes += t;
      });
      if (act.length) out.push(act);
      return out;
    }

    // uid ↔ id local de las tablas con número automático
    function mapaUid(registros) {
      var porUid = new Map(), porId = new Map();
      (registros || []).forEach(function (r) { if (r && r.uid && r.id != null) { porUid.set(r.uid, r.id); porId.set(String(r.id), r.uid); } });
      return { porUid: porUid, porId: porId };
    }
    // claves de «lecturas» de Pantallas: «pn|item|<id de la foto>» ↔ «pn|item|<uid>»
    function claveASync(clave, porId) {
      var i = String(clave).lastIndexOf('|'); if (i < 0) return null;
      var uid = porId.get(String(clave).slice(i + 1));
      return uid ? clave.slice(0, i + 1) + uid : null;
    }
    function claveALocal(clave, porUid) {
      var i = String(clave).lastIndexOf('|'); if (i < 0) return null;
      var id = porUid.get(String(clave).slice(i + 1));
      return id != null ? clave.slice(0, i + 1) + id : null;
    }
    // lo que depende de otra tabla (lecturas → fotos) se aplica al final
    function prioridad(r) { return /^ldp-pantallas\/lecturas\//.test(r) ? 1 : 0; }
    function ordenar(cambios) {
      return cambios.map(function (c, i) { return { c: c, i: i }; })
        .sort(function (a, b) { return (prioridad(a.c.ruta) - prioridad(b.c.ruta)) || (a.i - b.i); })
        .map(function (x) { return x.c; });
    }
    function extraerLlave(texto) {
      var t = String(texto || '').trim(), i = t.indexOf('sync=');
      if (i >= 0) t = t.slice(i + 5);
      var f = t.search(/[&\s#]/); if (f >= 0) t = t.slice(0, f);
      try { t = decodeURIComponent(t); } catch (e) { /* tal cual */ }
      return t;
    }

    return {
      ruta: ruta, partesRuta: partesRuta, esBlob: esBlob, esDataUrl: esDataUrl, canonico: canonico, firmaDe: firmaDe, sha256Hex: sha256Hex, uuid: uuid,
      extraer: extraer, recolectar: recolectar, reponer: reponer, planBorrados: planBorrados, demasiadosBorrados: demasiadosBorrados,
      contarVivos: contarVivos, lotes: lotes, mapaUid: mapaUid, claveASync: claveASync, claveALocal: claveALocal, prioridad: prioridad,
      ordenar: ordenar, extraerLlave: extraerLlave, bytesAB64: bytesAB64, b64ABytes: b64ABytes
    };
  })();

  /* =================== Motor (no toca el navegador: se prueba en Node con almacenes y servidor falsos) =================== */
  // deps = { almacenes, manifiesto:{todo(), guardar(obj ruta→entrada|null)}, meta:{leer(), guardar(obj)}, http, aparato, ahora(),
  //          progreso(texto), notificar({bases, rutas}), cacheSha }
  // almacén = { id:'db/store', base, claves(), leer(clave), escribir(clave, valor), borrar(clave), modo?(), reiniciar?() }
  // http = { faltan(shas), subirBlob(sha, blob), cambios(lote), bajar(desde), bajarBlob(sha) }
  function crearMotor(deps) {
    var almacenes = deps.almacenes, http = deps.http, porId = {};
    almacenes.forEach(function (a) { porId[a.id] = a; });

    function ErrHuerfano(m) { var e = new Error(m || 'falta la foto de esta lectura'); e.huerfano = true; return e; }

    async function ciclo(opc) {
      opc = opc || {};
      var meta = (await deps.meta.leer()) || {};
      var man = await deps.manifiesto.todo();
      var sucias = {};
      var ctx = { meta: meta, man: man, sucias: sucias, forzar: new Set(), primera: meta.desde == null, tocadas: new Set(), rutas: [],
        avisos: [], enviados: 0, borrados: 0, aplicados: 0 };
      almacenes.forEach(function (a) { if (a.reiniciar) a.reiniciar(); });

      async function persistir() {
        var k = Object.keys(sucias);
        if (k.length) { var cp = {}; k.forEach(function (r) { cp[r] = sucias[r]; delete sucias[r]; }); await deps.manifiesto.guardar(cp); }
        await deps.meta.guardar(meta);
      }
      function poner(ruta, entrada) { man[ruta] = entrada; sucias[ruta] = entrada; }

      /* ---------- empujar ---------- */
      async function empujar() {
        var ahora = deps.ahora(), pend = [], seguros = [], locales = new Set(), borrar = [];
        meta.modos = meta.modos || {};
        var saltarBorrado = {};
        for (var ai = 0; ai < almacenes.length; ai++) {
          var alm = almacenes[ai], claves;
          deps.progreso('Revisando ' + alm.id + '…');
          try { claves = await alm.claves(); } catch (e) { ctx.avisos.push('No se pudo leer ' + alm.id); continue; }
          var modo = alm.modo ? alm.modo() : '';
          if (alm.modo) { if (meta.modos[alm.id] != null && meta.modos[alm.id] !== modo) saltarBorrado[alm.id] = true; meta.modos[alm.id] = modo; }
          for (var ci = 0; ci < claves.length; ci++) {
            var clave = claves[ci], r = alm.id + '/' + encodeURIComponent(String(clave));
            locales.add(r);
            var valor;
            try { valor = await alm.leer(clave); } catch (e2) { ctx.avisos.push('No se pudo leer ' + r); continue; }
            if (valor === undefined) { locales.delete(r); continue; }
            var ex;
            try { ex = await Logica.extraer(valor, { ruta: r, cacheSha: deps.cacheSha, retener: false }); }
            catch (e3) { if (e3.grande) { ctx.avisos.push('Un archivo de ' + r + ' es demasiado grande y no se sincroniza'); continue; } throw e3; }
            var firma = await Logica.firmaDe(ex.datos), m = man[r];
            if (m && !m.borrado && m.firma === firma) continue;
            pend.push({ ruta: r, alm: alm, clave: clave, firma: firma, datos: ex.datos, blobs: ex.blobs });
          }
          if (!saltarBorrado[alm.id]) seguros.push(alm.id + '/');
        }
        var rb = Logica.planBorrados(man, locales, seguros);
        var permitido = !!(global && global.__ldpPermitirBorrados > Date.now());   // archivar un libro borra muchos a propósito
        if (!permitido && Logica.demasiadosBorrados(rb.length, Logica.contarVivos(man, seguros))) {
          ctx.avisos.push('Se omitieron ' + rb.length + ' borrados porque son demasiados de golpe; revise y vuelva a sincronizar');
          rb = [];
        }
        borrar = rb;
        ctx.pendientes = pend.length + borrar.length;

        // 1) subir los archivos que el servidor no tiene
        var todas = new Set(); pend.forEach(function (p) { p.blobs.forEach(function (_, sha) { todas.add(sha); }); });
        var faltan = new Set(), lista = Array.from(todas);
        for (var i = 0; i < lista.length; i += 500) {
          var rf = await http.faltan(lista.slice(i, i + 500));
          ((rf && rf.faltan) || []).forEach(function (s) { faltan.add(s); });
        }
        var total = faltan.size, hechos = 0, subidos = new Set(), fuera = new Set();
        for (var pi = 0; pi < pend.length; pi++) {
          var p = pend[pi], mios = [];
          p.blobs.forEach(function (b, sha) { if (faltan.has(sha) && !subidos.has(sha)) mios.push(sha); });
          if (!mios.length) continue;
          var disponibles = p.blobs;
          if (mios.some(function (s) { return !p.blobs.get(s); })) {      // «data:» sin retener: se vuelve a leer la hoja
            try {
              var v2 = await p.alm.leer(p.clave);
              var ex2 = await Logica.extraer(v2, { ruta: p.ruta, cacheSha: deps.cacheSha, retener: true });
              disponibles = ex2.blobs;
            } catch (e4) { fuera.add(p.ruta); continue; }
          }
          for (var mi = 0; mi < mios.length; mi++) {
            var sha = mios[mi], blob = disponibles.get(sha);
            if (!blob) { fuera.add(p.ruta); break; }
            hechos++;
            deps.progreso('Sincronizando: subiendo fotos y archivos ' + hechos + ' de ' + total + '…');
            await http.subirBlob(sha, blob);
            subidos.add(sha);
          }
        }
        // 2) los registros
        var cambios = [];
        pend.forEach(function (p) {
          if (fuera.has(p.ruta)) return;
          cambios.push({ ruta: p.ruta, firma: p.firma, ts: ahora, borrado: false, datos: p.datos });
        });
        borrar.forEach(function (r) { cambios.push({ ruta: r, firma: '', ts: ahora, borrado: true, datos: null }); });
        var ls = Logica.lotes(cambios), enviados = 0;
        for (var li = 0; li < ls.length; li++) {
          deps.progreso('Sincronizando: enviando cambios ' + Math.min(enviados + ls[li].length, cambios.length) + ' de ' + cambios.length + '…');
          var resp = await http.cambios(ls[li]);
          var rech = {}; ((resp && resp.rechazados) || []).forEach(function (x) { rech[x.ruta] = true; ctx.forzar.add(x.ruta); });
          ls[li].forEach(function (c) {
            if (rech[c.ruta]) return;
            poner(c.ruta, { firma: c.firma, ts: c.ts, borrado: !!c.borrado });
            if (c.borrado) ctx.borrados++; else ctx.enviados++;
          });
          enviados += ls[li].length;
          await persistir();
        }
        ctx.pendientes = fuera.size;
      }

      /* ---------- bajar ---------- */
      async function aplicar(c) {
        var p = Logica.partesRuta(c.ruta); if (!p) return;
        if (typeof c.datos === 'string' && c.datos) { try { c.datos = JSON.parse(c.datos); } catch (e) { return; } }   // el servidor guarda datos como texto JSON
        var alm = porId[p.id]; if (!alm) return;                       // rutas que esta app no conoce: se ignoran
        var m = man[c.ruta];
        if (m && m.firma === c.firma && !!m.borrado === !!c.borrado) return;
        if (c.aparato === deps.aparato && !ctx.forzar.has(c.ruta) && !(ctx.huerfanos && ctx.huerfanos[c.ruta])) return;
        var libre = ctx.primera || ctx.forzar.has(c.ruta);
        var local;
        try { local = await alm.leer(p.clave); } catch (e) { local = undefined; }
        var exLocal = null;
        if (local !== undefined) {
          exLocal = await Logica.extraer(local, { ruta: c.ruta, cacheSha: deps.cacheSha, retener: true });
          if (!libre) {
            var fl = await Logica.firmaDe(exLocal.datos);
            if (fl !== (m ? m.firma : null)) return;   // cambió acá mientras tanto: gana lo local y se manda en la próxima
          }
        }
        if (c.borrado) {
          if (local !== undefined) await alm.borrar(p.clave);
          poner(c.ruta, { firma: '', ts: c.ts, borrado: true });
          if (local !== undefined) { ctx.tocadas.add(alm.base); ctx.rutas.push(c.ruta); ctx.aplicados++; }
          return;
        }
        var descs = Logica.recolectar(c.datos), propios = exLocal ? exLocal.blobs : new Map(), bajados = new Map();
        for (var i = 0; i < descs.length; i++) {
          var sha = descs[i].$blob;
          if (propios.get(sha) || bajados.has(sha)) continue;
          deps.progreso('Sincronizando: bajando archivo ' + (i + 1) + ' de ' + descs.length + '…');
          bajados.set(sha, await http.bajarBlob(sha, descs[i].tipo));
        }
        var valor = await Logica.reponer(c.datos, async function (d) { return propios.get(d.$blob) || bajados.get(d.$blob); });
        try { await alm.escribir(p.clave, valor); }
        catch (e5) {
          if (e5 && e5.huerfano) { meta.huerfanos = meta.huerfanos || {}; meta.huerfanos[c.ruta] = c; return; }
          throw e5;
        }
        if (meta.huerfanos) delete meta.huerfanos[c.ruta];
        poner(c.ruta, { firma: c.firma, ts: c.ts, borrado: false });
        ctx.tocadas.add(alm.base); ctx.rutas.push(c.ruta); ctx.aplicados++;
      }
      async function bajar() {
        // lo que quedó esperando (lecturas sin su foto) se intenta de nuevo
        var hs = meta.huerfanos ? Object.keys(meta.huerfanos).map(function (r) { return meta.huerfanos[r]; }) : [];
        ctx.huerfanos = meta.huerfanos || {};
        if (hs.length) { for (var h = 0; h < Logica.ordenar(hs).length; h++) await aplicar(Logica.ordenar(hs)[h]); }
        var desde = meta.desde || 0;
        for (;;) {
          deps.progreso('Sincronizando: buscando cambios…');
          var r = await http.bajar(desde);
          var cs = Logica.ordenar((r && r.cambios) || []);
          for (var i = 0; i < cs.length; i++) await aplicar(cs[i]);
          if (r && r.ultimo != null) desde = r.ultimo;
          meta.desde = desde;
          await persistir();
          if (!r || !r.mas) break;
        }
      }

      if (ctx.primera) { await bajar(); if (opc.empujar !== false) await empujar(); }
      else { if (opc.empujar !== false) await empujar(); await bajar(); }
      meta.ultimoOk = deps.ahora();
      await persistir();
      if (ctx.tocadas.size) deps.notificar({ bases: Array.from(ctx.tocadas), rutas: ctx.rutas.slice(0, 500) });
      return { enviados: ctx.enviados, borrados: ctx.borrados, aplicados: ctx.aplicados, pendientes: ctx.pendientes || 0, avisos: ctx.avisos, primera: ctx.primera };
    }

    return { ciclo: ciclo, ErrHuerfano: ErrHuerfano };
  }

  /* =================== Navegador: bases, servidor, pantalla =================== */
  var Sync = { logica: Logica };

  // el cuerpo de arriba se carga también en Node (para las pruebas): lo del navegador solo si hay window
  if (global && global.indexedDB && global.document) (function () {
    var doc = global.document, app = null;

    /* ---- llave y servidor ---- */
    function ls(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
    function lsPut(k, v) { try { global.localStorage.setItem(k, v); } catch (e) { /* nada */ } }
    function lsDel(k) { try { global.localStorage.removeItem(k); } catch (e) { /* nada */ } }
    function llave() { return ls(K_LLAVE) || ''; }
    function urlServidor() { return (ls(K_URL) || URL_SERVIDOR || '').replace(/\/+$/, ''); }
    function aparato() { var a = ls(K_APARATO); if (!a) { a = Logica.uuid().slice(0, 13); lsPut(K_APARATO, a); } return a; }

    // abrir la app con #sync=<llave>: se guarda y se limpia la dirección
    (function leerFragmento() {
      try {
        var h = String(global.location.hash || '');
        if (h.indexOf('sync=') < 0) return;
        var k = Logica.extraerLlave(h);
        if (k) { lsPut(K_LLAVE, k); lsDel('ldp.sync.llaveHash'); }
        global.history.replaceState(null, '', global.location.pathname + global.location.search);
      } catch (e) { /* nada */ }
    })();

    /* ---- IndexedDB ---- */
    var DEFS = {
      'ldp-agenda': [['validaciones', { keyPath: 'id' }]],
      'ldp-setup': [['hojas'], ['plantilla']],
      'ldp-roadmap': [['mapas', { keyPath: 'clave' }]],
      'ldp-validacion': [['archivos', { keyPath: 'id', autoIncrement: true }, [['pn', 'pn']]], ['estado']],
      'ldp-protocolo': [['fichas', { keyPath: 'id', autoIncrement: true }, [['pn', 'pn']]], ['pdfs']],
      'ldp-pantallas': [['lecturas'], ['huellas']],
      'libros-de-partes': [['paginas'], ['ajustes'], ['audios'], ['reuniones'], ['protocolos']],
      'ldp-sync': [['manifiesto'], ['meta']]
    };
    var bases = {};
    function abrir(nombre) {
      if (bases[nombre]) return bases[nombre];
      bases[nombre] = new Promise(function (ok, mal) {
        var q = global.indexedDB.open(nombre);
        q.onupgradeneeded = function () {
          var d = q.result;
          (DEFS[nombre] || []).forEach(function (s) {
            if (d.objectStoreNames.contains(s[0])) return;
            var os = d.createObjectStore(s[0], s[1] || undefined);
            (s[2] || []).forEach(function (ix) { os.createIndex(ix[0], ix[1], { unique: false }); });
          });
        };
        q.onsuccess = function () { var d = q.result; d.onversionchange = function () { d.close(); delete bases[nombre]; }; ok(d); };
        q.onerror = function () { delete bases[nombre]; mal(q.error || new Error('No se pudo abrir la base')); };
      });
      return bases[nombre];
    }
    function tx(base, stores, modo, fn) {
      return abrir(base).then(function (db) {
        return new Promise(function (ok, mal) {
          var t, r;
          try { t = db.transaction(stores, modo); r = fn(t); } catch (e) { mal(e); return; }
          t.oncomplete = function () { ok(r && global.IDBRequest && r instanceof global.IDBRequest ? r.result : r); };
          t.onerror = t.onabort = function () { mal(t.error || new Error('Error en la base')); };
        });
      });
    }

    /* ---- almacenes ---- */
    function almExt(base, store, kp) {      // clave externa (o keyPath si kp)
      return {
        id: base + '/' + store, base: base,
        claves: function () { return tx(base, store, 'readonly', function (t) { return t.objectStore(store).getAllKeys(); }).then(function (k) { return k.map(String); }); },
        leer: function (c) { return tx(base, store, 'readonly', function (t) { return t.objectStore(store).get(c); }); },
        escribir: function (c, v) { return tx(base, store, 'readwrite', function (t) { return kp ? t.objectStore(store).put(v) : t.objectStore(store).put(v, c); }); },
        borrar: function (c) { return tx(base, store, 'readwrite', function (t) { return t.objectStore(store).delete(c); }); }
      };
    }
    // tablas con número automático: cada registro lleva `uid`; la ruta usa el uid
    function almUid(base, store, conPdf) {
      var mapa = null;
      async function cargar() {
        if (mapa) return mapa;
        var regs = await tx(base, store, 'readonly', function (t) { return t.objectStore(store).getAll(); });
        var sin = regs.filter(function (r) { return !r.uid; }).map(function (r) { return r.id; });
        if (sin.length) {
          await tx(base, store, 'readwrite', function (t) {
            var os = t.objectStore(store);
            sin.forEach(function (id) {
              var g = os.get(id);
              g.onsuccess = function () { var r = g.result; if (r && !r.uid) { r.uid = Logica.uuid(); os.put(r); } };
            });
          });
          regs = await tx(base, store, 'readonly', function (t) { return t.objectStore(store).getAll(); });
        }
        mapa = Logica.mapaUid(regs);
        return mapa;
      }
      var a = {
        id: base + '/' + store, base: base,
        mapa: cargar,
        reiniciar: function () { mapa = null; },
        claves: async function () { var m = await cargar(); return Array.from(m.porUid.keys()); },
        leer: async function (uid) {
          var m = await cargar(), id = m.porUid.get(uid); if (id == null) return undefined;
          var stores = conPdf ? [store, 'pdfs'] : store;
          return tx(base, stores, 'readonly', function (t) {
            var out = { v: null }, g = t.objectStore(store).get(id);
            g.onsuccess = function () {
              var r = g.result; if (!r) return;
              var v = Object.assign({}, r); delete v.id; out.v = v;
              if (conPdf) { var gp = t.objectStore('pdfs').get(id); gp.onsuccess = function () { if (gp.result) v.pdf = gp.result; }; }
            };
            return out;
          }).then(function (o) { return o.v || undefined; });
        },
        escribir: async function (uid, valor) {
          var m = await cargar(), id = m.porUid.get(uid), rec = Object.assign({}, valor), pdf = rec.pdf;
          delete rec.pdf; rec.uid = uid;
          if (id != null) rec.id = id; else delete rec.id;
          var nuevoId = id;
          await tx(base, conPdf ? [store, 'pdfs'] : store, 'readwrite', function (t) {
            var rq = t.objectStore(store).put(rec);
            rq.onsuccess = function () {
              nuevoId = rq.result;
              if (conPdf) { if (pdf) t.objectStore('pdfs').put(pdf, nuevoId); else t.objectStore('pdfs').delete(nuevoId); }
            };
            return null;
          });
          m.porUid.set(uid, nuevoId); m.porId.set(String(nuevoId), uid);
        },
        borrar: async function (uid) {
          var m = await cargar(), id = m.porUid.get(uid); if (id == null) return;
          await tx(base, conPdf ? [store, 'pdfs'] : store, 'readwrite', function (t) { t.objectStore(store).delete(id); if (conPdf) t.objectStore('pdfs').delete(id); return null; });
          m.porUid.delete(uid); m.porId.delete(String(id));
        }
      };
      return a;
    }
    // lecturas de Pantallas: su clave lleva el id local de la foto → se cambia por el uid
    function almLecturas(arch) {
      var base = 'ldp-pantallas', store = 'lecturas';
      return {
        id: base + '/' + store, base: base,
        claves: async function () {
          var m = await arch.mapa();
          var ks = await tx(base, store, 'readonly', function (t) { return t.objectStore(store).getAllKeys(); });
          var out = []; ks.forEach(function (k) { var c = Logica.claveASync(String(k), m.porId); if (c) out.push(c); });
          return out;
        },
        leer: async function (c) { var m = await arch.mapa(), lk = Logica.claveALocal(c, m.porUid); if (!lk) return undefined; return tx(base, store, 'readonly', function (t) { return t.objectStore(store).get(lk); }); },
        escribir: async function (c, v) {
          var m = await arch.mapa(), lk = Logica.claveALocal(c, m.porUid);
          if (!lk) { var e = new Error('falta la foto de esta lectura'); e.huerfano = true; throw e; }
          return tx(base, store, 'readwrite', function (t) { return t.objectStore(store).put(v, lk); });
        },
        borrar: async function (c) { var m = await arch.mapa(), lk = Logica.claveALocal(c, m.porUid); if (!lk) return; return tx(base, store, 'readwrite', function (t) { return t.objectStore(store).delete(lk); }); }
      };
    }
    // hojas de notas: en la app (store `paginas`) o en la carpeta real (lo resuelve index.html con app.syncHojas)
    function almHojas() {
      var ext = almExt('libros-de-partes', 'paginas');
      function ad() { return app && app.syncHojas && app.syncHojas.modo() === 'carpeta' ? app.syncHojas : null; }
      return {
        id: 'libros-de-partes/paginas', base: 'libros-de-partes',
        modo: function () { return ad() ? 'carpeta' : 'app'; },
        claves: function () { var a = ad(); return a ? a.claves() : ext.claves(); },
        leer: function (c) { var a = ad(); return a ? a.leer(c) : ext.leer(c); },
        escribir: function (c, v) { var a = ad(); return a ? a.escribir(c, v) : ext.escribir(c, v); },
        borrar: function (c) { var a = ad(); return a ? a.borrar(c) : ext.borrar(c); }
      };
    }
    function crearAlmacenes() {
      var arch = almUid('ldp-validacion', 'archivos', false);
      return [
        almExt('ldp-agenda', 'validaciones', true),
        almExt('ldp-setup', 'hojas'),
        almExt('ldp-roadmap', 'mapas', true),
        arch,
        almExt('ldp-validacion', 'estado'),
        almUid('ldp-protocolo', 'fichas', true),
        almLecturas(arch),
        almHojas(),
        almExt('libros-de-partes', 'audios'),
        almExt('libros-de-partes', 'reuniones'),
        almExt('libros-de-partes', 'protocolos')
      ];
    }

    /* ---- manifiesto y meta ---- */
    var manifiesto = {
      todo: function () {
        return tx('ldp-sync', 'manifiesto', 'readonly', function (t) {
          var out = {}, q = t.objectStore('manifiesto').openCursor();
          q.onsuccess = function () { var c = q.result; if (c) { out[c.key] = c.value; c.continue(); } };
          return out;
        });
      },
      guardar: function (cambios) {
        return tx('ldp-sync', 'manifiesto', 'readwrite', function (t) {
          var os = t.objectStore('manifiesto');
          Object.keys(cambios).forEach(function (r) { if (cambios[r] === null) os.delete(r); else os.put(cambios[r], r); });
          return null;
        });
      },
      vaciar: function () { return tx('ldp-sync', 'manifiesto', 'readwrite', function (t) { t.objectStore('manifiesto').clear(); return null; }); }
    };
    var meta = {
      leer: function () { return tx('ldp-sync', 'meta', 'readonly', function (t) { return t.objectStore('meta').get('estado'); }); },
      guardar: function (m) { return tx('ldp-sync', 'meta', 'readwrite', function (t) { t.objectStore('meta').put(m, 'estado'); return null; }); },
      vaciar: function () { return tx('ldp-sync', 'meta', 'readwrite', function (t) { t.objectStore('meta').clear(); return null; }); }
    };

    /* ---- servidor ---- */
    function esperar(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    async function pedir(metodo, ruta, opc) {
      opc = opc || {};
      var ult = null;
      for (var n = 0; n < 4; n++) {
        try {
          var h = { Authorization: 'Bearer ' + llave() };
          if (opc.json !== undefined) h['Content-Type'] = 'application/json';
          if (opc.tipo) h['Content-Type'] = opc.tipo;
          var r = await global.fetch(urlServidor() + ruta, { method: metodo, headers: h, body: opc.json !== undefined ? JSON.stringify(opc.json) : opc.cuerpo });
          if (r.status === 401) { var ea = new Error('La llave no es correcta. Conecte este aparato de nuevo.'); ea.auth = true; throw ea; }
          if (r.status >= 500) { ult = new Error('El servidor tuvo un problema (' + r.status + ')'); await esperar(800 * (n + 1)); continue; }
          if (!r.ok) {
            var msg = 'Error ' + r.status; try { var j = await r.json(); if (j && j.error) msg = j.error; } catch (e0) { /* nada */ }
            var eh = new Error(msg); eh.http = r.status; throw eh;
          }
          return r;
        } catch (e) {
          if (e.auth || e.http) throw e;
          if (e instanceof TypeError) { ult = new Error('Sin conexión con el servidor'); ult.red = true; await esperar(800 * (n + 1)); continue; }
          throw e;
        }
      }
      throw ult || new Error('No se pudo hablar con el servidor');
    }
    var http = {
      faltan: function (shas) { return pedir('POST', '/blobs/faltan', { json: { shas: shas } }).then(function (r) { return r.json(); }); },
      subirBlob: function (sha, blob) { return pedir('PUT', '/blob/' + sha, { cuerpo: blob, tipo: blob.type || 'application/octet-stream' }); },
      cambios: function (lote) { return pedir('POST', '/cambios', { json: { aparato: aparato(), cambios: lote } }).then(function (r) { return r.json(); }); },
      bajar: function (desde) { return pedir('GET', '/cambios?desde=' + desde + '&limite=200').then(function (r) { return r.json(); }); },
      bajarBlob: function (sha, tipo) { return pedir('GET', '/blob/' + sha).then(function (r) { return r.blob().then(function (b) { return (tipo && !b.type) ? new Blob([b], { type: tipo }) : b; }); }); },
      limpiar: function () { return pedir('POST', '/limpiar', { json: {} }).then(function (r) { return r.json(); }); }
    };

    /* ---- estado y pantalla ---- */
    var est = { clave: 'apagado', texto: 'Sin conectar', detalle: '', progreso: '', ultimoOk: 0, pendientes: 0, avisos: [] };
    var oyentes = [];
    function fijar(clave, texto, detalle) {
      est.clave = clave; est.texto = texto; if (detalle !== undefined) est.detalle = detalle;
      pintarNube(); oyentes.forEach(function (f) { try { f(est); } catch (e) { /* nada */ } });
    }
    var TXT = { aldia: 'Al día', sincronizando: 'Sincronizando…', sinconexion: 'Sin conexión', error: 'Error', apagado: 'Sin conectar' };
    var CSS = '' +
      '#nube{cursor:pointer}#nube .sy-ic{font-size:16px;line-height:16px}' +
      '#nube.sy-aldia{background:rgba(31,138,76,.14);color:#17683a}#nube.sy-sincronizando{background:rgba(47,111,237,.14);color:#1e4fb8}' +
      '#nube.sy-sinconexion,#nube.sy-apagado{background:rgba(110,118,130,.16);color:#4b5360}#nube.sy-error{background:rgba(200,50,50,.14);color:#a02424}' +
      '#sy-raiz{position:fixed;inset:0;z-index:130;display:none;flex-direction:column;background:#f4f1ea;color:#1f2430;font:16px system-ui,"Segoe UI",Roboto,sans-serif}' +
      '#sy-raiz *{box-sizing:border-box}.sy-cab{flex:none;display:flex;align-items:center;gap:10px;padding:8px 12px;background:#fff;border-bottom:1px solid rgba(15,23,42,.12);min-height:56px}' +
      '.sy-cab h2{margin:0;font-size:19px;flex:1}' +
      '#sy-raiz button{min-height:44px;min-width:44px;padding:8px 16px;border-radius:10px;border:1px solid rgba(15,23,42,.18);background:#fff;font-size:16px;cursor:pointer;touch-action:manipulation}' +
      '#sy-raiz button.sy-pri{background:#2F6FED;border-color:#2F6FED;color:#fff;font-weight:600}#sy-raiz button.sy-pel{color:#a02424}' +
      '.sy-cuerpo{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px;max-width:640px;width:100%;margin:0 auto}' +
      '.sy-caja{background:#fff;border:1px solid rgba(15,23,42,.1);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}' +
      '.sy-caja h3{margin:0;font-size:17px}.sy-nota{font-size:14px;color:#5f6877}.sy-mal{color:#a02424}' +
      '.sy-caja input{min-height:44px;padding:8px 10px;border-radius:8px;border:1px solid rgba(15,23,42,.25);font-size:16px;width:100%}' +
      '.sy-pie{margin-top:auto;text-align:center;color:#6b7280;font-size:13px;padding:8px}';
    function ponerCss() { if (doc.getElementById('sy-css')) return; var s = doc.createElement('style'); s.id = 'sy-css'; s.textContent = CSS; doc.head.appendChild(s); }
    function pintarNube() {
      var b = doc.getElementById('nube'); if (!b) return;
      b.className = 'pill sy-' + est.clave;
      var ic = est.clave === 'sincronizando' ? '☁⇅' : est.clave === 'aldia' ? '☁✓' : est.clave === 'error' ? '☁!' : '☁';
      b.innerHTML = '<span class="sy-ic">' + ic + '</span><span class="sy-tx">' + (est.clave === 'sincronizando' && est.progreso ? 'Sincronizando…' : TXT[est.clave]) + '</span>';
      b.title = est.progreso && est.clave === 'sincronizando' ? est.progreso : (est.detalle || TXT[est.clave]);
    }
    function hace(ms) {
      if (!ms) return 'todavía no';
      var s = Math.round((Date.now() - ms) / 1000);
      if (s < 60) return 'hace un momento';
      if (s < 3600) return 'hace ' + Math.round(s / 60) + ' min';
      if (s < 86400) return 'hace ' + Math.round(s / 3600) + ' h';
      return 'hace ' + Math.round(s / 86400) + ' días';
    }
    var panel = null;
    function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function btn(txt, cls, f) { var b = el('button', cls || '', txt); b.type = 'button'; b.addEventListener('click', f); return b; }
    function pintarPanel() {
      if (!panel || panel.style.display === 'none') return;
      panel.innerHTML = '';
      var cab = el('div', 'sy-cab'); cab.appendChild(btn('‹ Cerrar', '', function () { panel.style.display = 'none'; })); cab.appendChild(el('h2', '', 'Sincronización'));
      var cu = el('div', 'sy-cuerpo');
      var c1 = el('div', 'sy-caja');
      c1.appendChild(el('h3', '', est.clave === 'sincronizando' ? (est.progreso || 'Sincronizando…') : TXT[est.clave]));
      c1.appendChild(el('div', 'sy-nota', 'Última vez que quedó al día: ' + hace(est.ultimoOk)));
      c1.appendChild(el('div', 'sy-nota', 'Cambios pendientes por enviar: ' + (est.pendientes || 0)));
      if (est.detalle && (est.clave === 'error' || est.clave === 'sinconexion')) c1.appendChild(el('div', 'sy-nota sy-mal', est.detalle));
      est.avisos.forEach(function (a) { c1.appendChild(el('div', 'sy-nota sy-mal', a)); });
      if (llave()) { var bs = btn('Sincronizar ahora', 'sy-pri', function () { Sync.ahora(); }); bs.disabled = est.clave === 'sincronizando'; c1.appendChild(bs); }
      cu.appendChild(c1);
      var c2 = el('div', 'sy-caja');
      c2.appendChild(el('h3', '', llave() ? 'Este aparato está conectado' : 'Conectar este aparato'));
      c2.appendChild(el('div', 'sy-nota', llave() ? 'Para cambiar de llave, péguela aquí.' : 'Pegue la llave o el enlace que recibió y toque «Conectar».'));
      var inp = el('input'); inp.type = 'text'; inp.placeholder = 'Llave o enlace'; inp.autocomplete = 'off'; inp.setAttribute('autocapitalize', 'off'); inp.spellcheck = false;
      c2.appendChild(inp);
      c2.appendChild(btn('Conectar', llave() ? '' : 'sy-pri', function () {
        var k = Logica.extraerLlave(inp.value); if (!k) { aviso('Escriba o pegue la llave'); return; }
        Sync.conectar(k); inp.value = '';
      }));
      cu.appendChild(c2);
      if (llave()) {
        var c3 = el('div', 'sy-caja');
        c3.appendChild(el('h3', '', 'Desconectar este aparato'));
        c3.appendChild(el('div', 'sy-nota', 'Se borra la llave de este aparato. Sus datos se quedan aquí, solo deja de sincronizar.'));
        c3.appendChild(btn('Desconectar', 'sy-pel', function () { if (global.confirm('¿Desconectar este aparato? Sus datos no se borran.')) Sync.desconectar(); }));
        cu.appendChild(c3);
      }
      cu.appendChild(el('div', 'sy-pie', '© IMMD Injection Molding & Medical Devices'));
      panel.appendChild(cab); panel.appendChild(cu);
    }
    function aviso(t, ms) { try { if (app && app.toast) app.toast(t, ms); } catch (e) { /* nada */ } }

    /* ---- ciclo ---- */
    var corriendo = null, rep = false, completo = true, ultCompleto = 0, tPronto = null, tPrimero = 0, pideLimpiar = false;
    var cacheSha = new Map();
    function sincronizar(opc) {
      if (!llave()) { fijar('apagado', TXT.apagado, ''); return Promise.resolve(); }
      if (opc && opc.completo) completo = true;
      if (corriendo) { rep = true; return corriendo; }
      corriendo = (async function () {
        try { do { rep = false; await uno(); } while (rep); }
        finally { corriendo = null; }
      })();
      return corriendo;
    }
    async function uno() {
      if (global.navigator && global.navigator.onLine === false) { fijar('sinconexion', TXT.sinconexion, 'No hay internet. Se reintentará solo.'); return; }
      if (urlServidor().indexOf('PONER') >= 0) { fijar('error', TXT.error, 'Falta la dirección del servidor.'); return; }
      var hacerCompleto = completo || (Date.now() - ultCompleto > 15 * 60 * 1000);
      completo = false;
      est.progreso = 'Sincronizando…'; est.avisos = [];
      fijar('sincronizando', TXT.sincronizando, '');
      try {
        // si cambió la llave, se empieza de cero como aparato nuevo
        var kh = await Logica.sha256Hex(llave()), m0 = (await meta.leer()) || {};
        if (m0.llaveHash && m0.llaveHash !== kh) { await manifiesto.vaciar(); await meta.vaciar(); m0 = {}; }
        if (m0.llaveHash !== kh) { m0.llaveHash = kh; await meta.guardar(m0); }
        var motor = crearMotor({
          almacenes: crearAlmacenes(), manifiesto: manifiesto, meta: meta, http: http, aparato: aparato(), cacheSha: cacheSha,
          ahora: function () { return Date.now(); },
          progreso: function (t) { est.progreso = t; pintarNube(); oyentes.forEach(function (f) { try { f(est); } catch (e) { /* nada */ } }); },
          notificar: function (d) {
            d.origen = 'sync';
            try { global.dispatchEvent(new global.CustomEvent('ldp:datos', { detail: d })); } catch (e) { /* nada */ }
          }
        });
        var r = await motor.ciclo({ empujar: hacerCompleto });
        if (hacerCompleto) ultCompleto = Date.now();
        est.pendientes = r.pendientes; est.avisos = r.avisos; est.ultimoOk = Date.now(); est.progreso = '';
        fijar('aldia', TXT.aldia, '');
        if (r.borrados > 0) pideLimpiar = true;
        limpiarSiToca();
      } catch (e) {
        est.progreso = '';
        if (e && (e.red || (global.navigator && global.navigator.onLine === false))) fijar('sinconexion', TXT.sinconexion, 'No hay conexión con el servidor. Se reintentará solo.');
        else fijar('error', TXT.error, (e && e.message) || 'No se pudo sincronizar');
      }
    }
    // /limpiar: borra en el servidor los archivos que ningún registro usa; una vez al día como máximo y sin esperar
    function limpiarSiToca() {
      if (!pideLimpiar) return;
      var u = Number(ls('ldp.sync.limpieza') || 0);
      if (Date.now() - u < 86400000) return;
      pideLimpiar = false; lsPut('ldp.sync.limpieza', String(Date.now()));
      http.limpiar().catch(function () { /* se intentará otro día */ });
    }

    /* ---- API ---- */
    Sync.init = function (a) {
      app = a || null; ponerCss();
      var b = doc.getElementById('nube');
      if (b) b.addEventListener('click', function () { Sync.abrirPanel(); });
      pintarNube();
      global.addEventListener('online', function () { sincronizar(); });
      doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible') sincronizar(); });
      global.setInterval(function () { if (doc.visibilityState === 'visible') sincronizar(); }, 120000);
      // otros módulos (p. ej. archivo.js) que escriben directo en las bases avisan con este evento: se detecta por firma como todo lo demás
      global.addEventListener('ldp:datos', function (ev) { if (!(ev.detail && ev.detail.origen === 'sync')) Sync.pronto(); });
      meta.leer().then(function (m) { if (m && m.ultimoOk) est.ultimoOk = m.ultimoOk; }).catch(function () { /* nada */ });
      if (llave()) { fijar('sincronizando', TXT.sincronizando, ''); tPrimero = global.setTimeout(function () { sincronizar({ completo: true }); }, 3000); }
      else fijar('apagado', TXT.apagado, '');
    };
    Sync.pronto = function () {
      if (!llave()) return;
      completo = true;
      global.clearTimeout(tPronto);
      tPronto = global.setTimeout(function () { sincronizar(); }, 5000);
    };
    Sync.ahora = function () { return sincronizar({ completo: true }); };
    Sync.conectar = function (texto) {
      var k = Logica.extraerLlave(texto); if (!k) return false;
      lsPut(K_LLAVE, k); aviso('Aparato conectado. Sincronizando…');
      pintarPanel(); sincronizar({ completo: true }); return true;
    };
    Sync.desconectar = function () { lsDel(K_LLAVE); fijar('apagado', TXT.apagado, ''); pintarPanel(); aviso('Aparato desconectado'); };
    Sync.estado = function () { return est; };
    Sync.alCambiar = function (f) { oyentes.push(f); };
    Sync.nuevoUid = Logica.uuid;
    Sync.abrirPanel = function () {
      ponerCss();
      if (!panel) { panel = el('div'); panel.id = 'sy-raiz'; doc.body.appendChild(panel); oyentes.push(function () { pintarPanel(); }); }
      panel.style.display = 'flex'; pintarPanel();
    };
    Sync.conectado = function () { return !!llave(); };
  })();
  else {
    Sync.init = function () {}; Sync.pronto = function () {}; Sync.ahora = function () { return Promise.resolve(); };
    Sync.nuevoUid = Logica.uuid; Sync.alCambiar = function () {}; Sync.abrirPanel = function () {};
  }

  if (global) global.Sync = Sync;
  if (typeof module !== 'undefined' && module.exports) module.exports = { logica: Logica, crearMotor: crearMotor };
})(typeof window !== 'undefined' ? window : null);
