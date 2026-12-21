// Protocolos de validación por número de parte: sube el PDF, lo lee con Gemini y guarda la ficha. Un PN puede tener varios (IQ, OQ, PQ…).
// JS puro, sin dependencias. Exporta window.Protocolo (y module.exports en Node, solo la lógica pura en .logica).
// Datos propios en IndexedDB 'ldp-protocolo': store 'fichas' {id, pn (clave), pnTexto, json, pdfNombre, fecha} y store 'pdfs' (clave = id) con el Blob.
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  function limpiarNombre(pn) {
    var s = String(pn == null ? '' : pn).trim().replace(/[\\\/:*?"<>|]/g, '-').replace(/[\x00-\x1f]/g, '');
    s = s.replace(/[. ]+$/, '');
    return s || 'sin-nombre';
  }
  // igual que clavePN de index.html
  function clavePN(pn) { return limpiarNombre(pn).replace(/\s+/g, ' ').toLowerCase().trim(); }

  function claveFicha(r) { return [clavePN(r.pn), String(r.pdfNombre || '').trim().toLowerCase(), String(r.fecha || '')].join('|'); }

  // De las candidatas deja solo las que no están ya (misma pn + pdfNombre + fecha) y sin repetir entre ellas.
  function deduplicar(existentes, candidatas) {
    var vistas = {}, out = [];
    (existentes || []).forEach(function (r) { vistas[claveFicha(r)] = true; });
    (candidatas || []).forEach(function (r) {
      var k = claveFicha(r);
      if (vistas[k]) return;
      vistas[k] = true; out.push(r);
    });
    return out;
  }

  function tiempo(f) { var t = Date.parse(f || ''); return isNaN(t) ? 0 : t; }
  // más reciente primero (sin fecha al final; empate: id mayor primero)
  function ordenarPorFecha(lista) {
    return (lista || []).slice().sort(function (a, b) { return (tiempo(b.fecha) - tiempo(a.fecha)) || ((b.id || 0) - (a.id || 0)); });
  }
  function masReciente(lista) { var o = ordenarPorFecha(lista); return o.length ? o[0] : null; }

  function vv(c) { if (c == null) return ''; if (typeof c === 'object') return c.v != null ? String(c.v) : (c.valor != null ? String(c.valor) : ''); return String(c); }
  function esFalta(v) { return v == null || /^\s*(no encontrado|no indicado)\.?\s*$/i.test(String(v)) || String(v).trim() === ''; }
  // texto del campo «protocolo» de la ficha ('' si no aparece)
  function numeroProtocolo(json) { var v = vv(json && json.protocolo); return esFalta(v) ? '' : v.trim(); }

  function fechaLarga(iso) {
    var t = Date.parse(iso || '');
    if (isNaN(t)) return '';
    var d = new Date(t), M = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return (d.getDate() < 10 ? '0' : '') + d.getDate() + ' ' + M[d.getMonth()] + ' ' + d.getFullYear();
  }

  // nombres únicos para el ZIP: repite «a.pdf» → «a.pdf», «a (2).pdf»
  function nombresUnicos(nombres) {
    var usados = {};
    return (nombres || []).map(function (n, i) {
      var base = String(n || '').trim() || ('protocolo-' + (i + 1) + '.pdf');
      if (!/\.pdf$/i.test(base)) base += '.pdf';
      var k = base.toLowerCase(), r = base, c = 2;
      while (usados[r.toLowerCase()]) { r = base.replace(/\.pdf$/i, '') + ' (' + c + ').pdf'; c++; }
      usados[r.toLowerCase()] = true;
      return r;
    });
  }

  /* ---- de qué etapa es cada protocolo (IQ, OQ, PQ o varias): lo normal son 2 por número de parte, IQ/OQ (o solo OQ) y PQ ---- */
  var TIPOS = ['IQ/OQ', 'OQ', 'PQ', 'IQ', 'OQ/PQ', 'IQ/OQ/PQ', 'FAI', 'Otro'];
  var ESPACIOS = [{ tipo: 'IQ/OQ', pide: 'OQ', nombre: 'IQ/OQ o solo OQ' }, { tipo: 'PQ', pide: 'PQ', nombre: 'PQ' }];
  // etapas que nombra un texto: «OQ/PQ-CAH-26», «IQOQ», «IOQ», «Performance Qualification» → 'OQ/PQ', 'IQ/OQ', 'PQ'…
  function tipoDeTexto(t) {
    var s = String(t == null ? '' : t).toUpperCase(), h = {};
    s.split(/[^A-ZÁÉÍÓÚÑ]+/).forEach(function (w) {
      if (/^(IQ|OQ|PQ)+$/.test(w)) w.match(/IQ|OQ|PQ/g).forEach(function (x) { h[x] = 1; });
      else if (w === 'IOQ') { h.IQ = 1; h.OQ = 1; } else if (w === 'IOPQ') { h.IQ = 1; h.OQ = 1; h.PQ = 1; }
    });
    if (/INSTALLATION(AL)? QUALIF|CALIFICACI[OÓ]N DE (LA )?INSTALACI/.test(s)) h.IQ = 1;
    if (/OPERATION(AL)? QUALIF|CALIFICACI[OÓ]N DE (LA )?OPERACI|CALIFICACI[OÓ]N OPERACIONAL/.test(s)) h.OQ = 1;
    if (/PERFORMANCE QUALIF|CALIFICACI[OÓ]N DE(L)? (DESEMPE|RENDIMIENTO)/.test(s)) h.PQ = 1;
    var r = ['IQ', 'OQ', 'PQ'].filter(function (x) { return h[x]; }).join('/');
    return r || (/(^|[^A-Z])(FAI|PPAP)([^A-Z]|$)/.test(s) ? 'FAI' : '');
  }
  // lo que escogió el usuario manda; si no, lo que leyó la IA, el número de protocolo, el nombre del PDF y al final las etapas de la ficha
  function tipoDe(r) {
    if (!r) return '';
    if (r.tipo) return r.tipo;
    var j = r.json || {};
    return tipoDeTexto(vv(j.tipo_protocolo)) || tipoDeTexto(numeroProtocolo(j)) || tipoDeTexto(r.pdfNombre) ||
      tipoDeTexto((Array.isArray(j.etapas) ? j.etapas : []).map(function (e) { return e && e.etapa; }).join(' ; '));
  }
  function cubre(tipo, etapa) { return String(tipo || '').split('/').indexOf(etapa) >= 0; }
  // tipo que se guarda al subir desde un espacio: si lo leído ya cubre ese espacio se deja lo leído ('' = automático)
  function tipoAlSubir(leido, pedido) {
    if (!pedido) return '';
    var e = ESPACIOS.filter(function (x) { return x.tipo === pedido; })[0];
    return e && cubre(leido, e.pide) ? '' : pedido;
  }
  /* ---- fichas completas: un PDF que solo trae la hoja de firmas no cuenta como protocolo ---- */
  var GENERALES = ['numero_parte', 'cliente', 'numero_parte_cliente', 'molde', 'numero_molde_cliente', 'descripcion', 'maquina', 'material', 'tipo_material', 'especificacion', 'revision_especificacion', 'plano', 'revision_plano', 'cavitaje'];
  var LISTAS = ['etapas', 'muestreo', 'criterios_estadisticos', 'dimensiones_criticas'];
  function largo(x) { return Array.isArray(x) ? x.length : 0; }
  // sin etapas, muestras, criterios ni dimensiones: es una carátula u hoja de firmas
  function incompleta(j) {
    if (!j || !Array.isArray(j.etapas) || !Array.isArray(j.muestreo)) return false;   // fichas de formato viejo: no se juzgan
    var pq = j.pq || {};
    return !LISTAS.some(function (k) { return largo(j[k]); }) && !largo(pq.por_lote) && esFalta(vv(pq.numero_lotes)) && esFalta(vv(pq.muestras_por_lote));
  }
  // ¿conviene leer otra vez? no trae las tablas o le faltan muchos datos generales
  function pobre(j) { return incompleta(j) || GENERALES.filter(function (k) { return esFalta(vv(j && j[k])); }).length >= 7; }
  // une dos lecturas del mismo PDF: se queda con lo que ya estaba y agrega lo que faltaba
  function mezclar(a, b) {
    if (!b || typeof b !== 'object') return a;
    var u = Object.assign({}, a);
    GENERALES.concat(['protocolo', 'tipo_protocolo']).forEach(function (k) { if (esFalta(vv(u[k])) && !esFalta(vv(b[k]))) u[k] = b[k]; });
    LISTAS.concat(['notas_importantes']).forEach(function (k) { if (largo(b[k]) > largo(u[k])) u[k] = b[k]; });
    var pa = a.pq || {}, pb = b.pq || {}, p = Object.assign({}, pa);
    Object.keys(pb).forEach(function (k) { if (k === 'por_lote') { if (largo(pb[k]) > largo(pa[k])) p[k] = pb[k]; } else if (esFalta(vv(pa[k])) && !esFalta(vv(pb[k]))) p[k] = pb[k]; });
    u.pq = p;
    if (incompleta(a) && !incompleta(b)) u.alertas = b.alertas;
    if (String(b.resumen || '').length > String(a.resumen || '').length) u.resumen = b.resumen;
    return u;
  }
  // para mostrar: los datos generales que este PDF no trae se toman de los otros protocolos del mismo número de parte, y se dice de cuál
  function conVecinas(r, l) {
    var j = r && r.json; if (!j) return j;
    var u = Object.assign({}, j), otras = ordenarPorFecha(l).filter(function (x) { return x && x !== r && x.id !== r.id && x.json; });
    GENERALES.forEach(function (k) {
      if (!esFalta(vv(u[k]))) return;
      otras.some(function (x) {
        var c = x.json[k]; if (esFalta(vv(c))) return false;
        u[k] = { v: vv(c), n: ((c && c.n ? c.n + ' · ' : '') + 'del protocolo ' + (tipoDe(x) || x.pdfNombre || '')).trim() }; return true;
      });
    });
    return u;
  }
  // páginas del PDF contando sus marcas; 0 si no se puede saber
  function paginasPdf(texto) {
    var n = (texto.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
    (texto.match(/\/Count\s+\d+/g) || []).forEach(function (x) { n = Math.max(n, parseInt(x.replace(/\D+/g, ''), 10) || 0); });
    return n;
  }
  // qué espacios faltan; si hay un protocolo sin etapa conocida no se acusa a nadie
  function faltan(l) {
    if (!l || !l.length) return [];
    var ts = l.filter(function (r) { return !incompleta(r.json); }).map(tipoDe);
    if ( ts.some(function (t) { return !t; })) return [];
    return ESPACIOS.filter(function (e) { return !ts.some(function (t) { return cubre(t, e.pide); }); }).map(function (e) { return e.pide; });
  }
  function rango(t) { return cubre(t, 'IQ') ? 0 : (cubre(t, 'OQ') ? 1 : (cubre(t, 'PQ') ? 2 : 3)); }
  function ordenarPorEtapa(l) {
    return ordenarPorFecha(l).map(function (r, i) { return [r, i]; }).sort(function (a, b) { return (rango(tipoDe(a[0])) - rango(tipoDe(b[0]))) || ((incompleta(a[0].json) ? 1 : 0) - (incompleta(b[0].json) ? 1 : 0)) || (a[1] - b[1]); }).map(function (x) { return x[0]; });
  }
  // la ficha más reciente, con lo que no traiga completado desde los otros protocolos (no cambia las originales)
  function fichaUnida(l) {
    var o = ordenarPorFecha(l).filter(function (r) { return r && r.json; });
    if (!o.length) return null;
    o = o.filter(function (r) { return !incompleta(r.json); }).concat(o.filter(function (r) { return incompleta(r.json); }));   // una hoja de firmas nunca es la base
    if (o.length === 1) return o[0].json;
    var u = Object.assign({}, o[0].json);
    GENERALES.forEach(function (k) {
      if (!esFalta(vv(u[k]))) return;
      o.some(function (r) { if (esFalta(vv(r.json[k]))) return false; u[k] = r.json[k]; return true; });
    });
    return u;
  }
  // nombre del PDF con la etapa adelante, si el nombre no la dice ya
  function nombreConTipo(nombre, tipo) {
    nombre = nombre || 'protocolo.pdf';
    return !tipo || tipoDeTexto(nombre) === tipo ? nombre : tipo.replace(/\//g, '-') + ' - ' + nombre;
  }

  var Logica = {
    incompleta: incompleta, pobre: pobre, mezclar: mezclar, conVecinas: conVecinas, paginasPdf: paginasPdf,
    TIPOS: TIPOS, ESPACIOS: ESPACIOS, tipoDeTexto: tipoDeTexto, tipoDe: tipoDe, cubre: cubre, tipoAlSubir: tipoAlSubir, faltan: faltan, ordenarPorEtapa: ordenarPorEtapa, fichaUnida: fichaUnida, nombreConTipo: nombreConTipo,
    clavePN: clavePN, claveFicha: claveFicha, deduplicar: deduplicar, ordenarPorFecha: ordenarPorFecha, masReciente: masReciente,
    numeroProtocolo: numeroProtocolo, fechaLarga: fechaLarga, nombresUnicos: nombresUnicos,
    etiquetaGuardar: function (sucio, reciente) { return sucio ? '💾 Guardar •' : (reciente ? '💾 Guardado ✓' : '💾 Guardar'); }
  };

  /* =================== Interfaz (solo en el navegador) =================== */
  var Protocolo = { logica: Logica };
  if (global && global.document) (function () {
    var doc = global.document;
    var app = null, raiz = null, cssPuesto = false, dbp = null, migracion = null;
    var cola = [], enCola = false, tipoSube = '';
    var pnAct = '', lista = [], selId = null, leyendo = false, pendiente = null, tok = 0;
    var cuerpo = null, estadoEl = null, tituloEl = null, inPn = null, inArchivo = null;
    var FLAG = 'ldp-protocolo-migrado';

    var CSS = '' +
      '#pr-raiz{position:fixed;inset:0;z-index:125;display:none;flex-direction:column;background:linear-gradient(160deg,#f8f5ef 0%,#efeadf 100%);color:#1f2430;font-family:system-ui,"Segoe UI",Roboto,sans-serif;font-size:16px}' +
      '#pr-raiz *{box-sizing:border-box}' +
      '.pr-cab{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 16px;background:rgba(255,255,255,.9);border-bottom:1px solid rgba(15,23,42,.08)}' +
      '.pr-cab h2{margin:0;font-size:22px;font-weight:600;flex:1 1 200px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.pr-btn{min-height:44px;min-width:44px;padding:0 16px;border-radius:14px;border:1px solid rgba(15,23,42,.12);background:#fff;color:#1f2430;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation;display:inline-flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap;flex:0 0 auto}' +
      '.pr-btn.az{background:#2F6FED;border-color:#2F6FED;color:#fff}' +
      '.pr-btn.gr{width:auto;height:auto;min-height:56px;font-size:18px;padding:0 24px}' +
      '.pr-btn.mal{color:#b3261e}' +
      '.pr-btn[disabled]{opacity:.5}' +
      '.pr-btn:active{transform:scale(.97)}' +
      '.pr-cuerpo{flex:1 1 auto;overflow:auto;padding:12px 16px 28px;-webkit-overflow-scrolling:touch;touch-action:pan-y}' +
      '.pr-fila{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-bottom:12px}' +
      '.pr-fila label{font-weight:600;font-size:14px;color:#374151}' +
      '.pr-in{min-height:44px;min-width:200px;border-radius:10px;border:1px solid rgba(15,23,42,.25);padding:6px 12px;font:inherit;font-size:16px;background:#fff;color:#1f2430}' +
      '.pr-in:focus{outline:3px solid #2F6FED;outline-offset:1px}' +
      '.pr-est{padding:12px 16px;border-radius:12px;background:#e9f0ff;color:#1e4fb8;font-weight:600;margin-bottom:12px}' +
      '.pr-est.mal{background:#fdecec;color:#7a1015}' +
      '.pr-barra{height:8px;border-radius:4px;background:#dfe3ea;overflow:hidden;margin-top:8px}' +
      '.pr-barra i{display:block;height:100%;width:40%;background:#2F6FED;border-radius:4px;animation:pr-ind 1.2s ease-in-out infinite}' +
      '@keyframes pr-ind{0%{margin-left:-40%}100%{margin-left:100%}}' +
      '#pr-raiz.pr-sobre{outline:4px dashed #2563eb;outline-offset:-10px}#pr-raiz.pr-sobre .pr-cuerpo{pointer-events:none}' +
      '.pr-drop{border:3px dashed #9aa3b2;border-radius:16px;padding:14px;text-align:center;color:#4b5563;margin-bottom:14px}' +
      '.pr-lista{display:flex;flex-direction:column;gap:8px;margin-bottom:16px}' +
      '.pr-item{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;min-height:56px;padding:8px 14px;border-radius:12px;border:2px solid transparent;background:#fff;box-shadow:0 1px 2px rgba(15,23,42,.06);text-align:left;font:inherit;color:#1f2430;cursor:pointer;touch-action:manipulation;width:100%}' +
      '.pr-item.sel{border-color:#2F6FED;background:#eef3ff}' +
      '.pr-item b{flex:1 1 220px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.pr-item span{font-size:14px;color:#4b5563}' +
      '.pr-item .pr-tipo{flex:0 0 auto;min-width:74px;text-align:center;padding:4px 12px;border-radius:999px;background:#1e4fb8;color:#fff;font-size:15px;font-weight:700}' +
      '.pr-item .pr-tipo.no{background:#fff4d6;color:#7a4f00}' +
      '.pr-esps{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:14px}' +
      '.pr-esp{flex:1 1 260px;display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:12px 14px;border-radius:14px;border:2px dashed #9aa3b2;background:#fff}' +
      '.pr-esp.ok{border:2px solid #2e8b57}.pr-esp b{font-size:18px}.pr-esp span{font-size:14px;color:#4b5563;word-break:break-word}.pr-esp.ok span{color:#166534}' +
      '.pr-acc label{display:inline-flex;align-items:center;gap:8px;font-weight:600}.pr-acc select{min-width:150px}' +
      '.pr-vacio{padding:24px;text-align:center;color:#4b5563}' +
      '.pr-ficha{background:#fff;border-radius:12px;padding:12px;box-shadow:0 1px 2px rgba(15,23,42,.06);overflow:hidden}' +
      '.pr-acc{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}' +
      '.pr-vista{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;background:#f8f5ef}' +
      '.pr-vista .pr-vc{flex:1 1 auto;overflow:auto;padding:12px 16px 28px;-webkit-overflow-scrolling:touch}' +
      '.pr-vista .pr-vh{background:#fff;border-radius:12px;padding:12px;box-shadow:0 1px 2px rgba(15,23,42,.06);overflow:hidden}' +
      '.pr-pie{padding:6px 16px;font-size:12px;color:#4b5563;text-align:center;background:rgba(255,255,255,.9)}';

    function ponerCss() {
      if (cssPuesto) return;
      var s = doc.createElement('style'); s.id = 'pr-css'; s.textContent = CSS; doc.head.appendChild(s);
      if (app && app.fichaCss && !doc.getElementById('pr-fcss')) { var f = doc.createElement('style'); f.id = 'pr-fcss'; f.textContent = app.fichaCss; doc.head.appendChild(f); }
      cssPuesto = true;
    }
    function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function btn(txt, cls, f) { var b = el('button', 'pr-btn' + (cls ? ' ' + cls : ''), txt); b.type = 'button'; b.addEventListener('click', f); return b; }
    function toast(t, ms) { try { if (app && app.toast) app.toast(t, ms); } catch (e) { /* nada */ } }

    /* ---- IndexedDB propia ---- */
    function abrirDb() {
      if (dbp) return dbp;
      dbp = new Promise(function (ok, mal) {
        var rq = global.indexedDB.open('ldp-protocolo', 1);
        rq.onupgradeneeded = function () {
          var db = rq.result;
          if (!db.objectStoreNames.contains('fichas')) db.createObjectStore('fichas', { keyPath: 'id', autoIncrement: true }).createIndex('pn', 'pn', { unique: false });
          if (!db.objectStoreNames.contains('pdfs')) db.createObjectStore('pdfs');
        };
        rq.onsuccess = function () { ok(rq.result); };
        rq.onerror = function () { dbp = null; mal(rq.error); };
      });
      return dbp;
    }
    function pedir(stores, modo, f) {
      return abrirDb().then(function (db) {
        return new Promise(function (ok, mal) {
          var tx = db.transaction(stores, modo), res = f(tx);
          tx.oncomplete = function () { if (modo === 'readwrite' && global.Sync) global.Sync.pronto(); ok(res && res.result !== undefined ? res.result : res); };
          tx.onerror = tx.onabort = function () { mal(tx.error); };
        });
      });
    }
    function todasFichas() { return pedir('fichas', 'readonly', function (tx) { return tx.objectStore('fichas').getAll(); }); }
    function fichasDeDb(pn) { return pedir('fichas', 'readonly', function (tx) { return tx.objectStore('fichas').index('pn').getAll(clavePN(pn)); }); }
    function pdfDeDb(id) { return pedir('pdfs', 'readonly', function (tx) { return tx.objectStore('pdfs').get(id); }); }
    // agrega una ficha (y su PDF si hay) y devuelve el id nuevo
    function agregarDb(rec, blob) {
      var id = null;
      return pedir(['fichas', 'pdfs'], 'readwrite', function (tx) {
        var rq = tx.objectStore('fichas').add(rec);
        rq.onsuccess = function () { id = rq.result; if (blob) tx.objectStore('pdfs').put(blob, id); };
        return null;
      }).then(function () { return id; });
    }
    function actualizarDb(rec) { return pedir('fichas', 'readwrite', function (tx) { return tx.objectStore('fichas').put(rec); }); }
    function borrarDb(id) {
      return pedir(['fichas', 'pdfs'], 'readwrite', function (tx) { tx.objectStore('fichas').delete(id); tx.objectStore('pdfs').delete(id); return null; });
    }
    function nuevaRec(pn, json, pdfNombre, fecha) {
      var rec = { pn: clavePN(pn), pnTexto: String(pn).trim(), json: json, pdfNombre: pdfNombre || '', fecha: fecha == null ? new Date().toISOString() : fecha };
      if (global.Sync && global.Sync.nuevoUid) rec.uid = global.Sync.nuevoUid();
      return rec;
    }

    /* ---- migración (una vez): copia las fichas que viven en las hojas y las viejas por libro; no borra nada ---- */
    function migrar() {
      if (migracion) return migracion;
      migracion = (async function () {
        try { if (global.localStorage.getItem(FLAG) === '1') return; } catch (e) { /* sigue */ }
        if (!app || !app.fichasParaMigrar || !global.indexedDB) return;
        var r;
        try { r = await app.fichasParaMigrar(); } catch (e) { return; }
        if (!r) return;
        var existentes = await todasFichas();
        var nuevas = Logica.deduplicar(existentes, (r.items || []).map(function (x) {
          var rec = nuevaRec(x.pn || (x.json && app.pnDe ? app.pnDe(x.json) : '') || 'sin-numero', x.json, x.pdfNombre, x.fecha);
          rec._pdf = x.pdf || null;
          return rec;
        }));
        for (var i = 0; i < nuevas.length; i++) {
          var rec = nuevas[i], blob = rec._pdf; delete rec._pdf;
          await agregarDb(rec, blob);
        }
        if (r.completo) { try { global.localStorage.setItem(FLAG, '1'); } catch (e) { /* se repetirá y deduplica */ } }
      })().catch(function (e) { console.warn('Protocolo: migración', e); });
      return migracion;
    }

    /* ---- pantalla ---- */
    function estado(txt, malo, barra) {
      if (!estadoEl) return;
      estadoEl.style.display = txt ? 'block' : 'none';
      estadoEl.className = 'pr-est' + (malo ? ' mal' : '');
      estadoEl.textContent = txt || '';
      if (barra) { var b = el('div', 'pr-barra'); b.appendChild(el('i')); estadoEl.appendChild(b); }
    }
    function pnCampo() { return String((inPn && inPn.value) || pnAct || '').trim(); }

    function armar() {
      raiz.innerHTML = '';
      var cab = el('div', 'pr-cab');
      cab.appendChild(btn('‹ Volver', '', global.Secciones && global.Secciones.cerrarA ? global.Secciones.cerrarA(cerrar) : cerrar));
      tituloEl = el('h2'); cab.appendChild(tituloEl);
      btnG = btn(Logica.etiquetaGuardar(false, false), '', guardarAhora); btnG.setAttribute('aria-label', 'Guardar información');
      cab.appendChild(btnG);
      if (global.Secciones) cab.appendChild(global.Secciones.barra('protocolo', function () { return pnCampo(); }, cerrar, 'pr-btn'));
      raiz.appendChild(cab);
      cuerpo = el('div', 'pr-cuerpo');
      var fila = el('div', 'pr-fila');
      var lb = el('label', '', 'Número de parte'); inPn = el('input', 'pr-in'); inPn.type = 'text'; inPn.id = 'pr-pn'; lb.htmlFor = 'pr-pn'; inPn.value = pnAct;
      inPn.setAttribute('autocomplete', 'off');
      inPn.addEventListener('change', function () { pnAct = inPn.value.trim(); selId = null; pintarTitulo(); cargarLista(); });
      fila.appendChild(lb); fila.appendChild(inPn);
      cuerpo.appendChild(fila);
      var sube = btn('Subir protocolos (PDF)', 'az gr', function () { tipoSube = ''; inArchivo.click(); });
      inArchivo = el('input'); inArchivo.type = 'file'; inArchivo.accept = 'application/pdf'; inArchivo.multiple = true; inArchivo.style.display = 'none';
      inArchivo.addEventListener('change', function () { var fs = Array.prototype.slice.call(inArchivo.files), t = tipoSube; inArchivo.value = ''; tipoSube = ''; encolar(fs, t); });
      var fila2 = el('div', 'pr-fila'); fila2.appendChild(sube); fila2.appendChild(inArchivo);
      fila2.appendChild(el('span', '', 'o arrastre aquí uno o varios PDF'));
      cuerpo.appendChild(fila2);
      estadoEl = el('div', 'pr-est'); estadoEl.style.display = 'none'; cuerpo.appendChild(estadoEl);
      var es = el('div', 'pr-esps'); es.id = 'pr-esps'; es.style.display = 'none'; cuerpo.appendChild(es);
      var l = el('div', 'pr-lista'); l.id = 'pr-lista'; cuerpo.appendChild(l);
      var d = el('div', 'pr-ficha'); d.id = 'pr-detalle'; d.style.display = 'none'; cuerpo.appendChild(d);
      raiz.appendChild(cuerpo);
      raiz.appendChild(el('div', 'pr-pie', '© IMMD Injection Molding & Medical Devices'));
      pintarTitulo();
    }
    function pintarTitulo() { if (tituloEl) tituloEl.textContent = 'Protocolos' + (pnAct ? ' · ' + pnAct : ' · todos'); }
    var totalTodas = 0;

    async function cargarLista() {
      var mio = ++tok;
      try {
        await migrar();
        var l = pnAct ? await fichasDeDb(pnAct) : await todasFichas();
        if (mio !== tok) return;
        lista = pnAct ? Logica.ordenarPorEtapa(l) : Logica.ordenarPorFecha(l);
        totalTodas = pnAct && !l.length ? (await todasFichas()).length : 0;
        if (mio !== tok) return;
      }
      catch (e) { lista = []; estado('No se pudo leer la lista: ' + (e && e.message || e), true); }
      pintarLista();
    }

    // los dos protocolos que lleva casi todo número de parte: IQ/OQ (o solo OQ) y PQ; un PDF que trae todo llena los dos
    function pintarEspacios() {
      var c = doc.getElementById('pr-esps'); if (!c) return;
      c.innerHTML = ''; c.style.display = pnAct ? 'flex' : 'none';
      if (!pnAct) return;
      Logica.ESPACIOS.forEach(function (e) {
        var todas = lista.filter(function (r) { return Logica.cubre(Logica.tipoDe(r), e.pide); });
        var mias = todas.filter(function (r) { return !Logica.incompleta(r.json); }), firmas = todas.filter(function (r) { return Logica.incompleta(r.json); });
        var d = el('div', 'pr-esp' + (mias.length ? ' ok' : ''));
        d.appendChild(el('b', '', 'Protocolo ' + e.nombre));
        if (mias.length) mias.forEach(function (r) { d.appendChild(el('span', '', '✓ ' + (r.pdfNombre || 'Protocolo'))); });
        firmas.forEach(function (r) { d.appendChild(el('span', '', '⚠ ' + (r.pdfNombre || 'Protocolo') + ': trae solo la hoja de firmas')); });
        if (!mias.length) {
          d.appendChild(el('span', '', firmas.length ? 'Falta el protocolo completo' : 'Falta'));
          d.appendChild(btn('Subir ' + e.tipo + ' (PDF)', 'az', function () { tipoSube = e.tipo; inArchivo.click(); }));
        }
        c.appendChild(d);
      });
    }
    async function ponerTipo(r, tipo) {
      var antes = r.tipo;
      try { if (tipo) r.tipo = tipo; else delete r.tipo; await actualizarDb(r); toast(tipo ? 'Protocolo marcado como ' + tipo : 'Etapa automática'); }
      catch (e) { if (antes) r.tipo = antes; else delete r.tipo; toast('No se pudo guardar: ' + (e && e.message || e), 5000); }
      await cargarLista();
    }

    function pintarLista() {
      pintarEspacios();
      var cont = doc.getElementById('pr-lista'), det = doc.getElementById('pr-detalle');
      if (!cont) return;
      cont.innerHTML = '';
      if (!lista.length) {
        if (!leyendo && !pendiente) {
          cont.appendChild(el('div', 'pr-vacio', pnAct ? 'Este número de parte aún no tiene protocolos. Suba el PDF con el botón de arriba.' : 'Todavía no hay protocolos guardados. Suba el PDF con el botón de arriba.'));
          if (pnAct && totalTodas) cont.appendChild(btn('Ver todos los protocolos guardados (' + totalTodas + ')', 'az', function () { pnAct = ''; if (inPn) inPn.value = ''; selId = null; pintarTitulo(); cargarLista(); }));
        }
        det.style.display = 'none'; selId = null; return;
      }
      if (selId == null || !lista.some(function (r) { return r.id === selId; })) selId = lista[0].id;
      lista.forEach(function (r) {
        var b = el('button', 'pr-item' + (r.id === selId ? ' sel' : '')); b.type = 'button';
        var np = Logica.numeroProtocolo(r.json);
        var tp = Logica.tipoDe(r);
        b.appendChild(el('span', 'pr-tipo' + (tp ? '' : ' no'), tp || '¿Etapa?'));
        b.appendChild(el('b', '', r.pdfNombre || 'Protocolo'));
        if (!pnAct) b.appendChild(el('span', '', 'Parte ' + (r.pnTexto || r.pn || 'sin número')));
        if (np) b.appendChild(el('span', '', 'Protocolo ' + np));
        b.appendChild(el('span', '', Logica.fechaLarga(r.fecha)));
        b.addEventListener('click', function () { selId = r.id; pintarLista(); });
        cont.appendChild(b);
      });
      pintarDetalle();
    }

    // lista = protocolos en pantalla; en «todos» se buscan solo los del mismo número de parte
    function vista(r) { return r.vista || Logica.conVecinas(r, lista.filter(function (x) { return x.pn === r.pn; })); }
    // la ficha en páginas que caben enteras, sin scroll (bitacora.js + paginas.js); false si no está disponible
    function enPaginas(r, cont, opc) {
      if (!global.Bitacora || !global.Bitacora.fichaEnPaginas || !global.Paginas) return false;
      opc.refs = true;
      try { global.Bitacora.fichaEnPaginas({ json: vista(r), fecha: r.fecha, tipo: Logica.tipoDe(r) }, cont, opc); return true; } catch (e) { return false; }
    }
    function pintarDetalle() {
      var det = doc.getElementById('pr-detalle');
      var r = lista.filter(function (x) { return x.id === selId; })[0];
      if (!r) { det.style.display = 'none'; return; }
      det.style.display = 'block'; det.innerHTML = '';
      var acc = el('div', 'pr-acc');
      var lt = el('label', '', 'Este protocolo es para'), se = el('select', 'pr-in'), tp = Logica.tipoDe(r);
      if (!tp) { var o0 = el('option', '', 'Escoja…'); o0.value = ''; se.appendChild(o0); }
      (tp && Logica.TIPOS.indexOf(tp) < 0 ? [tp] : []).concat(Logica.TIPOS).forEach(function (t) { var o = el('option', '', t); o.value = t; se.appendChild(o); });
      se.value = tp; se.addEventListener('change', function () { if (se.value) ponerTipo(r, se.value); });
      lt.appendChild(se); acc.appendChild(lt);
      acc.appendChild(btn('📄 Ver ficha', 'az', function () { verFicha(r); }));
      acc.appendChild(btn('Ver PDF', '', function () { verPdf(r); }));
      acc.appendChild(btn('Copiar para Excel', '', function () { copiar(r); }));
      acc.appendChild(btn('Descargar CSV', '', function () { csv(r); }));
      acc.appendChild(btn('Leer otra vez', '', function () { leerOtraVez(r); }));
      acc.appendChild(btn('Borrar', 'mal', function () { borrar(r); }));
      det.appendChild(acc);
      if (enPaginas(r, det, { alto: function () { return Math.max(440, raiz.clientHeight - 170); } })) return;
      var z = Math.max(0.4, Math.min(1, (raiz.clientWidth - 64) / 1240));
      var caja = el('div'); caja.style.cssText = 'width:' + (1240 * z) + 'px;max-width:100%;overflow:hidden';
      var fb = el('div', 'fb'); fb.style.cssText = 'width:1240px;zoom:' + z + ';padding:0 40px;box-sizing:border-box';
      try { fb.innerHTML = app.htmlFicha(vista(r), r.fecha, Logica.tipoDe(r)); } catch (e) { fb.textContent = 'No se pudo mostrar la ficha: ' + (e && e.message || e); }
      caja.appendChild(fb); det.appendChild(caja);
    }

    // Ficha a pantalla completa (lo que se encontró en el protocolo, tal cual); queda guardada y se vuelve a abrir desde la lista
    function verFicha(r) {
      if (!raiz) return;
      var v = el('div', 'pr-vista'), cab = el('div', 'pr-cab'), c = el('div', 'pr-vc'), h = el('div', 'pr-vh');
      cab.appendChild(btn('‹ Volver a la lista', '', function () { v.remove(); }));
      var t = el('h2', '', 'Ficha ' + Logica.tipoDe(r) + ' · ' + (r.pnTexto || r.pn || '') + (Logica.numeroProtocolo(r.json) ? ' · ' + Logica.numeroProtocolo(r.json) : ''));
      cab.appendChild(t);
      cab.appendChild(btn('Ver PDF', '', function () { verPdf(r); }));
      v.appendChild(cab);
      // la pantalla va puesta antes de armar la ficha: el reparto en páginas mide el alto real
      v.appendChild(c); v.appendChild(el('div', 'pr-pie', '© IMMD Injection Molding & Medical Devices')); raiz.appendChild(v);
      if (enPaginas(r, c, { abajo: 46 })) { c.style.overflow = 'hidden'; c.style.paddingBottom = '0'; return; }
      var z = Math.max(0.4, Math.min(1, (raiz.clientWidth - 64) / 1240));
      var caja = el('div'); caja.style.cssText = 'width:' + (1240 * z) + 'px;max-width:100%;overflow:hidden;margin:0 auto';
      var fb = el('div', 'fb'); fb.style.cssText = 'width:1240px;zoom:' + z + ';padding:0 40px;box-sizing:border-box';
      try { fb.innerHTML = app.htmlFicha(vista(r), r.fecha, Logica.tipoDe(r)); } catch (e) { fb.textContent = 'No se pudo mostrar la ficha: ' + (e && e.message || e); }
      caja.appendChild(fb); h.appendChild(caja); c.appendChild(h);
    }

    /* ---- acciones ---- */
    async function verPdf(r) {
      try {
        var b = await pdfDeDb(r.id);
        if (!b) { toast('El PDF de este protocolo no está guardado. Súbalo otra vez.', 5000); return; }
        var u = global.URL.createObjectURL(b.type ? b : new Blob([b], { type: 'application/pdf' }));
        if (!global.open(u, '_blank')) toast('El navegador bloqueó la ventana del PDF', 5000);
        setTimeout(function () { global.URL.revokeObjectURL(u); }, 120000);
      } catch (e) { toast('No se pudo abrir el PDF: ' + (e && e.message || e), 5000); }
    }
    async function copiar(r) {
      try { await global.navigator.clipboard.writeText(app.aTSV(vista(r), Logica.tipoDe(r))); toast('Copiado: pegue en Excel (Ctrl+V)'); } catch (e) { toast('No se pudo copiar'); }
    }
    function csv(r) {
      try {
        var a = doc.createElement('a');
        a.href = global.URL.createObjectURL(new Blob([app.aCSV(vista(r), Logica.tipoDe(r))], { type: 'text/csv;charset=utf-8' }));
        a.download = 'protocolo-' + limpiarNombre(r.pnTexto || pnAct || 'sin-numero') + (r.pdfNombre ? '-' + limpiarNombre(r.pdfNombre.replace(/\.pdf$/i, '')) : '') + '.csv';
        doc.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { global.URL.revokeObjectURL(a.href); }, 20000);
        toast('CSV descargado');
      } catch (e) { toast('No se pudo descargar el CSV'); }
    }
    async function borrar(r) {
      if (!global.confirm('¿Borrar el protocolo «' + (r.pdfNombre || 'sin nombre') + '»? No se puede deshacer.')) return;
      try { await borrarDb(r.id); selId = null; toast('Protocolo borrado'); await cargarLista(); }
      catch (e) { toast('No se pudo borrar: ' + (e && e.message || e), 5000); }
    }

    // Pasa el PDF por Gemini y devuelve el JSON de la ficha
    async function leerConGemini(file) {
      var t = await app.gemini([{ mime: 'application/pdf', blob: file }], app.INSTR_PROT, { temperature: 0.1, responseMimeType: 'application/json' });
      var f;
      try { f = app.parsearJSON(t); }
      catch (e) { throw new Error('No se pudo entender la respuesta de Gemini. Intente de nuevo.'); }
      // todas las fichas igual de completas: si salió con poca información y el PDF tiene más de una página, se lee una segunda vez y se unen
      if (Logica.pobre(f)) {
        var n = 0; try { n = Logica.paginasPdf(new TextDecoder('latin1').decode(await file.arrayBuffer())); } catch (e) { /* no se sabe */ }
        if (n !== 1) {
          try {
            estado('Salió con poca información: leyendo el protocolo completo otra vez…', false, true);
            f = Logica.mezclar(f, app.parsearJSON(await app.gemini([{ mime: 'application/pdf', blob: file }], app.INSTR_PROT + '\n\nIMPORTANTE: una primera lectura salió incompleta. Recorre el PDF página por página hasta la última, incluidas tablas, anexos y encabezados, y llena todos los campos que aparezcan.', { temperature: 0.1, responseMimeType: 'application/json' })));
          } catch (e) { /* queda la primera lectura */ }
        }
      }
      return f;
    }
    function mensajeError(e) {
      var m = (e && e.message) || String(e);
      return m.indexOf('Falta la llave') >= 0 ? null : m;
    }

    async function leerOtraVez(r) {
      if (leyendo) return;
      var pdf = null;
      try { pdf = await pdfDeDb(r.id); } catch (e) { /* sin PDF */ }
      if (!pdf) { toast('El PDF de este protocolo no está guardado. Súbalo otra vez.', 5000); return; }
      leyendo = true; estado('Leyendo el protocolo… puede tardar un minuto', false, true);
      try {
        var f = await leerConGemini(pdf);
        r.json = f; r.fecha = new Date().toISOString();
        await actualizarDb(r);
        estado(''); toast('Protocolo leído otra vez');
      } catch (e) { var m = mensajeError(e); estado(m || '', !!m); if (m) toast(m, 8000); }
      leyendo = false; await cargarLista();
    }

    // varios PDF: se leen uno por uno; si uno falla o falta el número de parte, espera
    async function encolar(fs, tipo) {
      fs.forEach(function (f) { cola.push({ f: f, tipo: tipo }); });
      if (enCola || pendiente) return;
      enCola = true;
      try {
        while (cola.length && !pendiente) {
          if (leyendo) { toast('Espere: ya se está leyendo otro protocolo'); cola = []; break; }
          var x = cola.shift();
          if (await leerArchivo(x.f, null, x.tipo) === false) {
            if (cola.length) toast('No se pudo leer «' + x.f.name + '». Faltaron ' + cola.length + ' por leer: súbalos otra vez.', 9000);
            cola = []; break;
          }
        }
      } finally { enCola = false; }
    }
    // file: PDF; pn: número de parte (si no, el del campo); tipo: espacio desde el que se subió (IQ/OQ o PQ). Devuelve false si no se pudo leer
    async function leerArchivo(file, pn, tipo) {
      if (!file) return;
      if (!raiz) return;
      if (file.size > 19 * 1024 * 1024) { toast('El PDF es muy grande (máx. ~19 MB)', 5000); return false; }
      if (leyendo) { toast('Espere: ya se está leyendo otro protocolo'); return; }
      if (pn != null && String(pn).trim() && !pnAct) pnAct = String(pn).trim();
      if (raiz.style.display !== 'flex') await abrir(pnAct || pn || '');
      pendiente = null; leyendo = true;
      estado('Leyendo «' + (file.name || 'el protocolo') + '»… puede tardar un minuto' + (cola.length ? '. Después: ' + cola.length + ' más' : ''), false, true);
      var f;
      try { f = await leerConGemini(file); }
      catch (e) {
        leyendo = false;
        var m = mensajeError(e); estado(m || '', !!m); if (m) toast(m, 8000);
        return false;
      }
      leyendo = false;
      var ex = app.pnDe ? app.pnDe(f) : '', campo = pnCampo(), uso = campo;
      if (ex && !campo) uso = ex;
      else if (ex && Logica.clavePN(ex) !== Logica.clavePN(campo)) {
        uso = global.confirm('El protocolo dice «' + ex + '» y el campo tiene «' + campo + '».\n\nAceptar = usar «' + ex + '» (del protocolo)\nCancelar = dejar «' + campo + '»') ? ex : campo;
      }
      if (!uso && (!raiz || raiz.style.display !== 'flex' || !estadoEl)) uso = 'sin-numero';   // ya se salió: se guarda igual
      if (!uso) {
        pendiente = { file: file, json: f, tipo: tipo };
        estado('Protocolo leído, pero no trae número de parte. Escríbalo arriba y toque «Guardar».', true);
        var g = btn('Guardar con este número', 'az', function () {
          var p = pnCampo();
          if (!p) { toast('Escriba el número de parte'); inPn.focus(); return; }
          var pe = pendiente; pendiente = null; pnAct = p; estado('');
          guardarFicha(pe.file, pe.json, p, pe.tipo).then(function () { encolar([]); });
        });
        estadoEl.appendChild(el('div')); estadoEl.lastChild.style.marginTop = '8px'; estadoEl.lastChild.appendChild(g);
        pintarLista();
        return;
      }
      await guardarFicha(file, f, uso, tipo);
    }
    async function guardarFicha(file, json, pn, tipo) {
      try {
        var rec = nuevaRec(pn, json, file.name, new Date().toISOString()), tp = Logica.tipoAlSubir(Logica.tipoDe(rec), tipo);
        if (tp) rec.tipo = tp;
        var id = await agregarDb(rec, file);
        pnAct = String(pn).trim(); if (inPn) inPn.value = pnAct; pintarTitulo();
        selId = id; estado('');
        if (!raiz || raiz.style.display !== 'flex') { toast('Protocolo «' + (file.name || 'PDF') + '» leído y guardado. Véalo con el botón Protocolo de arriba.', 8000); return; }
        toast('Protocolo leído y guardado');
      } catch (e) { estado('No se pudo guardar: ' + (e && e.message || e), true); return; }
      await cargarLista();
      var nueva = lista.filter(function (x) { return x.id === id; })[0];
      if (nueva && !cola.length && raiz && raiz.style.display === 'flex') verFicha(nueva);   // al terminar de leer, muestra la ficha
    }

    // botón «Guardar»: los protocolos se guardan al momento; esto toma el número de parte escrito y confirma que la base responde
    var btnG = null, recienT = null;
    function guardarAhora() {
      try { var a = global.document.activeElement; if (a && a !== global.document.body && a.blur) a.blur(); } catch (e) { /* nada */ }
      return todasFichas().then(function (l) {
        if (btnG) {
          btnG.textContent = Logica.etiquetaGuardar(false, true);
          clearTimeout(recienT);
          recienT = setTimeout(function () { if (btnG) btnG.textContent = Logica.etiquetaGuardar(false, false); }, 3000);
        }
        toast('Guardado ✓ (' + (l ? l.length : 0) + ' protocolos guardados)'); return true;
      }).catch(function (e) { toast('No se pudo guardar: ' + (e && e.message || e), 5000); return false; });
    }
    function cerrar() {
      if (pendiente) { var pe = pendiente; pendiente = null; guardarFicha(pe.file, pe.json, pnCampo() || 'sin-numero', pe.tipo); }
      else if (leyendo) toast('Sigue leyendo el protocolo; se guarda solo y le aviso cuando esté', 6000);
      if (cola.length) { toast('Quedaron ' + cola.length + ' protocolos sin leer: súbalos otra vez', 8000); cola = []; }
      tok++;
      if (raiz) { raiz.style.display = 'none'; raiz.innerHTML = ''; }
      cuerpo = null; estadoEl = null; tituloEl = null; inPn = null; inArchivo = null; pendiente = null; btnG = null;
    }

    Protocolo.init = function (a) {
      app = a; ponerCss();
      if (!raiz) {
        // llegaron cambios de otro aparato (o se cargó/borró un libro archivado)
        global.addEventListener('ldp:datos', function (ev) {
          var b = ev.detail && ev.detail.bases;
          if (!b || b.indexOf('ldp-protocolo') < 0 || !raiz || raiz.style.display !== 'flex') return;
          if (leyendo || pendiente) { toast('Llegaron cambios de otro aparato; guarde y vuelva a abrir para verlos', 6000); return; }
          cargarLista();
        });
        raiz = el('div'); raiz.id = 'pr-raiz'; doc.body.appendChild(raiz);
        // arrastrar y soltar: toda la pantalla recibe el PDF y se marca mientras se arrastra encima
        var sobre = function (si) { raiz.classList.toggle('pr-sobre', !!si); };
        ['dragenter', 'dragover'].forEach(function (ev) {
          raiz.addEventListener(ev, function (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; sobre(true); });
        });
        raiz.addEventListener('dragleave', function (e) { if (!e.relatedTarget || !raiz.contains(e.relatedTarget)) sobre(false); });
        raiz.addEventListener('drop', function (e) {
          e.preventDefault(); e.stopPropagation(); sobre(false);
          var dt = e.dataTransfer || {}, fs = Array.prototype.slice.call(dt.files || []);
          if (!fs.length && dt.items) Array.prototype.forEach.call(dt.items, function (it) { if (it.kind === 'file') { var f = it.getAsFile(); if (f) fs.push(f); } });
          var pdfs = fs.filter(function (f) { return f.type === 'application/pdf' || /\.pdf$/i.test(f.name); });
          if (pdfs.length) encolar(pdfs, '');
          else if (fs.length) toast('Solo se leen PDF', 5000);
          else toast('No llegó el archivo. Si el PDF viene de un correo o de un ZIP, guárdelo primero en una carpeta y arrástrelo desde ahí, o use «Subir protocolos (PDF)»', 10000);
        });
      }
    };
    function abrir(pn) {
      if (!raiz) return Promise.resolve();
      if (!global.indexedDB) { toast('Este navegador no puede guardar protocolos'); return Promise.resolve(); }
      pnAct = String(pn || '').trim(); selId = null; lista = []; pendiente = null;
      armar();
      raiz.style.display = 'flex';
      return cargarLista();
    }
    Protocolo.abrir = abrir;
    Protocolo.cerrar = cerrar;
    Protocolo.guardarAhora = guardarAhora;
    Protocolo.leerArchivo = leerArchivo;

    Protocolo.fichasPara = function (pn) {
      if (!global.indexedDB || !String(pn || '').trim()) return Promise.resolve([]);
      return migrar().then(function () { return fichasDeDb(pn); }).then(function (l) {
        return Logica.ordenarPorFecha(l).map(function (r) { return { id: r.id, json: r.json, vista: Logica.conVecinas(r, l), pdfNombre: r.pdfNombre, fecha: r.fecha, tipo: Logica.tipoDe(r) }; });
      }).catch(function () { return []; });
    };
    Protocolo.fichaPara = function (pn) {
      return Protocolo.fichasPara(pn).then(function (l) { return Logica.fichaUnida(l); });
    };
    Protocolo.archivosPara = function (pn) {
      return Protocolo.fichasPara(pn).then(function (l) {
        return Promise.all(l.map(function (r) { return pdfDeDb(r.id).catch(function () { return null; }); })).then(function (blobs) {
          var con = [];
          l.forEach(function (r, i) { if (blobs[i]) con.push({ nombre: r.pdfNombre, blob: blobs[i] }); });
          var nombres = Logica.nombresUnicos(con.map(function (c) { return c.nombre; }));
          return con.map(function (c, i) { return { nombre: nombres[i], blob: c.blob }; });
        });
      }).catch(function () { return []; });
    };
    // Para el ZIP de Validación: cada PDF + su ficha (HTML para ver o imprimir) + CSV para Excel
    Protocolo.archivosZip = function (pn) {
      return Protocolo.fichasPara(pn).then(function (l) {
        return Promise.all(l.map(function (r) { return pdfDeDb(r.id).catch(function () { return null; }); })).then(function (blobs) {
          var out = [], bases = Logica.nombresUnicos(l.map(function (r) { return Logica.nombreConTipo(r.pdfNombre, r.tipo); }));
          l.forEach(function (r, i) {
            var base = bases[i].replace(/\.pdf$/i, '');
            if (blobs[i]) out.push({ nombre: base + '.pdf', blob: blobs[i] });
            try {
              var html = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Ficha ' + base.replace(/</g, '') + '</title><style>body{margin:0;background:#f3f4f6}.fb{max-width:1240px;margin:0 auto;padding:20px 40px}' + (app.fichaCss || '') + '</style></head><body><div class="fb">' + app.htmlFicha(vista(r), r.fecha, Logica.tipoDe(r)) + '</div></body></html>';
              out.push({ nombre: 'Ficha ' + base + '.html', blob: new Blob([html], { type: 'text/html' }) });
            } catch (e) { /* sin ficha */ }
            try { out.push({ nombre: 'Ficha ' + base + '.csv', blob: new Blob([app.aCSV(vista(r), Logica.tipoDe(r))], { type: 'text/csv' }) }); } catch (e) { /* sin csv */ }
          });
          return out;
        });
      }).catch(function () { return []; });
    };
  })();

  if (global) global.Protocolo = Protocolo;
  if (typeof module !== 'undefined' && module.exports) module.exports = { logica: Logica };
})(typeof window !== 'undefined' ? window : null);
