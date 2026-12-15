/* plantillas.js - fondos de hoja (rayado, blanco, cuadrícula, puntos, tabla de lotes, checklist IQ/OQ/PQ,
 * parámetros de proceso, croquis isométrico) y selector inferior. Exporta window.Plantillas.
 *   Plantillas.init(app)
 *   Plantillas.dibujarFondo(ctx, hoja, W, H, vista)   vista = { ui, y0, y1 } (todo opcional)
 *   Plantillas.abrirSelector(hoja, alElegir)           alElegir(id)
 *   Plantillas.fondoParaNueva(pn) -> id
 *   Plantillas.lista, Plantillas.ID_DEFECTO, Plantillas.guardarFondoPN(pn, id), Plantillas.CLAVE_PN
 * Sin librerías. Sin DOM al cargar (el CSS se inyecta al abrir el selector). */
(function (global) {
  'use strict';

  var CLAVE_PN = 'ldp.fondoPN';
  var ID_DEFECTO = 'rayado';
  var LINEA = 'rgba(100,116,139,0.16)';      // azul gris suave
  var LINEA_FUERTE = 'rgba(100,116,139,0.30)';
  var TITULO = '#3b4350';
  var FUENTE = '600 15px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  var FUENTE_S = '14px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  var lista = [
    { id: 'rayado', nombre: 'Rayado' },
    { id: 'blanco', nombre: 'Blanco' },
    { id: 'cuadricula', nombre: 'Cuadrícula' },
    { id: 'puntos', nombre: 'Puntos' },
    { id: 'tabla-lotes', nombre: 'Tabla de lotes' },
    { id: 'checklist-qpq', nombre: 'Lista IQ / OQ / PQ' },
    { id: 'parametros', nombre: 'Parámetros de proceso' },
    { id: 'croquis', nombre: 'Croquis isométrico' }
  ];
  function existe(id) { for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return true; return false; }

  var appRef = null;
  function init(app) { appRef = app || null; }

  /* ---------- utilidades de dibujo ---------- */
  function rango(H, vista) {
    var y0 = 0, y1 = H;
    if (vista && typeof vista.y0 === 'number') y0 = Math.max(0, vista.y0);
    if (vista && typeof vista.y1 === 'number') y1 = Math.min(H, vista.y1);
    return [y0, y1];
  }
  function lw(vista, n) { return (vista && vista.mini) ? n * 3 : n; }   // en miniaturas las líneas se engrosan

  // primer múltiplo de paso (con origen o0) que cae en o0 + k*paso >= y0
  function primero(o0, paso, y0) { return o0 + Math.max(0, Math.ceil((y0 - o0) / paso)) * paso; }

  function lineasH(c, x0, x1, ya, yb, o0, paso, fin) {
    c.beginPath();
    for (var y = primero(o0, paso, ya); y < yb && y < fin; y += paso) { c.moveTo(x0, y); c.lineTo(x1, y); }
    c.stroke();
  }

  /* ---------- fondos simples ---------- */
  function rayado(c, h, W, H, v, r) {
    if (!(v && v.ui)) return;                 // igual que antes: solo se ve en pantalla, no al exportar
    c.strokeStyle = '#eef1f6'; c.lineWidth = lw(v, 2);
    lineasH(c, 48, W - 48, r[0], r[1], 166, 56, H - 40);
  }

  function cuadricula(c, h, W, H, v, r) {
    var p = 30;
    c.strokeStyle = LINEA; c.lineWidth = lw(v, 1);
    c.beginPath();
    for (var x = p; x < W; x += p) { c.moveTo(x + 0.5, r[0]); c.lineTo(x + 0.5, r[1]); }
    for (var y = primero(0, p, r[0]); y < r[1]; y += p) { c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); }
    c.stroke();
  }

  function puntos(c, h, W, H, v, r) {
    var p = 30, d = (v && v.mini) ? 4 : 1.6;
    c.fillStyle = 'rgba(100,116,139,0.38)';
    c.beginPath();
    for (var y = primero(p, p, r[0]); y < r[1]; y += p)
      for (var x = p; x < W; x += p) { c.moveTo(x + d, y); c.arc(x, y, d, 0, 6.2832); }
    c.fill();
  }

  function croquis(c, h, W, H, v, r) {
    var w = 52, t = 0.57735, paso = 60;        // vertical + dos diagonales a 30 grados
    c.strokeStyle = LINEA; c.lineWidth = lw(v, 1);
    c.beginPath();
    for (var x = w; x < W; x += w) { c.moveTo(x, r[0]); c.lineTo(x, r[1]); }
    var dy = t * W;
    var ini = Math.floor((r[0] - dy) / paso) * paso;
    for (var k = ini; k < r[1] + dy; k += paso) {
      c.moveTo(0, k); c.lineTo(W, k + dy);     // baja a la derecha
      c.moveTo(0, k + dy); c.lineTo(W, k);     // sube a la derecha
    }
    c.save();
    c.beginPath(); c.rect(0, r[0], W, r[1] - r[0]); c.clip();
    c.stroke();
    c.restore();
  }

  /* ---------- tablas ---------- */
  function texto(c, s, x, y, fuente, color, align) {
    c.font = fuente; c.fillStyle = color || TITULO; c.textAlign = align || 'left'; c.textBaseline = 'middle';
    c.fillText(s, x, y);
  }

  // dibuja una tabla con encabezado en yH y filas cada paso; cols = [{t, x}] (x de cada línea vertical, incluye bordes)
  function filasTabla(c, v, r, W, H, yFilas, paso, xs) {
    var fin = H - 40;
    c.strokeStyle = LINEA; c.lineWidth = lw(v, 1.5);
    lineasH(c, xs[0], xs[xs.length - 1], r[0], r[1], yFilas, paso, fin);
    c.beginPath();
    var ya = Math.max(r[0], yFilas - paso), yb = Math.min(r[1], Math.floor((fin - yFilas) / paso) * paso + yFilas);
    for (var i = 1; i < xs.length - 1; i++) { c.moveTo(xs[i], ya); c.lineTo(xs[i], yb); }
    c.stroke();
  }

  function cabeceraTabla(c, v, r, W, y, cols, xs) {
    if (r[0] > y + 44 || r[1] < y) return;
    c.fillStyle = 'rgba(100,116,139,0.09)';
    c.fillRect(xs[0], y, xs[xs.length - 1] - xs[0], 44);
    c.strokeStyle = LINEA_FUERTE; c.lineWidth = lw(v, 2);
    c.beginPath(); c.moveTo(xs[0], y + 44); c.lineTo(xs[xs.length - 1], y + 44); c.stroke();
    if (v && v.mini) return;
    for (var i = 0; i < cols.length; i++) texto(c, cols[i], xs[i] + 14, y + 22, FUENTE);
  }

  function tablaLotes(c, h, W, H, v, r) {
    var xs = [48, 200, 360, 500, 750, 930, W - 48];
    var cols = ['Lote', 'Fecha', 'Cavidad', 'Muestras', 'Resultado', 'Notas'];
    cabeceraTabla(c, v, r, W, 150, cols, xs);
    filasTabla(c, v, r, W, H, 194 + 60, 60, xs);     // la primera línea de fila cierra el primer renglón
    // línea inferior del primer renglón ya incluida; vertical arranca bajo el encabezado
    c.strokeStyle = LINEA; c.lineWidth = lw(v, 1.5);
    if (r[0] <= 194 + 60) { c.beginPath(); c.moveTo(xs[0], 194); c.lineTo(xs[xs.length - 1], 194); c.stroke(); }
  }

  var PARAMS = ['Temperaturas (zonas)', 'Presión de inyección', 'Velocidad', 'Empaque', 'Tiempo de enfriamiento', 'Ciclo', 'Cierre'];
  function parametros(c, h, W, H, v, r) {
    var xs = [48, 520, 720, 920, W - 48];
    cabeceraTabla(c, v, r, W, 150, ['Parámetro', 'Ajustado', 'Real', 'Notas'], xs);
    filasTabla(c, v, r, W, H, 194 + 56, 56, xs);
    c.strokeStyle = LINEA; c.lineWidth = lw(v, 1.5);
    if (r[0] <= 194) { c.beginPath(); c.moveTo(xs[0], 194); c.lineTo(xs[xs.length - 1], 194); c.stroke(); }
    if (v && v.mini) return;
    for (var i = 0; i < PARAMS.length; i++) {
      var y = 194 + i * 56;
      if (y + 56 < r[0] || y > r[1]) continue;
      texto(c, PARAMS[i], xs[0] + 14, y + 28, FUENTE_S);
    }
  }

  // checklist: bloques repetidos IQ, OQ, PQ, IQ, ...
  var ITEMS = 6, FILA = 56, TIT = 48, BLOQUE = TIT + ITEMS * FILA + 44;
  var SECC = [['IQ', 'Calificación de instalación'], ['OQ', 'Calificación de operación'], ['PQ', 'Calificación de desempeño']];
  function checklist(c, h, W, H, v, r) {
    var y0 = 160, fin = H - 40;
    var b0 = Math.max(0, Math.floor((r[0] - y0) / BLOQUE));
    for (var b = b0; ; b++) {
      var y = y0 + b * BLOQUE;
      if (y > r[1] || y + TIT > fin) break;
      var s = SECC[b % 3];
      c.fillStyle = 'rgba(100,116,139,0.09)'; c.fillRect(48, y, W - 96, TIT - 6);
      if (!(v && v.mini)) {
        texto(c, s[0], 64, y + (TIT - 6) / 2, '700 16px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif');
        texto(c, s[1], 112, y + (TIT - 6) / 2, FUENTE);
      }
      c.strokeStyle = LINEA; c.lineWidth = lw(v, 1.5);
      for (var i = 0; i < ITEMS; i++) {
        var yy = y + TIT + i * FILA;
        if (yy + FILA > fin) break;
        c.beginPath();
        c.rect(64, yy + 12, 26, 26); c.stroke();                       // casilla
        c.beginPath(); c.moveTo(108, yy + FILA - 8); c.lineTo(W - 64, yy + FILA - 8); c.stroke();
      }
    }
  }

  var DIBUJO = {
    'rayado': rayado, 'blanco': null, 'cuadricula': cuadricula, 'puntos': puntos,
    'tabla-lotes': tablaLotes, 'checklist-qpq': checklist, 'parametros': parametros, 'croquis': croquis
  };

  function dibujarFondo(ctx, hoja, W, H, vista) {
    var id = (hoja && hoja.fondo) || ID_DEFECTO;
    if (!existe(id)) id = ID_DEFECTO;
    var r = rango(H, vista);
    ctx.save();
    ctx.fillStyle = '#fff'; ctx.fillRect(0, r[0], W, r[1] - r[0]);
    var f = DIBUJO[id];
    if (f) f(ctx, hoja, W, H, vista || {}, r);
    ctx.restore();
  }

  /* ---------- preferencia por número de parte ---------- */
  function clave(pn) { return String(pn == null ? '' : pn).replace(/\s+/g, ' ').trim().toLowerCase(); }
  function leerPrefs() {
    try { var o = JSON.parse(global.localStorage.getItem(CLAVE_PN) || '{}'); return (o && typeof o === 'object') ? o : {}; }
    catch (e) { return {}; }
  }
  function fondoParaNueva(pn) {
    var k = clave(pn);
    if (!k) return ID_DEFECTO;
    var id = leerPrefs()[k];
    return (id && existe(id)) ? id : ID_DEFECTO;
  }
  function guardarFondoPN(pn, id) {
    var k = clave(pn);
    if (!k) return false;
    var o = leerPrefs();
    if (id && existe(id)) o[k] = id; else delete o[k];
    try { global.localStorage.setItem(CLAVE_PN, JSON.stringify(o)); return true; } catch (e) { return false; }
  }

  /* ---------- selector (hoja inferior) ---------- */
  var cssPuesto = false;
  var CSS = [
    '.pla-vel{position:fixed;inset:0;z-index:300;background:rgba(15,23,42,.35);display:flex;align-items:flex-end;justify-content:center}',
    '.pla-hoja{width:100%;max-width:760px;max-height:86vh;overflow:auto;background:#fff;border-radius:20px 20px 0 0;padding:16px 20px 20px;box-shadow:0 -8px 32px rgba(0,0,0,.2);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1f2937}',
    '.pla-cab{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}',
    '.pla-tit{font-size:18px;font-weight:700}',
    '.pla-x{min-width:44px;min-height:44px;border:0;border-radius:12px;background:#eef2f7;font-size:18px;cursor:pointer;touch-action:manipulation}',
    '.pla-rej{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px}',
    '.pla-op{display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px;min-height:44px;border:2px solid #e3e8ef;border-radius:16px;background:#fff;cursor:pointer;touch-action:manipulation;font:inherit;color:inherit}',
    '.pla-op.act{border-color:#2F6FED;background:#f2f6ff}',
    '.pla-op canvas{width:100px;height:141px;border:1px solid #e3e8ef;border-radius:6px;background:#fff}',
    '.pla-nom{font-size:14px;line-height:18px;text-align:center}',
    '.pla-pn{display:flex;align-items:center;gap:12px;margin-top:16px;padding:12px 14px;min-height:44px;border-radius:14px;background:#f5f7fb;font-size:15px;line-height:20px;cursor:pointer}',
    '.pla-pn input{width:26px;height:26px;accent-color:#2F6FED;flex:none}'
  ].join('\n');

  function ponerCss() {
    if (cssPuesto || !global.document) return;
    var s = global.document.createElement('style');
    s.setAttribute('data-pla', '1'); s.textContent = CSS;
    global.document.head.appendChild(s);
    cssPuesto = true;
  }

  function abrirSelector(hoja, alElegir) {
    var doc = global.document;
    if (!doc) return;
    ponerCss();
    var actual = (hoja && hoja.fondo) || ID_DEFECTO;
    var pn = (hoja && hoja.pn) || '';
    var vel = doc.createElement('div'); vel.className = 'pla-vel';
    var sh = doc.createElement('div'); sh.className = 'pla-hoja';
    var cab = doc.createElement('div'); cab.className = 'pla-cab';
    var tit = doc.createElement('div'); tit.className = 'pla-tit'; tit.textContent = 'Fondo de la hoja';
    var x = doc.createElement('button'); x.type = 'button'; x.className = 'pla-x'; x.textContent = '✕'; x.setAttribute('aria-label', 'Cerrar');
    cab.appendChild(tit); cab.appendChild(x);
    var rej = doc.createElement('div'); rej.className = 'pla-rej';
    sh.appendChild(cab); sh.appendChild(rej);

    var cb = null;
    if (clave(pn)) {
      var fila = doc.createElement('label'); fila.className = 'pla-pn';
      cb = doc.createElement('input'); cb.type = 'checkbox';
      cb.checked = fondoParaNueva(pn) !== ID_DEFECTO && fondoParaNueva(pn) === actual;
      var tx = doc.createElement('span'); tx.textContent = 'Usar este fondo en las hojas nuevas de este número de parte';
      fila.appendChild(cb); fila.appendChild(tx); sh.appendChild(fila);
    }

    function cerrar() { if (vel.parentNode) vel.parentNode.removeChild(vel); }
    x.addEventListener('click', cerrar);
    vel.addEventListener('click', function (e) { if (e.target === vel) cerrar(); });

    lista.forEach(function (f) {
      var b = doc.createElement('button'); b.type = 'button';
      b.className = 'pla-op' + (f.id === actual ? ' act' : '');
      var cv = doc.createElement('canvas'); cv.width = 200; cv.height = 282;
      var nom = doc.createElement('div'); nom.className = 'pla-nom'; nom.textContent = f.nombre;
      b.appendChild(cv); b.appendChild(nom); rej.appendChild(b);
      try {
        var g = cv.getContext('2d');
        g.setTransform(200 / 1240, 0, 0, 200 / 1240, 0, 0);
        dibujarFondo(g, { fondo: f.id }, 1240, 1754, { ui: true, mini: true });
      } catch (e) { /* miniatura vacía */ }
      b.addEventListener('click', function () {
        if (cb) guardarFondoPN(pn, cb.checked ? f.id : null);
        cerrar();
        if (typeof alElegir === 'function') alElegir(f.id);
      });
    });
    vel.appendChild(sh);
    doc.body.appendChild(vel);
  }

  var Plantillas = {
    init: init, dibujarFondo: dibujarFondo, abrirSelector: abrirSelector,
    fondoParaNueva: fondoParaNueva, guardarFondoPN: guardarFondoPN,
    lista: lista, ID_DEFECTO: ID_DEFECTO, CLAVE_PN: CLAVE_PN
  };
  if (global) global.Plantillas = Plantillas;
  if (typeof module !== 'undefined' && module.exports) module.exports = Plantillas;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
