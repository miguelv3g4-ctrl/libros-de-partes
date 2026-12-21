// Libro animado de la Bitácora: libro abierto dibujado en un canvas con las fotos fijas de bitacora-img/animado/
// y, cuando ya están listos los cuadros (hojas.bin), la animación de apertura y del paso de hojas.
// Solo agrega: si falta algo o falla, la Bitácora sigue como siempre (ver bitacora.js › abrirAnimado).
// JS puro. Exporta window.LibroAnimado (y module.exports en Node, solo la lógica pura en .logica).
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  // camino de la primera hoja (segundo del video, x, y), en el cuadro de 1040 x 585
  var GUIA = [[4, 858, 80], [4.05, 843, 72], [4.2, 813, 60], [4.3, 767, 52], [4.4, 723, 50], [4.5, 647, 45], [4.6, 583, 45], [4.7, 533, 45], [4.8, 457, 42], [4.9, 400, 42], [5.1, 285, 60], [5.5, 196.5, 95]];
  function guia(t) {
    if (t <= GUIA[0][0]) return GUIA[0];
    for (var i = 1; i < GUIA.length; i++) {
      if (t < GUIA[i][0]) {
        var A = GUIA[i - 1], B = GUIA[i], u = (t - A[0]) / (B[0] - A[0]);
        return [t, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u];
      }
    }
    return GUIA[GUIA.length - 1];
  }
  // de qué lado queda la pestaña i cuando se está en la pestaña «actual»
  function ladoDe(i, actual) { return i < actual ? 'izq' : 'der'; }
  // región visible del cuadro de 1040 x 585: x 165..890, y 20..570 (725 x 550); devuelve porcentajes del contenedor
  var VX = 165, VY = 20, VW = 725, VH = 550;
  function encuadre(x, y, w, h) { return { l: (x - VX) / VW * 100, t: (y - VY) / VH * 100, w: w / VW * 100, h: h / VH * 100 }; }
  // hojas.bin: [cuántos de la apertura, cuántos del paso de hojas, tamaño de cada foto...] en números de 4 bytes, y luego las fotos JPEG seguidas
  function desempacar(buf) {
    var d = new DataView(buf), nA = d.getUint32(0, true), nH = d.getUint32(4, true), n = nA + nH;
    if (!nA || !nH || n > 400) throw new Error('hojas.bin no es válido');
    var p = 8 + n * 4, out = [];
    for (var i = 0; i < n; i++) { var l = d.getUint32(8 + i * 4, true); if (!l || p + l > buf.byteLength) throw new Error('hojas.bin incompleto'); out.push([p, p + l]); p += l; }
    return { apertura: out.slice(0, nA), hojas: out.slice(nA) };
  }
  var logica = { desempacar: desempacar, GUIA: GUIA, guia: guia, ladoDe: ladoDe, encuadre: encuadre, VX: VX, VY: VY, VW: VW, VH: VH };

  if (!global) { if (typeof module !== 'undefined' && module.exports) module.exports = { logica: logica }; return; }

  /* =================== Módulo (navegador) =================== */
  var doc = global.document;
  var RUTA = 'bitacora-img/animado/';
  var TX = 843, TW = 31, TH = 77, LX = 181, EJE = 542, T0 = 3.7, FPS = 16, FPS_AP = 24;
  var TY = function (i) { return 57 + i * 79.1; };
  var K = 1280 / 1040;
  var limita = function (n, a, b) { return Math.min(b, Math.max(a, n)); };
  var suave = function (u) { return u * u * (3 - 2 * u); };

  var cssPuesto = false;
  function ponerCss() {
    if (cssPuesto || !doc) return; cssPuesto = true;
    var s = doc.createElement('style'); s.id = 'lan-css';
    s.textContent =
      '.lan-esc{position:relative;width:min(96vw,calc((100vh - 150px) * 725 / 550));width:min(96vw,calc((100dvh - 150px) * 725 / 550));aspect-ratio:725/550;overflow:hidden;border-radius:14px;container-type:inline-size;background:#ece1cf;margin:0 auto;touch-action:manipulation;font-family:Georgia,serif;color:#3a2110}' +
      '.lan-cv{position:absolute;display:block;width:calc(1040 / 725 * 100%);height:auto;left:calc(-165 / 725 * 100%);top:calc(-20 / 550 * 100%)}' +
      // modo oscuro: pared oscura (máscaras noche-*.png en el dibujo) y el papel y el documento un poco más tenues
      '.lan-esc.osc{background:#221f21}.lan-esc.osc .lan-doc{filter:brightness(.86)}.lan-esc.osc .lan-doc.ej{filter:grayscale(1) opacity(.45) brightness(.86)}' +
      '.lan-z{position:absolute;background:none;border:0;cursor:pointer;border-radius:6px;padding:0}' +
      '.lan-z:focus-visible,.lan-hoja:focus-visible{outline:3px solid #7a5418;outline-offset:2px}' +
      '.lan-hoja{position:absolute;display:flex;flex-direction:column;align-items:center;gap:1.4%;background:none;border:0;font:inherit;color:inherit;cursor:pointer;opacity:0;visibility:hidden;padding:0;overflow:hidden;text-align:center;box-sizing:border-box}' +
      '.lan-hoja.v{opacity:1;visibility:visible;transition:opacity .18s}' +
      '.lan-hoja b{font-size:max(19px,3.56cqw)}.lan-hoja strong{font-size:max(16px,2.8cqw)}' +
      '.lan-hoja i{font-style:normal;font-size:max(14px,2.1cqw)}.lan-hoja u{text-decoration:none;font-size:max(14px,2.1cqw);font-weight:700;color:#1d4fb8}' +
      '.lan-hoja em{padding:0;margin:0;line-height:normal;text-align:center;font-style:normal;font-weight:700;font-size:max(14px,2.1cqw)}' +
      '.lan-hoja em.terminado{color:#1f7a3a}.lan-hoja em.progreso{color:#a14b00}.lan-hoja em.vacio{color:#5f5a50}' +
      '.lan-hoja .lan-ej{color:#7a5418}' +
      '.lan-doc{position:relative;flex:1 1 0;min-height:0;width:100%;overflow:hidden}' +
      '.lan-doc.ej{filter:grayscale(1) opacity(.45)}' +
      '.lan-doc img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 0.36cqw 0.59cqw rgba(60,30,5,.45))}' +
      '.lan-doc iframe{position:absolute;left:0;top:0;width:900px;height:1238px;border:0;background:#fff;transform-origin:0 0;pointer-events:none}' +
      '.lan-hoja span{font-size:max(14px,2.02cqw);color:#7a5418}.lan-hoja.ed span{color:#a14b00}' +
      // pantalla angosta: la imagen del documento va primero; letra más chica y solo nombre, estado y dato
      '@container (max-width:520px){.lan-hoja b{font-size:max(12px,3.44cqw);line-height:1.1}.lan-hoja strong{font-size:max(11px,2.61cqw)}.lan-hoja em{font-size:max(10px,2.37cqw)}.lan-hoja i,.lan-hoja u,.lan-hoja span{display:none}}';
    doc.head.appendChild(s);
  }

  /* ---- imágenes fijas (caché por ruta) ---- */
  var IMGS = {};
  function cargarImg(src) {
    if (IMGS[src]) return IMGS[src];
    var p = new Promise(function (ok, no) {
      var im = new Image();
      im.onload = function () { ok(im); };
      im.onerror = function () { delete IMGS[src]; no(new Error('No se pudo leer ' + src)); };
      im.src = src;
    });
    IMGS[src] = p; return p;
  }

  /* ---- cuadros de la animación: fotos JPEG ya sacadas del video (hojas.bin); se preparan una sola vez, en segundo plano ----
     No se usa el video directo: está en HEVC y muchos equipos no lo leen (la hoja no pasaba y la pestaña dejaba copias; Miguel, dic 2026) */
  var cuadros = [], abrirC = [], listo = false, promesa = null, gen = 0;
  function foto(blob) {
    if (global.createImageBitmap) return global.createImageBitmap(blob);
    return new Promise(function (ok, no) {
      var u = global.URL.createObjectURL(blob), im = new Image();
      im.onload = function () { global.URL.revokeObjectURL(u); ok(im); };
      im.onerror = function () { global.URL.revokeObjectURL(u); no(new Error('Foto ilegible')); };
      im.src = u;
    });
  }
  function soltar(l) { l.forEach(function (c) { if (c && c.close) c.close(); }); }
  function preparar() {
    if (promesa) return promesa;
    var mi = gen;
    promesa = (async function () {
      var fotos = [];
      try {
        var r = await global.fetch(RUTA + 'hojas.bin');
        if (!r.ok) throw new Error('Sin cuadros');
        var buf = await r.arrayBuffer();
        var ind = desempacar(buf), todos = ind.apertura.concat(ind.hojas);
        for (var i = 0; i < todos.length; i++) {
          if (gen !== mi) { soltar(fotos); return false; }
          fotos.push(await foto(new Blob([new Uint8Array(buf, todos[i][0], todos[i][1] - todos[i][0])], { type: 'image/jpeg' })));
        }
        if (gen !== mi) { soltar(fotos); return false; }
        abrirC = fotos.slice(0, ind.apertura.length); cuadros = fotos.slice(ind.apertura.length); listo = true;
        return true;
      } catch (e) {
        soltar(fotos);
        if (gen === mi) { listo = false; promesa = null; }
        return false;
      }
    })();
    return promesa;
  }
  function liberar() {
    gen++; soltar(cuadros); soltar(abrirC); cuadros = []; abrirC = []; listo = false; promesa = null;
  }
  function reducido() { try { return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }

  /* ---- una instancia del libro ---- */
  function abrir(o) {
    ponerCss();
    o = o || {};
    var T = o.tabs || [];
    var cerrado = false, actual = -1, ocupado = false, quiere = null, saltar = false;
    var primera = !!o.animar, imgsListas = false, AB = null, ABC = null, TIRA = null, FIJO = null, ABRE = null;   // FIJO y ABRE: máscaras de la pared en modo oscuro
    var vseq = 0, ultV = null, docNodo = null, docV = null, docRo = null;
    var modoDe = function () { return typeof o.modo === 'function' && o.modo() === 'editar' ? 'editar' : 'ver'; };
    var estadoDe = function (id) { try { return typeof o.estadoDe === 'function' ? o.estadoDe(id) : undefined; } catch (e) { return undefined; } };

    var esc = doc.createElement('div'); esc.className = 'lan-esc' + (o.oscuro ? ' osc' : '');
    var cv = doc.createElement('canvas'); cv.className = 'lan-cv'; cv.width = 1280; cv.height = 720; esc.appendChild(cv);
    var x = cv.getContext('2d');
    var hoja = doc.createElement('button'); hoja.type = 'button'; hoja.className = 'lan-hoja';
    var hb = encuadre(556, 58, 276, 470);
    hoja.style.cssText = 'left:' + hb.l + '%;top:' + hb.t + '%;width:' + hb.w + '%;height:' + hb.h + '%';
    esc.appendChild(hoja);
    var zonasEl = doc.createElement('div'); esc.appendChild(zonasEl);
    if (o.donde) o.donde.appendChild(esc);

    /* modo oscuro: encima de cada dibujo va la pared oscura (máscara) y, al final, un velo que baja el brillo de todo */
    function tiraOscura(im) {
      var c = doc.createElement('canvas'); c.width = im.width; c.height = im.height;
      var g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(27,26,30,.94)'; g.fillRect(0, 0, c.width, c.height);
      return c;
    }
    function paredFija(cuero) { if (FIJO) x.drawImage(FIJO, 0, cuero ? 0 : 585, 1040, 585, 0, 0, 1280, 720); }
    function velo() { if (!FIJO) return; x.globalCompositeOperation = 'multiply'; x.fillStyle = 'rgb(219,212,199)'; x.fillRect(0, 0, 1280, 720); x.globalCompositeOperation = 'source-over'; }

    /* dibujo (la misma lógica del prototipo aprobado) */
    function tab(i, ang) {
      var co = Math.cos(ang), anc = TW * Math.abs(co); if (anc < 1.2) return;
      var e = 1 + 0.13 * Math.sin(ang), cy = 292 + (TY(i) + TH / 2 - 292) * e, al = TH * e, q = AB.width / 1040;
      var dentro = co > 0 ? (TX - EJE) * co : (EJE - LX - TW) * co, X = co > 0 ? EJE + dentro : EJE + dentro - anc;
      x.save(); x.translate((X + anc / 2) * K, cy * K); x.scale(anc / TW * K, e * K); if (co < 0) x.rotate(Math.PI);
      x.beginPath(); x.moveTo(-TW / 2, -TH / 2); x.lineTo(TW / 2 - 6, -TH / 2); x.quadraticCurveTo(TW / 2, -TH / 2, TW / 2, -TH / 2 + 6); x.lineTo(TW / 2, TH / 2 - 6); x.quadraticCurveTo(TW / 2, TH / 2, TW / 2 - 6, TH / 2); x.lineTo(-TW / 2, TH / 2); x.closePath();
      x.shadowColor = 'rgba(50,25,5,.45)'; x.shadowBlur = 6; x.shadowOffsetY = 3; x.fillStyle = '#c9a050'; x.fill(); x.shadowColor = 'transparent'; x.clip();
      x.drawImage(AB, TX * q, TY(i) * q, TW * q, TH * q, -TW / 2, -TH / 2, TW, TH); x.restore();
      void al;
    }
    function tapa(n) { if (n > 0) { var h = Math.min(486, n * 79.6 + 4); x.drawImage(TIRA, 0, 0, 95, h, 841 * K, 48 * K, 95 * K, h * K); } }
    // los cuadros traen las etiquetas viejas (Prot, Check, Carp, Road); las fotos ya dicen Protocolo, Checklist, Carpetas para Set-Up, Road map y Notas de validación
    // (Miguel, dic 2026): se copian de la foto encima, desde la pestaña «desde». No se mueven en todo el video; en el primer instante
    // (t < 0.2) la tapa les cubre el borde izquierdo
    function etiquetas(t, desde, F) {
      var q = F.width / 1040, x0 = t < 0.2 ? 853 : 848;
      [0, 1, 2, 4, 5].forEach(function (i) { if (i >= desde) { var y = TY(i) + 4; x.drawImage(F, x0 * q, y * q, (869 - x0) * q, 68 * q, x0 * K, y * K, (869 - x0) * K, 68 * K); } });
    }
    function quieto(k) { x.drawImage(k > 0 ? AB : ABC, 0, 0, 1280, 720); paredFija(k === 0); tapa(k); for (var i = 0; i < k; i++) tab(i, Math.PI); velo(); }
    function vuelo(C, t, de, hasta) {
      var idx = limita(Math.round((t - T0) * FPS), 0, C.length - 1), act = C[idx];
      x.drawImage(AB, 0, 0, 1280, 720);   // siempre se tapa el dibujo anterior: la pestaña nunca deja copias
      x.drawImage(act, 0, 0, 1280, 720);
      var qa = act.width / 1040, G = guia(t);
      if (t >= 4 && t <= 4.95) x.drawImage(act, (G[1] - 26) * qa, (G[2] + 54) * qa, 52 * qa, 92 * qa, (G[1] - 26) * K, (G[2] - 44) * K, 52 * K, 92 * K);
      if (de > 0) {
        var borde = 548 - (548 - 205) * suave(limita((t - 4.25) / 1, 0, 1));
        if (borde > 206) { var q = AB.width / 1040; x.drawImage(AB, 0, 0, borde * q, AB.height, 0, 0, borde * K, 720); }
      }
      var alto = Math.min(486, hasta * 79.6 + 4);
      x.drawImage(act, 880 * qa, 48 * qa, 3 * qa, alto * qa, 846 * K, 48 * K, 35 * K, alto * K);
      if (FIJO) { paredFija(false); x.fillStyle = 'rgb(39,38,42)'; x.fillRect(846 * K, 48 * K, 35 * K, alto * K); }
      etiquetas(t, hasta, AB);
      x.globalAlpha = limita((t - 5.9) / 0.6, 0, 1); tapa(hasta); x.globalAlpha = 1;
      for (var i = 0; i < de; i++) tab(i, Math.PI);
      var n = hasta - de;
      for (var j = hasta - 1; j >= de; j--) {
        var ini = 4 + (n > 1 ? (j - de) / (n - 1) * 0.55 : 0.25);
        tab(j, j === de ? Math.acos(limita((G[1] - EJE) / (G[1] > EJE ? 316 : 345.5), -1, 1)) : Math.PI * suave(limita((t - ini) / 1.6, 0, 1)));
      }
      velo();
    }
    function corre(ms, f) {
      return new Promise(function (ok) {
        var s = null;
        var paso = function (h) {
          if (cerrado) { ok(); return; }
          if (s === null) s = h;
          var u = saltar ? 1 : Math.min(1, (h - s) / ms);
          f(u);
          if (u < 1) global.requestAnimationFrame(paso); else ok();
        };
        global.requestAnimationFrame(paso);
      });
    }
    // alReves: la tapa se cierra
    function apertura(A, mi, sola, alReves) {
      var dur = (A.length - 1) / FPS_AP;
      return corre(dur / 1.3 * 1000, function (u) {
        if (gen !== mi) return;
        if (alReves) u = 1 - u;
        var t = u * dur;
        var n = Math.round(u * (A.length - 1));
        x.drawImage(A[n], 0, 0, 1280, 720);
        if (ABRE) x.drawImage(ABRE, (n % 6) * 400, Math.floor(n / 6) * 225, 400, 225, 0, 0, 1280, 720);   // 32 máscaras de 400 x 225, 6 por fila
        etiquetas(t, 0, ABC); velo();
        if (sola && t >= 1) verHoja(true);
      });
    }

    /* hoja con la información */
    var textoEstado = function (e, ej) { return e === 'terminado' ? '✔ Terminada' : (e === 'progreso' ? '● En progreso' : (e === 'vacio' ? (ej ? '○ Ejemplo · aún vacía' : '○ Aún vacía') : '')); };
    function nodo(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function soltarDoc() { if (docRo) { try { docRo.disconnect(); } catch (e) { /* nada */ } docRo = null; } docNodo = null; docV = null; }
    function documento(v, nombre) {
      if (docNodo && docV === v) return docNodo;
      soltarDoc();
      var d = nodo('div', 'lan-doc' + (v && v.ejemplo ? ' ej' : ''));
      if (v && v.img) {
        var im = doc.createElement('img'); im.alt = 'Vista previa: ' + nombre; im.src = v.img; im.draggable = false; d.appendChild(im);
      } else if (v && v.html) {
        var fr = doc.createElement('iframe'); fr.setAttribute('sandbox', ''); fr.setAttribute('scrolling', 'no'); fr.setAttribute('tabindex', '-1'); fr.setAttribute('aria-hidden', 'true'); fr.srcdoc = v.html; d.appendChild(fr);
        var ajusta = function () {
          var w = d.clientWidth, h = d.clientHeight; if (!w || !h) return;
          var s = Math.min(w / 900, h / 1238);
          fr.style.transform = 'translate(' + ((w - 900 * s) / 2) + 'px,0) scale(' + s + ')';
        };
        if (global.ResizeObserver) { docRo = new global.ResizeObserver(ajusta); docRo.observe(d); }
        setTimeout(ajusta, 0);
      }
      docNodo = d; docV = v;
      return d;
    }
    function llenar(k, v) {
      var t = T[k]; if (!t || cerrado) return;
      var est = (v && v.estado) || estadoDe(t.id), ed = modoDe() === 'editar';
      while (hoja.firstChild) hoja.removeChild(hoja.firstChild);
      hoja.appendChild(nodo('b', '', t.nombre));
      var et = textoEstado(est, v && v.ejemplo);
      if (et) hoja.appendChild(nodo('em', est, et));
      if (v && v.dato) hoja.appendChild(nodo('strong', '', v.dato));
      if (v && v.detalle) hoja.appendChild(nodo('i', '', v.detalle));
      if (v && v.ejemplo && est !== 'vacio') hoja.appendChild(nodo('i', 'lan-ej', 'Ejemplo de cómo quedará'));
      var ent = (v && v.entrega) || t.entrega;
      if (ent) hoja.appendChild(nodo('u', '', 'Entrega: ' + ent));
      if (v && (v.img || v.html)) hoja.appendChild(documento(v, t.nombre)); else { soltarDoc(); hoja.appendChild(nodo('div', 'lan-doc')); }
      hoja.appendChild(nodo('span', '', ed ? '✏️ Toca la imagen para editar' : 'Toca la imagen para ver'));
      hoja.classList.toggle('ed', ed);
      hoja.setAttribute('aria-label', t.nombre + (et ? ', ' + et.replace(/^[^\wÁ-ú]+/, '') : '') + '. ' + (ed ? 'Tocar para editar' : 'Tocar para ver'));
    }
    function pintarHoja(k) {
      var mi = ++vseq; ultV = null; soltarDoc();
      llenar(k, null);
      if (typeof o.vista !== 'function') return;
      // el segundo argumento recibe los textos apenas se saben, antes de que esté listo el documento
      var antes = function (v) { if (cerrado || mi !== vseq || ultV || !v) return; llenar(k, v); };
      var p; try { p = Promise.resolve(o.vista(T[k].id, antes)); } catch (e) { return; }
      p.then(function (v) { if (cerrado || mi !== vseq || !v) return; ultV = v; llenar(k, v); }, function () { /* se queda lo que ya se ve */ });
    }
    // la información aparece junto con el final de la animación: empieza en el último tramo, con la hoja ya quieta, y queda lista
    // justo al terminar (Miguel, dic 2026: ni antes ni después); un toque salta el movimiento
    function verHoja(si) { hoja.classList.toggle('v', !!si); }

    /* zonas tocables */
    function zonas() {
      while (zonasEl.firstChild) zonasEl.removeChild(zonasEl.firstChild);
      T.forEach(function (t, i) {
        var izq = actual >= 0 && ladoDe(i, actual) === 'izq';
        var x1 = izq ? VX : 838, w = izq ? 49 : 52, y = TY(i) - 1, h = 79;
        var b = encuadre(x1, y, w, h);
        var e = estadoDe(t.id);
        var bt = nodo('button', 'lan-z'); bt.type = 'button';
        bt.setAttribute('aria-label', t.nombre + (e ? ', ' + (e === 'terminado' ? 'terminado' : (e === 'progreso' ? 'en progreso' : 'sin empezar')) : ''));
        bt.style.cssText = 'left:' + b.l + '%;top:' + b.t + '%;width:' + b.w + '%;height:' + b.h + '%';
        bt.addEventListener('click', function (ev) { ev.stopPropagation(); irA(t.id); });   // sin esto, el mismo toque saltaría la animación que acaba de pedir
        zonasEl.appendChild(bt);
      });
      // en la primera pestaña se ve la tapa de cuero a la izquierda: tocarla cierra el libro (Miguel, dic 2026)
      if (actual === 0 && typeof o.alCerrar === 'function') {
        var c = encuadre(214, 24, 328, 540), bc = nodo('button', 'lan-z'); bc.type = 'button';
        bc.setAttribute('aria-label', 'Cerrar la bitácora');
        bc.style.cssText = 'left:' + c.l + '%;top:' + c.t + '%;width:' + c.w + '%;height:' + c.h + '%';
        bc.addEventListener('click', function (ev) { ev.stopPropagation(); cerrarTapa(); });
        zonasEl.appendChild(bc);
      }
    }
    async function cerrarTapa() {
      if (cerrado) return;
      if (ocupado) { saltar = true; return; }
      if (actual !== 0) return;
      ocupado = true; saltar = false; verHoja(false);
      try { if (listo && abrirC.length > 0 && !reducido()) await apertura(abrirC, gen, false, true); } catch (e) { /* se cierra sin animación */ }
      ocupado = false; saltar = false; quiere = null;
      if (!cerrado) o.alCerrar();
    }

    /* movimiento entre pestañas */
    async function ir(k) {
      var C = cuadros, A = abrirC, mi = gen;
      var puede = listo && C.length > 0 && A.length > 0 && !reducido();
      pintarHoja(k);
      if (actual < 0) {
        if (primera && puede) {
          primera = false; verHoja(false);
          try { await apertura(A, mi, k === 0); } catch (e) { /* sigue sin la apertura */ }
          if (cerrado) return;
          actual = 0; quieto(0);
        } else { primera = false; actual = k; quieto(k); verHoja(true); zonas(); return; }
      }
      if (k !== actual) {
        if (puede && listo && cuadros === C) {
          verHoja(false);
          var de = Math.min(actual, k), h = Math.max(actual, k), ida = k > actual;
          await corre(1100, function (u) { if (gen !== mi) return; vuelo(C, ida ? T0 + u * (6.6 - T0) : 6.6 - u * (6.6 - T0), de, h); if (u >= (ida ? 0.8 : 0.9)) verHoja(true);   // momentos medidos en el video: la hoja derecha ya está quieta
          });
          if (cerrado) return;
        }
        actual = k; quieto(k);
      }
      verHoja(true); zonas();
    }
    async function pedir(k) {
      if (cerrado) return;
      if (!imgsListas) { quiere = k; return; }
      if (ocupado) { quiere = k; saltar = true; return; }
      ocupado = true; saltar = false;
      try { await ir(k); } catch (e) { /* se queda donde estaba */ } finally { ocupado = false; saltar = false; }
      if (!cerrado && quiere !== null) { var q = quiere; quiere = null; pedir(q); }
    }
    function irA(id) {
      var k = -1; T.forEach(function (t, i) { if (t.id === id) k = i; });
      if (k < 0) return;
      if (k === actual && !ocupado && quiere === null) { verHoja(true); return; }
      pedir(k);
    }

    esc.addEventListener('click', function () { if (ocupado) saltar = true; });
    hoja.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (ocupado) { saltar = true; return; }   // un toque durante el movimiento lo salta
      if (actual < 0 || cerrado) return;
      if (!hoja.classList.contains('v')) return;
      if (typeof o.alTocar === 'function') o.alTocar(T[actual].id);
    });

    var ini = 0; T.forEach(function (t, i) { if (t.id === o.inicial) ini = i; });
    zonas();
    try { preparar(); } catch (e) { /* nada */ }
    Promise.all([cargarImg(RUTA + 'abierto.jpg'), cargarImg(RUTA + 'abierto-cuero.jpg'), cargarImg(RUTA + 'fondo-derecha.png'),
      o.oscuro ? Promise.all([cargarImg(RUTA + 'noche-fijo.png'), cargarImg(RUTA + 'noche-abre.png')]).catch(function () { return null; }) : null]).then(function (r) {
      if (cerrado) return;
      AB = r[0]; ABC = r[1]; TIRA = r[2]; imgsListas = true;
      if (r[3]) { FIJO = r[3][0]; ABRE = r[3][1]; TIRA = tiraOscura(r[2]); } else esc.classList.remove('osc');
      var q = quiere !== null ? quiere : ini; quiere = null; pedir(q);
    }, function () {
      if (cerrado) return;
      if (typeof o.alFallar === 'function') { try { o.alFallar(); } catch (e) { /* nada */ } }
    });

    return {
      el: esc,
      irA: irA,
      refrescar: function () { if (cerrado) return; if (actual >= 0) llenar(actual, ultV); zonas(); },
      cerrar: function () {
        if (cerrado) return; cerrado = true; vseq++; soltarDoc();
        if (esc.parentNode) esc.parentNode.removeChild(esc);
      },
      actual: function () { return actual >= 0 && T[actual] ? T[actual].id : null; }
    };
  }

  var LibroAnimado = { abrir: abrir, preparar: preparar, liberar: liberar, logica: logica };
  global.LibroAnimado = LibroAnimado;
  if (typeof module !== 'undefined' && module.exports) module.exports = { logica: logica };
})(typeof window !== 'undefined' ? window : null);
