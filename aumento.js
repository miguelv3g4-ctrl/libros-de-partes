/* aumento.js — «Ventana de aumento» para escribir letra pequeña o llenar tablas apretadas.
   Un rectángulo guía azul sobre la hoja y, abajo, un panel que lo muestra ampliado (2×/3×/4×).
   Lo que se escribe en el panel se convierte a coordenadas de la hoja y entra como un trazo normal
   (app.finTinta), así que funciona deshacer, conversión a texto, tachado, etc.
   API: window.Aumento = { init(app), abrir(), cerrar(), alternar(), abierta(), alRender(), irA(x, y) }
   Sin librerías. Ver INTEGRAR-aumento.md para lo que debe exponer index.html (app.X). */
(function () {
  'use strict';

  const MARG = 48;          // margen izquierdo/derecho de la hoja (igual que los renglones de la app)
  const RENG = 56;          // separación entre renglones
  const AZUL = '#2F6FED';
  const ANCHO_COL = 118;    // columna de botones del panel
  const FRAC_PANEL = 0.34;  // alto máximo del panel (fracción de la pantalla)

  let app = null, abierto = false;
  const g = { x: 48, y: 200, w: 300, h: 90 };           // rectángulo guía en coordenadas lógicas de la hoja
  const est = { esc: 3, gwPref: 300, ghPref: 90 };
  let elGuia = null, elAsa = null, elPanel = null, cBase = null, cVivo = null, bEsc = null;
  let bx = null, vx = null;                             // contextos 2D
  let trazo = null, ptrId = null, t0 = 0, drag = null;
  let rafPanel = 0, rafGuia = 0;
  const dpr = () => window.devicePixelRatio || 1;

  /* ---------- CSS (una sola vez) ---------- */
  function inyectarCSS() {
    if (document.getElementById('aum-css')) return;
    const s = document.createElement('style');
    s.id = 'aum-css';
    s.textContent = [
      '.aum-guia{position:fixed;z-index:44;box-sizing:border-box;border:2px solid ' + AZUL + ';background:rgba(47,111,237,.12);border-radius:8px;pointer-events:none;display:none}',
      '.aum-asa{position:absolute;left:-2px;top:-2px;width:48px;height:48px;border-radius:8px 0 12px 0;background:' + AZUL + ';color:#fff;font:700 22px/48px system-ui,sans-serif;text-align:center;pointer-events:auto;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}',
      '.aum-panel{position:fixed;left:0;right:0;bottom:0;z-index:45;display:none;align-items:center;justify-content:center;gap:12px;box-sizing:border-box;padding:8px 12px;background:#eef2fb;border-top:2px solid ' + AZUL + ';box-shadow:0 -8px 28px rgba(15,20,30,.18);font-family:system-ui,"Segoe UI",Roboto,sans-serif;touch-action:none}',
      '.aum-lienzo{position:relative;flex:none;border-radius:12px;background:#fff;box-shadow:0 0 0 2px ' + AZUL + ';overflow:hidden}',
      '.aum-lienzo canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block}',
      '.aum-vivo{touch-action:none;cursor:crosshair}',
      '.aum-col{flex:none;width:' + ANCHO_COL + 'px;display:grid;grid-template-columns:1fr 1fr;gap:6px}',
      '.aum-col button{min-width:44px;min-height:48px;padding:0;border:0;border-radius:14px;background:#fff;color:#1f2430;font:600 20px system-ui,sans-serif;box-shadow:0 1px 3px rgba(15,20,30,.2);touch-action:manipulation;cursor:pointer}',
      '.aum-col button:active{background:#dbe6ff}',
      '.aum-col .aum-cerrar{grid-column:1 / 3;background:' + AZUL + ';color:#fff;font-size:17px}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /* ---------- construir la interfaz ---------- */
  function boton(txt, titulo, fn, cls) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = txt; b.title = titulo; b.setAttribute('aria-label', titulo);
    if (cls) b.className = cls;
    b.addEventListener('click', fn);
    return b;
  }
  function construir() {
    if (elPanel) return;
    inyectarCSS();
    elGuia = document.createElement('div'); elGuia.className = 'aum-guia';
    elAsa = document.createElement('div'); elAsa.className = 'aum-asa'; elAsa.textContent = '✥'; elAsa.title = 'Arrastre para mover el área';
    elGuia.appendChild(elAsa);
    elAsa.addEventListener('pointerdown', asaDown);
    elAsa.addEventListener('pointermove', asaMove);
    elAsa.addEventListener('pointerup', asaUp);
    elAsa.addEventListener('pointercancel', asaUp);

    elPanel = document.createElement('div'); elPanel.className = 'aum-panel';
    const lienzo = document.createElement('div'); lienzo.className = 'aum-lienzo';
    cBase = document.createElement('canvas');
    cVivo = document.createElement('canvas'); cVivo.className = 'aum-vivo';
    lienzo.appendChild(cBase); lienzo.appendChild(cVivo);
    bx = cBase.getContext('2d'); vx = cVivo.getContext('2d');
    cVivo.addEventListener('pointerdown', vivoDown);
    cVivo.addEventListener('pointermove', vivoMove);
    cVivo.addEventListener('pointerup', vivoUp);
    cVivo.addEventListener('pointercancel', vivoCancel);
    cVivo.addEventListener('contextmenu', e => e.preventDefault());

    const col = document.createElement('div'); col.className = 'aum-col';
    col.appendChild(boton('←', 'Mover el área a la izquierda', () => retroceder()));
    col.appendChild(boton('→', 'Mover el área a la derecha', () => avanzar(g.w * 0.6)));
    col.appendChild(boton('↵', 'Renglón nuevo', () => renglonNuevo()));
    bEsc = boton(est.esc + '×', 'Cambiar la ampliación (2×, 3× o 4×)', ciclarEsc);
    col.appendChild(bEsc);
    col.appendChild(boton('Cerrar', 'Cerrar la ventana de aumento', () => cerrar(), 'aum-cerrar'));

    elPanel.appendChild(lienzo); elPanel.appendChild(col);
    document.body.appendChild(elGuia); document.body.appendChild(elPanel);
    elPanel._lienzo = lienzo;
  }

  /* ---------- tamaños ---------- */
  function medidas() {
    const IW = window.innerWidth, IH = window.innerHeight;
    const dispW = Math.max(160, IW - ANCHO_COL - 48);
    const maxH = Math.max(80, Math.floor(IH * FRAC_PANEL) - 16);
    g.w = Math.max(120, Math.min(est.gwPref, Math.floor(dispW / est.esc)));
    g.h = Math.max(36, Math.min(est.ghPref, Math.floor(maxH / est.esc)));
    const cw = Math.round(g.w * est.esc), ch = Math.round(g.h * est.esc), d = dpr();
    const l = elPanel._lienzo;
    l.style.width = cw + 'px'; l.style.height = ch + 'px';
    for (const c of [cBase, cVivo]) {
      const pw = Math.round(cw * d), ph = Math.round(ch * d);
      if (c.width !== pw) c.width = pw;
      if (c.height !== ph) c.height = ph;
    }
  }
  function limitar() {
    const AH = app.altoHoja();
    g.x = Math.max(0, Math.min(app.W - g.w, g.x));
    g.y = Math.max(0, Math.min(Math.max(0, AH - g.h), g.y));
  }

  /* ---------- posición del rectángulo guía sobre la pantalla ---------- */
  function posGuia() {
    if (!abierto) return;
    const r = app.cv.getBoundingClientRect(), v = app.vista, sx = r.width / app.W;
    const left = r.left + (g.x * v.k + v.ox) * sx, top = r.top + (g.y * v.k + v.oy) * sx;
    const w = g.w * v.k * sx, h = g.h * v.k * sx;
    const s = elGuia.style;
    s.left = left + 'px'; s.top = top + 'px'; s.width = w + 'px'; s.height = h + 'px';
    s.display = (top + h < r.top || top > r.bottom || left + w < r.left || left > r.right) ? 'none' : 'block';
  }
  function asegurarVisible() {          // si la guía queda tapada por el panel, sube la hoja
    const r = app.cv.getBoundingClientRect(), v = app.vista, sx = r.width / app.W;
    const topP = window.innerHeight - elPanel.offsetHeight - 14;
    const top = r.top + (g.y * v.k + v.oy) * sx, bot = top + g.h * v.k * sx;
    let d = 0;
    if (bot > topP) d = bot - topP;
    else if (top < r.top + 8) d = top - (r.top + 8);
    if (!d) return;
    v.oy -= d / sx;
    app.limitarVista();
    app.pedirRender();
  }
  function actualizarGuia() {           // tras mover la guía
    limitar(); posGuia(); asegurarVisible(); posGuia(); planPanel();
  }

  /* ---------- panel: dibuja la porción de hoja ampliada ---------- */
  function planPanel() {
    if (!abierto || rafPanel) return;
    rafPanel = requestAnimationFrame(() => { rafPanel = 0; dibujarPanel(); });
  }
  function dibujarPanel() {
    if (!abierto || !app.hoja()) return;
    const d = dpr(), e = est.esc * d;
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.clearRect(0, 0, cBase.width, cBase.height);
    app.dibujarArea(bx, g.x, g.y, g.w, g.h, e);
  }
  function vivoRedibujar() {
    const d = dpr(), e = est.esc * d;
    vx.setTransform(1, 0, 0, 1, 0, 0); vx.clearRect(0, 0, cVivo.width, cVivo.height);
    if (!trazo) return;
    vx.setTransform(e, 0, 0, e, -g.x * e, -g.y * e);
    app.dibujarTrazo(vx, trazo);
  }

  /* ---------- movimiento de la guía ---------- */
  function avanzar(dx) {
    let nx = g.x + dx;
    if (nx + g.w > app.W - MARG + 0.5) { nx = MARG; g.y += RENG; }   // llegó al margen derecho: baja un renglón
    g.x = nx; actualizarGuia();
  }
  function retroceder() {
    let nx = g.x - g.w * 0.6;
    if (nx < MARG) {
      if (g.x > MARG + 0.5) nx = MARG;
      else { nx = app.W - MARG - g.w; g.y = Math.max(0, g.y - RENG); }
    }
    g.x = nx; actualizarGuia();
  }
  function renglonNuevo() { g.x = MARG; g.y += RENG; actualizarGuia(); }
  function ciclarEsc() {
    est.esc = est.esc === 2 ? 3 : est.esc === 3 ? 4 : 2;
    bEsc.textContent = est.esc + '×';
    medidas(); actualizarGuia();
  }

  /* ---------- escritura con el lápiz en el panel ---------- */
  function aLogica(ev) {
    const r = cVivo.getBoundingClientRect();
    return [g.x + (ev.clientX - r.left) / est.esc, g.y + (ev.clientY - r.top) / est.esc];
  }
  function vivoDown(e) {
    if (e.pointerType === 'touch' || trazo) return;            // la palma y los dedos no escriben
    e.preventDefault();
    try { cVivo.setPointerCapture(e.pointerId); } catch (_) { /* nada */ }
    ptrId = e.pointerId; t0 = e.timeStamp;
    trazo = app.nuevoTrazo();
    if (trazo.tipo !== 'resaltador') trazo.ancho = Math.max(2, +(trazo.ancho * 2 / est.esc).toFixed(1));   // letra más fina: se escribe grande y queda chica
    trazo.puntos.push(app.ptoDe(e, aLogica(e), trazo, t0));
    vivoRedibujar();
  }
  function vivoMove(e) {
    if (!trazo || e.pointerId !== ptrId) return;
    e.preventDefault();
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
    for (const ev of evs) trazo.puntos.push(app.ptoDe(ev, aLogica(ev), trazo, t0));
    vivoRedibujar();
  }
  function vivoUp(e) {
    if (!trazo || e.pointerId !== ptrId) return;
    e.preventDefault();
    const t = trazo;
    trazo = null; ptrId = null;
    try { cVivo.releasePointerCapture(e.pointerId); } catch (_) { /* nada */ }
    vx.setTransform(1, 0, 0, 1, 0, 0); vx.clearRect(0, 0, cVivo.width, cVivo.height);
    if (!t.puntos.length) return;
    const ult = t.puntos[t.puntos.length - 1];
    const rel = (ult[0] - g.x) / g.w;
    app.finTinta(t);                                           // mismo flujo que un trazo normal de la hoja
    if (rel > 0.8) avanzar(Math.max(g.w * 0.3, ult[0] - g.x - g.w * 0.2));     // la última tinta queda al 20% del panel
    else planPanel();
  }
  function vivoCancel(e) {
    if (e.pointerId !== ptrId) return;
    trazo = null; ptrId = null;
    vx.setTransform(1, 0, 0, 1, 0, 0); vx.clearRect(0, 0, cVivo.width, cVivo.height);
  }

  /* ---------- arrastrar la guía con el dedo (asa de la esquina) ---------- */
  function asaDown(e) {
    e.preventDefault(); e.stopPropagation();
    try { elAsa.setPointerCapture(e.pointerId); } catch (_) { /* nada */ }
    drag = { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: g.x, y: g.y };
  }
  function asaMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    const r = app.cv.getBoundingClientRect(), sx = r.width / app.W, k = app.vista.k;
    g.x = drag.x + (e.clientX - drag.cx) / sx / k;
    g.y = drag.y + (e.clientY - drag.cy) / sx / k;
    limitar();
    if (!rafGuia) rafGuia = requestAnimationFrame(() => { rafGuia = 0; posGuia(); });
  }
  function asaUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    try { elAsa.releasePointerCapture(e.pointerId); } catch (_) { /* nada */ }
    actualizarGuia();
  }

  /* ---------- abrir / cerrar ---------- */
  function abrir() {
    if (!app || abierto) return;
    construir();
    abierto = true;
    elPanel.style.display = 'flex'; elGuia.style.display = 'block';
    medidas();
    if (g.y < 1 || g.y > app.altoHoja()) g.y = 200;
    // si la guía no está a la vista, colocarla arriba de lo visible
    const v = app.vista;
    const vis0 = -v.oy / v.k, vis1 = (app.HV() - v.oy) / v.k;
    if (g.y + g.h < vis0 || g.y > vis1) { g.y = vis0 + 100; g.x = MARG; }
    actualizarGuia();
    document.dispatchEvent(new CustomEvent('aumento:estado', { detail: { abierta: true } }));
  }
  function cerrar() {
    if (!abierto) return;
    abierto = false; trazo = null; ptrId = null; drag = null;
    if (rafPanel) { cancelAnimationFrame(rafPanel); rafPanel = 0; }
    elPanel.style.display = 'none'; elGuia.style.display = 'none';
    app.pedirRender();
    document.dispatchEvent(new CustomEvent('aumento:estado', { detail: { abierta: false } }));
  }
  function alternar() { if (abierto) cerrar(); else abrir(); return abierto; }

  function init(a) {
    app = a;
    window.addEventListener('resize', () => { if (abierto) { medidas(); actualizarGuia(); } });
    window.addEventListener('orientationchange', () => { if (abierto) setTimeout(() => { medidas(); actualizarGuia(); }, 250); });
  }

  window.Aumento = {
    init,
    abrir, cerrar, alternar,
    abierta: () => abierto,
    /* index.html la llama al final de renderYa(): reposiciona la guía y redibuja el panel (solo si está abierto) */
    alRender() { if (!abierto) return; posGuia(); planPanel(); },
    /* poner la guía en un punto de la hoja (esquina superior izquierda) */
    irA(x, y) { g.x = x; g.y = y; if (abierto) actualizarGuia(); }
  };
})();
