/* flujo.js - texto que fluye alrededor de fotos y notas, y reglas para agrupar lo escrito a mano.
   Funciones puras (sin DOM): se prueban en Node con flujo.test.js. Expone window.Flujo. */
(function (global) {
  'use strict';

  var LINEA = 1.25;          // alto de línea = LINEA × tamaño
  var TRAMO_MIN = 120;       // un tramo libre menor que esto se salta

  function limpiaRects(obst, y0, y1) {
    // obstáculos que cruzan la franja [y0, y1], ya con su margen
    var r = [];
    for (var i = 0; i < obst.length; i++) {
      var o = obst[i], m = (o.m != null) ? o.m : 14;
      if (o.y - m < y1 && o.y + o.h + m > y0) r.push({ x0: o.x - m, x1: o.x + o.w + m });
    }
    return r;
  }
  function tramosLibres(ini, fin, bloq) {
    // resta los obstáculos de [ini, fin] y devuelve los tramos libres, de izquierda a derecha
    bloq.sort(function (a, b) { return a.x0 - b.x0; });
    var out = [], x = ini;
    for (var i = 0; i < bloq.length; i++) {
      var b = bloq[i];
      if (b.x1 <= x) continue;
      if (b.x0 > fin) break;
      if (b.x0 > x) out.push({ x0: x, x1: Math.min(b.x0, fin) });
      x = Math.max(x, b.x1);
      if (x >= fin) break;
    }
    if (x < fin) out.push({ x0: x, x1: fin });
    return out;
  }
  function palabrasDe(texto) {
    // párrafos separados por \n; cada palabra con su posición en el texto
    var pars = [], base = 0, partes = String(texto || '').split('\n');
    for (var p = 0; p < partes.length; p++) {
      var ws = [], re = /\S+/g, m;
      while ((m = re.exec(partes[p]))) ws.push({ t: m[0], ini: base + m.index, fin: base + m.index + m[0].length });
      pars.push(ws);
      base += partes[p].length + 1;
    }
    return pars;
  }

  /* fluirBloque(bloque, obstaculos, W, margenes, medir)
     bloque: {texto, x, y, w, tam}; obstaculos: [{x,y,w,h,m?}]; margenes: {der, pie, alto}; medir(texto, tam) -> ancho
     Devuelve {lineas:[{x,y,w,texto,fuera}], palabras:[{x,y,w,h,ini,fin}], alto, alto1, rects, ultima, desborde} */
  function fluirBloque(b, obst, W, mg, medir) {
    mg = mg || {};
    var der = mg.der != null ? mg.der : 48, pie = mg.pie != null ? mg.pie : 48, H = mg.alto || 1754;
    var tam = b.tam || 26, alto1 = Math.round(tam * LINEA);
    var xmax = Math.min(W - der, b.x + (b.w || (W - der - b.x)));
    var pars = palabrasDe(b.texto), lineas = [], palabras = [], y = b.y, desborde = false;
    var tope = H + alto1;                                  // no se calcula más abajo de la hoja

    function franja() {
      return tramosLibres(b.x, xmax, limpiaRects(obst, y, y + alto1)).filter(function (t) { return t.x1 - t.x0 >= TRAMO_MIN; });
    }
    for (var p = 0; p < pars.length; p++) {
      var ws = pars[p].slice();
      if (!ws.length) { y += alto1; continue; }            // renglón vacío
      var wi = 0;
      while (wi < ws.length && y < tope) {
        var tr = franja();
        if (!tr.length) { y += alto1; continue; }
        for (var ti = 0; ti < tr.length && wi < ws.length; ti++) {
          var Wt = tr[ti].x1 - tr[ti].x0, cur = [], texto = '';
          while (wi < ws.length) {
            var w = ws[wi], cand = texto ? texto + ' ' + w.t : w.t;
            if (medir(cand, tam) <= Wt) { cur.push(w); texto = cand; wi++; continue; }
            if (cur.length) break;                         // no cabe: sigue en el próximo tramo o renglón
            // una sola palabra más larga que el tramo: se parte
            var n = w.t.length;
            while (n > 1 && medir(w.t.slice(0, n), tam) > Wt) n--;
            cur.push({ t: w.t.slice(0, n), ini: w.ini, fin: w.ini + n });
            texto = w.t.slice(0, n);
            ws[wi] = { t: w.t.slice(n), ini: w.ini + n, fin: w.fin };
            if (!ws[wi].t) wi++;
            break;
          }
          if (!cur.length) continue;
          var x = tr[ti].x0, acum = '';
          for (var k = 0; k < cur.length; k++) {
            var px = x + (acum ? medir(acum + ' ', tam) : 0);
            palabras.push({ x: px, y: y, w: medir(cur[k].t, tam), h: alto1, ini: cur[k].ini, fin: cur[k].fin });
            acum = acum ? acum + ' ' + cur[k].t : cur[k].t;
          }
          var fuera = y + alto1 > H - pie;
          if (fuera) desborde = true;
          lineas.push({ x: x, y: y, w: medir(texto, tam), texto: texto, fuera: fuera });
        }
        y += alto1;
      }
    }
    var rects = lineas.map(function (l) { return { x: l.x, y: l.y, w: l.w, h: alto1 }; });
    var u = lineas.length ? lineas[lineas.length - 1] : null;
    var fin = u ? u.y + alto1 : b.y + alto1;
    return {
      lineas: lineas, palabras: palabras, rects: rects, alto1: alto1, desborde: desborde,
      alto: Math.round(fin - b.y) + 8,
      ultima: u ? { x: u.x, y: u.y, w: u.w, alto: alto1 } : null
    };
  }

  /* ---------- Agrupar lo escrito a mano ---------- */
  function bboxTrazos(trazos) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    trazos.forEach(function (t) { t.puntos.forEach(function (p) {
      if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
    }); });
    return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0 };
  }
  function altoProm(trazos) {
    // alto promedio de un trazo (sirve de medida del tamaño de la letra)
    var s = 0, n = 0;
    trazos.forEach(function (t) { var b = bboxTrazos([t]); s += b.h; n++; });
    return Math.max(24, n ? s / n : 24);
  }
  // ¿el punto p empieza lejos del grupo? (más de 3 altos de línea en Y, o más de 400 en X)
  function lejos(bb, alto, p) {
    var dy = Math.max(0, bb.y0 - p[1], p[1] - bb.y1), dx = Math.max(0, bb.x0 - p[0], p[0] - bb.x1);
    return dy > 3 * alto || dx > 400;
  }
  /* bloques: [{id, x, w, refs:[{x,y,w,alto}]}]; (gx0, gy0) = esquina superior izquierda del grupo; altoRef = alto de línea de la escritura.
     Devuelve {id, modo:'espacio'|'linea'|'parrafo'} o null */
  function decidirAnexo(bloques, gx0, gy0, altoRef) {
    var mejor = null;
    bloques.forEach(function (b) {
      if (gx0 < b.x - 60 || gx0 > b.x + b.w) return;
      (b.refs || []).forEach(function (u) {
        var ref = Math.max(altoRef, u.alto), dy = gy0 - u.y, modo = null;
        if (Math.abs(dy) <= 0.75 * ref) { if (gx0 >= u.x + u.w - 40) modo = 'espacio'; }
        else if (dy > 0 && dy <= 1.5 * ref) modo = Math.abs(gx0 - b.x) <= 30 ? 'parrafo' : 'linea';
        if (modo && (!mejor || Math.abs(dy) < mejor.d)) mejor = { id: b.id, modo: modo, d: Math.abs(dy) };
      });
    });
    return mejor ? { id: mejor.id, modo: mejor.modo } : null;
  }
  function unirTexto(texto, nuevo, modo) {
    texto = String(texto || '');
    if (!texto) return nuevo;
    return modo === 'espacio' ? texto.replace(/[ \t]+$/, '') + ' ' + nuevo : texto.replace(/\n+$/, '') + '\n' + nuevo;
  }
  function tamDeEscritura(alto) {
    if (!(alto >= 10)) return 26;
    return Math.max(22, Math.min(34, Math.round(alto * 0.45)));
  }
  // quita rangos [ini,fin) del texto y limpia espacios sobrantes
  function quitarRangos(texto, rangos) {
    var r = rangos.slice().sort(function (a, b) { return b.ini - a.ini; });
    r.forEach(function (g) { texto = texto.slice(0, g.ini) + texto.slice(g.fin); });
    return texto.replace(/[ \t]{2,}/g, ' ').replace(/ *\n */g, '\n').replace(/^[ \t]+|[ \t]+$/g, '');
  }
  // el texto devuelto por el lector, ¿vale como texto?
  function textoValido(t) {
    t = String(t || '').trim();
    var alnum = t.match(/[A-Za-z0-9À-ɏ]/g);
    if (!alnum || alnum.length < 1) return false;
    return !/^(no hay texto|sin texto)/i.test(t);
  }

  /* Lazo cerrado hecho con la pluma: inicio y fin a menos del 8% del perímetro, y de buen tamaño. */
  function lazoCerrado(pts) {
    if (!pts || pts.length < 8) return false;
    var per = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, i;
    for (i = 0; i < pts.length; i++) {
      if (i) per += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      x0 = Math.min(x0, pts[i][0]); x1 = Math.max(x1, pts[i][0]); y0 = Math.min(y0, pts[i][1]); y1 = Math.max(y1, pts[i][1]);
    }
    if (x1 - x0 < 50 || y1 - y0 < 30 || per < 160) return false;
    // Cerrado si el final vuelve cerca del inicio, aunque se pase de largo (el final toca el primer cuarto del trazo o al revés).
    var lim = Math.max(per * 0.1, 40), n = pts.length, q = Math.max(1, Math.floor(n / 4)), a = pts[0], b = pts[n - 1];
    for (i = 0; i < q; i++) if (Math.hypot(pts[i][0] - b[0], pts[i][1] - b[1]) <= lim) return true;
    for (i = n - q; i < n; i++) if (Math.hypot(pts[i][0] - a[0], pts[i][1] - a[1]) <= lim) return true;
    return false;
  }
  function enPoligono(p, poly) {
    var x = p[0], y = p[1], d = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) d = !d;
    }
    return d;
  }
  /* trazos con al menos el 90% de sus puntos dentro del lazo */
  function encerrados(poly, trazos) {
    return (trazos || []).filter(function (t) {
      var P = t && t.puntos; if (!P || !P.length) return false;
      var n = 0; for (var k = 0; k < P.length; k++) if (enPoligono(P[k], poly)) n++;
      return n / P.length >= 0.9;
    });
  }
  /* Raya casi horizontal de DERECHA a IZQUIERDA sobre palabras {x,y,w,h,ini,fin}: devuelve las que cruza
     (cubre >=50% del ancho y pasa por la franja media de la palabra). */
  function palabrasRayadas(pts, palabras) {
    if (!pts || pts.length < 2 || !palabras || !palabras.length) return [];
    var a = pts[0], b = pts[pts.length - 1], y0 = Infinity, y1 = -Infinity, i;
    for (i = 0; i < pts.length; i++) { if (pts[i][1] < y0) y0 = pts[i][1]; if (pts[i][1] > y1) y1 = pts[i][1]; }
    var ancho = a[0] - b[0];
    if (ancho < 30) return [];
    var hl = palabras.reduce(function (m, w) { return Math.max(m, w.h); }, 0);
    if (y1 - y0 > 0.6 * hl) return [];
    return palabras.filter(function (w) {
      var cub = Math.min(a[0], w.x + w.w) - Math.max(b[0], w.x);
      if (cub < 0.5 * w.w) return false;
      var xm = Math.max(b[0], Math.min(a[0], w.x + w.w / 2));
      var yr = a[1] + (b[1] - a[1]) * ((a[0] - xm) / ancho);
      return yr >= w.y + 0.25 * w.h && yr <= w.y + 0.75 * w.h;
    });
  }
  var api = {
    palabrasRayadas: palabrasRayadas,
    lazoCerrado: lazoCerrado, encerrados: encerrados,
    fluirBloque: fluirBloque, bboxTrazos: bboxTrazos, altoProm: altoProm, lejos: lejos, decidirAnexo: decidirAnexo,
    unirTexto: unirTexto, tamDeEscritura: tamDeEscritura, quitarRangos: quitarRangos, textoValido: textoValido, LINEA: LINEA
  };
  global.Flujo = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
