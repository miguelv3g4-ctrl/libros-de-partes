// Biblioteca de libros: portadas, hojas con estado, portada e índice para el PDF unido.
// JS puro, sin dependencias. Exporta window.Biblioteca (y module.exports en Node, solo la lógica pura).
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var ESTADOS = [
    { k: 'pendiente', t: 'Pendiente', c: '#6b7280', f: '#eceef1' },
    { k: 'revision', t: 'En revisión', c: '#b45309', f: '#fdf0d5' },
    { k: 'aprobada', t: 'Aprobada', c: '#15803d', f: '#dcf5e4' },
    { k: 'rechazada', t: 'Rechazada', c: '#b91c1c', f: '#fde2e2' }
  ];
  // paleta propia: 8 colores sobrios para las portadas
  var PALETA = ['#2F5D8A', '#3F7D6B', '#7A4E8C', '#A5573A', '#5B6B7A', '#8A6D2F', '#9A3F55', '#3F6E7D'];

  function estadoDe(h) {
    var k = h && h.estado;
    for (var i = 0; i < ESTADOS.length; i++) if (ESTADOS[i].k === k) return ESTADOS[i];
    return ESTADOS[0];
  }
  function claveDe(pn) { return String(pn || '').trim().toLowerCase(); }
  // color estable por número de parte (hash simple, no depende de mayúsculas ni espacios)
  function colorPN(pn) {
    var s = claveDe(pn), h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return PALETA[h % PALETA.length];
  }
  function fechaCorta(d) {
    d = d instanceof Date ? d : new Date(d);
    if (isNaN(d)) return '';
    return (d.getDate() < 10 ? '0' : '') + d.getDate() + MESES[d.getMonth()] + ('0' + (d.getFullYear() % 100)).slice(-2);
  }
  function fechaLarga(d) {
    d = d instanceof Date ? d : new Date(d);
    if (isNaN(d)) return '';
    return d.getDate() + ' de ' + ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][d.getMonth()] + ' de ' + d.getFullYear();
  }
  function vv(c) {
    if (c == null) return '';
    if (typeof c === 'object') return c.v != null ? String(c.v) : (c.valor != null ? String(c.valor) : '');
    return String(c);
  }
  function util(c) {
    var s = vv(c).trim();
    return (!s || /^(no encontrado|no indicado)\.?$/i.test(s)) ? '' : s;
  }
  // datos de portada que salen del protocolo (cara B) de una hoja: {cliente, molde, plano}
  function datosProtocolo(prot) {
    var f = prot && (prot.json || prot);
    if (!f || typeof f !== 'object') return null;
    var plano = util(f.plano), rev = util(f.revision_plano);
    var o = {
      cliente: util(f.cliente) || util(f.numero_parte_cliente),
      molde: util(f.numero_molde_cliente) || util(f.molde),
      plano: plano ? plano + (rev ? ' rev ' + rev : '') : ''
    };
    return (o.cliente || o.molde || o.plano) ? o : null;
  }
  function contarEstados(hojas) {
    var c = { pendiente: 0, revision: 0, aprobada: 0, rechazada: 0 };
    (hojas || []).forEach(function (h) { c[estadoDe(h).k]++; });
    return c;
  }
  // texto buscable de un libro
  function textoLibro(l) { return [l.pn, l.cliente, l.molde, l.plano].join(' ').toLowerCase(); }
  function filtrar(libros, q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return libros.slice();
    var ps = q.split(/\s+/);
    return libros.filter(function (l) { var t = textoLibro(l); return ps.every(function (p) { return t.indexOf(p) >= 0; }); });
  }
  function ordenar(libros, modo) {
    var a = libros.slice();
    if (modo === 'pn') a.sort(function (x, y) { return String(x.pn).localeCompare(String(y.pn), 'es', { numeric: true, sensitivity: 'base' }); });
    else a.sort(function (x, y) { return (y.ultima || 0) - (x.ultima || 0) || String(x.pn).localeCompare(String(y.pn), 'es', { numeric: true }); });
    return a;
  }
  // resumen de un libro a partir de sus hojas [{numero,nombre,fecha,estado,protocolo}]
  function resumenLibro(pn, hojas) {
    var r = { pn: pn, hojas: hojas.length, cliente: '', molde: '', plano: '', primera: 0, ultima: 0, estados: contarEstados(hojas) };
    hojas.forEach(function (h) {
      var t = h.fecha ? new Date(h.fecha).getTime() : 0;
      if (t && (!r.primera || t < r.primera)) r.primera = t;
      if (t > r.ultima) r.ultima = t;
      if (!r.cliente && !r.molde) { var d = datosProtocolo(h.protocolo); if (d) { r.cliente = d.cliente; r.molde = d.molde; r.plano = d.plano; } }
    });
    return r;
  }
  // filas del índice: número de página del PDF = portada(1) + páginas de índice + hojas anteriores
  function filasIndice(paginas, nIndices) {
    var pag = 1 + (nIndices || 1) + 1, out = [];
    (paginas || []).forEach(function (p, i) {
      var n = p.pagina != null ? p.pagina : pag;
      out.push({ n: i + 1, nombre: p.nombre || ('Hoja ' + (i + 1)), fecha: p.fecha ? fechaCorta(p.fecha) : '', estado: estadoDe(p).t, estadoK: estadoDe(p).k, pagina: n });
      pag += Math.max(1, p.paginasPdf || 1);
    });
    return out;
  }
  var POR_INDICE = 32;      // filas por página de índice
  function trocear(filas, n) { var o = []; for (var i = 0; i < filas.length; i += n) o.push(filas.slice(i, i + n)); return o.length ? o : [[]]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var Logica = {
    ESTADOS: ESTADOS, PALETA: PALETA, estadoDe: estadoDe, colorPN: colorPN, fechaCorta: fechaCorta, fechaLarga: fechaLarga,
    datosProtocolo: datosProtocolo, contarEstados: contarEstados, filtrar: filtrar, ordenar: ordenar,
    resumenLibro: resumenLibro, filasIndice: filasIndice, trocear: trocear, POR_INDICE: POR_INDICE
  };

  /* =================== Interfaz (solo en el navegador) =================== */
  var Biblioteca = { logica: Logica };
  if (global && global.document) (function () {
    var doc = global.document;
    var app = null, raiz = null, cuerpo = null, estado = { vista: 'lista', modo: 'cuadricula', orden: 'recientes', q: '', pn: null };
    var cache = {};          // clave PN -> resumen + hojas
    var urls = [], tok = 0, cssPuesto = false;

    var CSS = '' +
      '#bib-raiz{position:fixed;inset:0;z-index:100;display:none;flex-direction:column;background:linear-gradient(160deg,#f8f5ef 0%,#efeadf 100%);color:#1f2430;font-family:system-ui,"Segoe UI",Roboto,sans-serif;font-size:16px}' +
      '#bib-raiz *{box-sizing:border-box}' +
      '.bib-cab{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 16px;background:rgba(255,255,255,.85);border-bottom:1px solid rgba(15,23,42,.08)}' +
      '.bib-cab h2{margin:0;font-size:22px;font-weight:600;flex:1 1 140px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.bib-btn{min-height:44px;min-width:44px;padding:0 16px;border-radius:14px;border:1px solid rgba(15,23,42,.12);background:#fff;color:#1f2430;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation;display:inline-flex;align-items:center;justify-content:center;gap:6px}' +
      '.bib-btn.az{background:#2F6FED;border-color:#2F6FED;color:#fff}' +
      '.bib-btn.sel{background:#e6eeff;border-color:#2F6FED;color:#1d4fb8}' +
      '.bib-btn:active{transform:scale(.97)}' +
      '.bib-bus{flex:2 1 220px;min-height:44px;border-radius:14px;border:1px solid rgba(15,23,42,.14);padding:0 14px;font:inherit;background:#fff;color:#1f2430}' +
      '.bib-barra{display:flex;flex-wrap:wrap;gap:8px;padding:10px 16px;align-items:center}' +
      '.bib-cuerpo{flex:1 1 auto;overflow:auto;padding:8px 16px 28px;-webkit-overflow-scrolling:touch;touch-action:pan-y}' +
      '.bib-rej{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:18px}' +
      '.bib-lista{display:flex;flex-direction:column;gap:10px}' +
      '.bib-vacio{padding:48px 16px;text-align:center;color:#5f6877}' +
      /* portada de cuaderno */
      '.bib-libro{position:relative;display:flex;flex-direction:column;border:0;padding:0;background:none;text-align:left;font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;transition:transform 150ms}' +
      '.bib-libro:active{transform:scale(.98)}' +
      '.bib-tapa{position:relative;border-radius:6px 16px 16px 6px;min-height:230px;padding:16px 14px 12px 26px;color:#fff;display:flex;flex-direction:column;gap:6px;box-shadow:0 1px 2px rgba(15,23,42,.1),0 10px 24px rgba(30,30,50,.18);overflow:hidden}' +
      '.bib-tapa:before{content:"";position:absolute;left:0;top:0;bottom:0;width:14px;background:rgba(0,0,0,.22)}' +
      '.bib-tapa:after{content:"";position:absolute;left:14px;top:0;bottom:0;width:2px;background:rgba(255,255,255,.18)}' +
      '.bib-etq{background:rgba(255,255,255,.94);color:#1f2430;border-radius:8px;padding:8px 10px;margin-top:2px}' +
      '.bib-pn{font-size:22px;font-weight:700;line-height:26px;word-break:break-word}' +
      '.bib-sub{font-size:13px;line-height:17px;color:#5f6877;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.bib-mini{margin-top:auto;height:84px;border-radius:6px;background:rgba(255,255,255,.18) center top/cover no-repeat}' +
      '.bib-meta{font-size:13px;opacity:.95}' +
      '.bib-chips{display:flex;flex-wrap:wrap;gap:4px}' +
      '.bib-chip{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:700;line-height:18px}' +
      /* lista */
      '.bib-fila{display:flex;align-items:center;gap:12px;padding:10px 12px;background:#fff;border-radius:14px;box-shadow:0 1px 2px rgba(15,23,42,.06);border:0;font:inherit;color:inherit;text-align:left;cursor:pointer;min-height:56px;width:100%}' +
      '.bib-lomo{width:12px;align-self:stretch;border-radius:4px;flex:none}' +
      '.bib-fila .bib-pn{font-size:18px;flex:0 1 200px}' +
      '.bib-fila .bib-sub{flex:1 1 auto}' +
      /* hojas */
      '.bib-hoja{position:relative;background:#fff;border-radius:16px;padding:10px;box-shadow:0 1px 2px rgba(15,23,42,.06),0 8px 20px rgba(30,30,50,.1);display:flex;flex-direction:column;gap:8px}' +
      '.bib-img{height:200px;border-radius:10px;background:#f3f1ea center top/cover no-repeat;border:1px solid rgba(15,23,42,.08);cursor:pointer;touch-action:manipulation}' +
      '.bib-hn{font-weight:600;font-size:15px;line-height:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.bib-est{min-height:44px;border-radius:12px;border:0;font:inherit;font-weight:700;cursor:pointer;touch-action:manipulation;display:flex;align-items:center;justify-content:center;gap:6px}' +
      /* menú de estado */
      '.bib-vel{position:fixed;inset:0;z-index:110;background:rgba(15,20,30,.3);display:flex;align-items:center;justify-content:center;padding:16px}' +
      '.bib-menu{background:#fff;border-radius:18px;padding:14px;box-shadow:0 24px 64px rgba(15,20,30,.28);display:flex;flex-direction:column;gap:8px;min-width:240px;max-width:100%}' +
      '.bib-menu h3{margin:0 0 4px;font-size:16px;font-weight:600;color:#5f6877}' +
      '.bib-menu .bib-est{min-height:52px;justify-content:flex-start;padding:0 16px}' +
      '.bib-pto{width:14px;height:14px;border-radius:50%;flex:none;background:currentColor}';

    function ponerCss() {
      if (cssPuesto) return;
      var s = doc.createElement('style'); s.id = 'bib-css'; s.textContent = CSS; doc.head.appendChild(s); cssPuesto = true;
    }
    function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
    function soltarUrls() { urls.forEach(function (u) { if (/^blob:/.test(u)) { try { URL.revokeObjectURL(u); } catch (e) { /* nada */ } } }); urls = []; }
    function aviso(t, ms) { try { if (app && app.toast) app.toast(t, ms); } catch (e) { /* nada */ } }
    function fondoMini(div, u) { urls.push(u); div.style.backgroundImage = 'url("' + u + '")'; }
    function chipEstado(e, n) {
      return '<span class="bib-chip" style="background:' + e.f + ';color:' + e.c + '">' + n + ' ' + e.t.toLowerCase() + '</span>';
    }

    /* ---- datos ---- */
    async function cargarLibro(pn, fuerza) {
      var k = claveDe(pn);
      if (cache[k] && !fuerza) return cache[k];
      var info = await app.listarPaginasInfo(pn), hojas = [];
      for (var i = 0; i < info.length; i++) {
        var h = null;
        try { h = await app.leerPagina(pn, info[i].numero); } catch (e) { /* se muestra sin datos */ }
        hojas.push({
          numero: info[i].numero, nombre: (h && h.nombre) || info[i].nombre, fecha: h && (h.fecha || h.creada) || null,
          estado: h && h.estado || 'pendiente', protocolo: h && h.protocolo ? { json: h.protocolo.json } : null
        });
      }
      var r = resumenLibro(pn, hojas); r.lista = hojas;
      cache[k] = r;
      return r;
    }

    /* ---- vistas ---- */
    function cabecera(titulo, atras) {
      var cab = el('div', 'bib-cab');
      if (atras) { var a = el('button', 'bib-btn', '‹ Libros'); a.addEventListener('click', function () { estado.vista = 'lista'; pintar(); }); cab.appendChild(a); }
      if (global.Secciones && global.Secciones.volverBitacora) cab.appendChild(global.Secciones.volverBitacora(atras ? estado.pn : '', cerrar, 'bib-btn'));
      if (atras && global.Secciones && global.Secciones.botonCerrar) { var bcs = global.Secciones.botonCerrar('notas', estado.pn, 'bib-btn'); if (bcs) cab.appendChild(bcs); }
      if (atras && global.Secciones && global.Secciones.interruptor) { var sws = global.Secciones.interruptor('notas', estado.pn, cerrar); if (sws) cab.appendChild(sws); }
      cab.appendChild(el('h2', '', esc(titulo)));
      return cab;
    }
    function cerrar() { tok++; soltarUrls(); if (raiz) raiz.style.display = 'none'; }

    async function pintar() {
      var mio = ++tok;
      soltarUrls();
      raiz.innerHTML = '';
      cuerpo = el('div', 'bib-cuerpo');
      if (estado.vista === 'libro') await pintarLibro(mio); else await pintarLista(mio);
    }

    async function pintarLista(mio) {
      var cab = cabecera('Biblioteca');
      var bus = el('input', 'bib-bus'); bus.type = 'search'; bus.placeholder = 'Buscar por número de parte o cliente'; bus.value = estado.q;
      var bOrd = el('button', 'bib-btn', estado.orden === 'pn' ? 'Orden: A-Z' : 'Orden: recientes');
      var bVista = el('button', 'bib-btn', estado.modo === 'lista' ? 'Ver cuadrícula' : 'Ver lista');
      var bX = el('button', 'bib-btn az', 'Cerrar');
      cab.appendChild(bus); cab.appendChild(bOrd); cab.appendChild(bVista); cab.appendChild(bX);
      bX.addEventListener('click', global.Secciones && global.Secciones.cerrarA ? global.Secciones.cerrarA(cerrar) : cerrar);
      bOrd.addEventListener('click', function () { estado.orden = estado.orden === 'pn' ? 'recientes' : 'pn'; bOrd.textContent = estado.orden === 'pn' ? 'Orden: A-Z' : 'Orden: recientes'; repintar(); });
      bVista.addEventListener('click', function () { estado.modo = estado.modo === 'lista' ? 'cuadricula' : 'lista'; bVista.textContent = estado.modo === 'lista' ? 'Ver cuadrícula' : 'Ver lista'; repintar(); });
      var libros = [];
      raiz.appendChild(cab); raiz.appendChild(cuerpo);
      cuerpo.innerHTML = '<div class="bib-vacio">Cargando…</div>';
      try {
        var base = await app.listarLibros();
        if (mio !== tok) return;
        for (var i = 0; i < base.length; i++) libros.push(cache[claveDe(base[i].pn)] || { pn: base[i].pn, hojas: base[i].paginas, cliente: '', molde: '', plano: '', primera: 0, ultima: 0, estados: contarEstados([]), pendienteDatos: true });
      } catch (e) { cuerpo.innerHTML = '<div class="bib-vacio">No se pudo leer la lista: ' + esc(e && e.message || e) + '</div>'; return; }

      function repintar() {
        if (mio !== tok) return;
        soltarUrls();
        var vis = ordenar(filtrar(libros, estado.q), estado.orden);
        cuerpo.innerHTML = '';
        if (!libros.length) { cuerpo.innerHTML = '<div class="bib-vacio">Aún no hay libros. Escriba un número de parte y guarde su primera hoja.</div>'; return; }
        if (!vis.length) { cuerpo.innerHTML = '<div class="bib-vacio">Ningún libro coincide con «' + esc(estado.q) + '».</div>'; return; }
        var cont = el('div', estado.modo === 'lista' ? 'bib-lista' : 'bib-rej');
        cuerpo.appendChild(cont);
        vis.forEach(function (l) { cont.appendChild(estado.modo === 'lista' ? filaLibro(l) : portada(l)); });
        cargarMiniaturas(vis, cont, mio);
      }
      bus.addEventListener('input', function () { estado.q = bus.value; repintar(); });
      repintar();
      // completa datos (cliente, estados, fecha) libro por libro, sin bloquear
      for (var j = 0; j < libros.length; j++) {
        if (mio !== tok) return;
        if (!libros[j].pendienteDatos) continue;
        try { var r = await cargarLibro(libros[j].pn); if (mio !== tok) return; libros[j] = r; } catch (e) { /* queda sin datos */ }
        if (mio === tok && (j % 4 === 3 || j === libros.length - 1) && doc.activeElement !== bus) repintar();
      }
      if (mio === tok && doc.activeElement !== bus) repintar();
    }

    function sub(l) {
      var p = [];
      if (l.cliente) p.push(l.cliente);
      if (l.molde) p.push('Molde ' + l.molde);
      return p.join(' · ');
    }
    function chips(l) {
      return ESTADOS.map(function (e) { return l.estados && l.estados[e.k] ? chipEstado(e, l.estados[e.k]) : ''; }).join('');
    }
    function portada(l) {
      var b = el('button', 'bib-libro');
      var f = l.ultima ? 'Última hoja ' + fechaCorta(l.ultima) : '';
      b.innerHTML = '<div class="bib-tapa" style="background:' + colorPN(l.pn) + '">' +
        '<div class="bib-etq"><div class="bib-pn">' + esc(l.pn) + '</div><div class="bib-sub">' + (esc(sub(l)) || '&nbsp;') + '</div></div>' +
        '<div class="bib-mini"></div>' +
        '<div class="bib-meta">' + l.hojas + ' hoja' + (l.hojas === 1 ? '' : 's') + (f ? ' · ' + f : '') + '</div>' +
        '<div class="bib-chips">' + chips(l) + '</div></div>';
      b.addEventListener('click', function () { estado.vista = 'libro'; estado.pn = l.pn; pintar(); });
      b._pn = l.pn;
      return b;
    }
    function filaLibro(l) {
      var b = el('button', 'bib-fila');
      b.innerHTML = '<span class="bib-lomo" style="background:' + colorPN(l.pn) + '"></span><span class="bib-pn">' + esc(l.pn) + '</span><span class="bib-sub">' + esc(sub(l)) +
        '</span><span class="bib-meta" style="color:#5f6877;white-space:nowrap">' + l.hojas + ' hoja' + (l.hojas === 1 ? '' : 's') + (l.ultima ? ' · ' + fechaCorta(l.ultima) : '') + '</span><span class="bib-chips">' + chips(l) + '</span>';
      b.addEventListener('click', function () { estado.vista = 'libro'; estado.pn = l.pn; pintar(); });
      return b;
    }
    // miniatura de la primera hoja en la portada (solo en cuadrícula, una por una)
    async function cargarMiniaturas(vis, cont, mio) {
      if (estado.modo === 'lista' || !app.miniatura) return;
      var tarjetas = cont.querySelectorAll('.bib-libro');
      for (var i = 0; i < tarjetas.length; i++) {
        if (mio !== tok) return;
        try {
          var info = await app.listarPaginasInfo(tarjetas[i]._pn);
          if (!info.length) continue;
          var u = await app.miniatura(tarjetas[i]._pn, info[0].numero);
          if (mio !== tok) { if (/^blob:/.test(u)) URL.revokeObjectURL(u); return; }
          fondoMini(tarjetas[i].querySelector('.bib-mini'), u);
        } catch (e) { /* sin miniatura */ }
      }
    }

    async function pintarLibro(mio) {
      var pn = estado.pn;
      var cab = cabecera('Libro ' + pn, true);
      var bUnir = el('button', 'bib-btn az', 'Unir libro');
      var bVal = el('button', 'bib-btn', 'Validación');
      var bX = el('button', 'bib-btn', 'Cerrar');
      cab.appendChild(bUnir); if (global.Validacion) cab.appendChild(bVal); cab.appendChild(bX);
      bVal.addEventListener('click', function () { cerrar(); global.Validacion && global.Validacion.abrir(pn, true); });
      bX.addEventListener('click', global.Secciones && global.Secciones.cerrarA ? global.Secciones.cerrarA(cerrar) : cerrar);
      bUnir.addEventListener('click', function () { try { app.unirLibro(pn); } catch (e) { aviso('No se pudo unir el libro'); } });
      raiz.appendChild(cab); raiz.appendChild(cuerpo);
      cuerpo.innerHTML = '<div class="bib-vacio">Cargando…</div>';
      var r;
      try { r = await cargarLibro(pn, true); } catch (e) { cuerpo.innerHTML = '<div class="bib-vacio">No se pudo leer el libro: ' + esc(e && e.message || e) + '</div>'; return; }
      if (mio !== tok) return;
      if (!r.lista.length) { cuerpo.innerHTML = '<div class="bib-vacio">Este libro no tiene hojas.</div>'; return; }
      cuerpo.innerHTML = '';
      var res = el('div', 'bib-chips', chips(r)); res.style.margin = '6px 0 14px';
      var datos = sub(r); if (datos || r.plano) res.insertAdjacentHTML('afterbegin', '<span class="bib-sub" style="margin-right:8px;align-self:center;white-space:normal">' + esc(datos + (r.plano ? (datos ? ' · ' : '') + 'Plano ' + r.plano : '')) + '</span>');
      cuerpo.appendChild(res);
      var rej = el('div', 'bib-rej'); cuerpo.appendChild(rej);
      r.lista.forEach(function (h) {
        var t = el('div', 'bib-hoja');
        var img = el('div', 'bib-img'); img.setAttribute('role', 'button'); img.setAttribute('aria-label', 'Abrir ' + h.nombre);
        var nom = el('div', 'bib-hn', esc(h.nombre)); nom.title = h.nombre;
        var bE = el('button', 'bib-est');
        function pintarEstado() { var e = estadoDe(h); bE.style.background = e.f; bE.style.color = e.c; bE.innerHTML = '<span class="bib-pto"></span>' + e.t; }
        pintarEstado();
        bE.addEventListener('click', function () {
          menuEstado(h, { pn: pn, alCambiar: function () { pintarEstado(); r.estados = contarEstados(r.lista); res.querySelectorAll('.bib-chip').forEach(function (c) { c.remove(); }); res.insertAdjacentHTML('beforeend', chips(r)); } });
        });
        img.addEventListener('click', function () { cerrar(); app.abrirPagina(pn, h.numero); });
        t.appendChild(img); t.appendChild(nom); t.appendChild(bE);
        rej.appendChild(t);
        if (app.miniatura) app.miniatura(pn, h.numero).then(function (u) { if (mio !== tok) { if (/^blob:/.test(u)) URL.revokeObjectURL(u); return; } fondoMini(img, u); }).catch(function () { /* sin vista previa */ });
      });
    }

    /* ---- menú de estado ---- */
    // hoja: objeto de la hoja (abierta en el editor) o la ficha de la biblioteca ({numero, estado}).
    // opc: {pn, alCambiar(estado)}. Cambia hoja.estado y lo guarda con app.guardarEstado.
    function menuEstado(hoja, opc) {
      opc = opc || {};
      ponerCss();
      var pn = opc.pn || hoja.pn;
      var vel = el('div', 'bib-vel'), m = el('div', 'bib-menu');
      m.appendChild(el('h3', '', 'Estado de «' + esc(hoja.nombre || 'esta hoja') + '»'));
      var actual = estadoDe(hoja).k;
      ESTADOS.forEach(function (e) {
        var b = el('button', 'bib-est', '<span class="bib-pto"></span>' + e.t + (e.k === actual ? ' ✓' : ''));
        b.style.background = e.f; b.style.color = e.c;
        b.addEventListener('click', async function () {
          vel.remove();
          if (e.k === actual) return;
          var antes = hoja.estado;
          hoja.estado = e.k;
          try {
            if (app && app.guardarEstado && hoja.numero != null) await app.guardarEstado(pn, hoja.numero, e.k);
            if (app && app.marcarCambio && !opc.pn) app.marcarCambio(hoja);
            delete cache[claveDe(pn)];
            if (opc.alCambiar) opc.alCambiar(e.k);
            aviso('Estado: ' + e.t);
          } catch (err) { hoja.estado = antes; aviso('No se pudo guardar el estado: ' + (err && err.message || err), 5000); }
        });
        m.appendChild(b);
      });
      var c = el('button', 'bib-btn', 'Cancelar'); c.addEventListener('click', function () { vel.remove(); });
      m.appendChild(c);
      vel.appendChild(m);
      vel.addEventListener('click', function (ev) { if (ev.target === vel) vel.remove(); });
      doc.body.appendChild(vel);
    }

    /* ---- portada e índice para el PDF unido ---- */
    var W = 1240, H = 1754, FONT = 'system-ui, "Segoe UI", Arial, sans-serif';
    function lienzo() { var c = doc.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); return [c, x]; }
    function ajustar(x, txt, max) { txt = String(txt); if (x.measureText(txt).width <= max) return txt; while (txt.length > 1 && x.measureText(txt + '…').width > max) txt = txt.slice(0, -1); return txt + '…'; }
    // paginas: [{numero, nombre, fecha, estado, paginasPdf?, pagina?, hoja?}] en el orden del PDF. info (opcional): {cliente, molde, plano}
    // Devuelve {portada, indice, indices}. La portada es la página 1; los índices las siguientes; las hojas empiezan después.
    function portadaYIndice(pn, paginas, info) {
      paginas = paginas || [];
      var primera = 0, ultima = 0, d = info || null;
      paginas.forEach(function (p) {
        var t = p.fecha ? new Date(p.fecha).getTime() : 0;
        if (t && (!primera || t < primera)) primera = t;
        if (t > ultima) ultima = t;
        if (!d && p.hoja && p.hoja.protocolo) d = datosProtocolo(p.hoja.protocolo);
        if (!d && p.protocolo) d = datosProtocolo(p.protocolo);
      });
      d = d || {};
      // portada
      var P = lienzo(), c = P[0], x = P[1], color = colorPN(pn);
      x.fillStyle = color; x.fillRect(0, 0, W, 520);
      x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(0, 0, 70, H);
      x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
      x.font = '600 34px ' + FONT; x.fillText('LIBRO DE LA PARTE', 150, 200);
      x.font = '700 120px ' + FONT; x.fillText(ajustar(x, pn, W - 240), 150, 340);
      x.font = '28px ' + FONT; x.fillText(fechaLarga(new Date()), 150, 440);
      x.fillStyle = '#1f2430';
      var filas = [['Cliente', d.cliente], ['Molde', d.molde], ['Plano', d.plano], ['Primera hoja', primera ? fechaLarga(primera) : ''], ['Última hoja', ultima ? fechaLarga(ultima) : ''], ['Cantidad de hojas', String(paginas.length)]];
      var y = 680;
      filas.forEach(function (f) {
        x.fillStyle = '#5f6877'; x.font = '600 30px ' + FONT; x.fillText(f[0], 150, y);
        x.fillStyle = '#1f2430'; x.font = '600 44px ' + FONT; x.fillText(ajustar(x, f[1] || '—', W - 150 - 120), 150, y + 56);
        x.fillStyle = 'rgba(15,23,42,.1)'; x.fillRect(150, y + 84, W - 300, 2);
        y += 150;
      });
      // estados en la portada
      var cnt = contarEstados(paginas), cx = 150;
      ESTADOS.forEach(function (e) {
        var t = cnt[e.k] + ' ' + e.t.toLowerCase();
        x.font = '700 26px ' + FONT; var w = x.measureText(t).width + 40;
        x.fillStyle = e.f; x.beginPath(); (x.roundRect ? x.roundRect(cx, H - 150, w, 50, 25) : x.rect(cx, H - 150, w, 50)); x.fill();
        x.fillStyle = e.c; x.fillText(t, cx + 20, H - 114); cx += w + 14;
      });
      // índice(s)
      var trozos = trocear(filasIndice(paginas, 1), POR_INDICE);
      var todas = filasIndice(paginas, trozos.length);           // recalcula el nº de página con la cantidad real de índices
      trozos = trocear(todas, POR_INDICE);
      var indices = trozos.map(function (fl, ix) {
        var I = lienzo(), ic = I[0], g = I[1];
        g.fillStyle = color; g.fillRect(0, 0, W, 14);
        g.fillStyle = '#1f2430'; g.textBaseline = 'alphabetic';
        g.font = '700 48px ' + FONT; g.fillText('Índice' + (trozos.length > 1 ? ' (' + (ix + 1) + '/' + trozos.length + ')' : ''), 80, 120);
        g.font = '28px ' + FONT; g.fillStyle = '#5f6877'; g.fillText('Parte ' + pn, 80, 164);
        var yy = 230;
        g.font = '600 24px ' + FONT; g.fillText('N.º', 80, yy); g.fillText('Hoja', 170, yy); g.fillText('Fecha', 700, yy); g.fillText('Estado', 850, yy); g.fillText('Pág.', 1100, yy);
        g.fillStyle = 'rgba(15,23,42,.25)'; g.fillRect(80, yy + 14, W - 160, 2);
        yy += 58;
        fl.forEach(function (f) {
          g.font = '26px ' + FONT; g.fillStyle = '#1f2430';
          g.fillText(String(f.n), 80, yy); g.fillText(ajustar(g, f.nombre, 500), 170, yy); g.fillText(f.fecha, 700, yy);
          var e = ESTADOS.filter(function (z) { return z.k === f.estadoK; })[0];
          g.fillStyle = e.c; g.beginPath(); g.arc(860, yy - 9, 8, 0, 7); g.fill();
          g.fillStyle = '#1f2430'; g.fillText(f.estado, 882, yy); g.fillText(String(f.pagina), 1100, yy);
          g.fillStyle = 'rgba(15,23,42,.08)'; g.fillRect(80, yy + 14, W - 160, 1);
          yy += 46;
        });
        g.font = '20px ' + FONT; g.fillStyle = '#5f6877'; g.fillText('© IMMD', 80, H - 50);
        return ic;
      });
      return { portada: c, indice: indices[0], indices: indices };
    }

    /* ---- API ---- */
    Biblioteca.init = function (a) {
      app = a; ponerCss();
      if (!raiz) { raiz = el('div'); raiz.id = 'bib-raiz'; doc.body.appendChild(raiz); }
    };
    Biblioteca.abrir = async function (pn) {
      if (!app) return;
      try { if (app.asegurarPermiso) await app.asegurarPermiso(); } catch (e) { /* sigue */ }
      cache = {};
      estado.vista = pn ? 'libro' : 'lista'; estado.pn = pn || null;
      raiz.style.display = 'flex';
      pintar();
    };
    Biblioteca.cerrar = cerrar;
    // llegaron cambios de otro aparato (o se cargó/borró un libro archivado): se vuelve a pintar lo que está abierto
    global.addEventListener('ldp:datos', function (ev) { var b = ev.detail && ev.detail.bases; if (b && b.indexOf('libros-de-partes') >= 0 && raiz && raiz.style.display === 'flex') { cache = {}; pintar(); } });
    Biblioteca.menuEstado = menuEstado;
    Biblioteca.portadaYIndice = portadaYIndice;
    Biblioteca.estados = ESTADOS;
    Biblioteca.estadoDe = estadoDe;
  })();

  if (global) global.Biblioteca = Biblioteca;
  if (typeof module !== 'undefined' && module.exports) module.exports = Biblioteca;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
