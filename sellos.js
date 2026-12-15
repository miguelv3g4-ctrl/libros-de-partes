/* Sellos: elementos reutilizables (imágenes PNG con nombre) para poner en la hoja.
   API: Sellos.init(app) · Sellos.abrir() · Sellos.cerrar() · Sellos.guardarSeleccion() · Sellos.poner(id|def)
   Ver INTEGRAR-sellos.md para lo que debe ofrecer `app`. */
(function () {
  'use strict';

  let app = null;
  let panel = null, lista = [];           // lista = sellos propios [{id, nombre, png, fecha, w, h}]
  let tocarParaPoner = false;             // modo «tocar para poner»
  let armado = null;                      // {def} cuando se espera el toque en la hoja
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const FONT = 'system-ui, "Segoe UI Variable", "Segoe UI", Roboto, sans-serif';
  const ANCHO_INICIAL = 240;

  /* ---------- CSS ---------- */
  function inyectarCSS() {
    if (document.getElementById('sel-css')) return;
    const s = document.createElement('style');
    s.id = 'sel-css';
    s.textContent = `
.sel-fondo{position:fixed;inset:0;z-index:8000;background:rgba(15,23,42,.35);display:flex;align-items:flex-end;justify-content:center;font-family:${FONT}}
.sel-hoja{background:#fff;width:min(920px,100%);max-height:70vh;border-radius:20px 20px 0 0;box-shadow:0 -8px 30px rgba(15,23,42,.25);display:flex;flex-direction:column;overflow:hidden}
.sel-cab{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #e5e9f0}
.sel-cab h3{margin:0;font-size:18px;color:#1f2430;flex:1}
.sel-btn{min-height:44px;min-width:44px;padding:0 16px;border-radius:12px;border:1px solid #cfd6e2;background:#fff;color:#1f2430;font-size:15px;font-family:inherit;cursor:pointer;touch-action:manipulation}
.sel-btn.tono{background:#2F6FED;border-color:#2F6FED;color:#fff}
.sel-btn.rojo{background:#d93636;border-color:#d93636;color:#fff}
.sel-btn.on{background:#e6efff;border-color:#2F6FED;color:#1f4fbf}
.sel-cuerpo{overflow:auto;padding:14px 16px 20px}
.sel-tit{font-size:13px;font-weight:600;color:#667085;margin:6px 0 8px;text-transform:uppercase;letter-spacing:.04em}
.sel-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-bottom:12px}
.sel-card{border:1px solid #dde3ee;border-radius:14px;background:#f8fafd;min-height:96px;padding:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.sel-card:active{background:#e6efff;border-color:#2F6FED}
.sel-card img{max-width:100%;max-height:78px;object-fit:contain;pointer-events:none;-webkit-user-drag:none}
.sel-card span{font-size:13px;color:#475467;text-align:center;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sel-vacio{font-size:14px;color:#667085;padding:6px 2px 10px}
.sel-dlg{background:#fff;border-radius:18px;padding:18px;width:min(420px,92vw);box-shadow:0 12px 40px rgba(15,23,42,.35);align-self:center;font-family:${FONT}}
.sel-dlg h4{margin:0 0 10px;font-size:18px;color:#1f2430}
.sel-dlg p{margin:0 0 12px;font-size:15px;color:#475467}
.sel-dlg input{width:100%;box-sizing:border-box;min-height:46px;font-size:17px;border:1px solid #cfd6e2;border-radius:12px;padding:0 12px;margin-bottom:12px;font-family:inherit}
.sel-dlg .sel-fila{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap}
.sel-dlg img.sel-prev{display:block;max-width:100%;max-height:120px;margin:0 auto 12px;background:#f1f4f9;border-radius:10px;padding:6px;box-sizing:border-box}
.sel-aviso{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:7900;background:#2F6FED;color:#fff;padding:12px 18px;border-radius:14px;font:15px ${FONT};box-shadow:0 6px 20px rgba(15,23,42,.3);display:flex;gap:12px;align-items:center}
.sel-aviso button{min-height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.7);background:transparent;color:#fff;padding:0 14px;font:inherit}
`;
    document.head.appendChild(s);
  }

  /* ---------- Dibujo de los sellos incluidos ---------- */
  const ESC = 2;                                         // resolución del PNG (2x del tamaño lógico)
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  // lineas: [{t, px, peso, esp?}] · firma: alto (px lógicos) de una zona con línea para firmar
  function sello(lineas, color, firma) {
    const m = document.createElement('canvas').getContext('2d');
    let tw = 0, th = 0;
    for (const L of lineas) {
      m.font = (L.peso || 800) + ' ' + L.px + 'px ' + FONT;
      L.ancho = m.measureText(L.t).width + (L.esp ? L.esp * (L.t.length - 1) : 0);
      tw = Math.max(tw, L.ancho); th += L.px * 1.25;
    }
    const pad = 30, extra = firma || 0;
    const w = Math.ceil(Math.max(tw + pad * 2 + 8, firma ? 360 : 0)), h = Math.ceil(th + pad * 2 + extra);
    const c = document.createElement('canvas');
    c.width = w * ESC; c.height = h * ESC;
    const x = c.getContext('2d');
    x.scale(ESC, ESC);
    x.fillStyle = color + '14'; rr(x, 3, 3, w - 6, h - 6, 20); x.fill();
    x.strokeStyle = color; x.lineWidth = 5; rr(x, 3, 3, w - 6, h - 6, 20); x.stroke();
    x.lineWidth = 2; rr(x, 12, 12, w - 24, h - 24, 13); x.stroke();
    x.fillStyle = color; x.textBaseline = 'middle'; x.textAlign = 'center';
    let y = pad + 6;
    for (const L of lineas) {
      x.font = (L.peso || 800) + ' ' + L.px + 'px ' + FONT;
      const cy = y + L.px * 0.62;
      if (L.esp) {                                       // texto con separación entre letras
        let px = w / 2 - L.ancho / 2; x.textAlign = 'left';
        for (const ch of L.t) { x.fillText(ch, px, cy); px += x.measureText(ch).width + L.esp; }
        x.textAlign = 'center';
      } else x.fillText(L.t, w / 2, cy);
      y += L.px * 1.25;
    }
    if (firma) {
      x.lineWidth = 2.5; x.beginPath();
      x.moveTo(pad + 10, y + firma - 14); x.lineTo(w - pad - 10, y + firma - 14); x.stroke();
    }
    return { png: c.toDataURL('image/png'), w, h };
  }
  const VERDE = '#1f9d4d', ROJO = '#d12f2f', AMBAR = '#d98a00', AZUL = '#1f4fbf';
  const INCLUIDOS = [
    { id: 'inc-aprobado', nombre: 'APROBADO', gen: () => sello([{ t: 'APROBADO', px: 54, esp: 4 }], VERDE) },
    { id: 'inc-rechazado', nombre: 'RECHAZADO', gen: () => sello([{ t: 'RECHAZADO', px: 54, esp: 4 }], ROJO) },
    { id: 'inc-ok', nombre: 'OK', gen: () => sello([{ t: 'OK', px: 64, esp: 6 }], VERDE) },
    { id: 'inc-ng', nombre: 'NG', gen: () => sello([{ t: 'NG', px: 64, esp: 6 }], ROJO) },
    { id: 'inc-revision', nombre: 'EN REVISIÓN', gen: () => sello([{ t: 'EN REVISIÓN', px: 48, esp: 3 }], AMBAR) },
    { id: 'inc-fecha', nombre: 'Fecha de hoy', gen: () => {
      const d = new Date();
      return sello([{ t: 'FECHA', px: 22, peso: 700, esp: 4 }, { t: d.getDate() + ' ' + MESES[d.getMonth()] + ' ' + d.getFullYear(), px: 44 }], AZUL);
    } },
    { id: 'inc-revisado', nombre: 'Revisado por', gen: () => sello([{ t: 'Revisado por:', px: 30, peso: 700 }], AZUL, 80) }
  ];
  const cacheInc = new Map();
  function generar(def) {                                // {png, w, h} del sello incluido (la fecha nunca se cachea)
    if (def.id === 'inc-fecha') return def.gen();
    if (!cacheInc.has(def.id)) cacheInc.set(def.id, def.gen());
    return cacheInc.get(def.id);
  }

  /* ---------- Persistencia ---------- */
  async function cargarLista() {
    try { const r = await app.idbGet('ajustes', 'sellos'); lista = Array.isArray(r) ? r : []; } catch (e) { lista = []; }
    return lista;
  }
  async function guardarLista() { await app.idbPut('ajustes', 'sellos', lista); }

  /* ---------- Poner en la hoja ---------- */
  function centroVisible() {
    const v = app.vista, k = v.k || 1;
    return [(W() / 2 - v.ox) / k, ((app.HV / 2) - v.oy) / k];
  }
  const W = () => app.W;
  function aLogico(clientX, clientY) {
    const r = app.cv.getBoundingClientRect(), v = app.vista;
    return [((clientX - r.left) / r.width * app.W - v.ox) / v.k, ((clientY - r.top) / r.height * app.HV - v.oy) / v.k];
  }
  function ponerImagen(s, cx, cy) {                      // s: {png, w, h}
    if (!app.hoja) { app.toast('Abra una hoja primero'); return; }
    let lw = ANCHO_INICIAL, lh = lw * s.h / s.w;
    if (s.lw) { lw = s.lw; lh = s.lh; }
    if (lh > 320) { lh = 320; lw = lh * s.w / s.h; }
    if (cx == null) [cx, cy] = centroVisible();
    app.insertarImagen(s.png, lw, lh, cx, cy);
  }
  function poner(def, cx, cy) {
    let s;
    if (typeof def === 'string') def = INCLUIDOS.find(d => d.id === def) || lista.find(d => d.id === def);
    if (!def) return;
    if (def.gen) s = generar(def);
    else {
      const lw = Math.min(360, def.w || ANCHO_INICIAL);
      s = { png: def.png, w: def.w || 100, h: def.h || 100, lw, lh: lw * (def.h || 100) / (def.w || 100) };
      if (!def.w) s.lw = null;
    }
    ponerImagen(s, cx, cy);
  }

  /* ---------- Modo «tocar para poner» ---------- */
  let aviso = null;
  function armar(def) {
    desarmar();
    armado = { def };
    aviso = document.createElement('div');
    aviso.className = 'sel-aviso';
    aviso.innerHTML = '<span>Toque la hoja donde quiere el sello</span><button type="button">Cancelar</button>';
    aviso.querySelector('button').addEventListener('click', desarmar);
    document.body.appendChild(aviso);
    app.cv.addEventListener('pointerdown', alToque, true);
  }
  function desarmar() {
    armado = null;
    if (aviso) { aviso.remove(); aviso = null; }
    if (app && app.cv) app.cv.removeEventListener('pointerdown', alToque, true);
  }
  function alToque(e) {
    if (!armado) return;
    e.stopPropagation(); e.preventDefault();
    const [x, y] = aLogico(e.clientX, e.clientY), def = armado.def;
    desarmar();
    poner(def, x, y);
  }

  /* ---------- Diálogos propios ---------- */
  function dialogo(html, alAbrir) {
    const f = document.createElement('div');
    f.className = 'sel-fondo'; f.style.zIndex = 8100; f.style.alignItems = 'center';
    const d = document.createElement('div'); d.className = 'sel-dlg'; d.innerHTML = html;
    f.appendChild(d); document.body.appendChild(f);
    const cerrar = () => f.remove();
    f.addEventListener('pointerdown', e => { if (e.target === f) cerrar(); });
    if (alAbrir) alAbrir(d, cerrar);
    return cerrar;
  }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function pedirNombre(titulo, valor, prev) {            // -> Promise<string|null>
    return new Promise(ok => {
      let listo = false;
      const fin = v => { if (!listo) { listo = true; ok(v); } };
      dialogo('<h4>' + esc(titulo) + '</h4>' + (prev ? '<img class="sel-prev" src="' + prev + '" alt="">' : '') +
        '<input type="text" maxlength="40" placeholder="Nombre del sello" value="' + esc(valor || '') + '">' +
        '<div class="sel-fila"><button class="sel-btn" data-n>Cancelar</button><button class="sel-btn tono" data-s>Guardar</button></div>',
        (d, cerrar) => {
          const inp = d.querySelector('input');
          const guardar = () => { const v = inp.value.trim(); if (!v) { inp.focus(); return; } fin(v); cerrar(); };
          d.querySelector('[data-s]').addEventListener('click', guardar);
          d.querySelector('[data-n]').addEventListener('click', () => { fin(null); cerrar(); });
          inp.addEventListener('keydown', e => { if (e.key === 'Enter') guardar(); });
          d.parentNode.addEventListener('pointerdown', e => { if (e.target === d.parentNode) fin(null); });
          setTimeout(() => { inp.focus(); inp.select(); }, 60);
        });
    });
  }
  function confirmar(texto, boton) {
    return new Promise(ok => {
      let listo = false;
      const fin = v => { if (!listo) { listo = true; ok(v); } };
      dialogo('<h4>¿Está seguro?</h4><p>' + esc(texto) + '</p><div class="sel-fila"><button class="sel-btn" data-n>Cancelar</button><button class="sel-btn rojo" data-s>' + esc(boton || 'Borrar') + '</button></div>',
        (d, cerrar) => {
          d.querySelector('[data-s]').addEventListener('click', () => { fin(true); cerrar(); });
          d.querySelector('[data-n]').addEventListener('click', () => { fin(false); cerrar(); });
          d.parentNode.addEventListener('pointerdown', e => { if (e.target === d.parentNode) fin(false); });
        });
    });
  }
  function menuPropio(s) {
    dialogo('<h4>' + esc(s.nombre) + '</h4><img class="sel-prev" src="' + s.png + '" alt="">' +
      '<div class="sel-fila"><button class="sel-btn" data-c>Cerrar</button><button class="sel-btn" data-r>Renombrar</button><button class="sel-btn rojo" data-b>Borrar</button></div>',
      (d, cerrar) => {
        d.querySelector('[data-c]').addEventListener('click', cerrar);
        d.querySelector('[data-r]').addEventListener('click', async () => {
          cerrar();
          const n = await pedirNombre('Nuevo nombre', s.nombre);
          if (n) { s.nombre = n; try { await guardarLista(); } catch (e) { app.toast('No se pudo guardar'); } pintar(); }
        });
        d.querySelector('[data-b]').addEventListener('click', async () => {
          cerrar();
          if (await confirmar('Se borrará el sello «' + s.nombre + '». Lo que ya puso en las hojas no cambia.')) {
            lista = lista.filter(x => x.id !== s.id);
            try { await guardarLista(); } catch (e) { app.toast('No se pudo guardar'); }
            pintar();
          }
        });
      });
  }

  /* ---------- Panel ---------- */
  function cerrar() { if (panel) { panel.remove(); panel = null; } }
  function elegir(def) {
    if (tocarParaPoner) { cerrar(); armar(def); } else { cerrar(); poner(def); }
  }
  function tarjeta(nombre, png, def, propio) {
    const t = document.createElement('div');
    t.className = 'sel-card'; t.setAttribute('role', 'button');
    t.innerHTML = '<img alt=""><span></span>';
    t.querySelector('img').src = png; t.querySelector('span').textContent = nombre;
    let timer = null, largo = false, x0 = 0, y0 = 0;
    t.addEventListener('pointerdown', e => {
      largo = false; x0 = e.clientX; y0 = e.clientY;
      if (propio) timer = setTimeout(() => { largo = true; menuPropio(def); }, 520);
    });
    const fin = () => { clearTimeout(timer); };
    t.addEventListener('pointermove', e => { if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 10) fin(); });
    t.addEventListener('pointerup', fin); t.addEventListener('pointercancel', fin); t.addEventListener('pointerleave', fin);
    t.addEventListener('contextmenu', e => e.preventDefault());
    t.addEventListener('click', () => { if (!largo) elegir(def); });
    return t;
  }
  function pintar() {
    if (!panel) return;
    const cu = panel.querySelector('.sel-cuerpo');
    cu.innerHTML = '<div class="sel-tit">Sellos incluidos</div>';
    const g1 = document.createElement('div'); g1.className = 'sel-grid';
    for (const d of INCLUIDOS) g1.appendChild(tarjeta(d.nombre, generar(d).png, d, false));
    cu.appendChild(g1);
    const t2 = document.createElement('div'); t2.className = 'sel-tit'; t2.textContent = 'Mis sellos'; cu.appendChild(t2);
    if (!lista.length) {
      const v = document.createElement('div'); v.className = 'sel-vacio';
      v.textContent = 'Aún no tiene sellos propios. Seleccione algo con el lazo y toque «Guardar como sello» (sirve para su firma o un croquis).';
      cu.appendChild(v);
    } else {
      const g2 = document.createElement('div'); g2.className = 'sel-grid';
      for (const s of lista) g2.appendChild(tarjeta(s.nombre, s.png, s, true));
      cu.appendChild(g2);
      const h = document.createElement('div'); h.className = 'sel-vacio'; h.textContent = 'Mantenga presionado un sello propio para renombrarlo o borrarlo.';
      cu.appendChild(h);
    }
  }
  async function abrir() {
    if (!app) return;
    cerrar(); desarmar();
    await cargarLista();
    panel = document.createElement('div');
    panel.className = 'sel-fondo';
    panel.innerHTML = '<div class="sel-hoja"><div class="sel-cab"><h3>Sellos</h3>' +
      '<button class="sel-btn' + (tocarParaPoner ? ' on' : '') + '" data-modo>Tocar para poner</button>' +
      '<button class="sel-btn" data-x>Cerrar</button></div><div class="sel-cuerpo"></div></div>';
    panel.addEventListener('pointerdown', e => { if (e.target === panel) cerrar(); });
    panel.querySelector('[data-x]').addEventListener('click', cerrar);
    const bm = panel.querySelector('[data-modo]');
    bm.addEventListener('click', () => { tocarParaPoner = !tocarParaPoner; bm.classList.toggle('on', tocarParaPoner); });
    document.body.appendChild(panel);
    pintar();
  }

  /* ---------- Guardar la selección del lazo como sello ---------- */
  async function guardarSeleccion() {
    const G = app && app.selG;
    if (!G || !(G.trazos.length || G.imgs.length || G.notas.length || G.textos.length)) { app.toast('Seleccione algo con el lazo primero'); return; }
    const bb = app.bboxGrupo(G);
    if (!isFinite(bb.w) || bb.w < 2 || bb.h < 2) { app.toast('No hay nada que guardar'); return; }
    const pad = 6, lw = bb.w + pad * 2, lh = bb.h + pad * 2;
    const esc_ = Math.min(2, 1600 / Math.max(lw, lh));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(lw * esc_)); c.height = Math.max(1, Math.round(lh * esc_));
    const x = c.getContext('2d');                        // fondo transparente
    x.scale(esc_, esc_); x.translate(pad - bb.x0, pad - bb.y0);
    for (const im of G.imgs) {
      const e = app.cacheImgs.get(im.id);
      if (e && e.el.complete && e.el.naturalWidth) x.drawImage(e.el, im.x, im.y, im.w, im.h);
    }
    for (const n of G.notas) { try { app.dibujarNota(x, n); } catch (er) { /* sigue */ } }
    for (const n of G.textos) { if (n.tipo !== 'bloque') { try { app.dibujarTexto(x, n); } catch (er) { /* sigue */ } } }
    for (const t of G.trazos) if (t.tipo === 'resaltador' && t.puntos.length) app.dibujarTrazo(x, t);
    for (const t of G.trazos) if (t.tipo !== 'resaltador' && t.puntos.length) app.dibujarTrazo(x, t);
    let png;
    try { png = c.toDataURL('image/png'); } catch (er) { app.toast('No se pudo crear el sello'); return; }
    await cargarLista();
    const nombre = await pedirNombre('Guardar como sello', 'Sello ' + (lista.length + 1), png);
    if (!nombre) return;
    lista.push({ id: app.nuevoId(), nombre, png, fecha: new Date().toISOString(), w: Math.round(lw), h: Math.round(lh) });
    try { await guardarLista(); app.toast('Sello «' + nombre + '» guardado'); }
    catch (er) { lista.pop(); app.toast('No se pudo guardar el sello'); }
  }

  window.Sellos = {
    init(a) { app = a; inyectarCSS(); },
    abrir, cerrar, guardarSeleccion, poner,
    lista: () => lista.slice(),
    incluidos: () => INCLUIDOS.map(d => ({ id: d.id, nombre: d.nombre }))
  };
})();
