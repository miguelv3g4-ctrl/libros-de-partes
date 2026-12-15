/* buscar.js - «Buscar en todo»: busca en todos los libros y hojas (partes, nombres, textos, protocolo y lo escrito a mano).
   Expone window.Buscar = { init(app), abrir(), cerrar(), actualizar(hoja), alGuardar(hoja), indexarHoja(hoja), reindexarTodo(), buscar(q) }.
   El índice liviano vive en el store 'ajustes', clave 'indiceBusqueda': { "pn|numero": {pn, numero, nombre, texto, protocolo, tinta, firmaTinta, fecha} }.
   La lógica pura (sin DOM) está en Buscar._puro y se prueba en Node con buscar.test.js. */
(function (global) {
  'use strict';

  var CLAVE_IDX = 'indiceBusqueda';

  /* ================= Lógica pura ================= */

  // minúsculas y sin tildes, conservando el largo (para poder resaltar en el texto original)
  function norm(s) {
    s = String(s == null ? '' : s);
    var o = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c.charCodeAt(0) < 128) { o += c.toLowerCase(); continue; }
      var d = c.normalize('NFD');
      o += (d.charAt(0) || c).toLowerCase().charAt(0);
    }
    return o;
  }
  // para la consulta: igual pero quitando marcas combinadas sueltas
  function normQ(s) { return norm(s).replace(/[̀-ͯ]/g, ''); }
  function palabras(q) { return normQ(q).split(/[^a-z0-9ñ\-_.\/]+/).filter(function (w) { return w.length > 0; }); }

  function aplanar(v, out, prof) {
    if (out.largo > 20000 || prof > 7 || v == null) return;
    var t = typeof v;
    if (t === 'string') { var s = v.trim(); if (s) { out.partes.push(s); out.largo += s.length + 1; } }
    else if (t === 'number') { out.partes.push(String(v)); out.largo += 8; }
    else if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) aplanar(v[i], out, prof + 1); }
    else if (t === 'object') { for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) aplanar(v[k], out, prof + 1); }
  }
  function aplanado(v) { var o = { partes: [], largo: 0 }; aplanar(v, o, 0); return o.partes.join(' · '); }

  function textosDe(hoja) {
    var L = [];
    (hoja.textos || []).concat(hoja.notas || []).forEach(function (n) { if (n && typeof n.texto === 'string' && n.texto.trim()) L.push({ y: n.y || 0, x: n.x || 0, t: n.texto.trim() }); });
    L.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    return L.map(function (n) { return n.t; }).join('\n');
  }
  function protocoloDe(hoja) {
    var p = hoja.protocolo ? aplanado(hoja.protocolo.json != null ? hoja.protocolo.json : hoja.protocolo) : '';
    var s = hoja.setup ? aplanado(hoja.setup) : '';
    return [p, s].filter(Boolean).join(' · ');
  }
  // entrada del índice a partir de una hoja (conserva la tinta ya reconocida)
  function entradaDe(hoja, previa) {
    var ind = hoja.indiceTinta && typeof hoja.indiceTinta.texto === 'string' ? hoja.indiceTinta : null;
    var firmaAct = firmaTinta(hoja.trazos);
    var tinta = '', firmaT = '';
    if (ind && ind.firma === firmaAct) { tinta = ind.texto; firmaT = ind.firma; }
    else if (previa && previa.firmaTinta === firmaAct && typeof previa.tinta === 'string') { tinta = previa.tinta; firmaT = previa.firmaTinta; }
    return {
      pn: hoja.pn || '', numero: hoja.numero, nombre: hoja.nombre || '',
      texto: textosDe(hoja), protocolo: protocoloDe(hoja), tinta: tinta, firmaTinta: firmaT,
      fecha: hoja.modificada || hoja.fecha || hoja.creada || null
    };
  }

  /* ---- tinta ---- */
  function trazosUtiles(trazos) {
    return (trazos || []).filter(function (t) {
      return t && t.puntos && t.puntos.length >= 2 && t.tipo !== 'resaltador' && !t.forma;
    });
  }
  function firmaTinta(trazos) {
    var u = trazosUtiles(trazos), p = 0;
    for (var i = 0; i < u.length; i++) p += u[i].puntos.length;
    return u.length + ':' + p;
  }
  function cajaDe(t) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (var i = 0; i < t.puntos.length; i++) {
      var p = t.puntos[i];
      if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
      if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
    }
    return { x0: x0, y0: y0, x1: x1, y1: y1, cy: (y0 + y1) / 2, h: y1 - y0 };
  }
  // agrupa trazos por renglón (de arriba abajo; dentro del renglón, de izquierda a derecha y cortando huecos grandes)
  function agruparRenglones(trazos) {
    var u = trazosUtiles(trazos).map(function (t) { return { t: t, b: cajaDe(t) }; });
    if (!u.length) return [];
    var hs = u.map(function (o) { return o.b.h; }).sort(function (a, b) { return a - b; });
    var med = hs[Math.floor(hs.length / 2)];
    var alto = Math.max(30, Math.min(90, med * 1.2));
    u.sort(function (a, b) { return a.b.cy - b.b.cy; });
    var filas = [];
    u.forEach(function (o) {
      var f = filas[filas.length - 1];
      if (f && Math.abs(o.b.cy - f.cy) <= 0.7 * alto) { f.items.push(o); f.cy = (f.cy * (f.items.length - 1) + o.b.cy) / f.items.length; }
      else filas.push({ cy: o.b.cy, items: [o] });
    });
    var res = [];
    filas.forEach(function (f) {
      f.items.sort(function (a, b) { return a.b.x0 - b.b.x0; });
      var cur = [], xmax = -Infinity;
      f.items.forEach(function (o) {
        if (cur.length && o.b.x0 - xmax > 400) { res.push(cur.map(function (q) { return q.t; })); cur = []; xmax = -Infinity; }
        cur.push(o); if (o.b.x1 > xmax) xmax = o.b.x1;
      });
      if (cur.length) res.push(cur.map(function (q) { return q.t; }));
    });
    return res;
  }

  /* ---- buscar ---- */
  var PESOS = { pn: 10, nombre: 8, texto: 4, protocolo: 3, tinta: 3 };
  var ORDEN = ['pn', 'nombre', 'texto', 'protocolo', 'tinta'];

  function contar(hay, w) {
    var n = 0, i = hay.indexOf(w);
    while (i >= 0 && n < 20) { n++; i = hay.indexOf(w, i + w.length); }
    return n;
  }
  function puntuar(ws, e) {
    var campos = { pn: norm(e.pn), nombre: norm(e.nombre), texto: norm(e.texto), protocolo: norm(e.protocolo), tinta: norm(e.tinta) };
    var total = 0, mejor = null;
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i], ok = false;
      for (var j = 0; j < ORDEN.length; j++) {
        var c = ORDEN[j], hay = campos[c], pos = hay.indexOf(w);
        if (pos < 0) continue;
        ok = true;
        var p = PESOS[c] * (1 + Math.min(contar(hay, w), 5) * 0.2);
        if (hay === w) p += 10;                                         // coincide todo el campo (p. ej. número de parte exacto)
        else if (pos === 0 || /[^a-z0-9ñ]/.test(hay.charAt(pos - 1))) p += 2;   // empieza una palabra
        total += p;
        if (!mejor || (c !== 'pn' && c !== 'nombre' && ORDEN.indexOf(c) < ORDEN.indexOf(mejor))) { if (c !== 'pn' && c !== 'nombre') mejor = c; }
      }
      if (!ok) return null;                                             // todas las palabras deben aparecer
    }
    return { puntaje: total, campo: mejor };
  }

  // fragmento de ~110 caracteres alrededor de la primera coincidencia, con rangos a resaltar
  function fragmento(texto, ws, ancho) {
    ancho = ancho || 110;
    texto = String(texto || '').replace(/\s*\n\s*/g, ' ⏎ ');
    var n = norm(texto), ini = -1;
    for (var i = 0; i < ws.length; i++) { var p = n.indexOf(ws[i]); if (p >= 0 && (ini < 0 || p < ini)) ini = p; }
    if (ini < 0) ini = 0;
    var a = Math.max(0, ini - Math.floor(ancho / 3)), b = Math.min(texto.length, a + ancho);
    if (a > 0) { var sp = texto.indexOf(' ', a); if (sp >= 0 && sp < ini) a = sp + 1; }
    var frag = texto.slice(a, b), nf = n.slice(a, b), rangos = [];
    ws.forEach(function (w) {
      var k = nf.indexOf(w);
      while (k >= 0) { rangos.push([k, k + w.length]); k = nf.indexOf(w, k + w.length); }
    });
    rangos.sort(function (x, y) { return x[0] - y[0]; });
    var uni = [];
    rangos.forEach(function (r) { var u = uni[uni.length - 1]; if (u && r[0] <= u[1]) u[1] = Math.max(u[1], r[1]); else uni.push(r.slice()); });
    return { texto: frag, rangos: uni, pre: a > 0, post: b < texto.length };
  }

  /* busca en el índice → [{pn, libro, items:[{pn,numero,nombre,puntaje,campo,frag}]}] ordenado por mejor puntaje */
  function buscarEn(indice, consulta, limite) {
    var ws = palabras(consulta);
    if (!ws.length) return [];
    var hits = [];
    Object.keys(indice || {}).forEach(function (k) {
      var e = indice[k], r = puntuar(ws, e);
      if (!r) return;
      var campo = r.campo, fuente = campo ? e[campo] : (e.nombre || e.pn);
      hits.push({ pn: e.pn, numero: e.numero, nombre: e.nombre, puntaje: r.puntaje, campo: campo, frag: campo ? fragmento(fuente, ws) : null });
    });
    hits.sort(function (a, b) { return b.puntaje - a.puntaje || String(a.pn).localeCompare(String(b.pn)) || a.numero - b.numero; });
    hits = hits.slice(0, limite || 80);
    var grupos = [], mapa = {};
    hits.forEach(function (h) {
      var k = norm(h.pn), g = mapa[k];
      if (!g) { g = mapa[k] = { pn: h.pn, mejor: h.puntaje, items: [] }; grupos.push(g); }
      g.items.push(h);
    });
    return grupos;
  }

  var puro = {
    norm: norm, palabras: palabras, textosDe: textosDe, protocoloDe: protocoloDe, entradaDe: entradaDe,
    firmaTinta: firmaTinta, agruparRenglones: agruparRenglones, puntuar: puntuar, fragmento: fragmento, buscarEn: buscarEn, aplanado: aplanado
  };

  /* ================= Con DOM y base de datos ================= */

  var app = null, idx = null, cargando = null, cadena = Promise.resolve();
  var ui = null, tBus = null, reindexando = false;

  function claveDe(pn, numero) {
    var p = app && app.clavePN ? app.clavePN(pn) : String(pn || '').trim().toLowerCase();
    return p + '|' + numero;
  }
  function cargarIdx() {
    if (idx) return Promise.resolve(idx);
    if (!cargando) cargando = Promise.resolve(app.idbGet('ajustes', CLAVE_IDX)).then(function (v) { idx = v && typeof v === 'object' ? v : {}; return idx; }, function () { idx = {}; return idx; });
    return cargando;
  }
  function guardarIdx() {
    cadena = cadena.then(function () { return app.idbPut('ajustes', CLAVE_IDX, idx); }).catch(function () { /* se reintenta en el próximo cambio */ });
    return cadena;
  }

  // mete (o reemplaza) una hoja en el índice
  function actualizar(hoja) {
    if (!app || !hoja || hoja.numero == null) return Promise.resolve();
    return cargarIdx().then(function () {
      var k = claveDe(hoja.pn, hoja.numero);
      idx[k] = entradaDe(hoja, idx[k]);
      return guardarIdx();
    });
  }
  function quitar(pn, numero) {
    if (!app) return Promise.resolve();
    return cargarIdx().then(function () { delete idx[claveDe(pn, numero)]; return guardarIdx(); });
  }

  // reconoce la tinta de la hoja (si cambió) y la deja en hoja.indiceTinta = {firma, texto}. Nunca lanza: sin internet devuelve null.
  async function indexarHoja(hoja) {
    try {
      if (!hoja || !global.Escritura || !global.Escritura.reconocer) return null;
      var firma = firmaTinta(hoja.trazos);
      if (hoja.indiceTinta && hoja.indiceTinta.firma === firma) return hoja.indiceTinta;
      var filas = agruparRenglones(hoja.trazos).slice(0, 60), L = [];
      if (!filas.length) { hoja.indiceTinta = { firma: firma, texto: '' }; return hoja.indiceTinta; }
      for (var i = 0; i < filas.length; i++) {
        var t = await global.Escritura.reconocer(filas[i], { modo: 'texto' });
        t = String(t || '').replace(/\s+/g, ' ').trim();
        if (t) L.push(t);
      }
      hoja.indiceTinta = { firma: firma, texto: L.join('\n') };
      return hoja.indiceTinta;
    } catch (e) { return null; }       // sin internet: se intenta en el próximo guardado
  }

  // gancho para después de guardar: índice de texto al instante, tinta después sin bloquear
  function alGuardar(hoja) {
    if (!app || !hoja) return Promise.resolve();
    return actualizar(hoja).then(function () {
      var f = firmaTinta(hoja.trazos);
      if (!trazosUtiles(hoja.trazos).length || (hoja.indiceTinta && hoja.indiceTinta.firma === f)) return null;
      return indexarHoja(hoja).then(function (r) { return r ? actualizar(hoja) : null; });
    }).catch(function () { /* no estorba al guardado */ });
  }

  async function reindexarTodo(conTinta, progreso) {
    if (reindexando) return;
    reindexando = true;
    var nuevo = {}, hechas = 0, sinNet = false;
    try {
      await cargarIdx();
      var libros = await app.listarLibros();
      var lista = [];
      for (var i = 0; i < libros.length; i++) {
        var pags = await app.listarPaginasInfo(libros[i].pn);
        pags.forEach(function (p) { lista.push({ pn: libros[i].pn, numero: p.numero }); });
      }
      for (var j = 0; j < lista.length; j++) {
        var it = lista[j];
        if (progreso) progreso(j, lista.length, it.pn);
        try {
          var h = await app.leerPagina(it.pn, it.numero);
          if (!h.pn) h.pn = it.pn;
          if (h.numero == null) h.numero = it.numero;
          var k = claveDe(h.pn, h.numero);
          if (conTinta && !sinNet && trazosUtiles(h.trazos).length) {
            var previa = idx[k], f = firmaTinta(h.trazos);
            if (!(h.indiceTinta && h.indiceTinta.firma === f) && !(previa && previa.firmaTinta === f)) {
              var r = await indexarHoja(h);
              if (!r) sinNet = true;
            }
          }
          nuevo[k] = entradaDe(h, idx[k]);
          hechas++;
        } catch (e) { /* una hoja dañada no detiene lo demás */ }
      }
      idx = nuevo;
      await guardarIdx();
    } finally { reindexando = false; }
    return { hojas: hechas, sinInternet: sinNet };
  }

  function buscar(q) { return cargarIdx().then(function (i) { return buscarEn(i, q); }); }

  /* ---------- Interfaz ---------- */
  var CSS = [
    '.bus-ov{position:fixed;inset:0;z-index:100000;background:#f1f5f9;display:none;flex-direction:column;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0f172a}',
    '.bus-ov.on{display:flex}.bus-ov *{box-sizing:border-box}',
    '.bus-top{display:flex;gap:10px;align-items:center;padding:12px 14px;background:#fff;border-bottom:1px solid rgba(15,23,42,.1)}',
    '.bus-in{flex:1;min-width:0;height:54px;padding:0 16px;font:inherit;font-size:22px;border:2px solid #cbd5e1;border-radius:14px;background:#fff;color:#0f172a;outline:none}',
    '.bus-in:focus{border-color:#2f6fed}',
    '.bus-btn{min-width:44px;min-height:44px;padding:0 16px;border:1px solid rgba(15,23,42,.12);border-radius:12px;background:#f8fafc;color:#0f172a;font:inherit;font-size:16px;cursor:pointer;touch-action:manipulation}',
    '.bus-btn:active{background:#e2e8f0}.bus-btn[disabled]{opacity:.5}',
    '.bus-btn.az{background:#2f6fed;border-color:#2f6fed;color:#fff;font-weight:600}',
    '.bus-est{padding:8px 18px;font-size:14px;color:#64748b;display:flex;gap:12px;align-items:center;flex-wrap:wrap}',
    '.bus-lista{flex:1;overflow:auto;padding:4px 14px 24px;-webkit-overflow-scrolling:touch}',
    '.bus-lib{background:#fff;border-radius:16px;box-shadow:0 1px 4px rgba(15,23,42,.1);margin:10px 0;overflow:hidden}',
    '.bus-lib>h3{margin:0;padding:12px 16px;font-size:17px;background:#eef3fe;color:#1d4ed8}',
    '.bus-res{display:block;width:100%;min-height:56px;text-align:left;padding:10px 16px;border:0;border-top:1px solid #e2e8f0;background:#fff;font:inherit;color:inherit;cursor:pointer;touch-action:manipulation}',
    '.bus-res:active{background:#eef3fe}',
    '.bus-tit{font-size:16px;font-weight:600}',
    '.bus-fr{font-size:15px;color:#475569;margin-top:3px;overflow-wrap:anywhere}',
    '.bus-fr b{font-size:12px;color:#2f6fed;margin-right:6px;font-weight:600}',
    '.bus-fr mark{background:#fde68a;color:#0f172a;border-radius:3px;padding:0 1px}',
    '.bus-vacio{padding:40px 16px;text-align:center;color:#64748b;font-size:17px}'
  ].join('');
  var ETQ = { texto: 'Texto', protocolo: 'Protocolo', tinta: 'A mano' };

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function construir() {
    if (ui) return ui;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var ov = el('div', 'bus-ov'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Buscar en todo');
    var top = el('div', 'bus-top');
    var inp = el('input', 'bus-in'); inp.type = 'search'; inp.placeholder = 'Buscar parte, hoja, texto o lo escrito a mano…';
    inp.setAttribute('autocomplete', 'off'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('spellcheck', 'false'); inp.setAttribute('enterkeyhint', 'search');
    var bRe = el('button', 'bus-btn', 'Reindexar todo'); bRe.type = 'button';
    var bCe = el('button', 'bus-btn az', 'Cerrar'); bCe.type = 'button';
    top.appendChild(inp); top.appendChild(bRe); top.appendChild(bCe);
    var est = el('div', 'bus-est');
    var lista = el('div', 'bus-lista');
    ov.appendChild(top); ov.appendChild(est); ov.appendChild(lista);
    document.body.appendChild(ov);
    inp.addEventListener('input', function () { clearTimeout(tBus); tBus = setTimeout(pintar, 150); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { clearTimeout(tBus); pintar(); } });
    bCe.addEventListener('click', cerrar);
    bRe.addEventListener('click', function () { reindexarUI(true); });
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); cerrar(); } });
    ui = { ov: ov, inp: inp, est: est, lista: lista, bRe: bRe };
    return ui;
  }

  function conMarcas(cont, f) {
    var t = f.texto, pos = 0;
    if (f.pre) cont.appendChild(document.createTextNode('…'));
    f.rangos.forEach(function (r) {
      if (r[0] > pos) cont.appendChild(document.createTextNode(t.slice(pos, r[0])));
      var m = document.createElement('mark'); m.textContent = t.slice(r[0], r[1]); cont.appendChild(m); pos = r[1];
    });
    if (pos < t.length) cont.appendChild(document.createTextNode(t.slice(pos)));
    if (f.post) cont.appendChild(document.createTextNode('…'));
  }

  async function pintar() {
    if (!ui) return;
    var q = ui.inp.value, L = ui.lista;
    await cargarIdx();
    var n = Object.keys(idx).length;
    ui.est.textContent = n ? n + (n === 1 ? ' hoja indexada' : ' hojas indexadas') : 'Todavía no hay hojas indexadas.';
    L.textContent = '';
    if (!palabras(q).length) { L.appendChild(el('div', 'bus-vacio', n ? 'Escriba lo que busca: un número de parte, una palabra de una nota…' : 'Toque «Reindexar todo» para preparar la búsqueda.')); return; }
    var grupos = buscarEn(idx, q);
    if (!grupos.length) { L.appendChild(el('div', 'bus-vacio', 'No se encontró «' + q.trim() + '».')); return; }
    grupos.forEach(function (g) {
      var caja = el('div', 'bus-lib'); caja.appendChild(el('h3', null, g.pn || '(sin número de parte)'));
      g.items.forEach(function (h) {
        var b = el('button', 'bus-res'); b.type = 'button';
        b.appendChild(el('div', 'bus-tit', (h.pn || '—') + ' · ' + (h.nombre || 'Hoja ' + h.numero)));
        if (h.frag) {
          var fr = el('div', 'bus-fr'); fr.appendChild(el('b', null, ETQ[h.campo] || ''));
          conMarcas(fr, h.frag); b.appendChild(fr);
        }
        b.addEventListener('click', function () { cerrar(); app.abrirPagina(h.pn, h.numero); });
        caja.appendChild(b);
      });
      L.appendChild(caja);
    });
  }

  async function reindexarUI(conTinta) {
    if (reindexando || !ui) return;
    ui.bRe.disabled = true;
    try {
      var r = await reindexarTodo(conTinta, function (i, n, pn) { ui.est.textContent = 'Indexando ' + (i + 1) + ' de ' + n + ' · ' + pn + '…'; });
      if (r && r.sinInternet && app.toast) app.toast('Sin internet: lo escrito a mano se indexará en otro guardado');
    } catch (e) { if (app.toast) app.toast('No se pudo reindexar: ' + (e && e.message || e), 5000); }
    ui.bRe.disabled = false;
    pintar();
  }

  async function abrir() {
    if (!app) return;
    construir(); ui.ov.classList.add('on');
    ui.inp.focus(); ui.inp.select();
    await cargarIdx();
    if (!Object.keys(idx).length && !reindexando) reindexarUI(false);   // primera vez: solo texto, sin internet
    else pintar();
  }
  function cerrar() { if (ui) { ui.ov.classList.remove('on'); ui.inp.blur(); } }
  function abierto() { return !!(ui && ui.ov.classList.contains('on')); }

  /* app: { idbGet, idbPut, listarLibros, listarPaginasInfo, leerPagina, abrirPagina, toast, clavePN? } */
  function init(a) {
    app = a;
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); abrir(); }
    });
  }

  global.Buscar = {
    init: init, abrir: abrir, cerrar: cerrar, abierto: abierto,
    actualizar: actualizar, quitar: quitar, alGuardar: alGuardar, indexarHoja: indexarHoja,
    reindexarTodo: reindexarTodo, buscar: buscar, _puro: puro
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.Buscar;
})(typeof window !== 'undefined' ? window : globalThis);
