/* escritura.js - Escritura a mano y paso a texto (lápiz en tablet).
 * Exporta window.Escritura:
 *   configurar({ toast:(msg)=>void })   (sin Gemini: API nativa si existe y, si no, Google Input Tools)
 *   reconocer(trazos, {modo:'codigo'|'texto'}) -> Promise<string>
 *   abrirAlmohadilla(inputEl, {modo, alTerminar})
 *   cerrarAlmohadilla()
 * Trazo: { puntos:[[x,y,presion,t],...], ancho }
 * Sin librerías. */
(function (global) {
  'use strict';

  var MSG_SIN_LLAVE = 'Escriba con el teclado o agregue la llave de Gemini en Ajustes';
  var MSG_SIN_INTERNET = 'Sin internet: la tinta quedó guardada';
  var MARGEN = 16;
  var ALTO_MIN = 64;
  var ALTO_MAX = 256;
  var ANCHO_MAX = 2048;
  var PASO_T = 8; // ms sintéticos entre puntos si no viene t

  var INSTR_TEXTO = 'Transcribe exactamente el texto manuscrito de la imagen, en español. Responde solo con el texto, sin comillas ni comentarios. Si hay números o códigos, cópialos exactos.';
  var INSTR_CODIGO = 'Transcribe exactamente este número de parte o código escrito a mano. Solo letras, números, guiones, puntos o barras, sin espacios extra. Distingue con cuidado 0/O, 1/I/l, 5/S, 2/Z, 8/B. Responde solo con el texto.';

  var config = { gemini: null, toast: null };

  function aviso(msg) {
    try { if (config.toast) config.toast(msg); } catch (e) { /* nada */ }
  }

  /* ---------- Funciones puras ---------- */

  // Limpia la respuesta del modelo: trim, quita comillas y backticks; en código quita espacios.
  function limpiarRespuesta(txt, modo) {
    var s = String(txt == null ? '' : txt).trim();
    s = s.replace(/[`"'“”‘’«»]/g, '').trim();
    if (modo === 'codigo') s = s.replace(/\s+/g, '');
    return s;
  }

  // Caja que contiene todos los trazos y escala para que el alto quede entre 64 y 256 px.
  function calcularCaja(trazos) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, n = 0;
    var anchoMax = 0;
    (trazos || []).forEach(function (t) {
      if (t && t.ancho > anchoMax) anchoMax = t.ancho;
      ((t && t.puntos) || []).forEach(function (p) {
        n++;
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      });
    });
    if (!n) return null;
    var w = Math.max(maxX - minX, 1);
    var h = Math.max(maxY - minY, 1);
    var altoBase = h + MARGEN * 2;
    var anchoBase = w + MARGEN * 2;
    var escala = 1;
    if (altoBase < ALTO_MIN) escala = ALTO_MIN / altoBase;
    else if (altoBase > ALTO_MAX) escala = ALTO_MAX / altoBase;
    if (anchoBase * escala > ANCHO_MAX) escala = ANCHO_MAX / anchoBase;
    return {
      minX: minX, minY: minY, w: w, h: h, escala: escala,
      ancho: Math.max(1, Math.round(anchoBase * escala)),
      alto: Math.max(1, Math.round(altoBase * escala)),
      margen: MARGEN, anchoTrazo: anchoMax
    };
  }

  // Trazos -> puntos {x,y,t} con t relativo en ms (sintetizado si falta).
  function normalizarParaReconocedor(trazos) {
    var t0 = null, reloj = 0;
    return (trazos || []).map(function (tr) {
      return (tr.puntos || []).map(function (p) {
        var t = p[3];
        if (typeof t !== 'number' || !isFinite(t)) {
          t = reloj; reloj += PASO_T;
        } else {
          if (t0 === null) t0 = t;
          t = Math.max(0, t - t0);
          if (t >= reloj) reloj = t + PASO_T;
        }
        return { x: p[0], y: p[1], t: t };
      });
    });
  }

  // Dibuja en un contexto 2D ya creado con las dimensiones de la caja.
  function dibujarEnContexto(ctx, trazos, caja) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, caja.ancho, caja.alto);
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    trazos.forEach(function (tr) {
      var pts = tr.puntos || [];
      if (!pts.length) return;
      var lw = Math.max(2, (tr.ancho || 3) * caja.escala);
      ctx.lineWidth = lw;
      var x = function (p) { return (p[0] - caja.minX) * caja.escala + caja.margen * caja.escala; };
      var y = function (p) { return (p[1] - caja.minY) * caja.escala + caja.margen * caja.escala; };
      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(x(pts[0]), y(pts[0]), lw / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(x(pts[0]), y(pts[0]));
      for (var i = 1; i < pts.length; i++) ctx.lineTo(x(pts[i]), y(pts[i]));
      ctx.stroke();
    });
  }

  function crearLienzo(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    var c = global.document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function aBlob(lienzo) {
    if (lienzo.convertToBlob) return lienzo.convertToBlob({ type: 'image/png' });
    return new Promise(function (ok, mal) {
      lienzo.toBlob(function (b) { b ? ok(b) : mal(new Error('No se pudo crear la imagen')); }, 'image/png');
    });
  }

  function renderizarPNG(trazos) {
    var caja = calcularCaja(trazos);
    if (!caja) return Promise.reject(new Error('Sin trazos'));
    var lienzo = crearLienzo(caja.ancho, caja.alto);
    dibujarEnContexto(lienzo.getContext('2d'), trazos, caja);
    return aBlob(lienzo);
  }

  /* ---------- Reconocimiento ---------- */

  async function reconocerNativo(trazos, modo) {
    if (typeof navigator === 'undefined' || !navigator.createHandwritingRecognizer) return null;
    try {
      if (navigator.queryHandwritingRecognizer) {
        var soporte = await navigator.queryHandwritingRecognizer({ languages: ['es'] });
        if (!soporte) return null;
      } else {
        return null;
      }
      var r = await navigator.createHandwritingRecognizer({ languages: ['es'] });
      var d = r.startDrawing({
        recognitionType: modo === 'codigo' ? 'per-character' : 'text',
        inputType: 'stylus'
      });
      normalizarParaReconocedor(trazos).forEach(function (pts) {
        var s = new global.HandwritingStroke();
        pts.forEach(function (p) { s.addPoint({ x: p.x, y: p.y, t: p.t }); });
        d.addStroke(s);
      });
      var p = await d.getPrediction();
      try { d.clear(); } catch (e) { /* nada */ }
      try { r.finish(); } catch (e) { /* nada */ }
      if (p && p[0] && typeof p[0].text === 'string') return p[0].text;
      return null;
    } catch (e) {
      return null;
    }
  }

  /* Servicio de escritura a mano de Google Input Tools (sin llave, sin Gemini). Una línea por petición. */
  var URL_IT = 'https://inputtools.google.com/request?ime=handwriting&app=mobilesearch&cs=1&oe=UTF-8';

  function agruparLineas(trazos) {
    var info = trazos.map(function (t) {
      var y0 = Infinity, y1 = -Infinity;
      t.puntos.forEach(function (p) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; });
      return { t: t, y0: y0, y1: y1, yc: (y0 + y1) / 2, h: Math.max(y1 - y0, 1) };
    });
    var hm = info.reduce(function (a, i) { return a + i.h; }, 0) / info.length;
    var gy0 = Math.min.apply(null, info.map(function (i) { return i.y0; })), gy1 = Math.max.apply(null, info.map(function (i) { return i.y1; }));
    if (gy1 - gy0 <= hm * 1.8) return [trazos];
    var orden = info.slice().sort(function (a, b) { return a.yc - b.yc; });
    var lineas = [];
    orden.forEach(function (i) {
      var L = lineas[lineas.length - 1];
      if (L && i.yc <= L.y1 + hm * 0.3) { L.items.push(i); if (i.y1 > L.y1) L.y1 = i.y1; }
      else lineas.push({ items: [i], y1: i.y1 });
    });
    return lineas.map(function (L) {
      var ids = L.items.map(function (i) { return i.t; });
      return trazos.filter(function (t) { return ids.indexOf(t) >= 0; });   // conserva el orden de escritura
    });
  }

  function cuerpoGoogle(trazos) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, ti = Infinity;
    trazos.forEach(function (t) {
      t.puntos.forEach(function (p) {
        if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
        if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
        if (typeof p[3] === 'number' && p[3] < ti) ti = p[3];
      });
    });
    var conT = isFinite(ti), k = 0;
    var ink = trazos.map(function (t) {
      var X = [], Y = [], T = [];
      t.puntos.forEach(function (p) {
        X.push(Math.round(p[0] - x0)); Y.push(Math.round(p[1] - y0));
        T.push(conT && typeof p[3] === 'number' ? Math.round(p[3] - ti) : (k * PASO_T)); k++;
      });
      return [X, Y, T];
    });
    return { options: 'enable_pre_space', requests: [{ writing_guide: { writing_area_width: Math.max(1, Math.round(x1 - x0)), writing_area_height: Math.max(1, Math.round(y1 - y0)) }, ink: ink, language: 'es', pre_context: '' }] };
  }

  async function reconocerGoogle(trazos) {
    var partes = [];
    var lineas = agruparLineas(trazos);
    for (var i = 0; i < lineas.length; i++) {
      var r;
      try {
        r = await fetch(URL_IT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpoGoogle(lineas[i])) });
      } catch (e) { throw new Error(MSG_SIN_INTERNET); }
      if (!r.ok) throw new Error(MSG_SIN_INTERNET);
      var j;
      try { j = await r.json(); } catch (e) { throw new Error(MSG_SIN_INTERNET); }
      if (!j || j[0] !== 'SUCCESS') throw new Error(MSG_SIN_INTERNET);
      var c = j[1] && j[1][0] && j[1][0][1] && j[1][0][1][0];
      partes.push(typeof c === 'string' ? c : '');
    }
    return partes.join('\n');
  }

  async function reconocer(trazos, opc) {
    var modo = (opc && opc.modo) === 'codigo' ? 'codigo' : 'texto';
    trazos = (trazos || []).filter(function (t) { return t && t.puntos && t.puntos.length; });
    if (!trazos.length) return '';
    var nativo = await reconocerNativo(trazos, modo);
    if (nativo !== null && nativo !== undefined) return limpiarRespuesta(nativo, modo);

    return limpiarRespuesta(await reconocerGoogle(trazos), modo);   // nunca Gemini
  }

  /* ---------- Almohadilla ---------- */

  var CSS = [
    '.esc-panel{position:fixed;z-index:99999;box-sizing:border-box;width:min(560px,96vw);padding:10px;',
    'background:rgba(255,255,255,.96);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);',
    'border:1px solid rgba(15,23,42,.08);border-radius:16px;box-shadow:0 12px 36px rgba(15,23,42,.18);',
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0f172a;user-select:none;-webkit-user-select:none}',
    '.esc-panel *{box-sizing:border-box}',
    '.esc-lienzo-caja{position:relative;height:160px;border-radius:12px;background:#fff;border:1px solid rgba(15,23,42,.1);overflow:hidden}',
    '.esc-lienzo{position:absolute;left:0;top:0;width:100%;height:100%;touch-action:none;cursor:crosshair}',
    '.esc-guia{position:absolute;left:0;right:0;top:50%;text-align:center;transform:translateY(-50%);color:#94a3b8;font-size:15px;pointer-events:none}',
    '.esc-previa{display:flex;align-items:center;gap:8px;min-height:36px;margin:8px 2px;font-size:16px;color:#334155}',
    '.esc-previa-txt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.esc-giro{width:16px;height:16px;border:2px solid rgba(47,111,237,.25);border-top-color:#2f6fed;border-radius:50%;animation:esc-gira .7s linear infinite;flex:none}',
    '@keyframes esc-gira{to{transform:rotate(360deg)}}',
    '.esc-botones{display:flex;gap:6px;align-items:center}',
    '.esc-btn{min-width:44px;min-height:44px;padding:0 14px;border:1px solid rgba(15,23,42,.12);border-radius:12px;background:#f8fafc;color:#0f172a;font:inherit;font-size:15px;cursor:pointer;touch-action:manipulation}',
    '.esc-btn:active{background:#e2e8f0}',
    '.esc-btn.esc-ok{background:#2f6fed;border-color:#2f6fed;color:#fff;font-weight:600;margin-left:auto}',
    '.esc-btn.esc-ok:active{background:#2459c4}'
  ].join('');

  var actual = null; // estado de la almohadilla abierta

  function inyectarCSS() {
    var d = global.document;
    if (d.getElementById('esc-css')) return;
    var st = d.createElement('style');
    st.id = 'esc-css';
    st.textContent = CSS;
    d.head.appendChild(st);
  }

  function crear(tag, clase, texto) {
    var e = global.document.createElement(tag);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function cerrarAlmohadilla() {
    var a = actual;
    if (!a) return;
    actual = null;
    clearTimeout(a.temporizador);
    global.document.removeEventListener('pointerdown', a.fuera, true);
    global.document.removeEventListener('keydown', a.tecla, true);
    global.removeEventListener('resize', a.reposicionar);
    global.removeEventListener('scroll', a.reposicionar, true);
    if (a.panel.parentNode) a.panel.parentNode.removeChild(a.panel);
    if (a.opc && typeof a.opc.alTerminar === 'function') {
      try { a.opc.alTerminar(a.input.value); } catch (e) { /* nada */ }
    }
  }

  function abrirAlmohadilla(inputEl, opc) {
    opc = opc || {};
    if (actual) cerrarAlmohadilla();
    inyectarCSS();
    var modo = opc.modo === 'codigo' ? 'codigo' : 'texto';
    var doc = global.document;

    var panel = crear('div', 'esc-panel');
    var caja = crear('div', 'esc-lienzo-caja');
    var lienzo = crear('canvas', 'esc-lienzo');
    var guia = crear('div', 'esc-guia', 'Escriba aquí con el lápiz');
    caja.appendChild(lienzo);
    caja.appendChild(guia);
    var previa = crear('div', 'esc-previa');
    var previaTxt = crear('div', 'esc-previa-txt', '');
    previa.appendChild(previaTxt);
    var botones = crear('div', 'esc-botones');
    var bBorrar = crear('button', 'esc-btn', 'Borrar');
    var bEspacio = crear('button', 'esc-btn', 'Espacio');
    var bAtras = crear('button', 'esc-btn', '⌫');
    var bListo = crear('button', 'esc-btn esc-ok', 'Listo');
    var bX = crear('button', 'esc-btn', '✕');
    [bBorrar, bEspacio, bAtras, bListo, bX].forEach(function (b) { b.type = 'button'; botones.appendChild(b); });
    bX.setAttribute('aria-label', 'Cerrar');
    panel.appendChild(caja);
    panel.appendChild(previa);
    panel.appendChild(botones);
    doc.body.appendChild(panel);

    var st = {
      panel: panel, input: inputEl, opc: opc, temporizador: null,
      trazos: [], trazoActual: null, reconociendo: false, confirmado: false
    };
    actual = st;

    var ctx = lienzo.getContext('2d');
    var dpr = global.devicePixelRatio || 1;
    var anchoCss = 0, altoCss = 0;

    function ajustarLienzo() {
      var r = lienzo.getBoundingClientRect();
      anchoCss = r.width; altoCss = r.height;
      lienzo.width = Math.max(1, Math.round(anchoCss * dpr));
      lienzo.height = Math.max(1, Math.round(altoCss * dpr));
      redibujar();
    }

    function redibujar() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, anchoCss, altoCss);
      // línea base tenue
      ctx.strokeStyle = 'rgba(47,111,237,.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, altoCss * 0.72);
      ctx.lineTo(anchoCss - 12, altoCss * 0.72);
      ctx.stroke();
      ctx.strokeStyle = '#0f172a';
      ctx.fillStyle = '#0f172a';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      var todos = st.trazos.concat(st.trazoActual ? [st.trazoActual] : []);
      todos.forEach(function (tr) {
        var pts = tr.puntos;
        if (!pts.length) return;
        ctx.lineWidth = tr.ancho || 3;
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(pts[0][0], pts[0][1], ctx.lineWidth / 2, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      });
      guia.style.display = (todos.length || st.reconociendo) ? 'none' : '';
    }

    function reposicionar() {
      if (actual !== st) return;
      var r = inputEl.getBoundingClientRect();
      var alto = panel.offsetHeight || 260;
      var vw = global.innerWidth, vh = global.innerHeight;
      var ancho = panel.offsetWidth || Math.min(560, vw * 0.96);
      var top = r.bottom + 8;
      if (top + alto > vh - 4) {
        var arriba = r.top - 8 - alto;
        top = arriba >= 4 ? arriba : Math.max(4, vh - alto - 4);
      }
      var left = Math.min(Math.max(4, r.left), Math.max(4, vw - ancho - 4));
      panel.style.top = top + 'px';
      panel.style.left = left + 'px';
    }
    st.reposicionar = reposicionar;

    function vistaPrevia(txt, girando) {
      previaTxt.textContent = txt || '';
      var g = previa.querySelector('.esc-giro');
      if (girando && !g) previa.appendChild(crear('div', 'esc-giro'));
      if (!girando && g) previa.removeChild(g);
    }

    function posCursor() {
      var v = inputEl.value;
      var p = inputEl.selectionStart;
      return (typeof p === 'number' && p >= 0 && p <= v.length) ? p : v.length;
    }

    function ponerCursor(p) {
      try { inputEl.setSelectionRange(p, p); } catch (e) { /* nada */ }
    }

    function emitir() {
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function insertar(txt) {
      var v = inputEl.value;
      // la primera vez se agrega al final; luego, en la posición del cursor
      var p = st.confirmado ? posCursor() : v.length;
      inputEl.value = v.slice(0, p) + txt + v.slice(p);
      ponerCursor(p + txt.length);
      st.confirmado = true;
      emitir();
    }

    function limpiarTrazos() {
      st.trazos = [];
      st.trazoActual = null;
      redibujar();
    }

    async function reconocerPendientes() {
      if (actual !== st || st.reconociendo || !st.trazos.length) return;
      var lote = st.trazos.slice();
      st.reconociendo = true;
      vistaPrevia('Reconociendo…', true);
      try {
        var txt = await reconocer(lote, { modo: modo });
        if (actual !== st) return;
        if (txt) {
          insertar(txt);
          vistaPrevia(txt, false);
        } else {
          vistaPrevia('', false);
        }
        // quita solo los trazos reconocidos; los nuevos (si hubo) se conservan
        st.trazos = st.trazos.filter(function (t) { return lote.indexOf(t) < 0; });
      } catch (e) {
        if (actual !== st) return;
        vistaPrevia('', false);
        aviso((e && e.message) || MSG_SIN_LLAVE);
      } finally {
        st.reconociendo = false;
        if (actual === st) {
          redibujar();
          if (st.trazos.length) programar();
        }
      }
    }

    function programar() {
      clearTimeout(st.temporizador);
      st.temporizador = setTimeout(reconocerPendientes, 900);
    }

    function borrarUltimaPalabra() {
      var v = inputEl.value;
      var p = posCursor();
      var antes = v.slice(0, p).replace(/\s+$/, '');
      var corte = Math.max(antes.lastIndexOf(' '), antes.lastIndexOf('\n')) + 1;
      inputEl.value = v.slice(0, corte) + v.slice(p);
      ponerCursor(corte);
      emitir();
      vistaPrevia(inputEl.value.slice(-40), false);
    }

    // Garabato: tacha trazos pendientes o, en la vista previa, la última palabra.
    function manejarGarabato(trazo) {
      var G = global.Gestos;
      if (!G || typeof G.esGarabato !== 'function') return false;
      var pts = trazo.puntos;
      var es = false;
      try { es = !!G.esGarabato(pts); } catch (e) { return false; }
      if (!es) return false;
      var tapados = [];
      if (typeof G.tapadosPorGarabato === 'function' && st.trazos.length) {
        try {
          var r = G.tapadosPorGarabato(pts, st.trazos);
          if (Array.isArray(r)) {
            r.forEach(function (x) {
              var t = typeof x === 'number' ? st.trazos[x] : x;
              if (t && st.trazos.indexOf(t) >= 0) tapados.push(t);
            });
          }
        } catch (e) { /* nada */ }
      }
      if (tapados.length) {
        st.trazos = st.trazos.filter(function (t) { return tapados.indexOf(t) < 0; });
        redibujar();
        if (st.trazos.length) programar(); else clearTimeout(st.temporizador);
        return true;
      }
      if (!st.trazos.length) {
        var rc = lienzo.getBoundingClientRect();
        var rp = previa.getBoundingClientRect();
        var sx = 0, sy = 0;
        pts.forEach(function (p) { sx += p[0]; sy += p[1]; });
        var cx = rc.left + sx / pts.length, cy = rc.top + sy / pts.length;
        if (cx >= rp.left && cx <= rp.right && cy >= rp.top && cy <= rp.bottom) {
          borrarUltimaPalabra();
          return true;
        }
      }
      return false;
    }

    /* --- Dibujo --- */
    lienzo.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') return; // rechazo de palma
      e.preventDefault();
      clearTimeout(st.temporizador);
      try { lienzo.setPointerCapture(e.pointerId); } catch (x) { /* nada */ }
      var r = lienzo.getBoundingClientRect();
      var ancho = e.pointerType === 'pen' ? 2.5 : 3;
      st.trazoActual = {
        puntos: [[e.clientX - r.left, e.clientY - r.top, e.pressure || 0.5, e.timeStamp]],
        ancho: ancho, id: e.pointerId
      };
      redibujar();
    });

    lienzo.addEventListener('pointermove', function (e) {
      var t = st.trazoActual;
      if (!t || e.pointerId !== t.id) return;
      e.preventDefault();
      var r = lienzo.getBoundingClientRect();
      var lista = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
      if (!lista.length) lista = [e];
      lista.forEach(function (ev) {
        t.puntos.push([ev.clientX - r.left, ev.clientY - r.top, ev.pressure || 0.5, ev.timeStamp]);
      });
      redibujar();
    });

    function terminarTrazo(e) {
      var t = st.trazoActual;
      if (!t || e.pointerId !== t.id) return;
      st.trazoActual = null;
      var final = { puntos: t.puntos, ancho: t.ancho };
      if (!manejarGarabato(final)) {
        st.trazos.push(final);
        programar();
      }
      redibujar();
    }
    lienzo.addEventListener('pointerup', terminarTrazo);
    lienzo.addEventListener('pointercancel', function (e) {
      if (st.trazoActual && e.pointerId === st.trazoActual.id) {
        st.trazoActual = null; redibujar();
        if (st.trazos.length) programar();
      }
    });

    /* --- Botones --- */
    bBorrar.addEventListener('click', function () {
      clearTimeout(st.temporizador);
      limpiarTrazos();
      vistaPrevia('', false);
    });
    bEspacio.addEventListener('click', function () {
      insertar(' ');
    });
    bAtras.addEventListener('click', function () {
      var v = inputEl.value;
      var p = posCursor();
      if (p > 0) {
        inputEl.value = v.slice(0, p - 1) + v.slice(p);
        ponerCursor(p - 1);
        emitir();
        vistaPrevia(inputEl.value.slice(-40), false);
      }
    });
    bListo.addEventListener('click', cerrarAlmohadilla);
    bX.addEventListener('click', cerrarAlmohadilla);

    /* --- Cierre --- */
    st.tecla = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); cerrarAlmohadilla(); }
    };
    st.fuera = function (e) {
      if (panel.contains(e.target) || e.target === inputEl) return;
      cerrarAlmohadilla();
    };
    doc.addEventListener('keydown', st.tecla, true);
    // Se registra en el siguiente ciclo para que el clic que la abrió no la cierre.
    setTimeout(function () {
      if (actual === st) doc.addEventListener('pointerdown', st.fuera, true);
    }, 0);
    global.addEventListener('resize', reposicionar);
    global.addEventListener('scroll', reposicionar, true);

    ajustarLienzo();
    reposicionar();
    // Segundo ajuste por si el alto del panel cambió tras renderizar.
    reposicionar();
  }

  /* ---------- Exportación ---------- */

  global.Escritura = {
    configurar: function (c) {
      c = c || {};
      config.toast = typeof c.toast === 'function' ? c.toast : null;
    },
    reconocer: reconocer,
    abrirAlmohadilla: abrirAlmohadilla,
    cerrarAlmohadilla: cerrarAlmohadilla,
    _interno: {
      limpiarRespuesta: limpiarRespuesta,
      calcularCaja: calcularCaja,
      normalizarParaReconocedor: normalizarParaReconocedor,
      dibujarEnContexto: dibujarEnContexto,
      INSTR_TEXTO: INSTR_TEXTO,
      INSTR_CODIGO: INSTR_CODIGO,
      MSG_SIN_LLAVE: MSG_SIN_LLAVE
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
