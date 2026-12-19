// Bitácora: consulta por número de parte (PN). Una pestaña por sección con la versión final de cada documento;
// si la sección está en progreso (o sin empezar) muestra una imagen «En progreso» y pregunta si quiere ir a la sección.
// Es lo primero que aparece al abrir la app. SOLO VER: no guarda nada; la data se llena en cada sección (que siguen igual).
// JS puro, sin dependencias. Exporta window.Bitacora (y module.exports en Node, solo la lógica pura en .logica).
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  // orden de las pestañas (decisión de Miguel); ir = clave de Secciones.ir
  var TABS = [
    { id: 'protocolo', nombre: 'Protocolo', corto: 'Prot', ir: 'protocolo', irNombre: 'Protocolo' },
    { id: 'checklist', nombre: 'Checklist', corto: 'Check', ir: 'agenda', irNombre: 'Checklist' },
    { id: 'carpetas', nombre: 'Carpetas de validación y Set-Up', corto: 'Carp', ir: 'validacion', irNombre: 'Fotos y ZIP' },
    { id: 'setup', nombre: 'Set-Up', corto: 'Set-Up', ir: 'setup', irNombre: 'Set-Up' },
    { id: 'roadmap', nombre: 'Road map', corto: 'Road', ir: 'roadmap', irNombre: 'Road map' },
    { id: 'notas', nombre: 'Notas de la validación', corto: 'Notas', ir: 'notas', irNombre: 'Notas de la validación' }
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
  function estadoPestana(tipo, d) {
    d = d || {};
    switch (tipo) {
      case 'protocolo': return d.fichas > 0 ? 'terminado' : 'vacio';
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
    { id: 'carpetas', icono: '📁', nombre: 'Fotos y ZIP (carpetas de validación y Set-Up)', ir: 'validacion' },
    { id: 'setup', icono: '🏭', nombre: 'Hoja de Set-Up', ir: 'setup' },
    { id: 'roadmap', icono: '🗺', nombre: 'Road map', ir: 'roadmap' },
    { id: 'notas', icono: '📝', nombre: 'Notas de la validación (hojas)', ir: 'notas' }
  ];
  // texto corto de avance para cada tarjeta, a partir de los datos livianos
  function textoCorto(tipo, d) {
    d = d || {};
    switch (tipo) {
      case 'protocolo': return d.fichas > 0 ? d.fichas + (d.fichas === 1 ? ' protocolo leído' : ' protocolos leídos') : 'Sin protocolo';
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
    altoLomo: altoLomo, imagenPortada: imagenPortada,
    ordenarEstante: ordenarEstante, filtrarEstante: filtrarEstante, claveBusqueda: claveBusqueda, separadores: separadores,
    actividadPorPN: actividadPorPN, tsDe: tsDe, fechaCorta: fechaCorta, colorPN: colorPN,
    modoValido: modoValido, TARJETAS: TARJETAS, textoCorto: textoCorto,
    TABS: TABS, claveDe: claveDe, unirPNs: unirPNs, pnPorDefecto: pnPorDefecto, elegirValidacion: elegirValidacion,
    estadoPestana: estadoPestana, textoAvance: textoAvance, marcaDe: marcaDe, estadoDePagina: estadoDePagina
  };
  var Bitacora = { logica: Logica };

  /* =================== Pantalla (solo en el navegador) =================== */
  if (global && global.document) (function () {
    var doc = global.document;
    var app = null, raiz = null, cssPuesto = false;
    var pnAct = '', lista = [], tabAct = 'protocolo', cachePN = {}, mapasP = null, urls = [], tk = 0, cuerpo = null, tabsEl = null, botonesTab = {};
    var vista = 'estante', items = [], busq = '', tkE = 0, tocado = false, refs = {}, estadosPN = {}, portadaPN = {}, miniPN = {}, piezaPN = {}, minis = [], busEl = null, estEl = null, pRef = null;
    var K_PN = 'ldp.bitacora.pn', K_TAB = 'ldp.bitacora.tab', K_MODO = 'ldp.bitacora.modo';
    var modoAct = 'ver', modoEl = null, botonesModo = {};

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
      '.bit-chip{display:inline-block;padding:3px 10px;border-radius:999px;font-size:13px;font-weight:700;white-space:nowrap}' +
      '.bit-fila{background:#fff;border-radius:14px;box-shadow:0 1px 2px rgba(15,23,42,.06);margin-bottom:8px;padding:10px 14px}' +
      '.bit-fila .h{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;min-height:34px}' +
      '.bit-fila .n{flex:1 1 220px;font-weight:600;min-width:0}' +
      '.bit-min{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}' +
      '.bit-min img{width:120px;height:90px;object-fit:cover;border-radius:8px;background:#e5e7eb}' +
      '.bit-hoja{background:#fff;border-radius:14px;box-shadow:0 1px 3px rgba(15,23,42,.1);margin-bottom:14px;padding:10px}' +
      '.bit-hoja .h{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-bottom:8px}' +
      '.bit-hoja .n{flex:1 1 200px;font-weight:700}' +
      '.bit-hoja .esp{color:#5f6877;padding:30px 0;text-align:center}' +
      '.bit-hoja img{display:block;width:100%;height:auto;border-radius:8px}' +
      '.bit-ficha{width:100%;border:0;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(15,23,42,.12);min-height:300px}' +
      '.bit-arbol details.bit-carp{margin:4px 0}' +
      '.bit-arbol summary{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;min-height:44px;padding:6px 10px;background:#fff;border-radius:10px;box-shadow:0 1px 2px rgba(15,23,42,.06);cursor:pointer;touch-action:manipulation}' +
      '.bit-arbol summary .n{font-weight:700;min-width:0;overflow-wrap:anywhere}' +
      '.bit-carp-c{margin:2px 0 6px 14px;padding-left:12px;border-left:2px solid #cdbf9f}' +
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
      '.bit-modo{display:flex;justify-content:flex-end;align-items:center;gap:10px;flex:none;padding:6px 14px;background:rgba(255,255,255,.8);font-weight:600;color:#5b6472}' +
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
      '.bit-est{display:flex;flex-wrap:wrap;gap:0 7px;padding:14px 14px 0;align-items:flex-end;background:repeating-linear-gradient(to bottom,transparent 0,transparent 340px,#a9753f 340px,#8b5a2b 350px,#5e3b1a 352px,#5e3b1a 354px,rgba(0,0,0,.28) 354px,rgba(0,0,0,0) 366px)}' +
      '.bit-lc{box-sizing:border-box;height:366px;width:64px;flex:none;padding-bottom:26px;display:flex;align-items:flex-end}' +
      '.bit-lomo{position:relative;width:64px;display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 0 8px;border:0;border-radius:4px 4px 2px 2px;color:#fff;font:inherit;cursor:pointer;touch-action:manipulation;box-shadow:inset 3px 0 0 rgba(255,255,255,.16),inset -4px 0 0 rgba(0,0,0,.22),0 2px 5px rgba(0,0,0,.3);transition:transform .12s}' +
      '.bit-lomo:before,.bit-lomo:after{content:"";position:absolute;left:0;right:0;height:3px;background:rgba(255,255,255,.35)}.bit-lomo:before{top:5px}.bit-lomo:after{bottom:34px}' +
      '.bit-lomo:hover{transform:translateY(-6px)}.bit-lomo:active{transform:translateY(-3px)}' +
      '.bit-lomo.fuera{visibility:hidden}' +
      '.bit-lomo .ico{flex:none;width:44px;height:44px;border-radius:50%;background:#fff center/contain no-repeat;box-shadow:0 1px 2px rgba(0,0,0,.3)}' +
      '.bit-lomo .mq{flex:1 1 auto;min-height:0;width:46px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.94);color:#1f2430;border-radius:4px;overflow:hidden;writing-mode:vertical-rl;font-size:18px;font-weight:700;line-height:22px;white-space:nowrap;letter-spacing:.5px}' +
      '.bit-lomo .pts{flex:none;width:40px;display:flex;flex-wrap:wrap;gap:4px;justify-content:center}' +
      '.bit-lomo .pt{width:10px;height:10px;border-radius:50%;background:#9ca3af;box-shadow:0 0 0 1px rgba(0,0,0,.35)}.bit-lomo .pt.terminado{background:#22c55e}.bit-lomo .pt.progreso{background:#f59e0b}' +
      '.bit-sac{position:fixed;inset:0;z-index:250;display:flex;flex-direction:column;align-items:center;gap:10px;padding:10px 10px 14px;background:rgba(15,23,42,.78);overflow:auto;animation:bit-vel .25s ease-out}' +
      '.bit-sac-b{align-self:stretch;display:flex;flex:none}' +
      '.bit-sac-c{flex:1 1 auto;display:flex;align-items:center;justify-content:center;min-height:0;padding-right:40px}' +
      '.bit-libro.sale{animation:bit-sale .35s cubic-bezier(.2,.8,.3,1)}' +
      '@keyframes bit-vel{from{opacity:0}to{opacity:1}}' +
      '@keyframes bit-sale{0%{transform:translate(var(--dx),var(--dy)) scale(var(--sx),var(--sy));opacity:.5}60%{opacity:1}100%{transform:none;opacity:1}}' +
      '@media (prefers-reduced-motion:reduce){.bit-sac,.bit-libro.sale{animation:none}.bit-lomo{transition:none}}' +
      '.bit-libro{position:relative;width:300px;height:min(520px,80vh);min-height:400px;margin-right:36px;flex:none}' +
      '.bit-tapa{position:relative;display:flex;flex-direction:column;gap:6px;width:100%;height:100%;border:0;border-radius:6px 16px 16px 6px;padding:16px 14px 12px 26px;color:#fff;text-align:left;font:inherit;cursor:pointer;touch-action:manipulation;overflow:hidden;box-shadow:0 1px 2px rgba(15,23,42,.1),0 10px 24px rgba(30,30,50,.18)}' +
      '.bit-tapa:active{transform:scale(.98)}' +
      '.bit-tapa:before{content:"";position:absolute;left:0;top:0;bottom:0;width:14px;background:rgba(0,0,0,.22)}' +
      '.bit-tapa:after{content:"";position:absolute;left:14px;top:0;bottom:0;width:2px;background:rgba(255,255,255,.18)}' +
      '.bit-etq{background:rgba(255,255,255,.94);color:#1f2430;border-radius:8px;padding:8px 10px;margin-top:2px;max-height:96px;overflow:hidden}' +
      '.bit-pn{font-size:22px;font-weight:700;line-height:26px;word-break:break-word}' +
      '.bit-mini{flex:1 1 90px;min-height:90px;border-radius:6px;background:#fff center/contain no-repeat;display:flex;align-items:center;justify-content:center;font-size:44px;opacity:.95}.bit-mini.hoja{background-position:center top;background-size:cover}.bit-mini.vacio{opacity:.4}.bit-mini.pieza{position:relative;overflow:hidden}.bit-mini.pieza img{position:absolute;top:12.5%;left:12.5%;width:75%;height:75%;object-fit:contain}' +
      '.bit-meta{font-size:13px;opacity:.95;min-height:17px}' +
      '.bit-chips{display:flex;flex-wrap:wrap;gap:4px;min-height:22px}' +
      '.bit-chipe{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:700;line-height:18px}' +
      '.bit-seps{position:absolute;top:12px;right:-36px;width:38px;display:flex;flex-direction:column;gap:5px}' +
      '.bit-sep{width:38px;min-height:64px;flex:none;border:1px solid rgba(15,23,42,.18);border-left:none;border-radius:0 10px 10px 0;padding:2px 0;background:#e5e7eb;color:#4b5563;font:inherit;font-size:14px;font-weight:700;cursor:pointer;touch-action:manipulation;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;box-shadow:1px 1px 3px rgba(15,23,42,.15)}' +
      '.bit-sep .t{writing-mode:vertical-rl;line-height:1;white-space:nowrap}.bit-sep .m{font-size:13px;line-height:1}' +
      '.bit-sep.terminado{background:#dcf5e4;color:#15803d;border-color:#9bd3ae}.bit-sep.progreso{background:#fdf1dc;color:#b45309;border-color:#e8c98f}' +
      '.bit-est.editar .bit-sep,.bit-sac.editar .bit-sep{border:2px solid #d97706;border-left:none}' +
      '.bit-sep:active{transform:translateX(2px)}' +
      '@media (max-width:480px){.bit-libro{width:min(300px,calc(100vw - 70px))}}';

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
        return p.then(function (l) { return { fichas: l.length, lista: l }; });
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
    function dato(id, pn) {
      var cc = cacheDe(pn), c = cc[id];
      if (!c) { c = cc[id] = LIVIANOS[id](pn).catch(function () { return {}; }); }
      return c;
    }
    function limpiarCache() { cachePN = {}; mapasP = null; estadosPN = {}; portadaPN = {}; miniPN = {}; piezaPN = {}; soltarMinis(); }
    function soltarMinis() { minis.forEach(function (u) { try { global.URL.revokeObjectURL(u); } catch (e) { /* nada */ } }); minis = []; }

    /* ---- contenido de cada pestaña ---- */
    var CONTENIDO = {
      protocolo: async function (d, t, pn, cont) {
        if (!d.fichas) { cont.appendChild(bloqueProgreso(t, 'Todavía no hay protocolo leído para este número de parte.')); return; }
        var f = d.lista[0];
        cont.appendChild(titulo('Protocolo', d.fichas > 1 ? 'Se muestra el más reciente de ' + d.fichas + ' protocolos.' : ''));
        var fr = el('iframe', 'bit-ficha'); fr.setAttribute('sandbox', 'allow-same-origin'); fr.title = 'Ficha del protocolo';
        var html;
        try { html = app.htmlFicha(f.json, f.fecha); } catch (e) { cont.appendChild(el('p', 'bit-vacio', 'No se pudo mostrar la ficha: ' + (e && e.message || e))); return; }
        fr.srcdoc = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>body{margin:0;background:#fff}.fb{padding:12px 16px}' + (app.fichaCss || '') + '</style></head><body><div class="fb">' + html + '</div></body></html>';
        fr.addEventListener('load', function () {
          try { var h = fr.contentDocument.documentElement.scrollHeight; if (h) fr.style.height = (h + 8) + 'px'; } catch (e) { fr.style.height = '80vh'; }
        });
        cont.appendChild(fr);
      },
      checklist: async function (d, t, pn, cont) {
        if (!d.existe) { cont.appendChild(bloqueProgreso(t, 'Todavía no hay checklist para este número de parte.')); return; }
        var v = d.val, A = global.Agenda && global.Agenda.logica, est = {};
        if (A) A.ESTADOS.forEach(function (e) { est[e.id] = e; });
        if (d.pct < 100) cont.appendChild(bloqueProgreso(t, textoAvance(d.av.hechas, d.av.total, 'tareas'), { compacto: true }));
        cont.appendChild(titulo(v.nombre || 'Checklist', (v.cliente ? 'Cliente: ' + v.cliente + ' · ' : '') + 'Avance: ' + d.pct + ' %' + (v.fechaInicio || v.fechaFinal ? ' · ' + (v.fechaInicio || '') + ' → ' + (v.fechaFinal || '') : '')));
        (v.etapas || []).forEach(function (e) {
          var box = el('div', 'bit-etapa'), h = el('h4'); h.style.background = e.color || '#eee';
          var a = A ? A.avanceEtapa(e) : { hechas: 0, total: (e.tareas || []).length };
          h.appendChild(el('span', '', e.nombre)); h.appendChild(el('span', '', a.hechas + ' de ' + a.total));
          box.appendChild(h);
          (e.tareas || []).forEach(function (tr) {
            var s = est[tr.estado] || est.todo || { nombre: tr.estado || 'to do', color: '#ECC9A6', texto: '#3a2a14' };
            var fila = el('div', 'bit-tarea');
            fila.appendChild(el('span', 't', tr.texto));
            var chip = el('span', 'bit-chip', s.nombre); chip.style.background = s.color; chip.style.color = s.texto; fila.appendChild(chip);
            if (tr.inicio || tr.fin) fila.appendChild(el('span', 'f', (tr.inicio || '—') + ' → ' + (tr.fin || '—')));
            if (tr.nota) fila.appendChild(el('span', 'f', '📝 ' + tr.nota));
            box.appendChild(fila);
          });
          cont.appendChild(box);
        });
      },
      roadmap: async function (d, t, pn, cont, mio) {
        if (!d.aprobado) {
          cont.appendChild(bloqueProgreso(t, d.existe ? 'El road map está armado pero todavía no está aprobado.' : 'Todavía no se ha empezado el road map de este número de parte.'));
          return;
        }
        var arch = global.Roadmap && global.Roadmap.archivosPara ? await global.Roadmap.archivosPara(pn) : [];
        if (!mio()) return;
        var png = arch.filter(function (a) { return /\.png$/i.test(a.nombre); })[0];
        cont.appendChild(titulo('Road map aprobado', png ? png.nombre : ''));
        if (!png) { cont.appendChild(el('p', 'bit-vacio', 'No se pudo dibujar la imagen del road map.')); return; }
        cont.appendChild(visor(urlDe(png.blob), 'Road map'));
      },
      setup: async function (d, t, pn, cont) {
        if (!d.imagen) {
          var det = [];
          if (d.avance) { det.push(d.avance.llenos + ' de ' + d.avance.total + ' casillas llenas.'); det.push('La imagen se guarda al descargar el Excel o con el botón 🖼 del Set-Up.'); }
          else det.push('Todavía no se ha empezado la Hoja de Set-Up de este número de parte.');
          cont.appendChild(bloqueProgreso(t, det));
          return;
        }
        var f = fechaTxt(d.vista.fecha);
        cont.appendChild(titulo('Hoja de Set-Up', f ? 'Imagen del ' + f : ''));
        cont.appendChild(visor(d.vista.src, 'Hoja de Set-Up'));
      },
      carpetas: async function (d, t, pn, cont, mio) {
        var V = global.Validacion;
        var c = V && V.contenidoPara ? await V.contenidoPara(pn) : null;
        if (!mio()) return;
        var nArch = 0;
        if (c) c.ramas.forEach(function (r) { r.items.forEach(function (it) { nArch += it.archivos.length; }); });
        if (!c || (!c.listos && !nArch)) { cont.appendChild(bloqueProgreso(t, 'Todavía no hay archivos en las carpetas de validación.')); return; }
        if (c.listos < c.tot) cont.appendChild(bloqueProgreso(t, textoAvance(c.listos, c.tot, 'puntos'), { compacto: true }));
        cont.appendChild(titulo('Carpetas de validación y Set-Up', c.listos + ' de ' + c.tot + ' puntos listos · ' + nArch + (nArch === 1 ? ' archivo' : ' archivos')));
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
        cont.appendChild(arbol);
      },
      notas: async function (d, t, pn, cont, mio) {
        if (!d.infos.length) { cont.appendChild(bloqueProgreso(t, 'Todavía no hay hojas escritas para este número de parte.')); return; }
        var sin = d.estados.filter(function (e) { return e !== 'aprobada'; }).length;
        if (sin) cont.appendChild(bloqueProgreso(t, sin + (sin === 1 ? ' hoja sin aprobar' : ' hojas sin aprobar'), { compacto: true }));
        cont.appendChild(titulo('Notas de la validación', d.infos.length + (d.infos.length === 1 ? ' hoja' : ' hojas')));
        var EST = (global.Biblioteca && global.Biblioteca.estados) || [
          { k: 'pendiente', t: 'Pendiente', c: '#92400e', f: '#fdf1dc' }, { k: 'revision', t: 'En revisión', c: '#1d4fb8', f: '#dbe7fd' },
          { k: 'aprobada', t: 'Aprobada', c: '#15803d', f: '#dcf5e4' }, { k: 'rechazada', t: 'Rechazada', c: '#b91c1c', f: '#fde0e0' }];
        var cajas = d.infos.map(function (inf, i) {
          var e = EST.filter(function (x) { return x.k === d.estados[i]; })[0] || EST[0];
          var c = el('div', 'bit-hoja'), h = el('div', 'h');
          h.appendChild(el('span', 'n', inf.nombre || ('Hoja ' + inf.numero)));
          var chip = el('span', 'bit-chip', e.t); chip.style.background = e.f; chip.style.color = e.c; h.appendChild(chip);
          c.appendChild(h);
          var esp = el('div', 'esp', 'Cargando hoja…'); c.appendChild(esp);
          cont.appendChild(c);
          return { inf: inf, esp: esp };
        });
        // carga perezosa: una hoja a la vez, y se detiene si se cambia de pestaña o de PN
        for (var i = 0; i < cajas.length; i++) {
          if (!mio()) return;
          var cj = cajas[i];
          try {
            var blob = await app.pngDePagina(pn, cj.inf.numero);
            if (!mio()) return;
            var im = el('img'); im.alt = cj.inf.nombre || ''; im.src = urlDe(blob);
            cj.esp.replaceWith(im);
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
    }
    // interruptor de modo y marcas de edición (sirve para el estante y para el libro)
    function pintarModo() {
      if (tabsEl) tabsEl.classList.toggle('editar', modoAct === 'editar');
      if (estEl) estEl.classList.toggle('editar', modoAct === 'editar');
      if (pRef) pRef.ov.classList.toggle('editar', modoAct === 'editar');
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
      try { await CONTENIDO[t.id](d || {}, t, pn, cont, mio); }
      catch (e) { if (mio()) { cont.innerHTML = ''; cont.appendChild(el('p', 'bit-vacio', 'No se pudo mostrar esta sección: ' + (e && e.message || e))); } }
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
      tabsEl.style.display = 'flex';
      pintarCab();
      pintarTabs(); marcarTodas(); pintarTab();
    }
    function refrescarLibro() { limpiarCache(); abrirLibro(pnAct); }

    /* ---- vista «estante»: una bitácora (libro) por número de parte ---- */
    function urlCss(u) { return 'url("' + String(u).replace(/"/g, '%22').replace(/\)/g, '%29') + '")'; }
    function nombreEstado(e) { return e === 'terminado' ? ', terminado' : (e === 'progreso' ? ', en progreso' : (e ? ', sin empezar' : ', calculando')); }
    // lomo en el estante: puntitos de estado y, si hay, la pieza del Road map
    function pintarLomo(r, k, es) {
      TABS.forEach(function (t) {
        var e = es[t.id], d = r.pts[t.id];
        d.className = 'pt' + (e ? ' ' + e : '');
        d.title = t.nombre + nombreEstado(e).replace(/^, /, ': ');
      });
      if (piezaPN[k]) { r.ico.style.display = ''; r.ico.style.backgroundImage = urlCss(piezaPN[k]); } else r.ico.style.display = 'none';
    }
    // portada sacada del estante: separadores, resumen e imagen de la pieza
    function pintarPortada(r, k, es) {
      TABS.forEach(function (t) {
        var b = r.seps[t.id], e = es[t.id];
        b.className = 'bit-sep' + (e ? ' ' + e : '');
        b.querySelector('.m').textContent = e ? marcaDe(e) : '…';
        b.setAttribute('aria-label', t.nombre + nombreEstado(e) + (modoAct === 'editar' ? ', abrir para editar' : ''));
      });
      var p = portadaPN[k];
      if (p) {
        r.meta.textContent = p.hojas + (p.hojas === 1 ? ' hoja' : ' hojas') + (p.ultima ? ' · Última hoja ' + fechaCorta(p.ultima) : '');
        r.chips.innerHTML = '';
        var EST = (global.Biblioteca && global.Biblioteca.estados) || [];
        EST.forEach(function (e) {
          var n = p.estados.filter(function (x) { return x === e.k; }).length;
          if (!n) return;
          var c = el('span', 'bit-chipe', n + ' ' + e.t.toLowerCase()); c.style.background = e.f; c.style.color = e.c; r.chips.appendChild(c);
        });
      } else r.meta.textContent = 'Cargando…';
      var ip = imagenPortada(piezaPN[k], miniPN[k]);
      if (ip.tipo === 'ninguna') { r.mini.className = 'bit-mini vacio'; r.mini.style.backgroundImage = ''; r.mini.textContent = '🖼️'; }
      else if (ip.tipo === 'pieza') {   // la pieza al 75 % del recuadro, centrada
        r.mini.className = 'bit-mini pieza'; r.mini.style.backgroundImage = ''; r.mini.textContent = '';
        var im = doc.createElement('img'); im.alt = 'Pieza'; im.src = ip.src; r.mini.appendChild(im);
      }
      else { r.mini.className = 'bit-mini' + (ip.tipo === 'mini' ? ' hoja' : ''); r.mini.textContent = ''; r.mini.style.backgroundImage = urlCss(ip.src); }
    }
    function aplicar(k) {
      var es = estadosPN[k] || {};
      if (refs[k]) pintarLomo(refs[k], k, es);
      if (pRef && pRef.k === k) pintarPortada(pRef.r, k, es);
    }
    // el lomo del estante: número de parte en vertical sobre un marbete, puntitos de estado abajo
    function lomoEl(it) {
      var k = it.clave, cel = el('div', 'bit-lc');
      var b = el('button', 'bit-lomo'); b.type = 'button'; b.style.background = colorPN(it.pn); b.style.height = altoLomo(it.pn) + 'px';
      b.setAttribute('aria-label', 'Sacar del estante la bitácora de ' + it.pn); b.title = it.pn;
      var ico = el('div', 'ico'); ico.style.display = 'none'; b.appendChild(ico);
      b.appendChild(el('div', 'mq', it.pn));
      var pts = el('div', 'pts'), mp = {};
      TABS.forEach(function (t) { var d = el('span', 'pt'); pts.appendChild(d); mp[t.id] = d; });
      b.appendChild(pts);
      b.addEventListener('click', function () { sacarLibro(it, b); });
      cel.appendChild(b);
      refs[k] = { btn: b, ico: ico, pts: mp };
      return cel;
    }
    // la portada de siempre (tapa + separadores); solo existe mientras el libro está fuera del estante
    function libroEl(it) {
      var w = el('div', 'bit-libro'), k = it.clave;
      var tapa = el('button', 'bit-tapa'); tapa.type = 'button'; tapa.style.background = colorPN(it.pn);
      tapa.setAttribute('aria-label', 'Abrir la bitácora de ' + it.pn);
      var etq = el('div', 'bit-etq'); etq.appendChild(el('div', 'bit-pn', it.pn)); tapa.appendChild(etq);
      var mini = el('div', 'bit-mini'), meta = el('div', 'bit-meta', ''), chips = el('div', 'bit-chips');
      tapa.appendChild(mini); tapa.appendChild(meta); tapa.appendChild(chips);
      // un toque abre el libro; doble toque lo devuelve al estante (se espera un momento para distinguirlos)
      var tToque = null;
      tapa.addEventListener('click', function () {
        if (tToque) { clearTimeout(tToque); tToque = null; cerrarPortada(); return; }
        tToque = setTimeout(function () { tToque = null; abrirLibro(it.pn); }, 320);
      });
      w.appendChild(tapa);
      var seps = el('div', 'bit-seps'), mapa = {};
      separadores().forEach(function (s) {
        var b = el('button', 'bit-sep'); b.type = 'button';
        b.appendChild(el('span', 'm', '…')); b.appendChild(el('span', 't', s.corto));
        b.title = s.nombre;
        b.addEventListener('click', function () {
          if (modoAct === 'editar') abrirSeccion(TARJETAS.filter(function (x) { return x.id === s.id; })[0], it.pn);
          else abrirLibro(it.pn, s.id);
        });
        seps.appendChild(b); mapa[s.id] = b;
      });
      w.appendChild(seps);
      pRef = { k: k, r: { meta: meta, chips: chips, mini: mini, seps: mapa }, w: w, ov: null };
      return w;
    }
    function cerrarPortada(sinAnimar) {
      if (!pRef) { Array.prototype.forEach.call(doc.querySelectorAll('.bit-sac'), function (o) { o.remove(); }); return; }
      var p = pRef; pRef = null;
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
    }
    function pintarLista() {
      if (!estEl) return;
      var abierta = pRef ? pRef.k : '';
      refs = {}; estEl.innerHTML = '';
      var vis = filtrarEstante(items, busq);
      if (!items.length) {
        estEl.appendChild(el('p', 'bit-vacio', 'Aún no hay bitácoras. Escriba una hoja con su número de parte y aparecerá aquí.'));
        estEl.appendChild(el('p', 'bit-sub', 'Encontrado en este aparato: hojas ' + (diag.libros || 0) + ' · checklist ' + (diag.check || 0) + ' · set-up ' + (diag.setup || 0) + ' · road map ' + (diag.road || 0) + ' · protocolo ' + (diag.prot || 0) + (diag.error ? ' · error: ' + diag.error : '')));
        var bR = el('button', 'bit-btn az', '↻ Volver a buscar'); bR.type = 'button'; bR.addEventListener('click', function () { Bitacora.abrir(); }); estEl.appendChild(bR);
        return;
      }
      if (!vis.length) { estEl.appendChild(el('p', 'bit-vacio', 'Ninguna bitácora coincide con «' + busq + '».')); return; }
      vis.forEach(function (it) { estEl.appendChild(lomoEl(it)); aplicar(it.clave); if (it.clave === abierta) refs[abierta].btn.classList.add('fuera'); });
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
            if (inf.length && app && app.miniatura && !miniPN[k]) {
              try { var u = await app.miniatura(pn, inf[0].numero); if (mi !== tkE) { if (/^blob:/.test(u)) global.URL.revokeObjectURL(u); return; } minis.push(u); miniPN[k] = u; } catch (e) { /* sin miniatura */ }
            }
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
      estEl = el('div', 'bit-est'); cuerpo.appendChild(estEl);
      estEl.addEventListener('pointerdown', function () { tocado = true; });
      pintarModo();
      pintarLista();
      cargarEstante(mi);
    }
    function pintarCab() {
      var cab = raiz.querySelector('.bit-cab');
      cab.innerHTML = '';
      if (vista === 'libro') {
        var bA = el('button', 'bit-btn az', '‹ Bitácoras'); bA.type = 'button';
        bA.addEventListener('click', function () { abrirEstante(); });
        cab.appendChild(bA);
        var h = el('h2', '', pnAct); h.style.minWidth = '0'; h.style.overflowWrap = 'anywhere'; cab.appendChild(h);
        var bR = el('button', 'bit-btn', '↻'); bR.type = 'button'; bR.setAttribute('aria-label', 'Actualizar'); bR.addEventListener('click', refrescarLibro);
        cab.appendChild(bR);
      } else {
        cab.appendChild(el('h2', '', '📒 Bitácora'));
        busEl = el('input', 'bit-bus'); busEl.type = 'search'; busEl.placeholder = 'Buscar número de parte'; busEl.value = busq; busEl.setAttribute('aria-label', 'Buscar número de parte');
        busEl.addEventListener('input', function () { busq = busEl.value; pintarLista(); });
        cab.appendChild(busEl);
        var bR2 = el('button', 'bit-btn', '↻'); bR2.type = 'button'; bR2.setAttribute('aria-label', 'Actualizar'); bR2.addEventListener('click', function () { limpiarCache(); Bitacora.abrir(); });
        cab.appendChild(bR2);
      }
      cab.appendChild(el('span', 'bit-espacio'));
      var bC = el('button', 'bit-btn', 'Cerrar'); bC.type = 'button'; bC.addEventListener('click', cerrar);
      cab.appendChild(bC);
      if (global.Secciones) cab.appendChild(global.Secciones.barra('bitacora', function () { return pnAct; }, cerrar, 'bit-btn'));
    }
    function cerrar() {
      tk++; tkE++; cerrarPortada(true); soltarUrls(); soltarMinis(); miniPN = {}; piezaPN = {};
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
      lista = unirPNs([libros.map(function (l) { return l.pn; }), vals.map(function (v) { return v.pn; }), setups.map(function (h) { return h.pn; }),
        mapasL.map(function (m) { return m.pn; }), fichas.map(function (f) { return f.pnTexto || f.pn; })]);
      var elegido = String(pn || '').trim();
      if (elegido && !lista.some(function (x) { return x.clave === claveDe(elegido); })) lista = unirPNs([[elegido], lista.map(function (x) { return x.pn; })]);
      var act = actividadPorPN([
        vals.map(function (v) { return { pn: v.pn, ts: Math.max(tsDe(v.modificada), tsDe(v.creada)) }; }),
        setups.map(function (h) { return { pn: h.pn, ts: h.modificada }; }),
        mapasL.map(function (m) { return { pn: m.pn, ts: Math.max(tsDe(m.actualizado), tsDe(m.aprobado)) }; }),
        fichas.map(function (f) { return { pn: f.pnTexto || f.pn, ts: f.fecha }; })
      ]);
      items = ordenarEstante(lista.map(function (x) { var o = { clave: x.clave, pn: x.pn, act: act[x.clave] || 0 }; var p = portadaPN[x.clave]; if (p && p.ultima > o.act) o.act = p.ultima; return o; }));
      if (elegido) abrirLibro(elegido); else abrirEstante();
    };
    Bitacora.cerrar = cerrar;
  })();
  else {
    Bitacora.init = function () {};
    Bitacora.abrir = function () { return Promise.resolve(); };
    Bitacora.cerrar = function () {};
  }

  if (global) global.Bitacora = Bitacora;
  if (typeof module !== 'undefined' && module.exports) module.exports = { logica: Logica };
})(typeof window !== 'undefined' ? window : null);
