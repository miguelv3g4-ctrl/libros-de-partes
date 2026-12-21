// Bitácora: consulta por número de parte (PN). Una pestaña por sección con la versión final de cada documento;
// si la sección está en progreso (o sin empezar) muestra una imagen «En progreso» y pregunta si quiere ir a la sección.
// Es lo primero que aparece al abrir la app. SOLO VER: no guarda nada; la data se llena en cada sección (que siguen igual).
// JS puro, sin dependencias. Exporta window.Bitacora (y module.exports en Node, solo la lógica pura en .logica).
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  // orden de las pestañas (decisión de Miguel); ir = clave de Secciones.ir
  var TABS = [
    { id: 'protocolo', nombre: 'Protocolo', corto: 'Protocolo', ir: 'protocolo', irNombre: 'Protocolo' },
    { id: 'checklist', nombre: 'Checklist', corto: 'Checklist', ir: 'agenda', irNombre: 'Checklist' },
    { id: 'carpetas', nombre: 'Carpetas para Set-Up', corto: 'Carpetas para Set-Up', ir: 'validacion', irNombre: 'Fotos y ZIP' },
    { id: 'setup', nombre: 'Set-Up', corto: 'Set-Up', ir: 'setup', irNombre: 'Set-Up' },
    { id: 'roadmap', nombre: 'Road map', corto: 'Road map', ir: 'roadmap', irNombre: 'Road map' },
    { id: 'notas', nombre: 'Notas de la validación', corto: 'Notas de validación', ir: 'notas', irNombre: 'Notas de la validación' }
  ];

  function claveDe(pn) { return String(pn == null ? '' : pn).trim().replace(/\s+/g, ' ').toLowerCase(); }

  // une los PN de varias fuentes: agrupa por clave normalizada y muestra el primer texto original; orden natural
  function unirPNs(listas) {
    var vistos = {}, out = [];
    (listas || []).forEach(function (lista) {
      (lista || []).forEach(function (pn) {
        var txt = String(pn == null ? '' : pn).trim().replace(/\s+/g, ' ');
        var k = claveDe(txt);
        if (!k || vistos[k]) return;
        vistos[k] = true; out.push({ clave: k, pn: txt });
      });
    });
    out.sort(function (a, b) { return a.pn.localeCompare(b.pn, 'es', { numeric: true, sensitivity: 'base' }); });
    return out;
  }

  // PN por defecto: el último abierto en la Bitácora; si no, el de la validación más reciente sin terminar
  // validaciones = [{pn, modificada, pct}]
  function pnPorDefecto(ultimo, validaciones) {
    var u = String(ultimo == null ? '' : ultimo).trim();
    if (u) return u;
    var c = (validaciones || []).filter(function (v) { return v && String(v.pn || '').trim() && (v.pct == null || v.pct < 100); })
      .sort(function (a, b) { return (b.modificada || 0) - (a.modificada || 0); });
    return c.length ? String(c[0].pn).trim() : '';
  }

  // validación de la Agenda que se muestra para ese PN: la de pct<100 más reciente (por creada, como Agenda.abrirPorPN);
  // si todas están terminadas, la más reciente. avance(v) → {pct}
  function elegirValidacion(vals, pn, avance) {
    var k = claveDe(pn);
    if (!k) return null;
    var mias = (vals || []).filter(function (v) { return claveDe(v && v.pn) === k; });
    if (!mias.length) return null;
    var en = mias.filter(function (v) { return avance(v).pct < 100; }).sort(function (a, b) { return (b.creada || 0) - (a.creada || 0); });
    if (en.length) return en[0];
    return mias.sort(function (a, b) { return (b.modificada || b.creada || 0) - (a.modificada || a.creada || 0); })[0];
  }

  // estado de cada pestaña → 'terminado' | 'progreso' | 'vacio'
  // d.cerrada = marca de tiempo si la sección se cerró a mano (botón «Cerrar sección»): cuenta como terminada
  function estadoPestana(tipo, d) {
    d = d || {};
    if (d.cerrada) return 'terminado';
    switch (tipo) {
      case 'protocolo': return d.fichas > 0 ? (d.faltan && d.faltan.length ? 'progreso' : 'terminado') : 'vacio';   // lo normal: IQ/OQ (o solo OQ) y PQ
      case 'checklist': return !d.existe ? 'vacio' : (d.pct >= 100 ? 'terminado' : 'progreso');
      case 'roadmap': return d.aprobado ? 'terminado' : (d.existe ? 'progreso' : 'vacio');
      case 'setup': return d.imagen ? 'terminado' : (d.hoja ? 'progreso' : 'vacio');
      case 'carpetas':
        if (d.tot > 0 && d.listos >= d.tot) return 'terminado';
        return (d.listos > 0 || d.archivos > 0) ? 'progreso' : 'vacio';
      case 'notas': {
        var e = d.estados || [];
        if (!e.length) return 'vacio';
        return e.every(function (x) { return x === 'aprobada'; }) ? 'terminado' : 'progreso';
      }
    }
    return 'vacio';
  }

  function textoAvance(hechas, total, unidad) {
    var pct = total > 0 ? Math.round(100 * hechas / total) : 0;
    return 'Va ' + hechas + ' de ' + total + (unidad ? ' ' + unidad : '') + ' (' + pct + ' %)';
  }
  function marcaDe(estado) { return estado === 'terminado' ? '✓' : (estado === 'progreso' ? '⏳' : '—'); }
  function estadoDePagina(h) { var e = h && h.estado; return (e === 'revision' || e === 'aprobada' || e === 'rechazada') ? e : 'pendiente'; }

  // modos de la pantalla: 'ver' (pestañas, solo lectura) y 'editar' (tarjetas que abren cada sección)
  function modoValido(m) { return m === 'editar' ? 'editar' : 'ver'; }
  // tarjetas del modo edición, mismo orden que las pestañas; ir = clave de Secciones.ir (o 'notas' → Biblioteca.abrir)
  var TARJETAS = [
    { id: 'protocolo', icono: '📋', nombre: 'Protocolo', ir: 'protocolo' },
    { id: 'checklist', icono: '✅', nombre: 'Checklist', ir: 'agenda' },
    { id: 'carpetas', icono: '📁', nombre: 'Fotos y ZIP (carpetas para Set-Up)', ir: 'validacion' },
    { id: 'setup', icono: '🏭', nombre: 'Hoja de Set-Up', ir: 'setup' },
    { id: 'roadmap', icono: '🗺', nombre: 'Road map', ir: 'roadmap' },
    { id: 'notas', icono: '📝', nombre: 'Notas de la validación (hojas)', ir: 'notas' }
  ];
  // texto corto de avance para cada tarjeta, a partir de los datos livianos
  function textoCorto(tipo, d) {
    d = d || {};
    switch (tipo) {
      case 'protocolo': return d.fichas > 0 ? d.fichas + (d.fichas === 1 ? ' protocolo leído' : ' protocolos leídos') + (d.faltan && d.faltan.length ? ' · falta ' + d.faltan.join(' y ') : '') : 'Sin protocolo';
      case 'checklist': return d.existe ? 'Va ' + (d.pct || 0) + ' %' : 'Sin checklist';
      case 'carpetas': return d.tot > 0 ? d.listos + ' de ' + d.tot + ' puntos' : 'Sin archivos';
      case 'setup': return d.imagen ? 'Imagen guardada' : (d.avance ? d.avance.llenos + ' de ' + d.avance.total + ' casillas' : 'Sin empezar');
      case 'roadmap': return d.aprobado ? 'Aprobado' : (d.existe ? 'Sin aprobar' : 'Sin empezar');
      case 'notas': { var n = (d.infos || []).length; return n ? n + (n === 1 ? ' hoja' : ' hojas') : 'Sin hojas'; }
    }
    return '';
  }

  /* ---- estante de bitácoras (una por número de parte) ---- */
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var PALETA = ['#2F5D8A', '#3F7D6B', '#7A4E8C', '#A5573A', '#5B6B7A', '#8A6D2F', '#9A3F55', '#3F6E7D'];   // la misma de las portadas de la Biblioteca
  function colorPN(pn) {
    var s = String(pn || '').trim().toLowerCase(), h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return PALETA[h % PALETA.length];
  }
  // marca de tiempo (ms) de un número, fecha ISO o Date; 0 si no sirve
  function tsDe(x) {
    if (x == null || x === '') return 0;
    var n = typeof x === 'number' ? x : (x instanceof Date ? x.getTime() : Date.parse(String(x)));
    return isFinite(n) && n > 0 ? n : 0;
  }
  // 18dic26
  function fechaCorta(ms) {
    var t = tsDe(ms); if (!t) return '';
    var d = new Date(t);
    return (d.getDate() < 10 ? '0' : '') + d.getDate() + MESES[d.getMonth()] + ('0' + (d.getFullYear() % 100)).slice(-2);
  }
  // última actividad por PN: listas = [[{pn, ts}]] (hojas, validación, set-up, road map, protocolo) → { clave: ms }
  function actividadPorPN(listas) {
    var out = {};
    (listas || []).forEach(function (l) {
      (l || []).forEach(function (r) {
        var k = claveDe(r && r.pn); if (!k) return;
        var t = tsDe(r.ts);
        if (!(k in out) || t > out[k]) out[k] = t;
      });
    });
    return out;
  }
  // items = [{clave, pn, act}] → copia ordenada: la actividad más reciente primero; empate por PN natural
  function ordenarEstante(items) {
    return (items || []).slice().sort(function (a, b) {
      var d = (b.act || 0) - (a.act || 0);
      return d || String(a.pn).localeCompare(String(b.pn), 'es', { numeric: true, sensitivity: 'base' });
    });
  }
  // bitácoras nuevas creadas con el botón «Nueva bitácora»: [{pn, creada, cliente}]
  function limpiarCliente(c) { return String(c == null ? '' : c).trim().replace(/\s+/g, ' '); }
  function claveCliente(c) { return limpiarCliente(c).toLowerCase(); }
  function limpiarPN(pn) { return String(pn == null ? '' : pn).trim().replace(/\s+/g, ' '); }
  // une dos listas por clave: sin duplicados, conserva la fecha de creación menor, no muta las entradas
  function unirNuevas(a, b) {
    var por = {}, orden = [];
    [a, b].forEach(function (l) {
      (l || []).forEach(function (x) {
        var pn = limpiarPN(x && x.pn), k = claveDe(pn); if (!k) return;
        var c = Number(x.creada) || 0, cl = limpiarCliente(x.cliente);
        if (!por[k]) { por[k] = { pn: pn, creada: c }; if (cl) por[k].cliente = cl; orden.push(k); }
        else {
          if (c && (!por[k].creada || c < por[k].creada)) por[k].creada = c;
          if (cl) por[k].cliente = cl;
        }
      });
    });
    return orden.map(function (k) { return por[k]; });
  }
  // valida el PN escrito en el menú de nueva bitácora; items = [{clave, pn}] ya en el estante
  function validarNuevoPN(pn, items) {
    var t = limpiarPN(pn), k = claveDe(t);
    if (!k) return { ok: false, motivo: 'vacio' };
    if (t.length > 60) return { ok: false, motivo: 'largo' };
    if (esPNEspecial(t)) return { ok: false, motivo: 'existe', clave: k };
    var ya = (items || []).some(function (it) { return it && (it.clave === k || claveDe(it.pn) === k); });
    if (ya) return { ok: false, motivo: 'existe', clave: k };
    return { ok: true, pn: t, clave: k };
  }
  // valida el cliente escrito en el menú de nueva bitácora
  function validarCliente(c) {
    var t = limpiarCliente(c);
    if (!t) return { ok: false, motivo: 'vacio' };
    if (t.length > 40) return { ok: false, motivo: 'largo' };
    return { ok: true, cliente: t };
  }
  // texto de un campo del protocolo (texto u objeto {v}/{valor}); descarta «no encontrado» / «no indicado»
  function textoUtil(c) {
    var s = c == null ? '' : (typeof c === 'object' ? (c.v != null ? String(c.v) : (c.valor != null ? String(c.valor) : '')) : String(c));
    s = limpiarCliente(s);
    return /^(no encontrado|no indicado)\.?$/i.test(s) ? '' : s;
  }
  // cliente de cada PN → { clavePN: 'Texto' }. Prioridad: nuevas, Agenda (la más reciente), Set-Up (F7, el más reciente), ficha de protocolo (la más reciente), libros
  function clientesPorPN(f) {
    f = f || {};
    var out = {};
    function mejor(lista, pnDe, clDe, tsDe2) {
      var m = {};
      (lista || []).forEach(function (x) {
        if (!x) return;
        var k = claveDe(pnDe(x)); if (!k) return;
        var c = clDe(x); if (!c) return;
        var t = tsDe2 ? (Number(tsDe2(x)) || 0) : 0;
        if (!m[k] || t > m[k].t) m[k] = { c: c, t: t };
      });
      return m;
    }
    var fuentes = [
      mejor(f.nuevas, function (x) { return x.pn; }, function (x) { return limpiarCliente(x.cliente); }, function (x) { return x.creada; }),
      mejor(f.vals, function (x) { return x.pn; }, function (x) { return limpiarCliente(x.cliente); }, function (x) { return Math.max(tsDe(x.modificada), tsDe(x.creada)); }),
      mejor(f.setups, function (x) { return x.pn; }, function (x) { return textoUtil(x.valores && x.valores.F7); }, function (x) { return tsDe(x.modificada); }),
      mejor(f.fichas, function (x) { return x.pnTexto || x.pn; }, function (x) { return textoUtil(x.json && x.json.cliente); }, function (x) { return tsDe(x.fecha); }),
      mejor(f.libros, function (x) { return x.pn; }, function (x) { return limpiarCliente(x.cliente); }, null)
    ];
    fuentes.forEach(function (m) { Object.keys(m).forEach(function (k) { if (!(k in out)) out[k] = m[k].c; }); });
    return out;
  }
  // items (ya ordenados por actividad, con .cliente) → [{clave, nombre, items}]; grupos por actividad más reciente; sin cliente al final
  function agruparPorCliente(items, clientes) {
    var por = {}, orden = [], sin = [];
    (items || []).forEach(function (it) {
      var nombre = limpiarCliente(it && it.cliente);
      if (!nombre && clientes && it) nombre = limpiarCliente(clientes[it.clave]);
      var k = claveCliente(nombre);
      if (!k) { sin.push(it); return; }
      if (!por[k]) { por[k] = { clave: k, nombre: nombre, items: [], act: 0 }; orden.push(k); }
      por[k].items.push(it);
      if ((it.act || 0) > por[k].act) por[k].act = it.act || 0;
    });
    var g = orden.map(function (k, i) { por[k].i = i; return por[k]; });
    g.sort(function (a, b) { return (b.act - a.act) || (a.i - b.i); });
    var res = g.map(function (x) { return { clave: x.clave, nombre: x.nombre, items: x.items }; });
    if (sin.length) res.push({ clave: '', nombre: '', items: sin });
    return res;
  }
  // el buscador no distingue mayúsculas, espacios ni guiones
  function claveBusqueda(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s_\u2010-\u2015-]+/g, ''); }
  function filtrarEstante(items, q) {
    var k = claveBusqueda(q);
    if (!k) return (items || []).slice();
    return (items || []).filter(function (it) { return claveBusqueda(it.pn).indexOf(k) >= 0; });
  }
  // separadores del borde derecho: mismo orden e ids que TABS, con etiqueta corta
  function separadores() { return TABS.map(function (t) { return { id: t.id, corto: t.corto, nombre: t.nombre }; }); }

  // alto del lomo por PN: estable y entre 280 y 320 px, para que el estante se vea natural
  function altoLomo(pn) {
    var s = String(pn || '').trim().toLowerCase(), h = 7;
    for (var i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
    return 280 + (h % 41);
  }
  /* ---- estante de madera (bitacora-img/estante.jpg) ---- */
  // PN especial: su libro y su lomo son las imágenes originales de Miguel (sin texto ni pieza encima)
  var PN_ESPECIAL = 'pt00113897-r1';
  function esPNEspecial(pn) { return claveDe(pn).replace(/\s+/g, '').indexOf(PN_ESPECIAL) >= 0; }
  var IMG_W = 1225, IMG_H = 1284, LOMO_AR = 150 / 360;   // tamaño de estante.jpg y proporción del lomo
  var EST_X0 = 0.116, EST_X1 = 0.882;                    // interior útil (fracción del ancho)
  var REPISAS = [{ t: 0.082, b: 0.368 }, { t: 0.407, b: 0.615 }, { t: 0.666, b: 0.888 }];   // techo y piso de cada repisa (fracción del alto)
  var LIBRO_ESP = { x: 0.090, x2: 0.211, y: 0.089, y2: 0.368 };   // libro original ya dibujado en estante.jpg
  // medidas de una repisa (fracciones de la imagen). En el primer estante la posición 0 de la repisa de arriba es el libro original
  var PASO_LOMO = 120 / 150;   // en lomo.png el lomo va de x 8 a 118 (de 150) y de 118 a 149 es la tapa lateral: queda a la vista una franja pequeña (10 de 31) para que la fila no se vea plana
  function geomRepisa(repisas, i, est, conOriginal) {
    var rep = repisas[i], primera = conOriginal !== false && est === 0 && i === 0;
    var h = primera ? LIBRO_ESP.y2 - LIBRO_ESP.y : 0.92 * (rep.b - rep.t);
    // los libros van pegados: cada lomo tapa casi toda la tapa lateral del anterior (queda una franja); el paso es el ancho del lomo sin la tapa
    var w = h * IMG_H / IMG_W * LOMO_AR, paso = w * PASO_LOMO, x0 = primera ? LIBRO_ESP.x + PASO_LOMO * (LIBRO_ESP.x2 - LIBRO_ESP.x) : EST_X0;
    return { x0: x0, h: h, w: w, paso: paso, y: rep.b - h, cap: Math.max(1, Math.floor((EST_X1 - x0 - w) / paso + 1e-9) + 1) };
  }
  // cuántos lomos caben en cada repisa; est = 0 es el primer estante (el libro original ocupa su lugar)
  function cabenPorRepisa(repisas, est) {
    repisas = repisas || REPISAS;
    return repisas.map(function (r, i) { return geomRepisa(repisas, i, est || 0).cap; });
  }
  // n lomos (sin contar el original) → posiciones en fracciones de la imagen y cuántos estantes hacen falta
  function posicionesEstante(n, repisas, conOriginal) {
    repisas = repisas || REPISAS;
    var pos = [], est = 0, r = 0, col = 0, g = geomRepisa(repisas, 0, 0, conOriginal);
    for (var k = 0; k < n; k++) {
      while (col >= g.cap) {
        col = 0; r++;
        if (r >= repisas.length) { r = 0; est++; }
        g = geomRepisa(repisas, r, est, conOriginal);
      }
      pos.push({ estante: est, repisa: r, x: g.x0 + col * g.paso, y: g.y, w: g.w, h: g.h });
      col++;
    }
    return { estantes: est + 1, pos: pos };
  }

  // imagen de la portada: la pieza del Road map (texto, Blob u objeto con blob/src) → la miniatura de la hoja 1 → ninguna
  function esBlob(x) { return !!x && typeof x === 'object' && typeof x.size === 'number' && typeof x.type === 'string' && typeof x.slice === 'function'; }
  function fuenteImg(x, prof) {
    if (x == null || prof > 3) return null;
    if (typeof x === 'string') { x = x.trim(); return x ? { src: x } : null; }
    if (esBlob(x)) return x.size > 0 ? { blob: x } : null;
    if (typeof x === 'object') return fuenteImg(x.blob, prof + 1) || fuenteImg(x.src, prof + 1);
    return null;
  }
  function imagenPortada(pieza, mini) {
    var p = fuenteImg(pieza, 0);
    if (p) return p.blob ? { tipo: 'pieza', blob: p.blob } : { tipo: 'pieza', src: p.src };
    var m = fuenteImg(mini, 0);
    if (m && m.src) return { tipo: 'mini', src: m.src };
    return { tipo: 'ninguna' };
  }

  var Logica = {
    altoLomo: altoLomo, imagenPortada: imagenPortada, esPNEspecial: esPNEspecial, posicionesEstante: posicionesEstante, cabenPorRepisa: cabenPorRepisa,
    LIBRO_ESP: LIBRO_ESP, REPISAS: REPISAS, PASO_LOMO: PASO_LOMO,
    ordenarEstante: ordenarEstante, filtrarEstante: filtrarEstante, claveBusqueda: claveBusqueda, separadores: separadores,
    unirNuevas: unirNuevas, validarNuevoPN: validarNuevoPN, validarCliente: validarCliente, claveCliente: claveCliente,
    clientesPorPN: clientesPorPN, agruparPorCliente: agruparPorCliente,
    actividadPorPN: actividadPorPN, tsDe: tsDe, fechaCorta: fechaCorta, colorPN: colorPN,
    modoValido: modoValido, TARJETAS: TARJETAS, textoCorto: textoCorto,
    TABS: TABS, claveDe: claveDe, unirPNs: unirPNs, pnPorDefecto: pnPorDefecto, elegirValidacion: elegirValidacion,
    estadoPestana: estadoPestana, textoAvance: textoAvance, marcaDe: marcaDe, estadoDePagina: estadoDePagina
  };
  // «Falta: X, Y y 2 más» (máximo 2 nombres); '' si no falta nada
  Logica.textoFaltan = function (etiquetas) {
    var l = (etiquetas || []).filter(Boolean);
    if (!l.length) return '';
    var txt = 'Falta: ' + l.slice(0, 2).join(', ');
    return l.length > 2 ? txt + ' y ' + (l.length - 2) + ' más' : txt;
  };
  function escHtml(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // página simple con la lista de carpetas de validación (para la vista previa); items = [{etiqueta, listo, noAplica, n}]
  Logica.htmlCarpetas = function (items) {
    var filas = (items || []).map(function (i) {
      var est = i.noAplica ? 'No aplica' : (i.listo || i.n > 0 ? '✓ ' + (i.n || 0) + (i.n === 1 ? ' archivo' : ' archivos') : 'Pendiente');
      return '<li><span class="e">' + escHtml(i.etiqueta) + '</span><span class="s">' + escHtml(est) + '</span></li>';
    }).join('');
    return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>body{margin:0;padding:28px 34px;font:22px Georgia,serif;color:#2a1d0e;background:#fbf5e8}h1{font-size:30px;margin:0 0 18px}ul{list-style:none;margin:0;padding:0}li{display:flex;justify-content:space-between;gap:16px;padding:10px 4px;border-bottom:1px solid #c9b48a}.s{font-weight:700;white-space:nowrap}</style></head><body><h1>Carpetas para Set-Up</h1><ul>' + filas + '</ul></body></html>';
  };
  // % vacío a la izquierda y a la derecha de una imagen (RGBA). Una rayita suelta (menos del 2 % del alto) no cuenta como contenido.
  function orillas(px, W, H) {
    function llena(x) { var n = 0; for (var y = 0; y < H; y++) { var i = (y * W + x) * 4; if (Math.min(px[i], px[i + 1], px[i + 2]) < 225) n++; } return n >= H * 0.02; }
    var a = 0, b = W - 1; while (a < W && !llena(a)) a++; while (b > a && !llena(b)) b--;
    if (b - a < W * 0.5) return null;   // casi vacía: no se toca
    return { izq: +(Math.max(0, a - 1) / W * 100).toFixed(2), der: +(Math.max(0, W - 2 - b) / W * 100).toFixed(2) };
  }
  Logica.orillas = orillas;
  var Bitacora = { logica: Logica };

  /* =================== Pantalla (solo en el navegador) =================== */
  if (global && global.document) (function () {
    var doc = global.document;
    var app = null, raiz = null, cssPuesto = false;
    var pnAct = '', lista = [], tabAct = 'protocolo', cachePN = {}, mapasP = null, urls = [], tk = 0, cuerpo = null, tabsEl = null, botonesTab = {};
    var vista = 'estante', items = [], busq = '', tkE = 0, tocado = false, refs = {}, estadosPN = {}, portadaPN = {}, miniPN = {}, piezaPN = {}, minis = [], busEl = null, estEl = null, pRef = null;
    var K_PN = 'ldp.bitacora.pn', K_TAB = 'ldp.bitacora.tab', K_MODO = 'ldp.bitacora.modo';
    var modoAct = 'ver', modoEl = null, botonesModo = {};
    var volverAnim = null;   // si se salió del libro animado a la vista libro, al volver al estante se regresa al libro animado
    var volverEd = null;     // lo mismo cuando se salió al editor de una sección: {clave, tab}

    var CSS = '' +
      '#bit-raiz{position:fixed;inset:0;z-index:120;display:none;flex-direction:column;background:linear-gradient(160deg,#f8f5ef 0%,#efeadf 100%);color:#1f2430;font-family:system-ui,"Segoe UI",Roboto,sans-serif;font-size:16px}' +
      '#bit-raiz *{box-sizing:border-box}' +
      '.bit-cab{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 16px;background:rgba(255,255,255,.9);border-bottom:1px solid rgba(15,23,42,.08)}' +
      '.bit-cab h2{margin:0;font-size:22px;font-weight:600;flex:0 0 auto}' +
      '.bit-btn{min-height:44px;min-width:44px;padding:0 16px;border-radius:14px;border:1px solid rgba(15,23,42,.12);background:#fff;color:#1f2430;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation;display:inline-flex;align-items:center;justify-content:center;gap:6px}' +
      '.bit-btn.az{background:#2F6FED;border-color:#2F6FED;color:#fff}' +
      '.bit-btn:active{transform:scale(.97)}' +
      '.bit-sel{flex:1 1 220px;min-width:160px;max-width:420px;min-height:44px;border-radius:12px;border:1px solid rgba(15,23,42,.18);padding:0 12px;font:inherit;background:#fff;color:#1f2430}' +
      '.bit-espacio{flex:1 1 auto}' +
      '.bit-salir{background:#fdecec;border-color:#e3a3a3;color:#a32020}.bit-salir:disabled{opacity:.6}' +
      '.bit-tabs{display:flex;gap:6px;padding:8px 12px 0;overflow-x:auto;background:rgba(255,255,255,.55);border-bottom:1px solid rgba(15,23,42,.1);-webkit-overflow-scrolling:touch;flex:none}' +
      '.bit-tab{flex:none;min-height:48px;padding:0 14px;border:1px solid rgba(15,23,42,.12);border-bottom:none;border-radius:12px 12px 0 0;background:#e9e4d8;color:#3b4252;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation;display:inline-flex;align-items:center;gap:8px;white-space:nowrap}' +
      '.bit-tab.on{background:#fff;color:#1d4fb8;box-shadow:0 2px 0 #fff;position:relative;top:1px}' +
      '.bit-tabs.editar .bit-tab{background:#fdf1dc;border-color:#e8c98f}.bit-tabs.editar .bit-tab::after{content:"✏️";font-size:14px}' +
      '.bit-tab .m{font-size:15px;min-width:18px;text-align:center}' +
      '.bit-tab .m.terminado{color:#15803d}.bit-tab .m.progreso{color:#b45309}.bit-tab .m.vacio{color:#8a93a3}' +
      '.bit-cuerpo{flex:1 1 auto;overflow:auto;padding:14px 16px 32px;-webkit-overflow-scrolling:touch;touch-action:pan-y}' +
      '.bit-tit{margin:0 0 4px;font-size:20px;font-weight:700}' +
      '.bit-sub{margin:0 0 12px;color:#5f6877;font-size:14px}' +
      '.bit-prog{background:#fff;border-radius:16px;box-shadow:0 1px 3px rgba(15,23,42,.1);padding:18px 16px;margin:0 0 16px;text-align:center}' +
      '.bit-prog svg{width:160px;height:160px;display:block;margin:0 auto 6px}' +
      '.bit-prog h3{margin:0 0 6px;font-size:20px;color:#b45309}' +
      '.bit-prog p{margin:4px 0;color:#3b4252}' +
      '.bit-prog .q{font-weight:700;margin-top:10px}' +
      '.bit-prog .bs{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:10px}' +
      '.bit-prog.compacto{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;text-align:left}' +
      '.bit-prog.compacto svg{width:96px;height:96px;margin:0}' +
      '.bit-prog.compacto .tx{flex:1 1 260px}' +
      '.bit-prog.compacto .bs{justify-content:flex-start}' +
      '.bit-visor{overflow:auto;max-height:calc(100vh - 230px);background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(15,23,42,.12);cursor:zoom-in;touch-action:pan-x pan-y pinch-zoom}' +
      '.bit-visor img{display:block;width:100%;height:auto}' +
      '.bit-visor.real{cursor:zoom-out}.bit-visor.real img{width:auto;max-width:none}' +
      '.bit-etapa{background:#fff;border-radius:14px;box-shadow:0 1px 2px rgba(15,23,42,.08);margin-bottom:12px;overflow:hidden}' +
      '.bit-etapa h4{margin:0;padding:10px 14px;font-size:17px;display:flex;justify-content:space-between;gap:8px}' +
      '.bit-tarea{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;padding:8px 14px;border-top:1px solid rgba(15,23,42,.07);min-height:44px}' +
      '.bit-tarea .t{flex:1 1 260px;min-width:0}' +
      '.bit-tarea .f{color:#5f6877;font-size:13px;white-space:nowrap}' +
      '.bit-prots{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 10px}.bit-prot{min-height:48px;max-width:100%;padding:6px 16px;display:inline-flex;align-items:center;gap:10px;border:2px solid #b89a64;border-radius:12px;background:#fbf5e8;color:#2a1d0e;font:inherit;cursor:pointer;touch-action:manipulation}.bit-prot b{font-size:17px;white-space:nowrap}.bit-prot span{font-size:13px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bit-prot.on{background:#1d2433;color:#f3e6c4;border-color:#c9a24f}' +
      '.bit-chip{display:inline-block;padding:3px 10px;border-radius:999px;font-size:13px;font-weight:700;white-space:nowrap}' +
      '.bit-fila{background:#fff;border-radius:14px;box-shadow:0 1px 2px rgba(15,23,42,.06);margin-bottom:8px;padding:10px 14px}' +
      '.bit-fila .h{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;min-height:34px}' +
      '.bit-fila .n{flex:1 1 220px;font-weight:600;min-width:0}' +
      '.bit-min{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}' +
      '.bit-min img{width:120px;height:90px;object-fit:cover;border-radius:8px;background:#e5e7eb}' +
      '.bit-cerrarfila{display:flex;justify-content:flex-end;margin:0 0 6px}' +
      '.bit-norej{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(420px,100%),1fr));gap:4px 12px;align-items:start}' +
      '.bit-norej:has(.bit-visor.real){grid-template-columns:1fr}.bit-norej:has(.bit-visor.real) .bit-notj:not(:has(.bit-visor.real)){display:none}.bit-notj .bit-visor{position:relative;z-index:1;max-height:none;border-radius:0;box-shadow:none}.bit-notj .bit-visor.real{overflow:auto;max-height:calc(100vh - 160px)}' +
      '.bit-notj .esp{position:relative;z-index:1;color:#5f6877;padding:40px 0;text-align:center;font-style:italic}' +
      '.bit-notj img{position:relative;z-index:1;display:block;width:100%;height:auto;background:#fff;box-shadow:0 0 0 1px #b89a64,0 2px 6px rgba(0,0,0,.25)}' +
      '.bit-ficha{width:100%;border:0;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(15,23,42,.12);min-height:300px}' +
      '.bit-sutj .bit-visor{position:relative;border-radius:4px;overflow:hidden;box-shadow:0 0 0 1px #b89a64}' +
      '.bit-cktj.bit-sutj{width:57.5%;min-width:min(390px,100%);box-sizing:border-box;margin-left:auto;margin-right:auto;padding:52px 36px 40px}.bit-sutj .bit-visor{display:block;margin:0 auto;max-height:none;padding:10px;box-sizing:border-box}.bit-cktj.bit-sutj:has(.bit-visor.real){width:auto}.bit-sutj .bit-visor.real{overflow:auto}' +
      '.bit-ckdat{margin:2px 0 8px;font-size:14px;font-weight:600;color:#475569}' +
      '.bit-ckrej{columns:2 460px;column-gap:14px}' +
      '.bit-cktj{position:relative;break-inside:avoid;margin:0 0 12px;padding:50px 30px 34px}' +
      '.bit-cktj::before{content:"";position:absolute;inset:0;border-style:solid;border-width:42px 42px 46px 42px;border-image:url("bitacora-img/ficha/marco.webp") 150 150 165 150 fill stretch;pointer-events:none}' +
      '.bit-ckban{position:absolute;left:40px;top:6px;height:32px;max-width:calc(100% - 150px);display:flex;align-items:center;gap:9px;padding:0 26px 0 0;background:linear-gradient(#2e3648,#11151d);border:2px solid #c9a24f;border-radius:18px 0 0 18px;clip-path:polygon(0 0,calc(100% - 15px) 0,100% 50%,calc(100% - 15px) 100%,0 100%);z-index:1}' +
      '.bit-ckban .ic{flex:none;width:32px;height:32px;margin:-2px 0 -2px -2px;border-radius:50%;background:#141922;border:2px solid #c9a24f;box-sizing:border-box;display:flex;align-items:center;justify-content:center}.bit-ckban .ic img{width:20px;height:20px;object-fit:contain}' +
      '.bit-ckban .bt{font-family:Georgia,"Times New Roman",serif;font-weight:700;font-size:15px;letter-spacing:.05em;text-transform:uppercase;color:#f3e2b3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.bit-ckcta{position:absolute;right:46px;top:11px;z-index:1;font:700 13px/1 Georgia,serif;color:#f3e2b3;background:#141922;border:1px solid #c9a24f;border-radius:999px;padding:4px 10px}.bit-ckcta.ok{color:#bff0c8}' +
      '.bit-ckcol{position:absolute;left:46px;right:46px;top:41px;height:3px;border-radius:2px;opacity:.8;z-index:1}' +
      '.bit-cklis{position:relative;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:4px 12px}' +
      '.bit-ckit{display:flex;align-items:flex-start;gap:7px;padding:3px 0;border-bottom:1px solid rgba(140,105,55,.25);font-size:14px;line-height:1.25;color:#2a1d0e}' +
      '.bit-ckit .bit-chip{flex:none;font-size:11px;padding:1px 7px;margin-top:1px}.bit-ckit .c{display:flex;flex-direction:column;min-width:0}.bit-ckit .fe{font-size:12px;color:#6b5232;white-space:pre}.bit-ckit .fe b{font-weight:600;color:#8a6a3a}.bit-ckit small{color:#6b5232;font-size:12px}' +
      '.bit-fpts{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}.bit-fpt{border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:999px;padding:6px 12px;font:600 14px/1.1 inherit;cursor:pointer}.bit-fpt.on{background:#2f6fed;border-color:#2f6fed;color:#fff}' +
      '.bit-fnav{display:flex;align-items:center;gap:8px;margin:0 0 6px}.bit-fnav .bit-fpts{flex:1;margin:0}.bit-fetq{flex:none;white-space:nowrap;text-align:center;font:600 15px/1.2 inherit;color:#334155}.bit-fbtn{width:44px;height:40px;border:1px solid #cbd5e1;background:#fff;border-radius:10px;font-size:24px;line-height:1;cursor:pointer;color:#1e293b}.bit-fbtn:disabled{opacity:.35;cursor:default}' +
      '.bit-arbol{position:relative}.bit-arbol details.bit-carp{position:relative;margin:5px 0}' +
      '.bit-arbol summary{position:relative;z-index:1;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;min-height:40px;padding:5px 12px;background:linear-gradient(#fbf3df,#f1e2bf);border:1px solid #b89a64;border-radius:10px;box-shadow:0 1px 2px rgba(80,55,20,.18);cursor:pointer;touch-action:manipulation;color:#2a1d0e}' +
      '.bit-arbol summary .n{font-weight:700;min-width:0;overflow-wrap:anywhere}.bit-arbol summary .bit-sub{color:#6b5232}' +
      '.bit-arbol details.bit-carp[open]{padding:46px 24px 30px;margin:8px 0}' +
      '.bit-arbol details.bit-carp[open]::before{content:"";position:absolute;inset:0;border-style:solid;border-width:32px 32px 35px 32px;border-image:url("bitacora-img/ficha/marco.webp") 150 150 165 150 fill stretch;pointer-events:none}' +
      '.bit-arbol details.bit-carp[open]>summary{position:absolute;left:30px;top:4px;max-width:calc(100% - 70px);min-height:30px;padding:3px 26px 3px 12px;background:linear-gradient(#2e3648,#11151d);border:2px solid #c9a24f;border-radius:16px 0 0 16px;clip-path:polygon(0 0,calc(100% - 14px) 0,100% 50%,calc(100% - 14px) 100%,0 100%);box-shadow:none;color:#f3e2b3;flex-wrap:nowrap;overflow:hidden}' +
      '.bit-arbol details.bit-carp[open]>summary .n{font-family:Georgia,"Times New Roman",serif;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bit-arbol details.bit-carp[open]>summary .bit-sub{color:#e5d3a6;white-space:nowrap}' +
      '.bit-carp-c{position:relative;margin:0;padding:0}' +
      '.bit-carptj>.bit-arbol>details.bit-carp[open]{margin-top:0}' +
      '.bit-arch{display:flex;flex-wrap:wrap;gap:12px;margin:8px 0}' +
      '.bit-arch:empty{display:none}' +
      '.bit-foto{width:min(420px,100%);background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(15,23,42,.12);overflow:hidden;cursor:zoom-in}' +
      '.bit-foto img{display:block;width:100%;height:315px;object-fit:contain;background:#eceef1}' +
      '.bit-foto .nom{padding:6px 10px;font-size:13px;color:#3b4252;overflow-wrap:anywhere}' +
      '.bit-doc{display:flex;align-items:center;gap:10px;width:100%;min-height:40px;padding:6px 12px;background:#fff;border-radius:10px;box-shadow:0 1px 2px rgba(15,23,42,.06)}' +
      '.bit-doc .nom{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}.bit-doc .tam{color:#5f6877;font-size:13px;white-space:nowrap}' +
      '.bit-ov{position:fixed;inset:0;z-index:300;display:flex;flex-direction:column;gap:8px;padding:10px;background:rgba(15,23,42,.85)}' +
      '.bit-ov-b{display:flex;align-items:center;gap:10px;justify-content:space-between;color:#fff}' +
      '.bit-ov .bit-visor{flex:1 1 auto;max-height:none}' +
      '.bit-modo{display:inline-flex;align-items:center;gap:8px;flex:none;margin-left:6px;font-size:14px;font-weight:600;color:#5b6472;white-space:nowrap}' +
      '.bit-modo .lb{cursor:pointer;user-select:none}.bit-modo .lb.on{color:#1d4fb8}' +
      '.bit-sw{position:relative;width:52px;height:30px;border-radius:15px;border:none;background:#2F6FED;cursor:pointer;touch-action:manipulation;padding:0;flex:none}' +
      '.bit-sw::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:left .15s}' +
      '.bit-sw.editar{background:#d97706}.bit-sw.editar::after{left:25px}' +
      '.bit-tj-rej{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}' +
      '.bit-tj{background:#fff;border-radius:14px;box-shadow:0 1px 3px rgba(15,23,42,.1);padding:14px;display:flex;flex-direction:column;gap:8px}' +
      '.bit-tj .h{display:flex;align-items:center;gap:10px}.bit-tj .ic{font-size:28px}.bit-tj .n{flex:1 1 auto;font-weight:700;font-size:17px}' +
      '.bit-tj .m{font-size:18px;font-weight:700}.bit-tj .m.terminado{color:#15803d}.bit-tj .m.progreso{color:#b45309}.bit-tj .m.vacio{color:#8a93a3}' +
      '.bit-tj .bit-sub{margin:0}.bit-tj .bit-btn{margin-top:auto}' +
      '.bit-vacio{color:#5f6877;text-align:center;padding:40px 10px}' +
      '.bit-bus{flex:1 1 200px;min-width:140px;max-width:380px;min-height:44px;border-radius:14px;border:1px solid rgba(15,23,42,.14);padding:0 14px;font:inherit;background:#fff;color:#1f2430}' +
      '.bit-est{display:block;padding:6px 0 10px;background:#f1e8d6}' +
      '.bit-est1{position:relative;width:100%;max-width:612px;margin:4.5% auto 6px;aspect-ratio:1225/1284;background:url("bitacora-img/estante-base.jpg") center/100% 100% no-repeat}' +
      '.bit-pista{display:flex;overflow:hidden;width:100%;scroll-behavior:auto;overscroll-behavior:contain}' +
      '.bit-hoja{flex:0 0 100%;min-width:0;padding:0 64px;box-sizing:border-box}' +
      '@media (max-width:560px){.bit-hoja{padding:0 40px}}' +
      '.bit-navest{position:fixed;top:50%;transform:translateY(-50%);z-index:240;display:flex;flex-direction:column;align-items:center;gap:6px}' +
      '.bit-navest.izq{left:8px}.bit-navest.der{right:8px}' +
      '.bit-navest button{width:52px;height:52px;border-radius:50%;border:2px solid #c8973c;background:rgba(43,26,12,.9);color:#f3d58a;font-size:30px;line-height:1;cursor:pointer;touch-action:manipulation;box-shadow:0 4px 10px rgba(0,0,0,.35)}' +
      '@media (max-width:560px){.bit-navest button{width:36px;height:36px;font-size:22px}}' +
      '.bit-navest button:disabled{opacity:.3;cursor:default}' +
      '.bit-navest span{min-width:40px;padding:3px 8px;border-radius:10px;background:rgba(43,26,12,.9);color:#f3d58a;font:700 14px/1.2 system-ui,sans-serif;text-align:center}' +
      '.bit-placa-cli{position:absolute;left:50%;top:-2.1%;width:33%;aspect-ratio:292/124;transform:translateX(-50%);z-index:3;pointer-events:none}' +
      '.bit-placa-cli>img{position:absolute;left:0;top:0;width:100%;height:100%;-webkit-user-drag:none;user-select:none}' +
      '.bit-placa-cli .cl,.bit-placa-cli .nm{position:absolute;left:12.3%;width:75.4%;text-align:center;font-family:LdpTinos,"Times New Roman",serif;font-weight:700;line-height:1;white-space:nowrap;display:flex;align-items:center;justify-content:center}' +
      '.bit-placa-cli .cl{top:46%;height:6%;letter-spacing:.32em;color:rgba(30,20,8,.85)}' +
      '.bit-placa-cli .cl::before,.bit-placa-cli .cl::after{content:"";flex:0 0 18%;height:0;border-top:1px solid rgba(30,20,8,.85);margin:0 .8em}' +
      '.bit-placa-cli .nm{top:54%;height:14%;color:rgba(28,19,8,.92);text-shadow:0 1px 0 rgba(255,236,170,.45)}' +
      '.bit-lomo{position:absolute;display:block;margin:0;padding:0;border:0;background:transparent;color:#1e1408;font:inherit;cursor:pointer;touch-action:manipulation;transition:transform .12s}' +
      '.bit-lomo>img{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;-webkit-user-drag:none;user-select:none}' +
      '.bit-lomo:hover{transform:translateY(-6px)}.bit-lomo:active{transform:translateY(-3px)}' +
            '.bit-lomo.fuera{visibility:hidden}' +
            '.bit-txt{position:absolute;display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap;pointer-events:none;font-family:Georgia,"Times New Roman",serif;font-weight:700;color:#1e1408;text-shadow:0 1px 0 rgba(255,236,170,.55),0 -1px 0 rgba(0,0,0,.25)}' +
      '.bit-txt span{display:inline-block;line-height:1.1}.bit-txt.v{writing-mode:vertical-rl}' +
      '.bit-lomo .bit-txt{left:16.7%;top:22.5%;width:36.7%;height:58.3%;font-family:LdpTinos,"Times New Roman",Tinos,"Liberation Serif",serif;color:rgba(38,26,10,.86);text-shadow:0 .5px 0 rgba(255,236,170,.35)}' +
      '.bit-lomo .bit-txt span{transform-origin:50% 50%}' +
      '@font-face{font-family:LdpTinos;src:url("fuentes/tinos-bold.woff2") format("woff2");font-weight:700;font-style:normal;font-display:block}' +
      '.bit-pts{display:none!important;position:absolute;left:10%;right:10%;bottom:3%;height:13%;display:grid;grid-template-columns:repeat(3,6px);grid-auto-rows:6px;gap:3px;justify-content:center;align-content:center;pointer-events:none}' +
      '.bit-pts .pt{width:6px;height:6px;border-radius:50%;background:#9ca3af;box-shadow:0 0 0 1px #c8973c}.bit-pts .pt.terminado{background:#22c55e}.bit-pts .pt.progreso{background:#f59e0b}' +
      '.bit-aviso{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:260;background:#1f2430;color:#fff;padding:10px 16px;border-radius:12px;font-size:15px;max-width:90vw;text-align:center}' +
      '.bit-sac{position:fixed;inset:0;z-index:250;display:flex;flex-direction:column;align-items:center;gap:10px;padding:10px 10px 14px;background:rgba(15,23,42,.78);overflow:auto;animation:bit-vel .25s ease-out}' +
      '.bit-sac-b{align-self:stretch;display:flex;flex:none}' +
      '.bit-sac-c{flex:1 1 auto;display:flex;align-items:center;justify-content:center;min-height:0;padding-right:6px}' +
      '.bit-libro.sale{animation:bit-sale .35s cubic-bezier(.2,.8,.3,1)}' +
      '@keyframes bit-vel{from{opacity:0}to{opacity:1}}' +
      '@keyframes bit-sale{0%{transform:translate(var(--dx),var(--dy)) scale(var(--sx),var(--sy));opacity:.5}60%{opacity:1}100%{transform:none;opacity:1}}' +
      '.bit-nueva{position:fixed;inset:0;z-index:255;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(15,23,42,.6);animation:bit-vel .2s ease-out}' +
      '.bit-nueva-t{width:min(360px,92vw);background:#fff;border-radius:16px;padding:18px;box-shadow:0 18px 40px rgba(0,0,0,.4);display:flex;flex-direction:column;gap:8px;color:#1f2430}' +
      '.bit-nueva-t h3{margin:0 0 2px;font-size:20px}' +
      '.bit-nueva-t label{font-size:14px;font-weight:600}' +
      '.bit-nueva-t input{min-height:48px;font-size:18px;border-radius:12px;border:1px solid rgba(15,23,42,.25);padding:0 12px;font-family:inherit;width:100%;box-sizing:border-box}' +
      '.bit-nueva-e{min-height:20px;margin:0;font-size:14px;color:#b91c1c}' +
      '.bit-nueva-f{display:flex;gap:10px;justify-content:flex-end}.bit-nueva-f .bit-btn{min-height:48px}' +
      '.bit-vuelo{position:fixed;inset:0;z-index:256;pointer-events:none;background:rgba(15,23,42,.55)}' +
      '.bit-vuelo-l{position:fixed;transform-origin:50% 50%;filter:drop-shadow(0 18px 24px rgba(0,0,0,.45))}' +
      '.bit-vuelo-l>img{display:block;width:100%;height:100%}' +
      '.bit-vuelo-s{position:fixed;border-radius:50%;background:rgba(0,0,0,.35);filter:blur(8px)}' +
      '@media (prefers-reduced-motion:reduce){.bit-sac,.bit-libro.sale,.bit-nueva{animation:none}.bit-lomo{transition:none}.bit-vuelo,.bit-vuelo-l,.bit-vuelo-s{display:none}}' +
      '.bit-libro{--h:min(560px,78vh,calc((100vw - 110px) * 1100 / 670));position:relative;height:var(--h);width:calc(var(--h) * 670 / 1100);margin-right:46px;flex:none}' +
      '.bit-tapa{position:relative;display:block;width:100%;height:100%;margin:0;padding:0;border:0;background:transparent;cursor:pointer;touch-action:manipulation;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45))}' +
      '.bit-tapa:active{transform:scale(.99)}' +
      '.bit-tapa>img{display:block;width:100%;height:100%;pointer-events:none;-webkit-user-drag:none;user-select:none}' +
      '.bit-placa{left:25.8%;top:11.4%;width:61.9%;height:9.6%}' +
      '.bit-pieza{position:absolute;left:27.7%;top:35.7%;width:61.1%;height:36.6%;pointer-events:none}.bit-pieza img{display:block;width:100%;height:100%;object-fit:contain}.bit-pieza img.crudo{filter:sepia(1) contrast(1.15);opacity:.8}' +
      '.bit-chips{position:absolute;left:0;right:0;top:100%;margin-top:6px;display:flex;flex-wrap:wrap;justify-content:center;gap:4px}' +
      '.bit-chipe{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:700;line-height:18px}' +
      '.bit-seps{position:absolute;left:100%;margin-left:-4px;top:5%;height:90%;width:44px;display:flex;flex-direction:column;gap:6px}' +
      '.bit-sep{flex:1 1 0;min-height:0;width:44px;padding:4px 0;border:2px solid #7a5418;border-left:none;border-radius:0 10px 10px 0;background:linear-gradient(90deg,#b8893a,#f1d68f 35%,#e2bd6a 70%,#b8893a);color:#2a1a08;font-family:Georgia,"Times New Roman",serif;font-size:15px;font-weight:700;cursor:pointer;touch-action:manipulation;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;overflow:hidden;box-shadow:2px 2px 4px rgba(0,0,0,.35)}' +
      '.bit-sep .m{display:inline-block;text-orientation:upright;font-size:12px;line-height:1;color:#6b6b6b}.bit-sep.terminado .m{color:#1f7a3a}.bit-sep.progreso .m{color:#b45309}' +
      '.bit-sep .t{flex:0 1 auto;max-height:100%;writing-mode:vertical-rl;line-height:1.05;font-size:13px;text-align:start}' +
      '.bit-sep .t .l{white-space:nowrap}' +
      '.bit-sac.editar .bit-sep{border:2px solid #d97706;border-left:none}' +
      '.bit-sep:active{transform:translateX(2px)}' +
      // modo oscuro de los estantes, a mano (la pared y el mueble); lo demás lo oscurece solo oscuro.js
      'html.oscuro #bit-raiz.est{background:#201d1a;color:#e4e1da;color-scheme:dark}' +
      'html.oscuro #bit-raiz.est .bit-cab{background:#1e2127;border-bottom-color:#383d47}' +
      'html.oscuro #bit-raiz.est .bit-btn,html.oscuro .bit-nueva .bit-btn{background:#2a2e36;border-color:#454b57;color:#e4e1da}' +
      'html.oscuro #bit-raiz.est .bit-btn.az,html.oscuro .bit-nueva .bit-btn.az,html.oscuro .bit-sac .bit-btn.az{background:#3a62b0;border-color:#3a62b0;color:#fff}' +
      'html.oscuro #bit-raiz.est .bit-salir{background:#3b2325;border-color:#7d4648;color:#ffb9b2}' +
      'html.oscuro #bit-raiz.est .bit-bus{background:#15171b;border-color:#454b57;color:#e4e1da}' +
      'html.oscuro #bit-raiz.est .bit-modo{color:#a3aab6}html.oscuro #bit-raiz.est .bit-modo .lb.on{color:#8fb4ff}' +
      'html.oscuro #bit-raiz.est .bit-vacio,html.oscuro #bit-raiz.est .bit-sub{color:#b9b2a5}' +
      'html.oscuro #bit-raiz.est .bit-est{background:#201d1a}html.oscuro #bit-raiz.est .bit-est1{background-image:url("bitacora-img/estante-noche.jpg")}' +
      'html.oscuro .bit-sac{background:rgba(9,10,13,.86)}html.oscuro .bit-mb button{background:#2a2e36;color:#e4e1da}html.oscuro .bit-mb button.on{background:#c39f52;color:#2a1a08}' +
      'html.oscuro .bit-nueva-t{background:#1f2228;color:#e4e1da;color-scheme:dark}html.oscuro .bit-nueva-t input{background:#15171b;border-color:#454b57;color:#e4e1da}html.oscuro .bit-nueva-e{color:#ff9a90}';

    function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function ponerCss() { if (cssPuesto) return; var s = doc.createElement('style'); s.textContent = CSS; doc.head.appendChild(s); cssPuesto = true; }
    function soltarUrls() { urls.forEach(function (u) { try { global.URL.revokeObjectURL(u); } catch (e) { /* nada */ } }); urls = []; Array.prototype.forEach.call(doc.querySelectorAll('.bit-ov'), function (o) { o.remove(); }); }
    function urlDe(blob) { var u = global.URL.createObjectURL(blob); urls.push(u); return u; }
    function lsGet(k) { try { return global.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
    function lsSet(k, v) { try { global.localStorage.setItem(k, v); } catch (e) { /* nada */ } }
    function fechaTxt(ms) {
      var d = new Date(ms); if (!ms || isNaN(d)) return '';
      try { return d.toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' + d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return d.toISOString().slice(0, 16).replace('T', ' '); }
    }

    /* ---- lectura de bases ajenas, solo lectura y sin crear nada (sin versión: si no existe, se aborta y queda vacía) ---- */
    var diag = {};
    function leerStore(nombre, store) {
      return new Promise(function (ok) {
        if (!global.indexedDB) { ok([]); return; }
        var fin = false, q;
        function listo(v) { if (!fin) { fin = true; ok(v || []); } }
        try { q = global.indexedDB.open(nombre); } catch (e) { listo([]); return; }
        q.onupgradeneeded = function () { try { q.transaction.abort(); } catch (e) { /* nada */ } listo([]); };
        q.onerror = function () { listo([]); };
        q.onsuccess = function () {
          var d = q.result;
          try {
            if (!d.objectStoreNames.contains(store)) { d.close(); listo([]); return; }
            var r = d.transaction(store, 'readonly').objectStore(store).getAll();
            r.onsuccess = function () { var v = r.result || []; d.close(); listo(v); };
            r.onerror = function () { try { d.close(); } catch (e) { /* nada */ } listo([]); };
          } catch (e) { try { d.close(); } catch (e2) { /* nada */ } listo([]); }
        };
      });
    }
    function avanceAgenda(v) { var A = global.Agenda && global.Agenda.logica; return A ? A.avanceGeneral(v) : { pct: 0, total: 0, hechas: 0, terminada: false }; }

    /* ---- imagen «En progreso» (SVG propio: reloj de arena) ---- */
    function svgProgreso() {
      var ns = 'http://www.w3.org/2000/svg', s = doc.createElementNS(ns, 'svg');
      s.setAttribute('viewBox', '0 0 160 160'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'En progreso');
      s.innerHTML = '<circle cx="80" cy="80" r="70" fill="#fdf1dc"/><circle cx="80" cy="80" r="70" fill="none" stroke="#f1d9a8" stroke-width="4" stroke-dasharray="10 8"/>' +
        '<rect x="46" y="32" width="68" height="8" rx="4" fill="#c58b3a"/><rect x="46" y="112" width="68" height="8" rx="4" fill="#c58b3a"/>' +
        '<path d="M52 40h56c0 22-14 30-22 36 8 6 22 14 22 36H52c0-22 14-30 22-36-8-6-22-14-22-36z" fill="#fff8ea" stroke="#c58b3a" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M60 44h40c-2 14-10 20-20 26-10-6-18-12-20-26z" fill="#f4c97a"/>' +
        '<path d="M80 86c8 8 18 14 20 26H60c2-12 12-18 20-26z" fill="#f4c97a"/>' +
        '<rect x="78.5" y="76" width="3" height="12" fill="#e0a64a"/>' +
        '<text x="80" y="146" text-anchor="middle" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="15" font-weight="700" fill="#9a6a1f">En progreso</text>';
      return s;
    }

    function ir(t) {
      var pn = pnAct;
      modoAct = 'editar'; lsSet(K_MODO, 'editar');   // entrar a una sección = modo edición (se mantiene hasta cambiarlo a mano)
      cerrar();
      if (global.Secciones && global.Secciones.ir) global.Secciones.ir(t.ir, pn);
    }
    // bloque «En progreso» + pregunta; compacto = va arriba de un contenido que se muestra igual
    function bloqueProgreso(t, detalle, opc) {
      opc = opc || {};
      var b = el('div', 'bit-prog' + (opc.compacto ? ' compacto' : ''));
      b.appendChild(svgProgreso());
      var tx = el('div', 'tx');
      tx.appendChild(el('h3', '', 'En progreso'));
      (Array.isArray(detalle) ? detalle : [detalle]).forEach(function (d) { if (d) tx.appendChild(el('p', '', d)); });
      var q = el('p', 'q', '¿Quiere ir a la sección?'), bs = el('div', 'bs');
      var bi = el('button', 'bit-btn az', 'Ir a ' + t.irNombre); bi.type = 'button'; bi.addEventListener('click', function () { ir(t); });
      var bq = el('button', 'bit-btn', 'Quedarme en la Bitácora'); bq.type = 'button';
      bq.addEventListener('click', function () { q.remove(); bs.remove(); });
      bs.appendChild(bi); bs.appendChild(bq);
      tx.appendChild(q); tx.appendChild(bs);
      // también se puede cerrar desde aquí (secciones que no llegan al 100 % porque hay carpetas o tareas que no aplican)
      if (pnAct && global.Secciones && global.Secciones.botonCerrar) { var bc = global.Secciones.botonCerrar(t.ir, pnAct, 'bit-btn'); if (bc) { var lc = el('div', 'bs'); lc.style.marginTop = '6px'; lc.appendChild(bc); tx.appendChild(lc); } }
      b.appendChild(tx);
      return b;
    }
    // imagen al ancho de la pantalla; un toque la muestra al 100 % con desplazamiento
    function visor(src, alt) {
      var c = el('div', 'bit-visor'), im = el('img'); im.src = src; im.alt = alt || ''; c.appendChild(im);
      c.title = 'Toque para verla al 100 %';
      c.addEventListener('click', function () { c.classList.toggle('real'); });
      return c;
    }
    // La hoja oficial trae columnas vacías a la derecha: se ocultan solo al mostrarla (la imagen guardada no cambia) para que quede centrada.
    function quitarOrillas(im) {
      function ver() {
        try {
          var W = 400, H = Math.max(1, Math.round(im.naturalHeight * W / im.naturalWidth)), c = doc.createElement('canvas');
          c.width = W; c.height = H; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(im, 0, 0, W, H);
          var o = Logica.orillas(x.getImageData(0, 0, W, H).data, W, H);
          if (o) im.style.objectViewBox = 'inset(0 ' + o.der + '% 0 ' + o.izq + '%)';
        } catch (e) { /* se ve completa, como antes */ }
      }
      if (im.complete && im.naturalWidth) ver(); else im.addEventListener('load', ver, { once: true });
    }
    var CARPETA_SETUP_TXT = 'set up';
    function tamTxt(n) {
      n = Number(n) || 0;
      if (n >= 1048576) return (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
      return Math.max(1, Math.round(n / 1024)) + ' KB';
    }
    function iconoArchivo(nombre) {
      var e = ((/\.([A-Za-z0-9]+)$/.exec(nombre || '') || [])[1] || '').toLowerCase();
      if (e === 'pdf') return '📕';
      if (/^(xlsx?|xlsm|csv|ods)$/.test(e)) return '📗';
      if (/^(pptx?|odp)$/.test(e)) return '📙';
      if (/^(docx?|odt|rtf|txt)$/.test(e)) return '📘';
      if (/^(zip|rar|7z)$/.test(e)) return '🗜';
      return '📄';
    }
    // imagen a pantalla completa, al 100 % con desplazamiento (reusa el visor); toque en el fondo o en Cerrar para salir
    function verGrande(src, alt) {
      var ov = el('div', 'bit-ov'), bar = el('div', 'bit-ov-b');
      var bc = el('button', 'bit-btn az', 'Cerrar'); bc.type = 'button';
      function fin() { ov.remove(); }
      bc.addEventListener('click', fin); bar.appendChild(el('span', 'nom', alt || '')); bar.appendChild(bc);
      var v = visor(src, alt); v.classList.add('real');
      ov.appendChild(bar); ov.appendChild(v); doc.body.appendChild(ov);
    }
    function titulo(txt, sub) { var f = doc.createDocumentFragment(); f.appendChild(el('h3', 'bit-tit', txt)); if (sub) f.appendChild(el('p', 'bit-sub', sub)); return f; }

    /* ---- datos livianos por pestaña (sin imágenes), memorizados por PN ---- */
    function mapaDe(pn) {
      if (!mapasP) mapasP = leerStore('ldp-roadmap', 'mapas');
      return mapasP.then(function (l) { var k = claveDe(pn); return l.filter(function (r) { return claveDe(r.pn) === k; })[0] || null; });
    }
    var LIVIANOS = {
      protocolo: function (pn) {
        var P = global.Protocolo;
        var p = P && P.fichasPara ? P.fichasPara(pn) : Promise.resolve([]);
        return p.then(function (l) { var L = P && P.logica; return { fichas: l.length, lista: L && L.ordenarPorEtapa ? L.ordenarPorEtapa(l) : l, faltan: L && L.faltan ? L.faltan(l) : [], firmas: L && L.incompleta ? l.filter(function (x) { return L.incompleta(x.json); }).map(function (x) { return x.pdfNombre || 'Protocolo'; }) : [] }; });
      },
      checklist: function (pn) {
        return leerStore('ldp-agenda', 'validaciones').then(function (vals) {
          var v = elegirValidacion(vals, pn, avanceAgenda);
          if (!v) return { existe: false, pct: 0 };
          var a = avanceAgenda(v);
          return { existe: true, pct: a.pct, val: v, av: a };
        });
      },
      roadmap: function (pn) {
        return mapaDe(pn).then(function (m) { return { existe: !!m && (m.cavidades || []).length > 0, aprobado: !!(m && m.aprobado) }; });
      },
      setup: function (pn) {
        var S = global.SetUp;
        return Promise.all([
          S && S.vistaExcel ? S.vistaExcel(pn).catch(function () { return null; }) : null,
          S && S.avancePara ? S.avancePara(pn).catch(function () { return null; }) : null
        ]).then(function (r) { return { imagen: !!(r[0] && r[0].src), vista: r[0], avance: r[1], hoja: !!r[1] || !!(r[0] && r[0].src) }; });
      },
      carpetas: function (pn) {
        var V = global.Validacion;
        if (!V || !V.avancePara) return Promise.resolve({ listos: 0, tot: 0, archivos: 0, av: null });
        return V.avancePara(pn).then(function (av) {
          av = av || { listos: 0, tot: 0, items: [] };
          return { listos: av.listos, tot: av.tot, archivos: av.items.reduce(function (s, i) { return s + (i.n || 0); }, 0), av: av };
        }).catch(function () { return { listos: 0, tot: 0, archivos: 0, av: null }; });
      },
      notas: function (pn) {
        return Promise.resolve(app.listarPaginasInfo(pn)).then(function (infos) {
          infos = infos || [];
          return Promise.all(infos.map(function (i) {
            return Promise.resolve(app.leerPagina(pn, i.numero)).then(function (h) { return { e: estadoDePagina(h), t: tsDe(h && (h.fecha || h.creada)) }; }, function () { return { e: 'pendiente', t: 0 }; });
          })).then(function (r) { return { infos: infos, estados: r.map(function (x) { return x.e; }), ultima: r.reduce(function (m, x) { return Math.max(m, x.t); }, 0) }; });
        }).catch(function () { return { infos: [], estados: [], ultima: 0 }; });
      }
    };
    function cacheDe(pn) { var k = claveDe(pn); return cachePN[k] || (cachePN[k] = {}); }
    // secciones cerradas a mano de un PN (ldp-validacion › estado.cerradas): se lee una sola vez por PN y queda en la caché
    function cerradasDe(pn) {
      var cc = cacheDe(pn);
      if (!cc.__cerradas) { var V = global.Validacion; cc.__cerradas = (V && V.cerradasPara ? V.cerradasPara(pn) : Promise.resolve({})).catch(function () { return {}; }); }
      return cc.__cerradas;
    }
    function dato(id, pn) {
      var cc = cacheDe(pn), c = cc[id];
      if (!c) {
        var t = TABS.filter(function (x) { return x.id === id; })[0];
        c = cc[id] = Promise.all([LIVIANOS[id](pn).catch(function () { return {}; }), cerradasDe(pn)]).then(function (r) {
          var ts = t && r[1] && r[1][t.ir];
          return ts ? Object.assign({}, r[0], { cerrada: ts }) : r[0];
        });
      }
      return c;
    }
    // línea pequeña que se pone en una sección cerrada a mano
    function lineaCerrada(cont, d) {
      if (d && d.cerrada) cont.appendChild(el('p', 'bit-sub', '🔒 Sección cerrada el ' + (fechaTxt(d.cerrada) || '—')));
    }
    function limpiarCache() { cachePN = {}; mapasP = null; estadosPN = {}; portadaPN = {}; miniPN = {}; piezaPN = {}; soltarMinis(); }
    function soltarMinis() {
      minis.forEach(function (u) { try { global.URL.revokeObjectURL(u); } catch (e) { /* nada */ } }); minis = [];
      Object.keys(cachePN).forEach(function (k) { Object.keys(cachePN[k]).forEach(function (c) { if (c.indexOf('__previa_') === 0) delete cachePN[k][c]; }); });   // las vistas previas usaban esas imágenes
    }

    /* ---- ficha de un protocolo, en páginas ---- */
    var protSel = {};   // protocolo escogido por número de parte
    // Regla de Miguel: la ficha nunca lleva scroll. Se arma según el alto real (paginas.js): primero baja un poco la letra y, si no cabe, crea otra ficha.
    // opc (Protocolos): abajo = espacio que se deja al pie · alto() = alto fijo · refs = conserva las referencias «p.7»
    function fichaPaginada(f, cont, opc) {
      opc = opc || {};
      // sin título aparte: la pestaña ya dice «Protocolo» (se ahorra espacio para la ficha)
      var fr = el('iframe', 'bit-ficha'); fr.setAttribute('sandbox', 'allow-same-origin'); fr.title = 'Ficha del protocolo';
      var html;
      try { html = app.htmlFicha(f.vista || f.json, f.fecha, f.tipo); } catch (e) { cont.appendChild(el('p', 'bit-vacio', 'No se pudo mostrar la ficha: ' + (e && e.message || e))); return; }
      // Ficha en páginas, como un libro: cada página cabe en la pantalla con letra legible y se pasa deslizando de lado
      // (o con ‹ ›). Sin las referencias de página «p.7», que en Visualización solo estorban.
      var tmp = doc.createElement('div'); tmp.innerHTML = html;
      if (!opc.refs) Array.prototype.forEach.call(tmp.querySelectorAll('sup'), function (s) { s.remove(); });
      var GRUPOS = [[/etapa|criterio|dimensi/i, 'Etapas y criterios'], [/pq|muestreo|muestra/i, 'Muestreo'], [/nota|resumen/i, 'Notas y resumen']];
      // cada título (h4) es una tarjeta con el marco de cuero y oro (bitacora-img/ficha/, bases sacadas de la imagen de Miguel)
      var ICONO = [[/pq|lote/i, 'cajas'], [/muestreo/i, 'cubo'], [/dimensi|inspecci/i, 'lupa'], [/etapa|criterio/i, 'barras']];
      var iconoDe = function (t) { var r = 'hoja'; ICONO.some(function (x) { if (x[0].test(t)) { r = x[1]; return true; } return false; }); return r; };
      var escT = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
      var pags = [{ nombre: 'Datos generales', secs: [] }], porNombre = {};
      Array.prototype.forEach.call(tmp.childNodes, function (n) {
        var dest = pags.cur || pags[0];
        if (n.nodeType === 1 && n.tagName === 'H4') {
          var tx = (n.textContent || '').trim(), g = null;
          if (!/datos generales/i.test(tx)) GRUPOS.forEach(function (gg) { if (!g && gg[0].test(tx)) g = gg[1]; });
          if (!g && !/datos generales/i.test(tx)) g = tx || 'Más';
          if (g) { if (!porNombre[g]) { porNombre[g] = { nombre: g, secs: [] }; pags.push(porNombre[g]); } pags.cur = porNombre[g]; }
          (pags.cur || pags[0]).secs.push({ t: tx, html: '' });
          return;
        }
        if (!dest.secs.length) dest.secs.push({ t: 'Protocolo', html: '' });
        dest.secs[dest.secs.length - 1].html += n.nodeType === 1 ? n.outerHTML : (n.nodeType === 3 ? escT(n.textContent) : '');
      });
      var tarjeta = function (s, sigue) {
        return '<div class="tj"><div class="ban"><span class="ic"><img src="bitacora-img/ficha/ic-' + iconoDe(s.t) + '.png" alt=""></span><span class="bt">' + escT(s.t) + (sigue ? ' (continuación)' : '') + '</span></div><div class="tjc">' + (sigue ? '' : s.html) + '</div></div>';
      };
      var css = 'html,body{margin:0;height:100%;background:' + (esOscuro() ? '#201d1a' : '#efe3c8') + ';overflow:hidden}' + (app.fichaCss || '') +
        '.lib{display:flex;height:100%;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scroll-behavior:smooth;-webkit-overflow-scrolling:touch;scrollbar-width:none}.lib::-webkit-scrollbar{display:none}' +
        '.pg{flex:0 0 100%;height:100%;overflow:auto;scroll-snap-align:start;box-sizing:border-box}.fb{padding:8px 12px 14px;min-height:100%;background:transparent;color:#2a1d0e;font-size:19px}' +
        '.lib.ok .pg{overflow:hidden}.fb td,.fb li,.fb .p,.fb .rs{overflow-wrap:break-word}' +
        '.tj{position:relative;margin:4px 0 12px;padding:56px 34px 36px}' +
        '.tj::before{content:"";position:absolute;inset:0;border-style:solid;border-width:42px 42px 46px 42px;border-image:url("bitacora-img/ficha/marco.webp") 150 150 165 150 fill stretch;pointer-events:none}' +
        '.tjc{position:relative}' +
        '.ban{position:absolute;left:40px;top:6px;height:34px;max-width:calc(100% - 110px);display:flex;align-items:center;gap:10px;padding:0 28px 0 0;background:linear-gradient(#2e3648,#11151d);border:2px solid #c9a24f;border-radius:19px 0 0 19px;clip-path:polygon(0 0,calc(100% - 16px) 0,100% 50%,calc(100% - 16px) 100%,0 100%);z-index:1}' +
        '.ic{flex:none;width:34px;height:34px;margin:-2px 0 -2px -2px;border-radius:50%;background:#141922;border:2px solid #c9a24f;box-sizing:border-box;display:flex;align-items:center;justify-content:center}.ic img{width:22px;height:22px;object-fit:contain}' +
        '.bt{font-family:Georgia,"Times New Roman",serif;font-weight:700;font-size:17px;letter-spacing:.06em;text-transform:uppercase;color:#f3e2b3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.fb .h1{border-bottom:2px solid #8a6a3a;font-size:22px}.fb .h1 .f{color:#6b5232;font-size:16px}' +
        '.fb .c6,.fb .gen{border-color:#b89a64}.fb .c6 .c,.fb .gen .p{border-color:#b89a64;background:rgba(255,250,235,.55)}.fb .c6 .v{font-size:21px}' +
        '.fb .tp{font-size:22px}.fb .tp small{font-size:16px}.fb .tp.no{font-size:18px}' +
        '.fb .k,.fb .gen .p b{color:#6b5232}.fb .gen .p{font-size:18px}' +
        '.fb table{font-size:17px}.fb th{background:#1d2433;color:#f3e6c4;border:1px solid #5b4630;font-size:14px}.fb td{border:1px solid #b09060;background:rgba(255,250,235,.6)}.fb tr:nth-child(even) td{background:rgba(247,236,208,.75)}' +
        '.fb .al{font-size:17px}.fb ul{font-size:18px}.fb .nt{background:repeating-linear-gradient(rgba(255,250,235,.6) 0 27px,#c9b48a 27px 28px);border:0;border-left:4px solid #b8893a;color:#2a1d0e}.fb .rs{background:rgba(255,250,235,.6);font-size:18px}' +
        '.fb .mb{background:#e7d9b8}.fb .mb i{background:#b8893a}.fb .mb i.v{background:#6b4a1a}' +
        '.fb .gen .p{width:50%}.fb .gen.g4 .p{width:50%}.fb .c6{flex-wrap:wrap}.fb .c6 .c{flex:1 1 30%;border-top:2px solid #b89a64}.fb .c6.np .c:last-child{flex:2 1 60%}' +
        '@media (max-width:700px){.tj{padding:52px 22px 26px}.fb{font-size:17px}.fb .gen .p,.fb .gen.g4 .p{width:100%}.fb .c6 .c{flex-basis:45%}.fb table{font-size:15px}.bt{font-size:15px}}';
      fr.srcdoc = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>' + css + '</style></head><body><div class="lib">' +
        pags.map(function (p) { return '<section class="pg"><div class="fb">' + p.secs.map(function (s) { return tarjeta(s); }).join('') + '</div></section>'; }).join('') + '</div></body></html>';
      var nav = el('div', 'bit-fnav');
      var bAnt = el('button', 'bit-fbtn', '‹'), bSig = el('button', 'bit-fbtn', '›'), etq = el('div', 'bit-fetq'), pts = el('div', 'bit-fpts');
      bAnt.type = bSig.type = 'button'; bAnt.setAttribute('aria-label', 'Página anterior'); bSig.setAttribute('aria-label', 'Página siguiente');
      var botones = pags.map(function (p, i) { var b = el('button', 'bit-fpt', p.nombre); b.type = 'button'; b.addEventListener('click', function () { ir(hojas.indexOf(i)); }); pts.appendChild(b); return b; });
      nav.appendChild(pts); nav.appendChild(bAnt); nav.appendChild(etq); nav.appendChild(bSig);
      var act = 0, hojas = pags.map(function (p, i) { return i; }), medida = '';   // hojas[i] = grupo al que pertenece la página i
      function lib() { try { return fr.contentDocument && fr.contentDocument.querySelector('.lib'); } catch (e) { return null; } }
      function marcar(i) {
        i = Math.max(0, Math.min(hojas.length - 1, i));
        var g = hojas[i], n = hojas.filter(function (x) { return x === g; }).length;
        act = i; etq.textContent = 'Ficha ' + (i + 1) + ' de ' + hojas.length + ' · ' + pags[g].nombre + (n > 1 ? ' (' + (i - hojas.indexOf(g) + 1) + ' de ' + n + ')' : '');
        botones.forEach(function (b, j) { b.classList.toggle('on', j === g); });
        bAnt.disabled = i === 0; bSig.disabled = i === hojas.length - 1;
      }
      function ir(i) { var l = lib(); i = Math.max(0, Math.min(hojas.length - 1, i)); if (l) l.scrollTo({ left: i * l.clientWidth }); marcar(i); }
      bAnt.addEventListener('click', function () { ir(act - 1); });
      bSig.addEventListener('click', function () { ir(act + 1); });
      function alto() {
        if (opc.alto) { fr.style.height = Math.round(opc.alto()) + 'px'; return; }
        var top = fr.getBoundingClientRect().top;
        fr.style.height = Math.max(320, Math.round(global.innerHeight - top - (opc.abajo || 12))) + 'px';
      }
      // reparte la información en fichas que caben enteras; si algo falla quedan las páginas de siempre
      function repartir() {
        var l = lib(), P = global.Paginas; if (!l || !P || !l.clientWidth || !l.clientHeight) return;
        var m = l.clientWidth + 'x' + l.clientHeight; if (m === medida) return;
        medida = m;
        var d = fr.contentDocument, g0 = hojas[act] || 0, antes = l.innerHTML, hAntes = hojas;
        var cabe = function (pg) { return pg.scrollHeight <= pg.clientHeight + 1; };
        var armar = function (z) {
          l.innerHTML = ''; hojas = [];
          return P.repartir({
            grupos: pags, cabe: cabe,
            nueva: function (ig) { var pg = d.createElement('section'), fb = d.createElement('div'); pg.className = 'pg'; fb.className = 'fb'; if (z !== 1) fb.style.zoom = z; pg.appendChild(fb); l.appendChild(pg); hojas.push(ig); return pg; },
            poner: function (pg, s, sigue) { var x = d.createElement('div'); x.innerHTML = tarjeta(s, sigue); var tj = x.firstChild; pg.firstChild.appendChild(tj); return { tarjeta: tj, cuerpo: tj.querySelector('.tjc') }; },
            mover: function (tj, pg) { pg.firstChild.appendChild(tj); },
            ajustar: function (pg) { for (var q = z; q > 0.6 && (!cabe(pg) || pg.scrollWidth > pg.clientWidth + 1); q -= 0.04) pg.firstChild.style.zoom = q; }
          });
        };
        l.classList.add('ok');
        try {
          var ultima = 0, z = P.mejorEscala(function (e) { ultima = e; return armar(e); });
          if (z !== ultima) armar(z);
        } catch (e) { l.classList.remove('ok'); l.innerHTML = antes; hojas = hAntes; }
        act = Math.max(0, hojas.indexOf(g0));
        l.scrollTo({ left: act * l.clientWidth, behavior: 'instant' }); marcar(act);
      }
      var tRep = null;
      function pronto() { clearTimeout(tRep); tRep = setTimeout(function () { if (fr.isConnected) { alto(); repartir(); } }, 120); }
      fr.addEventListener('load', function () {
        alto(); repartir(); pronto();
        if (global.ResizeObserver) new global.ResizeObserver(pronto).observe(fr);
        var l = lib(); if (!l) return;
        var tm = null;
        l.addEventListener('scroll', function () { clearTimeout(tm); tm = setTimeout(function () { marcar(Math.round(l.scrollLeft / Math.max(1, l.clientWidth))); }, 80); });
        fr.contentDocument.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') ir(act + 1); else if (e.key === 'ArrowLeft') ir(act - 1); });
      });
      global.addEventListener('resize', function () { if (fr.isConnected) pronto(); });
      marcar(0);
      cont.appendChild(nav);   // una sola fila: páginas a la izquierda, ‹ 1 de 4 › a la derecha
      cont.appendChild(fr);
    }

    /* ---- contenido de cada pestaña ---- */
    var CONTENIDO = {
      protocolo: async function (d, t, pn, cont) {
        if (!d.fichas) { if (d.cerrada) { lineaCerrada(cont, d); cont.appendChild(el('p', 'bit-vacio', 'Sin protocolo leído.')); } else cont.appendChild(bloqueProgreso(t, 'Todavía no hay protocolo leído para este número de parte.')); return; }
        lineaCerrada(cont, d);
        if (d.faltan && d.faltan.length && !d.cerrada) cont.appendChild(bloqueProgreso(t, ['Falta el protocolo ' + (d.firmas && d.firmas.length ? 'completo ' : '') + 'de ' + d.faltan.join(' y el de ') + '.', d.firmas && d.firmas.length ? '«' + d.firmas.join('», «') + '» trae solo la hoja de firmas.' : ''], { compacto: true }));
        if (d.fichas < 2) { fichaPaginada(d.lista[0], cont); return; }
        // varios protocolos (lo normal: IQ/OQ y PQ): un botón por protocolo y debajo la ficha escogida
        var fila = el('div', 'bit-prots'), caja = el('div'), bs = [];
        var ver = function (i) {
          protSel[claveDe(pn)] = d.lista[i].id;
          bs.forEach(function (x, j) { x.classList.toggle('on', j === i); x.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
          caja.innerHTML = ''; fichaPaginada(d.lista[i], caja);
        };
        d.lista.forEach(function (f, i) {
          var x = el('button', 'bit-prot'); x.type = 'button';
          x.appendChild(el('b', '', f.tipo || 'Sin etapa')); x.appendChild(el('span', '', f.pdfNombre || 'Protocolo'));
          x.addEventListener('click', function () { ver(i); }); fila.appendChild(x); bs.push(x);
        });
        cont.appendChild(fila); cont.appendChild(caja);
        var sel = 0; d.lista.forEach(function (f, i) { if (f.id === protSel[claveDe(pn)]) sel = i; });
        ver(sel);
      },
      checklist: async function (d, t, pn, cont) {
        if (!d.existe) { if (d.cerrada) { lineaCerrada(cont, d); cont.appendChild(el('p', 'bit-vacio', 'Sin checklist.')); } else cont.appendChild(bloqueProgreso(t, 'Todavía no hay checklist para este número de parte.')); return; }
        var v = d.val, A = global.Agenda && global.Agenda.logica, est = {};
        if (A) A.ESTADOS.forEach(function (e) { est[e.id] = e; });
        if (d.pct < 100 && !d.cerrada) cont.appendChild(bloqueProgreso(t, textoAvance(d.av.hechas, d.av.total, 'tareas'), { compacto: true }));
        lineaCerrada(cont, d);
        // una sola línea de datos y cada etapa en un marco de cuero y oro (bases de bitacora-img/ficha); las tareas en columnas,
        // con el estado pegado al texto
        cont.appendChild(el('p', 'bit-ckdat', [v.nombre || 'Checklist', v.cliente ? 'Cliente: ' + v.cliente : '', 'Avance: ' + d.pct + ' %', (v.fechaInicio || v.fechaFinal) ? (v.fechaInicio || '') + ' → ' + (v.fechaFinal || '') : ''].filter(Boolean).join(' · ')));
        var rejilla = el('div', 'bit-ckrej');
        (v.etapas || []).forEach(function (e) {
          var a = A ? A.avanceEtapa(e) : { hechas: 0, total: (e.tareas || []).length };
          var tj = el('div', 'bit-cktj'), ban = el('div', 'bit-ckban');
          var ic = el('span', 'ic'); var im = doc.createElement('img'); im.src = 'bitacora-img/ficha/ic-hoja.png'; im.alt = ''; ic.appendChild(im); ban.appendChild(ic);
          ban.appendChild(el('span', 'bt', e.nombre || 'Etapa'));
          tj.appendChild(ban);
          var cuenta = el('span', 'bit-ckcta' + (a.total && a.hechas >= a.total ? ' ok' : ''), a.hechas + ' de ' + a.total); tj.appendChild(cuenta);
          if (e.color) { var raya = el('span', 'bit-ckcol'); raya.style.background = e.color; tj.appendChild(raya); }
          var lista = el('div', 'bit-cklis');
          (e.tareas || []).forEach(function (tr) {
            var s = est[tr.estado] || est.todo || { nombre: tr.estado || 'to do', color: '#ECC9A6', texto: '#3a2a14' };
            var fila = el('div', 'bit-ckit');
            var chip = el('span', 'bit-chip', s.nombre); chip.style.background = s.color; chip.style.color = s.texto; fila.appendChild(chip);
            var tx = el('span', 't', tr.texto);
            // campo fijo de fechas (inicio → final), aunque todavía estén vacías
            var fe = el('span', 'fe'); fe.appendChild(el('b', '', 'Inicio ')); fe.appendChild(doc.createTextNode(tr.inicio || '—')); fe.appendChild(el('b', '', '  Final ')); fe.appendChild(doc.createTextNode(tr.fin || '—'));
            var cuerpoIt = el('span', 'c'); cuerpoIt.appendChild(tx); cuerpoIt.appendChild(fe);
            if (tr.nota) cuerpoIt.appendChild(el('small', '', '📝 ' + tr.nota));
            fila.appendChild(cuerpoIt);
            lista.appendChild(fila);
          });
          tj.appendChild(lista);
          rejilla.appendChild(tj);
        });
        cont.appendChild(rejilla);
      },
      roadmap: async function (d, t, pn, cont, mio) {
        if (!d.aprobado && !d.cerrada) {
          cont.appendChild(bloqueProgreso(t, d.existe ? 'El road map está armado pero todavía no está aprobado.' : 'Todavía no se ha empezado el road map de este número de parte.'));
          return;
        }
        var arch = global.Roadmap && global.Roadmap.archivosPara ? await global.Roadmap.archivosPara(pn) : [];
        if (!mio()) return;
        var png = arch.filter(function (a) { return /\.png$/i.test(a.nombre); })[0];
        lineaCerrada(cont, d);
        if (!d.aprobado) { if (!png) { cont.appendChild(el('p', 'bit-vacio', 'Sin road map aprobado.')); return; } }
        cont.appendChild(titulo(d.aprobado ? 'Road map aprobado' : 'Road map', png ? png.nombre : ''));
        if (!png) { cont.appendChild(el('p', 'bit-vacio', 'No se pudo dibujar la imagen del road map.')); return; }
        cont.appendChild(visor(urlDe(png.blob), 'Road map'));
      },
      setup: async function (d, t, pn, cont, mio) {
        // la imagen se arma sola desde el Excel (plantilla oficial) si falta o si la hoja cambió después de la última imagen
        var vieja = d.imagen && d.vista && ((d.vista.ver || 1) < 7 || (d.avance && d.avance.modificada && d.avance.modificada > (d.vista.fecha || 0) + 2000));   // ver 5 = dibujo fiel al Excel (figuras, fórmulas, formatos)
        if (d.avance && (!d.imagen || vieja) && global.SetUp && global.SetUp.generarVista) {
          var esp = el('p', 'bit-vacio', 'Armando la imagen del Excel de Set-Up…'); cont.appendChild(esp);
          var nv = null; try { nv = await global.SetUp.generarVista(pn); } catch (e) { nv = null; }
          if (mio && !mio()) return;
          esp.remove();
          if (nv) { d.imagen = true; d.vista = nv; if (cachePN[claveDe(pn)]) delete cachePN[claveDe(pn)]; }
        }
        if (!d.imagen && d.cerrada) { lineaCerrada(cont, d); cont.appendChild(el('p', 'bit-vacio', 'Sin datos en la Hoja de Set-Up.')); return; }
        if (!d.imagen) {
          var det = [];
          if (d.avance) { det.push(d.avance.llenos + ' de ' + d.avance.total + ' casillas llenas.'); det.push('No se pudo armar la imagen del Excel (la plantilla se baja con internet la primera vez).'); }
          else det.push('Todavía no se ha empezado la Hoja de Set-Up de este número de parte.');
          cont.appendChild(bloqueProgreso(t, det));
          return;
        }
        if (d.avance && d.avance.llenos < d.avance.total && !d.cerrada) cont.appendChild(bloqueProgreso(t, d.avance.llenos + ' de ' + d.avance.total + ' casillas llenas.', { compacto: true }));
        lineaCerrada(cont, d);
        // la imagen del Excel dentro del marco de cuero y oro, como las demás secciones
        var tj = el('div', 'bit-cktj bit-sutj'), ban = el('div', 'bit-ckban');
        var ic = el('span', 'ic'), im = doc.createElement('img'); im.src = 'bitacora-img/ficha/ic-hoja.png'; im.alt = ''; ic.appendChild(im); ban.appendChild(ic);
        ban.appendChild(el('span', 'bt', 'Hoja de Set-Up')); tj.appendChild(ban);
        var f = fechaTxt(d.vista.fecha); if (f) tj.appendChild(el('span', 'bit-ckcta', f));
        var vs = visor(d.vista.src, 'Hoja de Set-Up'); quitarOrillas(vs.querySelector('img')); tj.appendChild(vs);
        cont.appendChild(tj);
      },
      carpetas: async function (d, t, pn, cont, mio) {
        var V = global.Validacion;
        var c = V && V.contenidoPara ? await V.contenidoPara(pn) : null;
        if (!mio()) return;
        var nArch = 0;
        if (c) c.ramas.forEach(function (r) { r.items.forEach(function (it) { nArch += it.archivos.length; }); });
        if (!c || (!c.listos && !nArch)) { if (d.cerrada) { lineaCerrada(cont, d); cont.appendChild(el('p', 'bit-vacio', 'Sin archivos en las carpetas.')); } else cont.appendChild(bloqueProgreso(t, 'Todavía no hay archivos en las carpetas de validación.')); return; }
        lineaCerrada(cont, d);
        if (c.listos < c.tot && !d.cerrada) cont.appendChild(bloqueProgreso(t, textoAvance(c.listos, c.tot, 'puntos'), { compacto: true }));
        // marco de cuero y oro con la banda del título; cada carpeta desplegada lleva su propio marco (CSS de .bit-arbol)
        var tjC = el('div', 'bit-cktj bit-carptj'), banC = el('div', 'bit-ckban');
        var icC = el('span', 'ic'), imC = doc.createElement('img'); imC.src = 'bitacora-img/ficha/ic-cajas.png'; imC.alt = ''; icC.appendChild(imC); banC.appendChild(icC);
        banC.appendChild(el('span', 'bt', 'Carpetas para Set-Up')); tjC.appendChild(banC);
        tjC.appendChild(el('span', 'bit-ckcta' + (c.listos >= c.tot ? ' ok' : ''), c.listos + ' de ' + c.tot + ' · ' + nArch + (nArch === 1 ? ' archivo' : ' archivos')));
        var arbol = el('div', 'bit-arbol');
        var obs = null;
        if (global.IntersectionObserver) {
          obs = new global.IntersectionObserver(function (ents) {
            ents.forEach(function (e) { if (e.isIntersecting) { obs.unobserve(e.target); cargarImg(e.target); } });
          }, { root: cuerpo, rootMargin: '300px 0px' });
        }
        function cargarImg(im) { if (im._blob) { var b = im._blob; im._blob = null; im.src = urlDe(b); } }
        function esImg(a) { return /^image\//.test(a.tipo || '') || /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(a.nombre || ''); }
        function chipDe(it) {
          var n = it.archivos.length;
          var ch = el('span', 'bit-chip', it.noAplica ? 'No aplica' : (n > 0 ? '✓ Listo' : (it.opcional ? 'Opcional' : 'Pendiente')));
          ch.style.background = it.noAplica ? '#e5e7eb' : (n > 0 ? '#dcf5e4' : '#fdf1dc'); ch.style.color = it.noAplica ? '#4b5563' : (n > 0 ? '#15803d' : '#9a6a1f');
          return ch;
        }
        function archivosDe(it) {
          var caja = el('div', 'bit-arch');
          it.archivos.forEach(function (a) {
            if (esImg(a) && a.blob) {
              var card = el('div', 'bit-foto'), im = el('img'); im.alt = a.nombre; im.title = 'Toque para verla al 100 %';
              im._blob = a.blob;
              card.appendChild(im); card.appendChild(el('div', 'nom', a.nombre));
              card.addEventListener('click', function () { cargarImg(im); if (im.src) verGrande(im.src, a.nombre); });
              if (obs) obs.observe(im);
              caja.appendChild(card);
            } else {
              var f = el('div', 'bit-doc');
              f.appendChild(el('span', 'ic', iconoArchivo(a.nombre)));
              f.appendChild(el('span', 'nom', a.nombre));
              f.appendChild(el('span', 'tam', tamTxt(a.tam)));
              caja.appendChild(f);
            }
          });
          return caja;
        }
        // carpeta = <details>; con archivos empieza abierta. Sin IntersectionObserver las imágenes se cargan al abrir.
        function carpeta(nombre, it, hijos, abierta, extra) {
          var dt = el('details', 'bit-carp'), sm = el('summary');
          dt.open = abierta;
          sm.appendChild(el('span', 'ic', '📁')); sm.appendChild(el('span', 'n', nombre));
          if (it) sm.appendChild(chipDe(it));
          if (extra != null) sm.appendChild(el('span', 'bit-sub', extra));
          dt.appendChild(sm);
          var cuerpoC = el('div', 'bit-carp-c');
          hijos(cuerpoC);
          dt.appendChild(cuerpoC);
          if (!obs) dt.addEventListener('toggle', function () { if (dt.open) Array.prototype.forEach.call(dt.querySelectorAll('img'), cargarImg); });
          return dt;
        }
        function txtN(n) { return n + (n === 1 ? ' archivo' : ' archivos'); }
        var rootD = carpeta(pn, null, function (cc) {
          c.ramas.forEach(function (r) {
            if (r.carpeta === CARPETA_SETUP_TXT) {
              var nSu = 0; r.items.forEach(function (it) { nSu += it.archivos.length; });
              cc.appendChild(carpeta(r.carpeta, null, function (c2) {
                r.items.forEach(function (it) { c2.appendChild(carpeta(it.carpeta, it, function (c3) { c3.appendChild(archivosDe(it)); }, it.archivos.length > 0, txtN(it.archivos.length))); });
              }, nSu > 0, txtN(nSu)));
            } else if (r.carpeta === '') {
              r.items.forEach(function (it) { if (it.archivos.length) cc.appendChild(archivosDe(it)); });
            } else {
              r.items.forEach(function (it) { cc.appendChild(carpeta(it.carpeta, it, function (c3) { c3.appendChild(archivosDe(it)); }, it.archivos.length > 0, txtN(it.archivos.length))); });
            }
          });
        }, true, txtN(nArch));
        arbol.appendChild(rootD);
        tjC.appendChild(arbol);
        cont.appendChild(tjC);
      },
      notas: async function (d, t, pn, cont, mio) {
        if (!d.infos.length) { if (d.cerrada) { lineaCerrada(cont, d); cont.appendChild(el('p', 'bit-vacio', 'Sin hojas.')); } else cont.appendChild(bloqueProgreso(t, 'Todavía no hay hojas escritas para este número de parte.')); return; }
        var sin = d.estados.filter(function (e) { return e !== 'aprobada'; }).length;
        lineaCerrada(cont, d);
        if (sin && !d.cerrada) cont.appendChild(bloqueProgreso(t, sin + (sin === 1 ? ' hoja sin aprobar' : ' hojas sin aprobar'), { compacto: true }));
        cont.appendChild(titulo('Notas de la validación', d.infos.length + (d.infos.length === 1 ? ' hoja' : ' hojas')));
        var EST = (global.Biblioteca && global.Biblioteca.estados) || [
          { k: 'pendiente', t: 'Pendiente', c: '#92400e', f: '#fdf1dc' }, { k: 'revision', t: 'En revisión', c: '#1d4fb8', f: '#dbe7fd' },
          { k: 'aprobada', t: 'Aprobada', c: '#15803d', f: '#dcf5e4' }, { k: 'rechazada', t: 'Rechazada', c: '#b91c1c', f: '#fde0e0' }];
        var rejN = el('div', 'bit-norej'); cont.appendChild(rejN);
        var cajas = d.infos.map(function (inf, i) {
          var e = EST.filter(function (x) { return x.k === d.estados[i]; })[0] || EST[0];
          // cada hoja tal cual, dentro del marco de cuero y oro (el marco va por fuera de la hoja)
          var c = el('div', 'bit-cktj bit-notj'), ban = el('div', 'bit-ckban');
          var ic = el('span', 'ic'), imi = doc.createElement('img'); imi.src = 'bitacora-img/ficha/ic-hoja.png'; imi.alt = ''; ic.appendChild(imi); ban.appendChild(ic);
          ban.appendChild(el('span', 'bt', inf.nombre || ('Hoja ' + inf.numero))); c.appendChild(ban);
          var chip = el('span', 'bit-ckcta', e.t); chip.style.color = e.f; c.appendChild(chip);
          var esp = el('div', 'esp', 'Cargando hoja…'); c.appendChild(esp);
          rejN.appendChild(c);
          return { inf: inf, esp: esp };
        });
        // carga perezosa: una hoja a la vez, y se detiene si se cambia de pestaña o de PN
        for (var i = 0; i < cajas.length; i++) {
          if (!mio()) return;
          var cj = cajas[i];
          try {
            var blob = await app.pngDePagina(pn, cj.inf.numero);
            if (!mio()) return;
            cj.esp.replaceWith(visor(urlDe(blob), cj.inf.nombre || ''));   // un toque: tamaño real; otro toque: vuelve
          } catch (e) { cj.esp.textContent = 'No se pudo dibujar esta hoja.'; }
        }
      }
    };

    /* ---- pantalla ---- */
    function pintarMarca(id, estado) {
      var b = botonesTab[id]; if (!b) return;
      var m = b.querySelector('.m'); m.className = 'm ' + estado; m.textContent = marcaDe(estado);
      b.setAttribute('aria-label', TABS.filter(function (t) { return t.id === id; })[0].nombre + (estado === 'terminado' ? ', terminado' : (estado === 'progreso' ? ', en progreso' : ', sin empezar')));
    }
    function marcarTodas() {
      var pn = pnAct, mio = cacheDe(pn);
      TABS.forEach(function (t) {
        dato(t.id, pn).then(function (d) { if (cacheDe(pnAct) === mio && pn === pnAct && vista === 'libro') pintarMarca(t.id, estadoPestana(t.id, d)); });
      });
    }
    // modo edición: abre la sección de siempre para subir o crear datos
    function abrirSeccion(tj, pn) {
      pn = pn == null ? pnAct : pn;
      modoAct = 'editar'; lsSet(K_MODO, 'editar');
      cerrar();
      if (tj.ir === 'notas') { if (global.Biblioteca && global.Biblioteca.abrir) global.Biblioteca.abrir(pn); }
      else if (global.Secciones && global.Secciones.ir) global.Secciones.ir(tj.ir, pn);
    }
    function pintarEdicion(pn, mio) {
      cuerpo.appendChild(titulo('Modo edición', 'Toque una pestaña de arriba para abrir esa sección y subir o crear datos de ' + pn + '.'));
      var rej = el('div', 'bit-tj-rej');
      var nv = el('div', 'bit-tj'), hn = el('div', 'h');
      hn.appendChild(el('span', 'ic', '📄')); hn.appendChild(el('span', 'n', 'Hoja nueva para este número de parte'));
      nv.appendChild(hn);
      var bn = el('button', 'bit-btn az', 'Crear hoja en blanco'); bn.type = 'button';
      bn.addEventListener('click', function () { var p = pnAct; cerrar(); if (app && app.nuevaHojaPN) app.nuevaHojaPN(p); });
      nv.appendChild(bn); rej.appendChild(nv);
      cuerpo.appendChild(rej);
      // en Set-Up también se ve la imagen del Excel (se arma sola) dentro del marco
      if (tabAct === 'setup') {
        // el Excel oficial se descarga desde aquí (documento que se entrega a soporte de manufactura)
        var dx = el('div', 'bit-tj'), hx = el('div', 'h'); hx.appendChild(el('span', 'ic', '📊')); hx.appendChild(el('span', 'n', 'Excel de Set-Up para entregar')); dx.appendChild(hx);
        var bx = el('button', 'bit-btn az', '⬇ Descargar Excel'); bx.type = 'button';
        bx.addEventListener('click', async function () {
          if (bx.disabled) return; bx.disabled = true; bx.textContent = 'Armando el Excel…';
          try {
            var r = global.SetUp && global.SetUp.xlsxPara ? await global.SetUp.xlsxPara(pn) : null;
            if (!r) { aviso('No hay datos en la Hoja de Set-Up de este número de parte (o falta internet para la plantilla la primera vez).'); return; }
            var u = global.URL.createObjectURL(r.blob), a2 = doc.createElement('a'); a2.href = u; a2.download = r.nombre; doc.body.appendChild(a2); a2.click(); a2.remove();
            setTimeout(function () { global.URL.revokeObjectURL(u); }, 60000);
            aviso('Excel listo: ' + r.nombre);
          } catch (e) { aviso('No se pudo armar el Excel: ' + ((e && e.message) || e)); }
          finally { bx.disabled = false; bx.textContent = '⬇ Descargar Excel'; }
        });
        dx.appendChild(bx); rej.appendChild(dx);
        var tS = TABS.filter(function (x) { return x.id === 'setup'; })[0], cS = el('div'); cS.style.marginTop = '10px'; cuerpo.appendChild(cS);
        Promise.resolve(dato('setup', pn)).then(function (d) { if (mio()) return CONTENIDO.setup(d || {}, tS, pn, cS, mio); }).catch(function () { /* nada */ });
      }
    }
    // interruptor de modo y marcas de edición (sirve para el estante y para el libro)
    function pintarModo() {
      if (tabsEl) tabsEl.classList.toggle('editar', modoAct === 'editar');
      if (estEl) estEl.classList.toggle('editar', modoAct === 'editar');
      if (pRef) pRef.ov.classList.toggle('editar', modoAct === 'editar');
      if (pRef && pRef.anim) { try { pRef.anim.refrescar(); } catch (e) { /* nada */ } marcarBarraAnim(); }
      if (botonesModo.sw) { botonesModo.sw.classList.toggle('editar', modoAct === 'editar'); botonesModo.sw.setAttribute('aria-checked', modoAct === 'editar' ? 'true' : 'false'); botonesModo.ver.classList.toggle('on', modoAct === 'ver'); botonesModo.editar.classList.toggle('on', modoAct === 'editar'); }
    }
    async function pintarTab() {
      var mi = ++tk, pn = pnAct, mio = function () { return mi === tk && pn === pnAct; };
      soltarUrls();
      Object.keys(botonesTab).forEach(function (id) { botonesTab[id].classList.toggle('on', modoAct === 'ver' && id === tabAct); botonesTab[id].style.display = id === tabAct ? '' : 'none'; });   // solo se ve la pestaña que se está trabajando
      pintarModo();
      cuerpo.innerHTML = ''; cuerpo.scrollTop = 0;
      if (!pn) { cuerpo.appendChild(el('p', 'bit-vacio', 'Escoja una bitácora en el estante.')); return; }
      if (modoAct === 'editar') { pintarEdicion(pn, mio); return; }
      var t = TABS.filter(function (x) { return x.id === tabAct; })[0];
      var cont = el('div'); cuerpo.appendChild(cont);
      cont.appendChild(el('p', 'bit-vacio', 'Cargando…'));
      var d;
      try { d = await dato(t.id, pn); } catch (e) { d = {}; }
      if (!mio()) return;
      cont.innerHTML = '';
      // en toda pestaña: botón para cerrar o reabrir la sección (arriba, desde el principio)
      var fcT = null;
      if (global.Secciones && global.Secciones.botonCerrar) {
        var bcT = global.Secciones.botonCerrar(t.ir, pn, 'bit-btn');
        if (bcT) { fcT = el('div', 'bit-cerrarfila'); fcT.appendChild(bcT); cont.appendChild(fcT); }
      }
      try { await CONTENIDO[t.id](d || {}, t, pn, cont, mio); }
      catch (e) { if (mio()) { cont.innerHTML = ''; cont.appendChild(el('p', 'bit-vacio', 'No se pudo mostrar esta sección: ' + (e && e.message || e))); } }
      if (fcT && fcT.parentNode && cont.querySelectorAll('.ldp-cerrar-secc').length > 1) fcT.remove();   // el contenido ya trae el suyo
    }
    function escogerTab(id) { tabAct = id; lsSet(K_TAB, id); pintarTab(); }
    function pintarTabs() {
      tabsEl.innerHTML = ''; botonesTab = {};
      TABS.forEach(function (t) {
        var b = el('button', 'bit-tab'); b.type = 'button'; b.setAttribute('role', 'tab');
        b.appendChild(el('span', 'm vacio', '…')); b.appendChild(el('span', '', t.nombre));
        b.addEventListener('click', function () { if (modoAct === 'editar') abrirSeccion(t); else escogerTab(t.id); });
        tabsEl.appendChild(b); botonesTab[t.id] = b;
      });
    }

    /* ---- vista «libro»: un número de parte con sus pestañas ---- */
    function abrirLibro(pn, tab) {
      tkE++; tk++; cerrarPortada(true);
      vista = 'libro';
      pnAct = String(pn || '').trim();
      lsSet(K_PN, pnAct);
      if (tab && TABS.some(function (x) { return x.id === tab; })) { tabAct = tab; lsSet(K_TAB, tab); }
      tabsEl.style.display = 'flex'; if (cuerpo) cuerpo.style.background = '';
      pintarCab();
      pintarTabs(); marcarTodas(); pintarTab();
    }
    function refrescarLibro() { limpiarCache(); abrirLibro(pnAct); }

    /* ---- vista «estante»: una bitácora (libro) por número de parte ---- */
    function urlCss(u) { return 'url("' + String(u).replace(/"/g, '%22').replace(/\)/g, '%29') + '")'; }
    function nombreEstado(e) { return e === 'terminado' ? ', terminado' : (e === 'progreso' ? ', en progreso' : (e ? ', sin empezar' : ', calculando')); }
    // etiqueta de cada separador (TABS.corto, la misma que está pintada en las fotos del libro abierto) en una o dos líneas que no se parten
    var LINEAS_SEP = { carpetas: ['Carpetas', 'para Set-Up'], notas: ['Notas de', 'validación'] };
    var ajEst = [], ajLib = [], roEst = null, roLib = null, grabados = new Map();
    function pct(x) { return (x * 100).toFixed(3) + '%'; }
    // ajusta la letra para que el texto quepa en su caja, en una línea (vertical = a lo largo del alto); arranca en 0.62 del lado corto
    function ajustarTexto(caja, vertical) {
      var s = caja.firstChild, dim = vertical ? caja.clientHeight : caja.clientWidth, corto = vertical ? caja.clientWidth : caja.clientHeight;
      if (!s || !dim || !corto) return;
      var px = Math.max(6, Math.floor(corto * 0.62));
      caja.style.fontSize = px + 'px';
      var largo = function () { return vertical ? s.offsetHeight : s.offsetWidth; };
      if (largo() > dim) { px = Math.max(6, Math.floor(px * dim / largo())); caja.style.fontSize = px + 'px'; }
      while (px > 6 && largo() > dim) { px--; caja.style.fontSize = px + 'px'; }
    }
    // letra del lomo igual a la del libro original: altura de mayúscula = 12.2 % del ancho del lomo y el largo de esa letra (Times negrita) angostada al 89 %
    var ANCHO_TIMES = { '0': .5, '1': .5, '2': .5, '3': .5, '4': .5, '5': .5, '6': .5, '7': .5, '8': .5, '9': .5, A: .722, B: .667, C: .722, D: .722, E: .667, F: .611, G: .778, H: .778, I: .389, J: .5, K: .778, L: .667, M: .944, N: .722, O: .778, P: .611, Q: .778, R: .722, S: .556, T: .667, U: .722, V: .722, W: 1, X: .722, Y: .722, Z: .667, '-': .333, '.': .25, ' ': .25, '/': .278, '_': .5 };
    function largoTimes(t) { var n = 0; for (var i = 0; i < t.length; i++) { var c = t.charAt(i); n += ANCHO_TIMES[c] != null ? ANCHO_TIMES[c] : (ANCHO_TIMES[c.toUpperCase()] != null ? ANCHO_TIMES[c.toUpperCase()] * 0.8 : 0.5); } return n; }
    function ajustarLomo(caja) {
      var s = caja.firstChild, lomo = caja.parentNode, W = lomo && lomo.clientWidth, alto = caja.clientHeight;
      if (!s || !W || !alto) return;
      esperarLetra();
      var px = W * 0.184, meta = largoTimes(s.textContent) * 0.89 * px;
      if (meta > alto * 0.96) { px = px * alto * 0.96 / meta; meta = alto * 0.96; }
      caja.style.fontSize = px.toFixed(2) + 'px'; s.style.transform = '';
      var real = s.offsetHeight;
      if (real > 0) s.style.transform = 'scaleY(' + (meta / real).toFixed(4) + ')';
    }
    // cuando llega la letra de los lomos se vuelve a medir (antes de cargar mide con otra letra)
    var letraLista = false;
    function esperarLetra() {
      if (letraLista || !doc.fonts || !doc.fonts.load) return;
      letraLista = true;
      doc.fonts.load('700 20px LdpTinos').then(function () { ajustarTodo(); }, function () { /* sigue con la letra del aparato */ });
    }
    // placa del cliente: la letra se mide contra el ancho de la placa
    function ajustarPlaca(d) {
      var W = d.clientWidth; if (!W) return;
      var cl = d.querySelector('.cl'), nm = d.querySelector('.nm'); if (!cl || !nm) return;
      cl.style.fontSize = (W * 0.040) + 'px';
      var fs = W * 0.083; nm.style.fontSize = fs + 'px';
      var t = nm.firstChild, w = t && t.offsetWidth ? t.offsetWidth : nm.scrollWidth, maxW = W * 0.74;
      if (w > maxW) nm.style.fontSize = Math.max(W * 0.035, fs * maxW / w) + 'px';
    }
    function ajustarTodo() { [ajEst, ajLib].forEach(function (l) { l.forEach(function (a) { if (a.c.isConnected) { if (a.placa) ajustarPlaca(a.c); else if (a.lomo) ajustarLomo(a.c); else ajustarTexto(a.c, a.v); } }); }); }
    function placaEl(nombre) {
      var d = el('div', 'bit-placa-cli'), im = doc.createElement('img');
      im.src = 'bitacora-img/placa-cliente.png'; im.alt = ''; im.draggable = false; d.appendChild(im);
      d.appendChild(el('span', 'cl', 'CLIENTE'));
      var nm = el('span', 'nm'); nm.appendChild(el('span', '', nombre ? String(nombre).toUpperCase() : 'SIN ASIGNAR')); d.appendChild(nm);
      return d;
    }
    function vigilar(e) {
      if (global.requestAnimationFrame) global.requestAnimationFrame(ajustarTodo); else ajustarTodo();
      if (!global.ResizeObserver) return null;
      var o = new global.ResizeObserver(function () { ajustarTodo(); }); o.observe(e); return o;
    }
    // la pieza del Road map convertida en grabado dorado (líneas doradas con sombra y brillo, fondo transparente) → Promise<dataURL PNG>
    function grabadoDorado(src) {
      return new Promise(function (ok, fallo) {
        var im = new global.Image();
        im.onerror = function () { fallo(new Error('imagen')); };
        im.onload = function () {
          try {
            var w0 = im.naturalWidth, h0 = im.naturalHeight; if (!w0 || !h0) throw new Error('sin tamaño');
            var esc = Math.min(1, 900 / Math.max(w0, h0)), pad = 4;
            var w = Math.max(1, Math.round(w0 * esc)), h = Math.max(1, Math.round(h0 * esc)), W = w + 2 * pad, H = h + 2 * pad, n = W * H;
            var cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
            var cx = cv.getContext('2d'); cx.drawImage(im, pad, pad, w, h);
            var d = cx.getImageData(0, 0, W, H).data;
            var al = new Float32Array(n), lu = new Float32Array(n), hayAlfa = false, i, a;
            for (i = 0; i < n; i++) {
              a = d[4 * i + 3]; if (a < 250) hayAlfa = true;
              al[i] = a;
              lu[i] = (0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]) * a / 255 + 255 * (1 - a / 255);   // sobre fondo blanco
            }
            var masc = new Float32Array(n);
            for (i = 0; i < n; i++) masc[i] = hayAlfa ? al[i] : 255 - lu[i];   // sin alfa se usa lo oscuro como pieza
            var sobel = function (g) {
              var m = new Float32Array(n), x, y, p;
              for (y = 1; y < H - 1; y++) for (x = 1; x < W - 1; x++) {
                p = y * W + x;
                var gx = -g[p - W - 1] + g[p - W + 1] - 2 * g[p - 1] + 2 * g[p + 1] - g[p + W - 1] + g[p + W + 1];
                var gy = -g[p - W - 1] - 2 * g[p - W] - g[p - W + 1] + g[p + W - 1] + 2 * g[p + W] + g[p + W + 1];
                m[p] = Math.sqrt(gx * gx + gy * gy);
              }
              return m;
            };
            var e1 = sobel(masc), e2 = sobel(lu), lin = new Uint8Array(n);
            for (i = 0; i < n; i++) lin[i] = (e1[i] > 220 || e2[i] > 180) ? 1 : 0;
            var gr = new Uint8Array(n), x2, y2, p2;   // engrosa 1 px
            for (y2 = 1; y2 < H - 1; y2++) for (x2 = 1; x2 < W - 1; x2++) {
              p2 = y2 * W + x2;
              if (lin[p2] || lin[p2 - 1] || lin[p2 + 1] || lin[p2 - W] || lin[p2 + W]) gr[p2] = 1;
            }
            var img = cx.createImageData(W, H);
            for (i = 0; i < n; i++) { if (gr[i]) { img.data[4 * i] = 255; img.data[4 * i + 1] = 255; img.data[4 * i + 2] = 255; img.data[4 * i + 3] = 255; } }
            var base = doc.createElement('canvas'); base.width = W; base.height = H; base.getContext('2d').putImageData(img, 0, 0);
            var tinte = function (fill) {
              var c = doc.createElement('canvas'); c.width = W; c.height = H;
              var k = c.getContext('2d'); k.drawImage(base, 0, 0);
              k.globalCompositeOperation = 'source-in'; k.fillStyle = fill; k.fillRect(0, 0, W, H);
              return c;
            };
            var gd = cx.createLinearGradient(0, 0, 0, H); gd.addColorStop(0, '#f3d58a'); gd.addColorStop(1, '#c8973c');
            var out = doc.createElement('canvas'); out.width = W; out.height = H;
            var o = out.getContext('2d');
            o.drawImage(tinte('rgba(0,0,0,.55)'), 1, 1);
            o.drawImage(tinte('rgba(255,240,190,.35)'), -1, -1);
            o.drawImage(tinte(gd), 0, 0);
            ok(out.toDataURL('image/png'));
          } catch (e) { fallo(e); }
        };
        im.src = src;
      });
    }
    // caché por PN (en memoria); si la pieza cambió se vuelve a calcular. Si el canvas falla se muestra la pieza tal cual
    function grabado(k, src) {
      var g = grabados.get(k);
      if (g && g.src === src) return g.p;
      var p = grabadoDorado(src).then(function (u) { return { url: u, ok: true }; }, function () { return { url: src, ok: false }; });
      grabados.set(k, { src: src, p: p });
      return p;
    }
    /* ---- nueva bitácora: se guarda en la base del Set-Up (store hojas, clave '__bitacoras__', viaja a la nube) y en un espejo local ---- */
    var K_NUEVAS = 'ldp.bitacora.nuevas', CLAVE_NUEVAS = '__bitacoras__';
    function nuevasLocales() { try { var v = JSON.parse(lsGet(K_NUEVAS) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
    // devuelve una promesa que SIEMPRE resuelve (true si quedó escrito en la base; nunca lanza ni borra nada)
    function guardarNuevas(nuevas) {
      return new Promise(function (ok) {
        var fin = false, q;
        function listo(v) { if (!fin) { fin = true; ok(!!v); } }
        try { q = global.indexedDB.open('ldp-setup'); } catch (e) { listo(false); return; }
        q.onupgradeneeded = function () { try { q.transaction.abort(); } catch (e) { /* nada */ } listo(false); };
        q.onerror = function () { listo(false); };
        q.onblocked = function () { listo(false); };
        q.onsuccess = function () {
          var d = q.result;
          try {
            if (!d.objectStoreNames.contains('hojas')) { d.close(); listo(false); return; }
            var tx = d.transaction('hojas', 'readwrite'), s = tx.objectStore('hojas'), g = s.get(CLAVE_NUEVAS);
            g.onsuccess = function () {
              try {
                var previo = g.result && Array.isArray(g.result.bitacoras) ? g.result.bitacoras : [];
                s.put({ bitacoras: unirNuevas(previo, nuevas), modificada: Date.now() }, CLAVE_NUEVAS);
              } catch (e) { try { tx.abort(); } catch (e2) { /* nada */ } }
            };
            g.onerror = function () { try { tx.abort(); } catch (e) { /* nada */ } };
            tx.oncomplete = function () { try { d.close(); } catch (e) { /* nada */ } listo(true); };
            tx.onerror = tx.onabort = function () { try { d.close(); } catch (e) { /* nada */ } listo(false); };
          } catch (e) { try { d.close(); } catch (e2) { /* nada */ } listo(false); }
        };
      });
    }
    // menú corto: número de parte + Cancelar / Guardar
    function menuNueva() {
      if (doc.querySelector('.bit-nueva')) return;
      var ov = el('div', 'bit-nueva'), t = el('div', 'bit-nueva-t');
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Nueva bitácora');
      t.appendChild(el('h3', '', 'Nueva bitácora'));
      var lb = el('label', '', 'Número de parte'); lb.setAttribute('for', 'bit-nueva-pn'); t.appendChild(lb);
      var inp = el('input'); inp.type = 'text'; inp.id = 'bit-nueva-pn'; inp.maxLength = 60; inp.autocomplete = 'off';
      inp.setAttribute('autocapitalize', 'characters'); inp.setAttribute('autocorrect', 'off'); inp.spellcheck = false; t.appendChild(inp);
      var lb2 = el('label', '', 'Cliente'); lb2.setAttribute('for', 'bit-nueva-cli'); t.appendChild(lb2);
      var inc = el('input'); inc.type = 'text'; inc.id = 'bit-nueva-cli'; inc.maxLength = 40; inc.autocomplete = 'off';
      inc.setAttribute('autocapitalize', 'words'); inc.setAttribute('autocorrect', 'off'); inc.spellcheck = false;
      var dl = el('datalist'); dl.id = 'bit-nueva-clis'; inc.setAttribute('list', 'bit-nueva-clis');
      var conocidos = agruparPorCliente(items, null).filter(function (g) { return g.nombre; });
      conocidos.forEach(function (g) { var o = el('option'); o.value = g.nombre; dl.appendChild(o); });
      if (conocidos.length) inc.value = conocidos[0].nombre;
      t.appendChild(inc); t.appendChild(dl);
      var er = el('p', 'bit-nueva-e'); er.setAttribute('role', 'alert'); t.appendChild(er);
      var fila = el('div', 'bit-nueva-f');
      var bc = el('button', 'bit-btn', 'Cancelar'); bc.type = 'button';
      var bg = el('button', 'bit-btn az', 'Guardar'); bg.type = 'button';
      fila.appendChild(bc); fila.appendChild(bg); t.appendChild(fila); ov.appendChild(t);
      function cerrarM() { doc.removeEventListener('keydown', tecla, true); ov.remove(); }
      function tecla(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); cerrarM(); } }
      function guardar() {
        var v = validarNuevoPN(inp.value, items);
        if (!v.ok) {
          if (v.motivo === 'vacio') { er.textContent = 'Escriba el número de parte.'; inp.focus(); return; }
          if (v.motivo === 'largo') { er.textContent = 'Máximo 60 caracteres.'; inp.focus(); return; }
          var ex = null; items.forEach(function (it) { if (it.clave === v.clave) ex = it; });
          // ya existe pero sin cliente (creada antes de los estantes por cliente): se le pone el cliente escogido y vuela a ese estante
          if (ex && !ex.cliente) {
            var vc0 = validarCliente(inc.value);
            if (!vc0.ok) { er.textContent = vc0.motivo === 'vacio' ? 'Escriba el cliente.' : 'Máximo 40 caracteres.'; inc.focus(); return; }
            bg.disabled = true; bc.disabled = true;
            var asig = { pn: ex.pn, creada: Date.now(), cliente: vc0.cliente };
            lsSet(K_NUEVAS, JSON.stringify(unirNuevas(nuevasLocales(), [asig])));
            guardarNuevas([asig]).then(function () { /* el espejo local ya quedó */ });
            cerrarM();
            ex.cliente = vc0.cliente; tocado = true;
            if (busq) { busq = ''; if (busEl) busEl.value = ''; }
            pintarLista();
            animarNuevo(ex);
            return;
          }
          cerrarM(); aviso('Esa bitácora ya está en el estante');
          if (ex) {
            if (busq) { busq = ''; if (busEl) busEl.value = ''; pintarLista(); }
            if (refs[ex.clave]) { irALibro(ex.clave); sacarLibro(ex, refs[ex.clave].btn); }
          }
          return;
        }
        var vc = validarCliente(inc.value);
        if (!vc.ok) { er.textContent = vc.motivo === 'vacio' ? 'Escriba el cliente.' : 'Máximo 40 caracteres.'; inc.focus(); return; }
        bg.disabled = true; bc.disabled = true;
        var nueva = { pn: v.pn, creada: Date.now(), cliente: vc.cliente };
        var todas = unirNuevas(nuevasLocales(), [nueva]);
        lsSet(K_NUEVAS, JSON.stringify(todas));
        guardarNuevas([nueva]).then(function () { /* el espejo local ya quedó; la base es la copia que viaja a la nube */ });
        cerrarM();
        var it = { clave: v.clave, pn: v.pn, act: nueva.creada, cliente: vc.cliente };
        items.push(it); items = ordenarEstante(items); tocado = true;
        if (busq) { busq = ''; if (busEl) busEl.value = ''; }
        pintarLista();
        animarNuevo(it);
      }
      bc.addEventListener('click', cerrarM); bg.addEventListener('click', guardar);
      ov.addEventListener('click', function (ev) { if (ev.target === ov) cerrarM(); });
      inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); inc.focus(); try { inc.select(); } catch (e) { /* nada */ } } });
      inc.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); guardar(); } });
      inp.addEventListener('input', function () { er.textContent = ''; });
      inc.addEventListener('input', function () { er.textContent = ''; });
      inc.addEventListener('focus', function () { try { inc.select(); } catch (e) { /* nada */ } });
      doc.addEventListener('keydown', tecla, true);
      doc.body.appendChild(ov);
      inp.focus();
    }
    // el libro nuevo aparece flotando en el aire y vuela hasta su lugar en el estante, donde queda como lomo
    function animarNuevo(it) {
      var btn = refs[it.clave] && refs[it.clave].btn;
      var quieta = false; try { quieta = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* nada */ }
      if (!btn || quieta || !global.Element || !global.Element.prototype.animate) { aviso('Bitácora ' + it.pn + ' agregada'); return; }
      var capa = null;
      function limpiar() { if (capa) { capa.remove(); capa = null; } btn.classList.remove('fuera'); }
      try {
        irALibro(it.clave);
        btn.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
        btn.classList.add('fuera');
        var vh = global.innerHeight, vw = global.innerWidth;
        var h = Math.min(420, vh * 0.6), w = h * 670 / 1100;
        capa = el('div', 'bit-vuelo');
        var sombra = el('div', 'bit-vuelo-s');
        sombra.style.width = (w * 0.9) + 'px'; sombra.style.height = (h * 0.07) + 'px';
        sombra.style.left = ((vw - w * 0.9) / 2) + 'px'; sombra.style.top = ((vh + h) / 2 + 8) + 'px';
        var lib = el('div', 'bit-vuelo-l');
        lib.style.width = w + 'px'; lib.style.height = h + 'px'; lib.style.left = ((vw - w) / 2) + 'px'; lib.style.top = ((vh - h) / 2) + 'px';
        var im = doc.createElement('img'); im.src = 'bitacora-img/portada.webp'; im.alt = ''; im.draggable = false; lib.appendChild(im);
        var pl = el('div', 'bit-txt bit-placa'); pl.appendChild(el('span', '', it.pn)); lib.appendChild(pl);
        capa.appendChild(sombra); capa.appendChild(lib); doc.body.appendChild(capa);
        ajustarTexto(pl, false);
        // medidas sin transformaciones
        var a = btn.getBoundingClientRect(), z = lib.getBoundingClientRect();
        var dx = a.left + a.width / 2 - (z.left + z.width / 2), dy = a.top + a.height / 2 - (z.top + z.height / 2);
        var sx = a.width / z.width, sy = a.height / z.height;
        lib.style.opacity = '0';
        sombra.style.opacity = '0';
        sombra.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(.8)', offset: .35 }, { opacity: 1, transform: 'scale(.7)' }], { duration: 1100, easing: 'ease-out', fill: 'forwards' });
        var f1 = lib.animate([
          { transform: 'translateY(60px) scale(.35) rotate(-8deg)', opacity: 0 },
          { transform: 'translateY(-20px) scale(1.05) rotate(3deg)', opacity: 1, offset: .35 },
          { transform: 'translateY(-6px) scale(1) rotate(-2deg)', opacity: 1, offset: .6 },
          { transform: 'translateY(-16px) scale(1) rotate(0deg)', opacity: 1 }
        ], { duration: 1100, easing: 'ease-out', fill: 'forwards' });
        f1.finished.then(function () {
          if (!capa) return null;
          sombra.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 750, fill: 'forwards' });
          capa.animate([{ opacity: 1 }, { opacity: 1, offset: .85 }, { opacity: 0 }], { duration: 750, easing: 'linear', fill: 'forwards' });
          var f2 = lib.animate([
            { transform: 'translateY(-16px) scale(1) rotate(0deg)', opacity: 1 },
            { transform: 'translate(' + (dx / 2) + 'px,' + (dy / 2 - 30) + 'px) scale(' + ((1 + sx) / 2) + ',' + ((1 + sy) / 2) + ') rotateY(70deg)', opacity: 1, offset: .5 },
            { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ') rotateY(0deg)', opacity: 1, offset: .85 },
            { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')', opacity: 0 }
          ], { duration: 750, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
          return f2.finished;
        }).then(function () {
          limpiar();
          btn.animate([{ transform: 'translateY(-14px)' }, { transform: 'translateY(0)' }, { transform: 'translateY(-4px)' }, { transform: 'translateY(0)' }], { duration: 420, easing: 'ease-out' });
          aviso('Bitácora ' + it.pn + ' agregada al estante');
        }).catch(function () { limpiar(); aviso('Bitácora ' + it.pn + ' agregada'); });
      } catch (e) { limpiar(); aviso('Bitácora ' + it.pn + ' agregada'); }
    }
    function botonNueva() {
      var b = el('button', 'bit-btn az', '＋ Nueva bitácora'); b.type = 'button'; b.addEventListener('click', menuNueva); return b;
    }
    function aviso(txt) {
      Array.prototype.forEach.call(doc.querySelectorAll('.bit-aviso'), function (o) { o.remove(); });
      var a = el('div', 'bit-aviso', txt); a.setAttribute('role', 'status'); doc.body.appendChild(a);
      setTimeout(function () { a.remove(); }, 3200);
    }

    // lomo en el estante: puntitos de estado
    function pintarLomo(r, k, es) {
      TABS.forEach(function (t) {
        var e = es[t.id], d = r.pts[t.id];
        d.className = 'pt' + (e ? ' ' + e : '');
        d.title = t.nombre + nombreEstado(e).replace(/^, /, ': ');
      });
    }
    // portada sacada del estante: separadores, chips de estado de las hojas y la pieza en grabado dorado
    function pintarPortada(r, k, es) {
      TABS.forEach(function (t) {
        var b = r.seps[t.id], e = es[t.id];
        b.className = 'bit-sep' + (e ? ' ' + e : '');
        b.querySelector('.m').textContent = e ? marcaDe(e) : '…';
        b.setAttribute('aria-label', t.nombre + nombreEstado(e) + (modoAct === 'editar' ? ', abrir para editar' : ''));
      });
      var p = portadaPN[k];
      r.chips.innerHTML = '';
      if (p) {
        var EST = (global.Biblioteca && global.Biblioteca.estados) || [];
        EST.forEach(function (e) {
          var n = p.estados.filter(function (x) { return x === e.k; }).length;
          if (!n) return;
          var c = el('span', 'bit-chipe', n + ' ' + e.t.toLowerCase()); c.style.background = e.f; c.style.color = e.c; r.chips.appendChild(c);
        });
      }
      if (r.pieza) {   // la portada especial no lleva nada encima
        var src = piezaPN[k] || '';
        if (r.pSrc !== src) {
          r.pSrc = src; r.pTk++; r.pieza.innerHTML = '';
          if (src) {
            var mio = r.pTk;
            grabado(k, src).then(function (g) {
              if (r.pTk !== mio || !r.pieza.isConnected) return;
              var im = doc.createElement('img'); im.alt = 'Pieza'; im.src = g.url; if (!g.ok) im.className = 'crudo'; r.pieza.appendChild(im);
            });
          }
        }
      }
    }
    function aplicar(k) {
      var es = estadosPN[k] || {};
      if (refs[k]) pintarLomo(refs[k], k, es);
      if (pRef && pRef.k === k) pintarPortada(pRef.r, k, es);
      if (pRef && pRef.k === k && pRef.anim) { try { pRef.anim.refrescar(); } catch (e) { /* nada */ } }
    }
    function puntosEl() {
      var pts = el('div', 'bit-pts'), mp = {};
      TABS.forEach(function (t) { var d = el('span', 'pt'); pts.appendChild(d); mp[t.id] = d; });
      return { el: pts, mapa: mp };
    }
    function ponerCaja(e, x, y, w, h) { e.style.left = pct(x); e.style.top = pct(y); e.style.width = pct(w); e.style.height = pct(h); }
    // el lomo del estante: imagen del lomo con el número de parte en la plaquita vertical y 6 puntitos de estado abajo; p = posición en fracciones
    function lomoEl(it, p) {
      var k = it.clave;
      var b = el('button', 'bit-lomo'); b.type = 'button'; ponerCaja(b, p.x, p.y, p.w, p.h);
      b.setAttribute('aria-label', 'Sacar del estante la bitácora de ' + it.pn); b.title = it.pn;
      var im = doc.createElement('img'); im.src = 'bitacora-img/lomo.png'; im.alt = ''; im.draggable = false; b.appendChild(im);
      var tx = el('div', 'bit-txt v'); tx.appendChild(el('span', '', it.pn)); b.appendChild(tx); ajEst.push({ c: tx, v: true, lomo: true });
      var pt = puntosEl(); b.appendChild(pt.el);
      b.addEventListener('click', function () { sacarLibro(it, b); });
      refs[k] = { btn: b, pts: pt.mapa };
      return b;
    }
    // el libro original de Miguel: su imagen recortada (lomo-original.png) sobre el estante sin él (estante-base.jpg), para que se levante igual que los demás
    function libroOriginalEl(it) {
      var b = el('button', 'bit-lomo esp'); b.type = 'button';
      ponerCaja(b, LIBRO_ESP.x, LIBRO_ESP.y, LIBRO_ESP.x2 - LIBRO_ESP.x, LIBRO_ESP.y2 - LIBRO_ESP.y);
      b.setAttribute('aria-label', it ? 'Sacar del estante la bitácora de ' + it.pn : 'Libro PT00113897-R1: todavía no hay datos');
      var imO = doc.createElement('img'); imO.src = 'bitacora-img/lomo-original.png'; imO.alt = ''; imO.draggable = false; b.appendChild(imO);   // el libro de Miguel tal cual, suelto para que se levante como los demás
      if (it) {
        b.title = it.pn;
        var pt = puntosEl(); b.appendChild(pt.el);
        b.addEventListener('click', function () { sacarLibro(it, b); });
        refs[it.clave] = { btn: b, pts: pt.mapa };
      } else b.addEventListener('click', function () { aviso('Todavía no hay datos de este número de parte'); });
      return b;
    }
    // la portada (imagen del libro + PN en la placa + pieza en grabado dorado + separadores); solo existe mientras el libro está fuera del estante
    function libroEl(it) {
      var w = el('div', 'bit-libro'), k = it.clave, esp = esPNEspecial(it.pn);
      ajLib = [];
      var tapa = el('button', 'bit-tapa'); tapa.type = 'button';
      tapa.setAttribute('aria-label', 'Abrir la bitácora de ' + it.pn);
      var im = doc.createElement('img'); im.src = 'bitacora-img/' + (esp ? 'portada-pt00113897-r1.webp' : 'portada.webp'); im.alt = ''; im.draggable = false; tapa.appendChild(im);
      var pieza = null;
      if (!esp) {
        var pl = el('div', 'bit-txt bit-placa'); pl.appendChild(el('span', '', it.pn)); tapa.appendChild(pl); ajLib.push({ c: pl, v: false });
        pieza = el('div', 'bit-pieza'); tapa.appendChild(pieza);
      }
      // un toque abre el libro; doble toque lo devuelve al estante (se espera un momento para distinguirlos)
      var tToque = null;
      tapa.addEventListener('click', function () {
        if (tToque) { clearTimeout(tToque); tToque = null; cerrarPortada(); return; }
        tToque = setTimeout(function () { tToque = null; if (intentarAnimado(it, TABS[0].id, true)) return; abrirLibro(it.pn); }, 320);
      });
      w.appendChild(tapa);
      var chips = el('div', 'bit-chips');   // ya no se muestra debajo del libro (Miguel, dic 2026): el estado de cada sección está en los separadores
      var seps = el('div', 'bit-seps'), mapa = {};
      separadores().forEach(function (s) {
        var b = el('button', 'bit-sep'); b.type = 'button';
        var tx = el('span', 't'); (LINEAS_SEP[s.id] || [s.corto]).forEach(function (l) { tx.appendChild(el('span', 'l', l)); tx.appendChild(doc.createTextNode(' ')); }); tx.appendChild(el('span', 'm', '…')); b.appendChild(tx);   // la marca va justo debajo de la última palabra
        b.title = s.nombre;
        b.addEventListener('click', function () {
          if (intentarAnimado(it, s.id, true)) return;   // libro animado si existe; si no, lo de siempre
          if (modoAct === 'editar') abrirSeccion(TARJETAS.filter(function (x) { return x.id === s.id; })[0], it.pn);
          else abrirLibro(it.pn, s.id);
        });
        seps.appendChild(b); mapa[s.id] = b;
      });
      w.appendChild(seps);
      pRef = { k: k, r: { chips: chips, pieza: pieza, pSrc: null, pTk: 0, seps: mapa }, w: w, ov: null };
      return w;
    }
    /* ---- libro animado (libro-animado.js): se agrega sobre la portada; si falta o falla, todo sigue como antes ---- */
    var ENTREGA = { protocolo: 'Ficha del protocolo + PDF', checklist: 'Checklist de la validación', carpetas: 'ZIP con carpetas y fotos', setup: 'Excel oficial de Set-Up', roadmap: 'PowerPoint del Road map', notas: 'Hojas de notas' };
    // imagen o documento que se muestra en la hoja derecha del libro animado; nunca lanza ni escribe datos
    // avisa(r) = textos apenas se saben, sin esperar el documento
    function vistaPreviaDe(id, pn, avisa) {
      var cc = cacheDe(pn), kc = '__previa_' + id;
      if (cc[kc]) return cc[kc];
      var ya = function (r) { try { if (avisa) avisa(Object.assign({}, r)); } catch (e) { /* nada */ } };
      cc[kc] = (async function () {
        var r = { estado: undefined, dato: '', detalle: '', entrega: ENTREGA[id] || '' }, hay = false;
        try {
          var d = (await dato(id, pn)) || {};
          r.estado = estadoPestana(id, d); r.dato = textoCorto(id, d);
          if (id === 'protocolo') {
            if (d.fichas && d.lista && d.lista[0]) {
              var f = d.lista[0];
              r.detalle = d.lista.length > 1 ? d.lista.map(function (x) { return x.tipo || x.pdfNombre || 'Sin etapa'; }).join(' · ') : (f.pdfNombre || '');
              r.html = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>body{margin:0}' + (app.fichaCss || '') + '</style></head><body><div class="fb" style="padding:20px 26px">' + app.htmlFicha(f.vista || f.json, f.fecha, f.tipo) + '</div></body></html>';
              hay = true;
            }
          } else if (id === 'checklist') {
            if (d.existe) {
              if (d.av) r.detalle = d.av.hechas + ' de ' + d.av.total + ' tareas';
              ya(r);
              var A = global.Agenda, arch = A && A.archivosPara ? await A.archivosPara(pn) : [];
              var hs = (arch || []).filter(function (a) { return /\.html$/i.test(a.nombre); });
              var base = d.val ? ('Checklist ' + (d.val.nombre || d.val.pn || 'validacion')).replace(/[\\\/:*?"<>|]/g, '-').trim() : '';
              var h1 = hs.filter(function (a) { return base && a.nombre.indexOf(base) === 0; })[0] || hs[0];
              if (h1) { r.html = await h1.blob.text(); hay = true; }
            }
          } else if (id === 'carpetas') {
            if ((d.listos || d.archivos) && d.av) {
              r.html = Logica.htmlCarpetas(d.av.items || []); hay = true;
              r.detalle = Logica.textoFaltan((d.av.items || []).filter(function (i) { return !i.listo && !i.noAplica; }).map(function (i) { return i.etiqueta; }));
            }
          } else if (id === 'setup') {
            if (d.vista && d.vista.src) { r.img = d.vista.src; hay = true; }
            if (d.avance && d.avance.llenos < d.avance.total) r.detalle = d.avance.llenos + ' de ' + d.avance.total + ' casillas';
          } else if (id === 'roadmap') {
            if (d.aprobado) {
              ya(r);
              var ar = global.Roadmap && global.Roadmap.archivosPara ? await global.Roadmap.archivosPara(pn) : [];
              var png = (ar || []).filter(function (a) { return /\.png$/i.test(a.nombre); })[0];
              if (png) { var u = global.URL.createObjectURL(png.blob); minis.push(u); r.img = u; hay = true; }
            } else if (d.existe) r.detalle = 'Falta aprobarlo';
          } else if (id === 'notas') {
            if (d.infos && d.infos.length) {
              var sin = (d.estados || []).filter(function (e) { return e !== 'aprobada'; }).length;
              if (sin) r.detalle = sin + (sin === 1 ? ' hoja sin aprobar' : ' hojas sin aprobar');
              ya(r);
              var b = await app.pngDePagina(pn, d.infos[0].numero);
              if (b) { var u2 = global.URL.createObjectURL(b); minis.push(u2); r.img = u2; hay = true; }
            }
          }
        } catch (e) { hay = false; delete r.html; delete r.img; }
        if (!hay) { delete r.html; r.img = 'bitacora-img/ejemplo/' + id + '.jpg'; r.ejemplo = true; }
        return r;
      })();
      return cc[kc];
    }
    var CSS_ANIM = '.bit-anim{display:flex;justify-content:center;width:100%}.bit-pnb{flex:1 1 auto;align-self:center;min-width:0;margin:0 12px;color:#fff;font-weight:700;font-size:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bit-mb{display:flex;gap:8px;flex:none}.bit-mb button{min-height:44px;min-width:44px;padding:0 14px;font:inherit;font-size:16px;border:1px solid #7a5418;border-radius:10px;background:#f6ecd6;color:#2a1a08;cursor:pointer}.bit-mb button.on{background:#e2bd6a;font-weight:700}';
    function marcarBarraAnim() {
      var p = pRef; if (!p || !p.bAnim) return;
      p.bAnim.ver.classList.toggle('on', modoAct === 'ver'); p.bAnim.ver.setAttribute('aria-pressed', modoAct === 'ver' ? 'true' : 'false');
      p.bAnim.ed.classList.toggle('on', modoAct === 'editar'); p.bAnim.ed.setAttribute('aria-pressed', modoAct === 'editar' ? 'true' : 'false');
    }
    function desmontarAnim() {
      var p = pRef; if (!p) return;
      if (p.anim) { try { p.anim.cerrar(); } catch (e) { /* nada */ } p.anim = null; }
      if (p.host && p.host.parentNode) p.host.parentNode.removeChild(p.host);
      p.host = null;
      if (p.bAnim) { p.bAnim.nodos.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); }); p.bAnim = null; }
      if (p.w) { if (p.w.style.display === 'none') p.w.classList.remove('sale'); p.w.style.display = ''; }   // la portada no repite su salida del estante
    }
    // monta el libro animado dentro de la misma capa de la portada
    function abrirAnimado(it, id, animar) {
      var p = pRef;
      if (!global.LibroAnimado || !p || !p.ov || p.k !== it.clave) throw new Error('Sin libro animado');
      desmontarAnim();
      if (!doc.getElementById('bit-css-anim')) { var st = doc.createElement('style'); st.id = 'bit-css-anim'; st.textContent = CSS_ANIM; doc.head.appendChild(st); }
      var bar = p.ov.querySelector('.bit-sac-b'), cen = p.ov.querySelector('.bit-sac-c');
      if (!bar || !cen) throw new Error('Sin lugar para el libro animado');
      if (!p.bAnim) {
        var pnT = el('span', 'bit-pnb', it.pn); pnT.title = it.pn;
        var mb = el('div', 'bit-mb'), bv = el('button', '', '👁 Ver'), be = el('button', '', '✏️ Editar');
        bv.type = 'button'; be.type = 'button';
        bv.addEventListener('click', function () { if (botonesModo.ver) botonesModo.ver.click(); });
        be.addEventListener('click', function () { if (botonesModo.editar) botonesModo.editar.click(); });
        mb.appendChild(bv); mb.appendChild(be); bar.appendChild(pnT); bar.appendChild(mb);
        p.bAnim = { ver: bv, ed: be, nodos: [pnT, mb] };
      }
      var host = el('div', 'bit-anim'); cen.appendChild(host); p.host = host; p.w.style.display = 'none';
      var inst = null;
      inst = global.LibroAnimado.abrir({
        donde: host,
        tabs: TABS.map(function (t) { return { id: t.id, nombre: t.nombre, corto: t.corto, entrega: ENTREGA[t.id] }; }),
        inicial: id, animar: !!animar, oscuro: esOscuro(),
        modo: function () { return modoAct; },
        estadoDe: function (tid) { var e = estadosPN[it.clave]; return e ? e[tid] : undefined; },
        vista: function (tid, avisa) { return vistaPreviaDe(tid, it.pn, avisa); },
        alTocar: function (tid) {
          if (modoAct === 'editar') { abrirSeccion(TARJETAS.filter(function (x) { return x.id === tid; })[0], it.pn); volverEd = { clave: it.clave, tab: tid }; return; }
          volverAnim = { clave: it.clave };
          abrirLibro(it.pn, tid);
        },
        alCerrar: function () { if (pRef === p && p.anim === inst) desmontarAnim(); },   // se tocó la tapa de cuero: queda la portada cerrada
        alFallar: function () { if (pRef === p && p.anim === inst) { desmontarAnim(); abrirLibro(it.pn, id); } }   // faltan imágenes: se abre el libro de siempre
      });
      p.anim = inst;
      marcarBarraAnim();
    }
    // true si se abrió el libro animado; false (sin cambiar nada) si no existe o falla
    function intentarAnimado(it, id, animar) {
      if (!global.LibroAnimado || !pRef || !pRef.ov) return false;
      try { abrirAnimado(it, id, animar); return true; } catch (e) { try { desmontarAnim(); } catch (e2) { /* nada */ } return false; }
    }
    // «‹ Bitácoras» desde la vista libro: si se había salido del libro animado, vuelve a él (ya en el estante)
    function volverAlAnimado() {
      var v = volverAnim; volverAnim = null;
      if (!v || !refs[v.clave]) return;
      var item = items.filter(function (x) { return x.clave === v.clave; })[0];
      if (!item) return;
      try { irALibro(v.clave); sacarLibro(item, refs[v.clave].btn); intentarAnimado(item, v.tab || tabAct, false); } catch (e) { /* queda el estante */ }
    }
    function cerrarPortada(sinAnimar) {
      if (roLib) { roLib.disconnect(); roLib = null; }
      ajLib = [];
      if (!pRef) { Array.prototype.forEach.call(doc.querySelectorAll('.bit-sac'), function (o) { o.remove(); }); return; }
      var p = pRef; pRef = null;
      if (p.anim) { try { p.anim.cerrar(); } catch (e) { /* nada */ } p.anim = null; }
      if (p.tecla) doc.removeEventListener('keydown', p.tecla);
      if (p.ov) p.ov.remove();
      var rl = refs[p.k]; if (rl && rl.btn) rl.btn.classList.remove('fuera');
    }
    function sacarLibro(it, btn) {
      cerrarPortada(true);
      var ov = el('div', 'bit-sac' + (modoAct === 'editar' ? ' editar' : ''));
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Bitácora de ' + it.pn);
      var bar = el('div', 'bit-sac-b'), bv = el('button', 'bit-btn az', '‹ Devolver al estante'); bv.type = 'button';
      bar.appendChild(bv);
      var cen = el('div', 'bit-sac-c'), w = libroEl(it);
      cen.appendChild(w); ov.appendChild(bar); ov.appendChild(cen);
      pRef.ov = ov;
      bv.addEventListener('click', function () { cerrarPortada(); });
      ov.addEventListener('click', function (ev) { if (ev.target === ov || ev.target === cen) cerrarPortada(); });
      pRef.tecla = function (ev) { if (ev.key === 'Escape') cerrarPortada(); };
      doc.addEventListener('keydown', pRef.tecla);
      doc.body.appendChild(ov);
      aplicar(it.clave);
      roLib = vigilar(w);
      // el libro sale del lugar de su lomo hacia el centro (sin animación si la persona la tiene desactivada)
      var quieta = false; try { quieta = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* nada */ }
      if (!quieta && btn && btn.getBoundingClientRect) {
        var a = btn.getBoundingClientRect(), z = w.getBoundingClientRect();
        if (z.width && z.height) {
          w.style.setProperty('--dx', (a.left + a.width / 2 - (z.left + z.width / 2)) + 'px');
          w.style.setProperty('--dy', (a.top + a.height / 2 - (z.top + z.height / 2) - 24) + 'px');
          w.style.setProperty('--sx', (a.width / z.width).toFixed(3)); w.style.setProperty('--sy', (a.height / z.height).toFixed(3));
          w.classList.add('sale');
        }
      }
      if (btn) btn.classList.add('fuera');
      try { if (global.LibroAnimado) global.LibroAnimado.preparar(); } catch (e) { /* nada */ }
    }
    // estantes en fila hacia la derecha, uno por pantalla; solo se pasa de uno a otro con las flechas ‹ ›
    var pistaEl = null, navIdx = 0, navMarcar = null, navResize = false;
    function hojasNav() { return pistaEl ? Array.prototype.slice.call(pistaEl.children) : []; }
    function irEstante(i, suave) {
      var hs = hojasNav(); if (!hs.length) return;
      navIdx = Math.max(0, Math.min(hs.length - 1, i));
      var x = navIdx * pistaEl.clientWidth;
      if (suave) { try { pistaEl.scrollTo({ left: x, behavior: 'smooth' }); } catch (e) { pistaEl.scrollLeft = x; } }
      else pistaEl.scrollLeft = x;
      if (navMarcar) navMarcar();
    }
    // lleva sin animación al estante donde está el libro de esa clave
    function irALibro(clave) {
      var b = refs[clave] && refs[clave].btn, h = b && b.closest ? b.closest('.bit-hoja') : null;
      var i = hojasNav().indexOf(h); if (i >= 0) irEstante(i, false);
    }
    function ponerNavEst() {
      var hs = hojasNav(); if (!hs.length) return;
      if (!navResize && global.addEventListener) { navResize = true; global.addEventListener('resize', function () { if (pistaEl && pistaEl.isConnected) irEstante(navIdx, false); }); }
      irEstante(navIdx, false);
      // si algo movió la fila (por ejemplo al buscar un libro), el número sigue al estante que se ve
      pistaEl.addEventListener('scroll', function () { var w = pistaEl.clientWidth; if (w) { var i = Math.round(pistaEl.scrollLeft / w); if (i !== navIdx && Math.abs(pistaEl.scrollLeft - i * w) < 2) { navIdx = i; if (navMarcar) navMarcar(); } } }, { passive: true });
      if (hs.length < 2) { navMarcar = null; return; }
      var izq = el('div', 'bit-navest izq'), der = el('div', 'bit-navest der');
      var bI = el('button', '', '‹'), bD = el('button', '', '›'), cont = el('span');
      bI.type = 'button'; bD.type = 'button'; bI.setAttribute('aria-label', 'Estante anterior'); bD.setAttribute('aria-label', 'Estante siguiente');
      izq.appendChild(bI); der.appendChild(bD); der.appendChild(cont); estEl.appendChild(izq); estEl.appendChild(der);
      navMarcar = function () { var n = hojasNav().length; cont.textContent = (navIdx + 1) + '/' + n; bI.disabled = navIdx <= 0; bD.disabled = navIdx >= n - 1; };
      bI.addEventListener('click', function () { irEstante(navIdx - 1, true); });
      bD.addEventListener('click', function () { irEstante(navIdx + 1, true); });
      navMarcar();
    }
    function pintarLista() {
      if (!estEl) return;
      var abierta = pRef ? pRef.k : '';
      refs = {}; ajEst = []; estEl.innerHTML = '';
      if (roEst) { roEst.disconnect(); roEst = null; }
      var vis = filtrarEstante(items, busq);
      // el libro original (PN especial) está dibujado en la imagen: siempre se ve, y sus datos salen de los items
      var esp = null;
      items.forEach(function (it) { if (!esp && esPNEspecial(it.pn)) esp = it; });
      pistaEl = el('div', 'bit-pista'); navMarcar = null;
      agruparPorCliente(vis, null).forEach(function (g) {
        var conOrig = !!esp && g.items.indexOf(esp) >= 0;
        var otros = g.items.filter(function (it) { return it !== esp; });
        var geo = posicionesEstante(otros.length, REPISAS, conOrig), cajas = [];
        for (var e = 0; e < geo.estantes; e++) {
          var c = el('div', 'bit-est1'), pl = placaEl(g.nombre), hoja = el('div', 'bit-hoja'); c.appendChild(pl); hoja.appendChild(c); pistaEl.appendChild(hoja); cajas.push(c);
          ajEst.push({ c: pl, placa: true });
        }
        if (conOrig) cajas[0].appendChild(libroOriginalEl(esp));
        otros.forEach(function (it, i) { var p = geo.pos[i]; cajas[p.estante].appendChild(lomoEl(it, p)); });
      });
      if (pistaEl.children.length) estEl.appendChild(pistaEl); else pistaEl = null;
      items.forEach(function (it) { if (refs[it.clave]) aplicar(it.clave); });
      if (abierta && refs[abierta]) refs[abierta].btn.classList.add('fuera');
      if (!items.length) {
        estEl.appendChild(el('p', 'bit-vacio', 'Aún no hay bitácoras. Escriba una hoja con su número de parte y aparecerá aquí.'));
        estEl.appendChild(el('p', 'bit-sub', 'Encontrado en este aparato: hojas ' + (diag.libros || 0) + ' · checklist ' + (diag.check || 0) + ' · set-up ' + (diag.setup || 0) + ' · road map ' + (diag.road || 0) + ' · protocolo ' + (diag.prot || 0) + (diag.error ? ' · error: ' + diag.error : '')));
        var bR = el('button', 'bit-btn az', '↻ Volver a buscar'); bR.type = 'button'; bR.addEventListener('click', function () { Bitacora.abrir(); }); estEl.appendChild(bR);
        estEl.appendChild(botonNueva());
      } else if (!vis.length) estEl.appendChild(el('p', 'bit-vacio', 'Ninguna bitácora coincide con «' + busq + '».'));
      ponerNavEst();
      roEst = vigilar(estEl);
    }
    // calcula estados y portada de a poco (una bitácora tras otra) para no trabar la pantalla
    async function cargarEstante(mi) {
      var pausa = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
      var ordenIni = items.map(function (x) { return x.clave; }).join('|');
      for (var i = 0; i < items.length; i++) {
        var it = items[i], k = it.clave, pn = it.pn;
        if (mi !== tkE) return;
        if (portadaPN[k] && estadosPN[k] && Object.keys(estadosPN[k]).length === TABS.length) continue;
        estadosPN[k] = estadosPN[k] || {};
        var order = ['notas'].concat(TABS.map(function (t) { return t.id; }).filter(function (id) { return id !== 'notas'; }));
        for (var j = 0; j < order.length; j++) {
          var id = order[j], d;
          try { d = await dato(id, pn); } catch (e) { d = {}; }
          if (mi !== tkE) return;
          estadosPN[k][id] = estadoPestana(id, d);
          if (id === 'notas') {
            var inf = (d && d.infos) || [];
            portadaPN[k] = { hojas: inf.length, estados: (d && d.estados) || [], ultima: (d && d.ultima) || 0 };
            if (portadaPN[k].ultima > (it.act || 0)) it.act = portadaPN[k].ultima;
          }
          if (id === 'notas' && !(k in piezaPN)) {
            try {
              var mp = await mapaDe(pn); if (mi !== tkE) return;
              var ip = imagenPortada(mp && mp.pieza && mp.pieza.src, null);
              if (ip.tipo === 'pieza' && ip.blob) { var ub = global.URL.createObjectURL(ip.blob); minis.push(ub); piezaPN[k] = ub; } else piezaPN[k] = ip.tipo === 'pieza' ? ip.src : '';
            } catch (e) { piezaPN[k] = ''; }
          }
          aplicar(k);
          await pausa();
        }
      }
      // con la última hoja ya conocida, si cambió el orden y nadie ha tocado la pantalla, se reacomoda una vez
      if (mi === tkE && !tocado) {
        items = ordenarEstante(items);
        if (items.map(function (x) { return x.clave; }).join('|') !== ordenIni) pintarLista();
      }
    }
    function abrirEstante() {
      tk++; var mi = ++tkE;
      vista = 'estante'; pnAct = ''; tocado = false;
      cerrarPortada(true); soltarUrls();
      if (tabsEl) tabsEl.style.display = 'none';
      pintarCab();
      cuerpo.innerHTML = ''; cuerpo.scrollTop = 0;
      fondoEstante();
      estEl = el('div', 'bit-est'); cuerpo.appendChild(estEl);
      estEl.addEventListener('pointerdown', function () { tocado = true; });
      pintarModo();
      pintarLista();
      cargarEstante(mi);
    }
    function esOscuro() { return doc.documentElement.classList.contains('oscuro'); }
    function fondoEstante() { if (cuerpo && vista !== 'libro') cuerpo.style.background = esOscuro() ? '#201d1a' : '#f1e8d6'; }   // pared alrededor del estante
    // 🌙 / ☀️: cambia el modo en este aparato (se recuerda en localStorage; index.html lo pone antes de pintar)
    function botonOscuro() {
      var b = el('button', 'bit-btn', esOscuro() ? '☀️ Claro' : '🌙 Oscuro'); b.type = 'button'; b.setAttribute('aria-label', esOscuro() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
      b.addEventListener('click', function () { var si = !esOscuro(); if (global.Oscuro) global.Oscuro.poner(si); fondoEstante(); pintarCab(); });
      return b;
    }
    function pintarCab() {
      raiz.classList.toggle('est', vista !== 'libro');
      var cab = raiz.querySelector('.bit-cab');
      cab.innerHTML = '';
      if (vista === 'libro') {
        var bA = el('button', 'bit-btn az', '‹ Bitácoras'); bA.type = 'button';
        bA.addEventListener('click', function () { abrirEstante(); });
        bA.addEventListener('click', function () { volverAlAnimado(); });   // si venía del libro animado, regresa a él
        cab.appendChild(bA);
        var h = el('h2', '', pnAct); h.style.minWidth = '0'; h.style.overflowWrap = 'anywhere'; cab.appendChild(h);
        var bR = el('button', 'bit-btn', '↻'); bR.type = 'button'; bR.setAttribute('aria-label', 'Actualizar'); bR.addEventListener('click', refrescarLibro);
        cab.appendChild(bR);
      } else {
        cab.appendChild(el('h2', '', '📒 Bitácora'));
        busEl = el('input', 'bit-bus'); busEl.type = 'search'; busEl.placeholder = 'Buscar número de parte'; busEl.value = busq; busEl.setAttribute('aria-label', 'Buscar número de parte');
        busEl.addEventListener('input', function () { busq = busEl.value; navIdx = 0; pintarLista(); });
        cab.appendChild(busEl);
        var bR2 = el('button', 'bit-btn', '↻'); bR2.type = 'button'; bR2.setAttribute('aria-label', 'Actualizar'); bR2.addEventListener('click', function () { limpiarCache(); Bitacora.abrir(); });
        cab.appendChild(bR2);
        cab.appendChild(botonNueva());
      }
      cab.appendChild(el('span', 'bit-espacio'));
      // el estante es la pantalla principal: desde aquí se va a la hoja de notas o se cierra la app
      if (vista !== 'libro') {
        cab.appendChild(botonOscuro());
        var bN = el('button', 'bit-btn', '📝 Hoja de notas'); bN.type = 'button'; bN.addEventListener('click', cerrar); cab.appendChild(bN);
        var bC = el('button', 'bit-btn bit-salir', '✕ Cerrar app'); bC.type = 'button';
        bC.addEventListener('click', function () {
          if (!app || !app.cerrarApp) return;
          bC.disabled = true; bC.textContent = 'Cerrando…';
          Promise.resolve(app.cerrarApp()).catch(function () { /* avisa la app */ }).then(function () { bC.disabled = false; bC.textContent = '✕ Cerrar app'; });
        });
        cab.appendChild(bC);
      }
      var barraS = global.Secciones ? global.Secciones.barra('bitacora', function () { return pnAct; }, cerrar, 'bit-btn') : null;
      if (barraS) cab.appendChild(barraS);
      // el interruptor Visualización / Edición va en la misma fila del menú «Ir a:» (no en una fila aparte)
      if (modoEl) (barraS || cab).appendChild(modoEl);
    }
    function cerrar() {
      tk++; tkE++; volverAnim = null; cerrarPortada(true); soltarUrls(); soltarMinis(); miniPN = {}; piezaPN = {};
      try { if (global.LibroAnimado) global.LibroAnimado.liberar(); } catch (e) { /* nada */ }
      if (roEst) { roEst.disconnect(); roEst = null; }
      if (raiz) raiz.style.display = 'none';
      if (cuerpo) cuerpo.innerHTML = '';
    }

    Bitacora.init = function (a) {
      app = a; ponerCss();
      if (raiz) return;
      raiz = el('div'); raiz.id = 'bit-raiz';
      raiz.appendChild(el('div', 'bit-cab'));
      modoEl = el('div', 'bit-modo'); modoEl.setAttribute('role', 'group'); modoEl.setAttribute('aria-label', 'Modo');
      var cambiarModo = function (m) { if (modoAct === m) return; modoAct = m; lsSet(K_MODO, modoAct); if (vista === 'libro') pintarTab(); else { pintarModo(); items.forEach(function (it) { aplicar(it.clave); }); } };
      var lbVer = el('span', 'lb', '👁 Visualización'), sw = el('button', 'bit-sw'), lbEd = el('span', 'lb', '✏️ Edición');
      sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-label', 'Modo edición');
      sw.addEventListener('click', function () { cambiarModo(modoAct === 'editar' ? 'ver' : 'editar'); });
      lbVer.addEventListener('click', function () { cambiarModo('ver'); }); lbEd.addEventListener('click', function () { cambiarModo('editar'); });
      modoEl.appendChild(lbVer); modoEl.appendChild(sw); modoEl.appendChild(lbEd);
      botonesModo = { ver: lbVer, editar: lbEd, sw: sw };
      raiz.appendChild(modoEl);
      tabsEl = el('div', 'bit-tabs'); tabsEl.setAttribute('role', 'tablist'); raiz.appendChild(tabsEl);
      cuerpo = el('div', 'bit-cuerpo'); raiz.appendChild(cuerpo);
      doc.body.appendChild(raiz);
      // llegaron cambios de otro aparato: se vuelve a leer lo que se ve
      global.addEventListener('ldp:local', function () { if (raiz && raiz.style.display === 'flex') { if (vista === 'libro' && pnAct) refrescarLibro(); else if (vista === 'estante') Bitacora.abrir(); } });
      global.addEventListener('ldp:datos', function () {
        if (!raiz || raiz.style.display !== 'flex') return;
        if (vista === 'libro' && pnAct) refrescarLibro(); else if (vista === 'estante') { limpiarCache(); Bitacora.abrir(); }
      });
    };
    // sin PN abre el estante; con PN abre el libro de ese número de parte
    Bitacora.abrir = async function (pn) {
      if (!raiz) return;
      limpiarCache();   // siempre se vuelve a leer: lo que se cambió en una sección (pieza del Road map, fotos…) aparece al volver
      raiz.style.display = 'flex';
      modoAct = modoValido(lsGet(K_MODO));
      var t = lsGet(K_TAB); if (t === 'fotos') t = 'carpetas'; if (TABS.some(function (x) { return x.id === t; })) tabAct = t;
      var mi = ++tk; tkE++;
      cuerpo.innerHTML = ''; cuerpo.appendChild(el('p', 'bit-vacio', 'Cargando las bitácoras…'));
      var libros = [], vals = [], setups = [], mapasL = [], fichas = [];
      try {
        var r = await Promise.all([
          Promise.resolve(app.listarLibros()).catch(function () { return []; }),
          leerStore('ldp-agenda', 'validaciones'), leerStore('ldp-setup', 'hojas'), leerStore('ldp-roadmap', 'mapas'), leerStore('ldp-protocolo', 'fichas')
        ]);
        libros = r[0] || []; vals = r[1]; setups = r[2]; mapasL = r[3]; fichas = r[4];
      } catch (e) { diag.error = String(e && e.message || e); }
      diag.libros = libros.length; diag.check = vals.length; diag.setup = setups.length; diag.road = mapasL.length; diag.prot = fichas.length;
      if (mi !== tk) return;
      // bitácoras nuevas: el registro '__bitacoras__' de la base del Set-Up (viaja a la nube) + el espejo local
      var enBase = [];
      setups.forEach(function (h) { if (h && Array.isArray(h.bitacoras)) enBase = enBase.concat(h.bitacoras); });
      var nuevas = unirNuevas(enBase, nuevasLocales());
      lista = unirPNs([libros.map(function (l) { return l.pn; }), vals.map(function (v) { return v.pn; }), setups.map(function (h) { return h.pn; }),
        mapasL.map(function (m) { return m.pn; }), fichas.map(function (f) { return f.pnTexto || f.pn; }), nuevas.map(function (b) { return b.pn; })]);
      var elegido = String(pn || '').trim();
      if (elegido && !lista.some(function (x) { return x.clave === claveDe(elegido); })) lista = unirPNs([[elegido], lista.map(function (x) { return x.pn; })]);
      var act = actividadPorPN([
        vals.map(function (v) { return { pn: v.pn, ts: Math.max(tsDe(v.modificada), tsDe(v.creada)) }; }),
        setups.map(function (h) { return { pn: h.pn, ts: h.modificada }; }),
        mapasL.map(function (m) { return { pn: m.pn, ts: Math.max(tsDe(m.actualizado), tsDe(m.aprobado)) }; }),
        fichas.map(function (f) { return { pn: f.pnTexto || f.pn, ts: f.fecha }; }),
        nuevas.map(function (b) { return { pn: b.pn, ts: b.creada }; })
      ]);
      var clientesPN = clientesPorPN({ nuevas: nuevas, vals: vals, setups: setups, fichas: fichas, libros: libros });
      items = ordenarEstante(lista.map(function (x) { var o = { clave: x.clave, pn: x.pn, act: act[x.clave] || 0, cliente: clientesPN[x.clave] || '' }; var p = portadaPN[x.clave]; if (p && p.ultima > o.act) o.act = p.ultima; return o; }));
      // el libro animado sigue abierto en su pestaña al volver del editor, o si se releyó todo mientras se veía (cambios de otro aparato)
      var reg = !elegido && pRef && pRef.anim ? { clave: pRef.k, tab: pRef.anim.actual() } : (volverEd && elegido && claveDe(elegido) === volverEd.clave ? volverEd : null);
      volverEd = null;
      if (reg && global.LibroAnimado) {
        abrirEstante(); volverAnim = reg; volverAlAnimado();
        if (!elegido || (pRef && pRef.anim)) return;
      }
      if (elegido) abrirLibro(elegido); else abrirEstante();
    };
    Bitacora.cerrar = cerrar;
    // la misma ficha en páginas, para la sección Protocolos
    Bitacora.fichaEnPaginas = function (f, cont, opc) { ponerCss(); fichaPaginada(f, cont, opc); };
  })();
  else {
    Bitacora.init = function () {};
    Bitacora.abrir = function () { return Promise.resolve(); };
    Bitacora.cerrar = function () {};
  }

  if (global) global.Bitacora = Bitacora;
  if (typeof module !== 'undefined' && module.exports) module.exports = { logica: Logica };
})(typeof window !== 'undefined' ? window : null);
