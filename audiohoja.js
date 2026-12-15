/* AudioHoja: audio pegado a lo escrito.
   Mientras se graba una reunión o nota de voz, cada trazo, texto, nota o foto nuevo recibe
   obj.audio = { id, seg, ms }. Luego se puede tocar lo escrito para oír ese momento.
   Sin librerías. Ver INTEGRAR-audiohoja.md. */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;

  const SEG_MS = 45 * 60000;      // largo de cada segmento de reunión
  const ANTES_MS = 3000;          // se empieza a oír 3 s antes de la marca
  const H0 = 166, PASO = 56;      // primer renglón y separación (igual que dibujar())

  let cfg = { toast: null, pedirRender: null, cargarGrabacion: null };
  let grab = null;                // grabación en curso: { id, t0, segMs, tipo }
  let escuchar = false;           // modo «Escuchar» encendido
  let boton = null;

  /* ============ Lógica pura (probada en Node) ============ */

  const esMarca = a => !!a && typeof a === 'object' && typeof a.id === 'string' && isFinite(a.ms);

  // Número de segmento que le toca a un instante (ms desde el inicio de la grabación).
  function segDe(ms, segMs) {
    if (!segMs || segMs <= 0) return 0;
    return Math.max(0, Math.floor(ms / segMs));
  }

  // Pone la marca a un objeto si hay grabación en curso. Devuelve el mismo objeto.
  // Las notas de voz de la hoja ya usan obj.audio como texto (nombre del archivo): esas no se marcan.
  function marcar(obj, ahora) {
    if (!obj || !grab) return obj;
    if (obj.audio != null && typeof obj.audio !== 'object') return obj;
    const ms = Math.max(0, Math.round((ahora == null ? Date.now() : ahora) - grab.t0));
    obj.audio = { id: grab.id, seg: segDe(ms, grab.segMs), ms };
    return obj;
  }

  // Todo lo de la hoja que puede llevar marca: [{obj, tipo}]
  function conMarca(hoja) {
    const r = [];
    if (!hoja) return r;
    for (const t of hoja.trazos || []) if (esMarca(t.audio)) r.push({ obj: t, tipo: 'trazo' });
    for (const k of ['textos', 'notas', 'imagenes']) for (const o of hoja[k] || []) if (esMarca(o.audio)) r.push({ obj: o, tipo: k });
    return r;
  }

  // Altura (y) representativa de un objeto, para saber su renglón.
  function yDe(o, tipo) {
    if (tipo === 'trazo') {
      const P = o.puntos || [];
      if (!P.length) return 0;
      let s = 0; for (const p of P) s += p[1];
      return s / P.length;
    }
    return (o.y || 0) + Math.min(o.h || 0, PASO) / 2;
  }
  const renglonDe = y => Math.floor((y - H0) / PASO);

  // Renglones con audio: Map renglón -> primer objeto (el más antiguo en la grabación).
  function renglones(hoja) {
    const m = new Map();
    for (const { obj, tipo } of conMarca(hoja)) {
      const r = renglonDe(yDe(obj, tipo));
      const ya = m.get(r);
      if (!ya || obj.audio.ms < ya.audio.ms) m.set(r, obj);
    }
    return m;
  }

  function distSeg(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - a[0]) * dx + (py - a[1]) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
  }
  function tocaTrazo(t, p, r) {
    const P = t.puntos || [];
    for (let k = 0; k < P.length; k++) {
      if (Math.hypot(P[k][0] - p[0], P[k][1] - p[1]) < r) return true;
      if (k > 0 && distSeg(p[0], p[1], P[k - 1], P[k]) < r) return true;
    }
    return false;
  }
  function tocaRect(o, p, m) {
    return p[0] >= o.x - m && p[0] <= o.x + (o.w || 0) + m && p[1] >= o.y - m && p[1] <= o.y + (o.h || 0) + m;
  }

  // ¿Qué objeto con marca hay en el punto p (coordenadas de la hoja)? Prefiere lo último dibujado.
  // Un toque en el margen izquierdo (x < 56) sobre un renglón con parlante elige el primer audio del renglón.
  function buscarEnPunto(hoja, p, r) {
    r = r || 18;
    if (!hoja) return null;
    if (p[0] < 56) {
      const o = renglones(hoja).get(renglonDe(p[1]));
      if (o) return o;
    }
    for (const k of ['imagenes', 'notas', 'textos']) {
      const L = hoja[k] || [];
      for (let i = L.length - 1; i >= 0; i--) if (esMarca(L[i].audio) && tocaRect(L[i], p, 4)) return L[i];
    }
    const T = hoja.trazos || [];
    for (let i = T.length - 1; i >= 0; i--) if (esMarca(T[i].audio) && tocaTrazo(T[i], p, r)) return T[i];
    return null;
  }

  // Dónde empezar a oír para una marca: { seg, t } (t en segundos dentro del segmento).
  function planear(marca, opc) {
    opc = opc || {};
    const segMs = opc.segMs == null ? SEG_MS : opc.segMs;
    const nSegs = Math.max(1, opc.nSegs || 1);
    const antes = opc.antes == null ? ANTES_MS : opc.antes;
    const g = Math.max(0, marca.ms - antes);
    let seg = 0, t = g / 1000;
    if (nSegs > 1 && segMs > 0) {
      seg = Math.min(nSegs - 1, segDe(g, segMs));
      t = (g - seg * segMs) / 1000;
    }
    return { seg, t };
  }

  // Tiempo global (ms) a partir del segmento y el tiempo dentro de él.
  function globalMs(seg, tSeg, segMs) { return Math.round((seg > 0 && segMs ? seg * segMs : 0) + tSeg * 1000); }

  // Objetos escritos alrededor del instante que suena (misma grabación). Devuelve un Set.
  function resaltados(hoja, msActual, id, antes, despues) {
    const s = new Set();
    antes = antes == null ? 2500 : antes; despues = despues == null ? 1500 : despues;
    for (const { obj } of conMarca(hoja)) {
      if (id != null && obj.audio.id !== id) continue;
      const d = obj.audio.ms - msActual;
      if (d >= -despues && d <= antes) s.add(obj);
    }
    return s;
  }

  // Si al guardar la reunión se cambió el id (por ejemplo «-2»), se actualizan las marcas de la hoja.
  function renombrar(hoja, viejo, nuevo) {
    let n = 0;
    for (const { obj } of conMarca(hoja)) if (obj.audio.id === viejo) { obj.audio.id = nuevo; n++; }
    return n;
  }

  // Quita todas las marcas (por si se quiere una hoja «limpia»).
  function quitarMarcas(hoja) {
    let n = 0;
    for (const { obj } of conMarca(hoja)) { delete obj.audio; n++; }
    return n;
  }

  const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };

  /* ============ Grabación en curso ============ */

  // info: { id, t0, segMs?, tipo? }. Reunión: id = «AAAA-MM-DD_HHMM» (como meta.id), t0 = reu.t0, segMs = 45*60000.
  // Nota de voz: id = 'nota-voz-' + stampFecha(new Date(g.t0)) (sin extensión), segMs = 0.
  function grabando(info) {
    if (!info || !info.id) { grab = null; return; }
    grab = { id: String(info.id), t0: info.t0 || Date.now(), segMs: info.segMs || 0, tipo: info.tipo || 'reunion' };
  }
  function terminado() { grab = null; }
  const estaGrabando = () => !!grab;

  /* ============ Dibujo (solo navegador) ============ */

  // Parlantes al margen izquierdo. ctx ya está en coordenadas de la hoja. hv = alto visible en px (opcional).
  function dibujarMarcas(ctx, hoja, vista, hv) {
    if (!ctx || !hoja) return;
    let y0 = -Infinity, y1 = Infinity;
    if (vista && vista.k && hv) { y0 = -vista.oy / vista.k - 80; y1 = (hv - vista.oy) / vista.k + 80; }
    const R = renglones(hoja);
    if (!R.size) return;
    ctx.save();
    for (const [r, obj] of R) {
      const cy = H0 + r * PASO + PASO / 2;
      if (cy < y0 || cy > y1) continue;
      parlante(ctx, 26, cy, escuchando(obj));
    }
    ctx.restore();
  }
  function parlante(ctx, x, y, activo) {
    ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fillStyle = activo ? '#2F6FED' : '#e8efff'; ctx.fill();
    const c = activo ? '#fff' : '#2F6FED';
    ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 7, y - 3); ctx.lineTo(x - 3, y - 3); ctx.lineTo(x + 1, y - 7); ctx.lineTo(x + 1, y + 7); ctx.lineTo(x - 3, y + 3); ctx.lineTo(x - 7, y + 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 1, y, 5, -0.9, 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 1, y, 9, -0.9, 0.9); ctx.stroke();
  }

  // Halo azul suave sobre lo que se escribió alrededor del momento que suena.
  function dibujarResaltados(ctx, hoja) {
    if (!ctx || !hoja || !reproductor.id) return;
    const S = resaltados(hoja, reproductor.ms, reproductor.id);
    if (!S.size) return;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const o of S) {
      if (o.puntos) {
        const P = o.puntos; if (!P.length) continue;
        ctx.strokeStyle = 'rgba(47,111,237,0.28)'; ctx.lineWidth = (o.ancho || 3) + 14;
        ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
        if (P.length === 1) ctx.lineTo(P[0][0] + 0.1, P[0][1]);
        for (let i = 1; i < P.length; i++) ctx.lineTo(P[i][0], P[i][1]);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(47,111,237,0.16)'; ctx.strokeStyle = 'rgba(47,111,237,0.55)'; ctx.lineWidth = 3;
        const x = o.x - 6, y = o.y - 6, w = (o.w || 0) + 12, h = (o.h || 0) + 12, rr = 10;
        ctx.beginPath();
        ctx.moveTo(x + rr, y); ctx.arcTo(x + w, y, x + w, y + h, rr); ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr); ctx.arcTo(x, y, x + w, y, rr); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ============ Reproductor ============ */

  const reproductor = { id: null, ms: 0, partes: null, urls: [], seg: 0, segMs: SEG_MS, el: null, ui: null, dur: 0, obj: null };
  const escuchando = obj => !!reproductor.id && !!obj && esMarca(obj.audio) && obj.audio.id === reproductor.id && Math.abs(obj.audio.ms - reproductor.ms) < 4000;

  const avisar = (m, ms) => { if (cfg.toast) cfg.toast(m, ms); };
  const repintar = () => { if (cfg.pedirRender) cfg.pedirRender(); };

  async function escucharMarca(marca) {
    if (!esMarca(marca)) return false;
    if (grab && grab.id === marca.id) { avisar('Espere a terminar la grabación para oírla'); return false; }
    if (reproductor.id !== marca.id || !reproductor.partes) {
      if (!cfg.cargarGrabacion) { avisar('Esta grabación ya no está guardada'); return false; }
      let r = null;
      try { r = await cfg.cargarGrabacion(marca.id); } catch (e) { r = null; }
      let partes = Array.isArray(r) ? r : (r && r.partes) || [];
      partes = partes.filter(b => b && b.size !== 0);
      if (!partes.length) { avisar('Esta grabación ya no está guardada', 4000); return false; }
      liberar();
      reproductor.id = marca.id; reproductor.partes = partes;
      reproductor.urls = new Array(partes.length).fill(null);
      reproductor.segMs = (r && r.segMs) || (partes.length > 1 ? SEG_MS : 0);
      reproductor.dur = (r && r.duracion) ? r.duracion * 1000 : 0;
      armarUI();
    }
    const plan = planear(marca, { segMs: reproductor.segMs, nSegs: reproductor.partes.length });
    mostrarUI(true);
    await ponerSeg(plan.seg, plan.t, true);
    return true;
  }

  function liberar() {
    if (reproductor.el) { try { reproductor.el.pause(); } catch (e) { /* nada */ } reproductor.el.removeAttribute('src'); }
    for (const u of reproductor.urls) if (u) { try { URL.revokeObjectURL(u); } catch (e) { /* nada */ } }
    reproductor.urls = []; reproductor.partes = null; reproductor.id = null; reproductor.ms = 0; reproductor.seg = 0;
  }

  async function ponerSeg(seg, t, reproducir) {
    const el = reproductor.el; if (!el || !reproductor.partes) return;
    seg = Math.max(0, Math.min(reproductor.partes.length - 1, seg));
    if (reproductor.seg !== seg || !el.src) {
      if (!reproductor.urls[seg]) reproductor.urls[seg] = URL.createObjectURL(reproductor.partes[seg]);
      reproductor.seg = seg; el.src = reproductor.urls[seg];
      await new Promise(ok => {
        const f = () => { el.removeEventListener('loadedmetadata', f); el.removeEventListener('error', f); ok(); };
        el.addEventListener('loadedmetadata', f); el.addEventListener('error', f);
      });
      if (!isFinite(el.duration)) {            // webm de MediaRecorder: no trae duración; se fuerza a calcularla
        await new Promise(ok => { const f = () => { el.removeEventListener('durationchange', f); el.currentTime = 0; ok(); }; el.addEventListener('durationchange', f); el.currentTime = 1e101; setTimeout(ok, 800); });
      }
    }
    try { el.currentTime = Math.max(0, t); } catch (e) { /* nada */ }
    if (reproducir) { try { await el.play(); } catch (e) { /* sin permiso: queda en pausa */ } }
    tic();
  }

  function msActual() {
    const el = reproductor.el;
    return globalMs(reproductor.seg, el ? el.currentTime : 0, reproductor.segMs);
  }
  function durTotal() {
    const el = reproductor.el, n = reproductor.partes ? reproductor.partes.length : 1;
    const ult = (n - 1) * (reproductor.segMs || 0);
    const dSeg = el && isFinite(el.duration) ? el.duration * 1000 : 0;
    const actual = reproductor.seg === n - 1 ? ult + dSeg : 0;
    return Math.max(reproductor.dur, actual, msActual());
  }
  async function saltar(deltaMs) {
    if (!reproductor.partes) return;
    const g = Math.max(0, msActual() + deltaMs);
    const plan = planear({ ms: g }, { segMs: reproductor.segMs, nSegs: reproductor.partes.length, antes: 0 });
    await ponerSeg(plan.seg, plan.t, !reproductor.el.paused);
  }

  let ultRender = 0;
  function tic() {
    if (!reproductor.el || !reproductor.id) return;
    reproductor.ms = msActual();
    const u = reproductor.ui;
    if (u) {
      const tot = durTotal();
      u.barra.max = String(Math.max(1, Math.round(tot / 1000)));
      if (!u.arrastrando) u.barra.value = String(Math.round(reproductor.ms / 1000));
      u.tiempo.textContent = mmss(reproductor.ms) + ' / ' + mmss(tot);
      u.play.textContent = reproductor.el.paused ? '▶' : '⏸';
      u.play.setAttribute('aria-label', reproductor.el.paused ? 'Reproducir' : 'Pausa');
    }
    const t = Date.now();
    if (t - ultRender > 250) { ultRender = t; repintar(); }
  }

  function cerrarReproductor() {
    liberar();
    mostrarUI(false);
    repintar();
  }

  /* ============ Interfaz ============ */

  function inyectarCSS() {
    if (typeof document === 'undefined' || document.getElementById('aud-css')) return;
    const s = document.createElement('style'); s.id = 'aud-css';
    s.textContent = [
      '.aud-btn{min-width:44px;min-height:44px;padding:0 14px;border:1px solid #cdd9f5;border-radius:12px;background:#fff;color:#2F6FED;font:600 15px system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}',
      '.aud-btn:active{background:#e8efff}',
      '.aud-btn.on{background:#2F6FED;color:#fff;border-color:#2F6FED}',
      '.aud-player{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:60;display:none;align-items:center;gap:6px;max-width:calc(100vw - 20px);padding:8px 10px;background:#fff;border:1px solid #cdd9f5;border-radius:18px;box-shadow:0 6px 24px rgba(30,60,140,.22);font-family:system-ui,sans-serif}',
      '.aud-player .aud-btn{padding:0 10px}',
      '.aud-play{width:52px;font-size:20px}',
      '.aud-barra{width:220px;max-width:30vw;height:44px;accent-color:#2F6FED}',
      '.aud-tiempo{min-width:96px;text-align:center;color:#33415c;font-size:14px;font-variant-numeric:tabular-nums}',
      '.aud-cerrar{color:#666}'
    ].join('');
    document.head.appendChild(s);
  }

  function armarUI() {
    if (reproductor.ui || typeof document === 'undefined') return;
    inyectarCSS();
    const el = new Audio(); el.preload = 'auto'; reproductor.el = el;
    const mk = (cls, txt, aria) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = txt; b.setAttribute('aria-label', aria); return b; };
    const caja = document.createElement('div'); caja.className = 'aud-player'; caja.id = 'audPlayer';
    const atras = mk('aud-btn', '−10 s', 'Retroceder 10 segundos');
    const play = mk('aud-btn aud-play', '▶', 'Reproducir');
    const adelante = mk('aud-btn', '+10 s', 'Adelantar 10 segundos');
    const barra = document.createElement('input'); barra.type = 'range'; barra.className = 'aud-barra'; barra.min = '0'; barra.max = '1'; barra.value = '0'; barra.setAttribute('aria-label', 'Barra de tiempo');
    const tiempo = document.createElement('span'); tiempo.className = 'aud-tiempo'; tiempo.textContent = '00:00 / 00:00';
    const cerrar = mk('aud-btn aud-cerrar', '✕', 'Cerrar reproductor');
    caja.append(atras, play, adelante, barra, tiempo, cerrar);
    document.body.appendChild(caja);
    const ui = { caja, play, barra, tiempo, arrastrando: false };
    reproductor.ui = ui;
    play.onclick = () => { if (el.paused) el.play().catch(() => {}); else el.pause(); tic(); };
    atras.onclick = () => saltar(-10000);
    adelante.onclick = () => saltar(10000);
    cerrar.onclick = cerrarReproductor;
    barra.oninput = () => { ui.arrastrando = true; ui.tiempo.textContent = mmss(barra.value * 1000) + ' / ' + mmss(durTotal()); };
    barra.onchange = async () => {
      const g = barra.value * 1000;
      const plan = planear({ ms: g }, { segMs: reproductor.segMs, nSegs: reproductor.partes ? reproductor.partes.length : 1, antes: 0 });
      await ponerSeg(plan.seg, plan.t, !el.paused);
      ui.arrastrando = false;
    };
    el.ontimeupdate = tic; el.onplay = tic; el.onpause = tic; el.onseeked = tic;
    el.onended = async () => {            // pasa solo al segmento siguiente
      if (reproductor.partes && reproductor.seg < reproductor.partes.length - 1) await ponerSeg(reproductor.seg + 1, 0, true);
      else tic();
    };
    el.onerror = () => { if (reproductor.id) avisar('No se pudo oír esta grabación', 4000); };
  }
  function mostrarUI(v) { if (reproductor.ui) reproductor.ui.caja.style.display = v ? 'flex' : 'none'; }

  // Botón «Escuchar» para la barra (el integrador lo agrega donde quiera).
  function crearBoton() {
    if (boton) return boton;
    inyectarCSS();
    boton = document.createElement('button'); boton.type = 'button'; boton.className = 'aud-btn'; boton.id = 'bEscuchar';
    boton.textContent = '🔊 Escuchar';
    boton.onclick = () => alternarEscuchar();
    return boton;
  }
  function alternarEscuchar(v) {
    escuchar = v == null ? !escuchar : !!v;
    if (boton) boton.classList.toggle('on', escuchar);
    if (escuchar) avisar('Toque lo escrito con parlante para oír ese momento', 3500);
    else if (reproductor.id) cerrarReproductor();
    return escuchar;
  }

  // El integrador la llama al tocar la hoja mientras el modo Escuchar está encendido.
  // p = [x, y] en coordenadas de la hoja. Devuelve true si el toque se usó (no dibujar).
  function tocar(hoja, p, r) {
    if (!escuchar) return false;
    const o = buscarEnPunto(hoja, p, r);
    if (!o) { avisar('Aquí no hay audio pegado', 2000); return true; }
    escucharMarca(o.audio);
    return true;
  }

  function init(app) {
    app = app || {};
    cfg = { toast: app.toast || null, pedirRender: app.pedirRender || null, cargarGrabacion: app.cargarGrabacion || null };
    inyectarCSS();
  }

  const API = {
    init, marcar, grabando, terminado, estaGrabando,
    dibujarMarcas, dibujarResaltados, resaltados,
    crearBoton, alternarEscuchar, modoEscuchar: () => escuchar, tocar, escucharMarca, cerrar: cerrarReproductor,
    renombrar, quitarMarcas,
    // lógica pura (también para pruebas)
    segDe, planear, globalMs, buscarEnPunto, renglones, conMarca, esMarca, renglonDe
  };
  root.AudioHoja = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
