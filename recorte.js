/* Recorte de imágenes: pantalla para dejar solo una parte de una imagen (y opcionalmente achicarla).
   Recorte.abrir(fuente, { titulo, conTamano, fondo }) -> Promise<null | { canvas, sx, sy, sw, sh, nw, nh, giro, rw, rh }>
   - fuente: URL (dataURL u objectURL) o Blob.
   - sx, sy, sw, sh: el recorte en píxeles de la imagen original, DESPUÉS de girarla (giro = cuartos de vuelta a la derecha, 0 a 3).
   - nw, nh: tamaño natural de la imagen original (sin girar). rw, rh: tamaño de la imagen ya girada (el marco donde se midió el recorte).
   - canvas: el resultado (si conTamano, ya escalado al porcentaje elegido).
   - fondo: color opcional (p. ej. '#fff') para rellenar antes de dibujar (útil si se va a guardar como JPEG). */
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  var Logica = {
    // deja el rectángulo dentro de la imagen y con tamaño mínimo
    limitarRect: function (r, nw, nh, min) {
      var mw = Math.min(min, nw), mh = Math.min(min, nh);
      var w = Math.max(mw, Math.min(nw, r.w)), h = Math.max(mh, Math.min(nh, r.h));
      var x = Math.max(0, Math.min(nw - w, r.x)), y = Math.max(0, Math.min(nh - h, r.y));
      return { x: x, y: y, w: w, h: h };
    },
    // r0 = rectángulo al empezar el arrastre; tirador: 'n','s','e','o','ne','no','se','so' o 'mover'; dx, dy en píxeles de la imagen
    moverTirador: function (r0, tirador, dx, dy, nw, nh, min) {
      if (tirador === 'mover') return Logica.limitarRect({ x: r0.x + dx, y: r0.y + dy, w: r0.w, h: r0.h }, nw, nh, min);
      var mw = Math.min(min, nw), mh = Math.min(min, nh);
      var x0 = r0.x, y0 = r0.y, x1 = r0.x + r0.w, y1 = r0.y + r0.h;
      if (tirador.indexOf('o') >= 0) x0 = Math.max(0, Math.min(x1 - mw, x0 + dx));
      if (tirador.indexOf('e') >= 0) x1 = Math.min(nw, Math.max(x0 + mw, x1 + dx));
      if (tirador.indexOf('n') >= 0) y0 = Math.max(0, Math.min(y1 - mh, y0 + dy));
      if (tirador.indexOf('s') >= 0) y1 = Math.min(nh, Math.max(y0 + mh, y1 + dy));
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    },
    // tamaño del resultado al porcentaje pedido (nunca menos de 1 px)
    escalar: function (sw, sh, pct) {
      var k = (pct > 0 ? pct : 100) / 100;
      return { w: Math.max(1, Math.round(sw * k)), h: Math.max(1, Math.round(sh * k)) };
    },
    // gira el rectángulo 90° a la derecha dentro de una imagen de nw x nh (la imagen girada mide nh x nw)
    rotarRect: function (r, nw, nh) {
      return { x: nh - (r.y + r.h), y: r.x, w: r.h, h: r.w };
    }
  };

  var Recorte = { logica: Logica };

  /* =================== Interfaz (solo en el navegador) =================== */
  if (global && global.document) (function () {
    var doc = global.document;
    var cssPuesto = false, abierto = false;
    var MIN = 20;

    var CSS = '' +
      '#rc-raiz{position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;background:#10131a;color:#f3f5f8;font-family:system-ui,"Segoe UI",Roboto,sans-serif;font-size:16px;touch-action:none;-webkit-user-select:none;user-select:none}' +
      '#rc-raiz *{box-sizing:border-box}' +
      '.rc-tit{flex:none;padding:12px 16px;font-size:18px;font-weight:600;background:#1a1f2b;border-bottom:1px solid rgba(255,255,255,.1)}' +
      '.rc-esc{flex:1 1 auto;position:relative;overflow:hidden;touch-action:none}' +
      '.rc-cv{position:absolute;display:block;pointer-events:none}' +
      '.rc-rect{position:absolute;box-shadow:0 0 0 4000px rgba(0,0,0,.6);border:2px solid #fff;touch-action:none;cursor:move}' +
      '.rc-rect::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(to right,transparent 33.2%,rgba(255,255,255,.35) 33.3%,transparent 33.5%,transparent 66.5%,rgba(255,255,255,.35) 66.6%,transparent 66.8%),linear-gradient(to bottom,transparent 33.2%,rgba(255,255,255,.35) 33.3%,transparent 33.5%,transparent 66.5%,rgba(255,255,255,.35) 66.6%,transparent 66.8%)}' +
      '.rc-t{position:absolute;width:44px;height:44px;margin:-22px 0 0 -22px;touch-action:none;display:flex;align-items:center;justify-content:center}' +
      '.rc-t::after{content:"";width:28px;height:28px;border-radius:50%;background:#2F6FED;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5)}' +
      '.rc-t[data-h=n],.rc-t[data-h=s]{cursor:ns-resize}.rc-t[data-h=e],.rc-t[data-h=o]{cursor:ew-resize}' +
      '.rc-t[data-h=ne],.rc-t[data-h=so]{cursor:nesw-resize}.rc-t[data-h=no],.rc-t[data-h=se]{cursor:nwse-resize}' +
      '.rc-pie{flex:none;padding:10px 16px;background:#1a1f2b;border-top:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;gap:10px}' +
      '.rc-fila{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center}' +
      '.rc-btn{min-height:44px;min-width:44px;padding:0 18px;border-radius:14px;border:1px solid rgba(255,255,255,.25);background:#2a3140;color:#f3f5f8;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation}' +
      '.rc-btn.az{background:#2F6FED;border-color:#2F6FED;color:#fff}' +
      '.rc-btn.on{background:#fff;color:#10131a;border-color:#fff}' +
      '.rc-btn:active{transform:scale(.97)}' +
      '.rc-info{font-size:14px;color:#c4cbd8}';

    function ponerCss() {
      if (cssPuesto) return;
      var s = doc.createElement('style'); s.id = 'rc-css'; s.textContent = CSS; doc.head.appendChild(s); cssPuesto = true;
    }
    function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

    function cargar(fuente) {
      return new Promise(function (ok, mal) {
        var url = fuente, propia = false;
        if (typeof fuente !== 'string') { url = URL.createObjectURL(fuente); propia = true; }
        var im = new Image();
        im.onload = function () { ok({ im: im, soltar: function () { if (propia) { try { URL.revokeObjectURL(url); } catch (e) { /* nada */ } } } }); };
        im.onerror = function () { if (propia) { try { URL.revokeObjectURL(url); } catch (e) { /* nada */ } } mal(new Error('No se pudo abrir la imagen')); };
        im.src = url;
      });
    }
    function lienzoDe(im) {
      var c = doc.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height;
      c.getContext('2d').drawImage(im, 0, 0); return c;
    }
    function girarLienzo(c) {            // 90° a la derecha
      var o = doc.createElement('canvas'); o.width = c.height; o.height = c.width;
      var x = o.getContext('2d'); x.translate(o.width, 0); x.rotate(Math.PI / 2); x.drawImage(c, 0, 0);
      c.width = c.height = 0; return o;
    }

    Recorte.abrir = function (fuente, opciones) {
      opciones = opciones || {};
      if (abierto) return Promise.resolve(null);
      abierto = true;
      return cargar(fuente).then(function (cg) {
        return new Promise(function (resolver) {
          ponerCss();
          var nw = cg.im.naturalWidth || cg.im.width, nh = cg.im.naturalHeight || cg.im.height;
          var base = lienzoDe(cg.im); cg.soltar();
          var rw = nw, rh = nh, giro = 0;              // marco actual (imagen ya girada)
          var r = { x: 0, y: 0, w: rw, h: rh };
          var pct = 100;
          var esc = 1, ox = 0, oy = 0;
          var arr = null;                              // { id, tir, r0, x0, y0 }

          var raiz = el('div'); raiz.id = 'rc-raiz';
          raiz.setAttribute('role', 'dialog'); raiz.setAttribute('aria-label', opciones.titulo || 'Recortar imagen');
          var tit = el('div', 'rc-tit', opciones.titulo || 'Recortar imagen');
          var stage = el('div', 'rc-esc');
          var cvv = el('canvas', 'rc-cv');
          var rect = el('div', 'rc-rect');
          var TIRS = { n: [50, 0], s: [50, 100], e: [100, 50], o: [0, 50], ne: [100, 0], no: [0, 0], se: [100, 100], so: [0, 100] };
          Object.keys(TIRS).forEach(function (k) {
            var t = el('div', 'rc-t'); t.dataset.h = k; t.style.left = TIRS[k][0] + '%'; t.style.top = TIRS[k][1] + '%'; rect.appendChild(t);
          });
          stage.appendChild(cvv); stage.appendChild(rect);

          var pie = el('div', 'rc-pie');
          var info = el('div', 'rc-info');
          var botonesPct = [];
          if (opciones.conTamano) {
            var fp = el('div', 'rc-fila');
            fp.appendChild(el('span', 'rc-info', 'Tamaño del resultado'));
            [25, 50, 75, 100].forEach(function (p) {
              var b = el('button', 'rc-btn', p + '%'); b.type = 'button';
              b.addEventListener('click', function () { pct = p; pintarPct(); });
              botonesPct.push({ b: b, p: p }); fp.appendChild(b);
            });
            pie.appendChild(fp);
          }
          pie.appendChild(info);
          var fb = el('div', 'rc-fila');
          var bCan = el('button', 'rc-btn', 'Cancelar'), bTod = el('button', 'rc-btn', 'Toda la imagen'),
              bGir = el('button', 'rc-btn', 'Girar ↻'), bOk = el('button', 'rc-btn az', 'Listo');
          [bCan, bTod, bGir, bOk].forEach(function (b) { b.type = 'button'; fb.appendChild(b); });
          pie.appendChild(fb);
          raiz.appendChild(tit); raiz.appendChild(stage); raiz.appendChild(pie);
          doc.body.appendChild(raiz);

          function pintarPct() {
            botonesPct.forEach(function (o) { o.b.classList.toggle('on', o.p === pct); });
            pintarInfo();
          }
          function pintarInfo() {
            var sw = Math.round(r.w), sh = Math.round(r.h);
            var t = Logica.escalar(sw, sh, opciones.conTamano ? pct : 100);
            info.textContent = (opciones.conTamano ? 'Resultado: ' : 'Recorte: ') + t.w + ' × ' + t.h + ' px';
          }
          function pintarRect() {
            rect.style.left = (ox + r.x * esc) + 'px'; rect.style.top = (oy + r.y * esc) + 'px';
            rect.style.width = (r.w * esc) + 'px'; rect.style.height = (r.h * esc) + 'px';
            pintarInfo();
          }
          function pintarImagen() {
            var dpr = Math.min(2, global.devicePixelRatio || 1);
            cvv.width = Math.max(1, Math.round(rw * esc * dpr)); cvv.height = Math.max(1, Math.round(rh * esc * dpr));
            cvv.style.width = (rw * esc) + 'px'; cvv.style.height = (rh * esc) + 'px';
            cvv.style.left = ox + 'px'; cvv.style.top = oy + 'px';
            var x = cvv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(base, 0, 0, cvv.width, cvv.height);
          }
          function acomodar() {
            var W = stage.clientWidth, H = stage.clientHeight, m = 24;      // margen para que se vean los tiradores
            esc = Math.max(0.01, Math.min((W - 2 * m) / rw, (H - 2 * m) / rh));
            ox = (W - rw * esc) / 2; oy = (H - rh * esc) / 2;
            pintarImagen(); pintarRect();
          }

          /* ---- arrastre ---- */
          rect.addEventListener('pointerdown', function (e) {
            if (arr) return;
            e.preventDefault();
            var t = e.target.closest && e.target.closest('.rc-t');
            arr = { id: e.pointerId, tir: t ? t.dataset.h : 'mover', r0: { x: r.x, y: r.y, w: r.w, h: r.h }, x0: e.clientX, y0: e.clientY };
            try { rect.setPointerCapture(e.pointerId); } catch (er) { /* nada */ }
          });
          rect.addEventListener('pointermove', function (e) {
            if (!arr || e.pointerId !== arr.id) return;
            e.preventDefault();
            r = Logica.moverTirador(arr.r0, arr.tir, (e.clientX - arr.x0) / esc, (e.clientY - arr.y0) / esc, rw, rh, MIN);
            pintarRect();
          });
          function soltar(e) {
            if (!arr || e.pointerId !== arr.id) return;
            try { rect.releasePointerCapture(e.pointerId); } catch (er) { /* nada */ }
            arr = null;
          }
          rect.addEventListener('pointerup', soltar);
          rect.addEventListener('pointercancel', soltar);

          /* ---- botones ---- */
          function cerrar(res) {
            doc.removeEventListener('keydown', teclas, true);
            global.removeEventListener('resize', acomodar);
            if (raiz.parentNode) raiz.parentNode.removeChild(raiz);
            cvv.width = cvv.height = 0;
            abierto = false;
            resolver(res);
            if (!res) { base.width = base.height = 0; }
          }
          function listo() {
            var sx = Math.round(r.x), sy = Math.round(r.y);
            var sw = Math.max(1, Math.min(rw - sx, Math.round(r.w))), sh = Math.max(1, Math.min(rh - sy, Math.round(r.h)));
            var t = Logica.escalar(sw, sh, opciones.conTamano ? pct : 100);
            var c = doc.createElement('canvas'); c.width = t.w; c.height = t.h;
            var x = c.getContext('2d');
            if (opciones.fondo) { x.fillStyle = opciones.fondo; x.fillRect(0, 0, t.w, t.h); }
            x.imageSmoothingQuality = 'high';
            x.drawImage(base, sx, sy, sw, sh, 0, 0, t.w, t.h);
            base.width = base.height = 0;
            cerrar({ canvas: c, sx: sx, sy: sy, sw: sw, sh: sh, nw: nw, nh: nh, giro: giro, rw: rw, rh: rh });
          }
          bCan.addEventListener('click', function () { cerrar(null); });
          bOk.addEventListener('click', listo);
          bTod.addEventListener('click', function () { r = { x: 0, y: 0, w: rw, h: rh }; pintarRect(); });
          bGir.addEventListener('click', function () {
            r = Logica.rotarRect(r, rw, rh);
            base = girarLienzo(base);
            var t = rw; rw = rh; rh = t; giro = (giro + 1) % 4;
            r = Logica.limitarRect(r, rw, rh, MIN);
            acomodar();
          });
          function teclas(e) {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(null); }
            else if (e.key === 'Enter' && !(e.target && e.target.tagName === 'BUTTON')) { e.preventDefault(); e.stopPropagation(); listo(); }
          }
          doc.addEventListener('keydown', teclas, true);
          global.addEventListener('resize', acomodar);

          pintarPct();
          acomodar();
          try { bOk.focus(); } catch (e) { /* nada */ }
        });
      }, function (err) { abierto = false; throw err; });
    };
  })();

  if (global) global.Recorte = Recorte;
  if (typeof module !== 'undefined' && module.exports) module.exports = { logica: Logica };
})(typeof window !== 'undefined' ? window : null);
