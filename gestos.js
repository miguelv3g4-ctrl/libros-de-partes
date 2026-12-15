/* gestos.js - reconocimiento de gestos del lapiz (JS puro, sin dependencias).
   Puntos: [[x,y,presion,t],...] en coordenadas logicas (la hoja mide 1240x1754).
   Trazo: {puntos, ancho}.
   Expone window.Gestos (y module.exports en Node, para probar). */
(function (global) {
  'use strict';

  // ---------- Utilidades ----------
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  function bbox(pts) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      if (p[0] < x0) x0 = p[0];
      if (p[0] > x1) x1 = p[0];
      if (p[1] < y0) y0 = p[1];
      if (p[1] > y1) y1 = p[1];
    }
    return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0 };
  }

  function diagonal(b) { return Math.hypot(b.w, b.h); }

  function largo(pts) {
    var s = 0;
    for (var i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
    return s;
  }

  // Distancia perpendicular del punto p a la recta (a,b)
  function distRecta(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var l = Math.hypot(dx, dy);
    if (l === 0) return dist(p, a);
    return Math.abs(dx * (a[1] - p[1]) - (a[0] - p[0]) * dy) / l;
  }

  // Distancia perpendicular maxima de todos los puntos a la cuerda primero-ultimo
  function desviacionMax(pts) {
    var m = 0, a = pts[0], b = pts[pts.length - 1];
    for (var i = 1; i < pts.length - 1; i++) {
      var d = distRecta(pts[i], a, b);
      if (d > m) m = d;
    }
    return m;
  }

  // Descarta puntos a menos de 'minD' del ultimo aceptado (siempre conserva el ultimo)
  function simplificarMin(pts, minD) {
    if (!pts.length) return [];
    var out = [pts[0]];
    for (var i = 1; i < pts.length; i++) {
      if (dist(pts[i], out[out.length - 1]) >= minD) out.push(pts[i]);
    }
    return out;
  }

  // ---------- Ramer-Douglas-Peucker ----------
  function rdp(pts, eps) {
    var n = pts.length;
    if (n < 3) return pts.slice();
    var marca = new Array(n);
    for (var i = 0; i < n; i++) marca[i] = false;
    marca[0] = marca[n - 1] = true;
    var pila = [[0, n - 1]];
    while (pila.length) {
      var seg = pila.pop(), a = seg[0], b = seg[1];
      var maxD = -1, idx = -1;
      for (var k = a + 1; k < b; k++) {
        var d = distRecta(pts[k], pts[a], pts[b]);
        if (d > maxD) { maxD = d; idx = k; }
      }
      if (idx >= 0 && maxD > eps) {
        marca[idx] = true;
        pila.push([a, idx]);
        pila.push([idx, b]);
      }
    }
    var res = [];
    for (var j = 0; j < n; j++) if (marca[j]) res.push(pts[j]);
    return res;
  }

  // ---------- Punto en poligono (ray casting) ----------
  function puntoEnPoligono(p, poly) {
    var x = p[0], y = p[1], dentro = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) dentro = !dentro;
    }
    return dentro;
  }

  // ---------- Garabato ----------
  var GARABATO_MIN_PUNTOS = 8;
  var GARABATO_MIN_MOV = 6;        // movimiento minimo entre puntos aceptados
  var GARABATO_INVERSIONES = 4;
  var GARABATO_RATIO = 2.5;        // recorrido / diagonal
  var GARABATO_AMPLITUD = 0.35;    // cada vaiven debe cubrir >= 35% del eje principal

  function esGarabato(pts) {
    if (!pts || pts.length < GARABATO_MIN_PUNTOS) return false;
    var b = bbox(pts), diag = diagonal(b);
    if (diag < 1) return false;
    if (largo(pts) < GARABATO_RATIO * diag) return false;
    var s = simplificarMin(pts, GARABATO_MIN_MOV);
    if (s.length < 3) return false;
    var eje = b.w >= b.h ? 0 : 1;
    var ext = eje === 0 ? b.w : b.h;
    // Inversiones con histeresis: un cambio de sentido solo cuenta si el vaiven
    // contrario recorre una buena parte del eje (asi el temblor y los bucles
    // pequenos de la escritura cursiva no cuentan).
    var T = Math.max(3, GARABATO_AMPLITUD * ext);
    var dir = 0, v0 = s[0][eje], hi = v0, lo = v0, inv = 0;
    for (var i = 1; i < s.length; i++) {
      var v = s[i][eje];
      if (v > hi) hi = v;
      if (v < lo) lo = v;
      if (dir <= 0 && v - lo >= T) { if (dir === -1) inv++; dir = 1; hi = v; }
      else if (dir >= 0 && hi - v >= T) { if (dir === 1) inv++; dir = -1; lo = v; }
    }
    return inv >= GARABATO_INVERSIONES;
  }

  function tapadosPorGarabato(pts, trazos) {
    var res = [];
    if (!pts || !pts.length || !trazos) return res;
    var g = bbox(pts), M = 6;
    var gx0 = g.x0 - M, gy0 = g.y0 - M, gx1 = g.x1 + M, gy1 = g.y1 + M;
    for (var i = 0; i < trazos.length; i++) {
      var tp = trazos[i] && trazos[i].puntos;
      if (!tp || !tp.length) continue;
      var dentro = 0;
      for (var k = 0; k < tp.length; k++) {
        var p = tp[k];
        if (p[0] >= gx0 && p[0] <= gx1 && p[1] >= gy0 && p[1] <= gy1) dentro++;
      }
      var ok = dentro / tp.length >= 0.4;
      if (!ok) {
        var t = bbox(tp);
        var ix = Math.min(t.x1, gx1) - Math.max(t.x0, gx0);
        var iy = Math.min(t.y1, gy1) - Math.max(t.y0, gy0);
        if (ix > 0 && iy > 0) {
          var area = Math.max(1, t.w * t.h);
          ok = (ix * iy) / area >= 0.5;
        } else if (t.w * t.h < 1 && ix >= 0 && iy >= 0) {
          ok = true; // trazo plano (un punto o una linea) dentro del bbox
        }
      }
      if (ok) res.push(i);
    }
    return res;
  }

  // ---------- Raya (tachado) ----------
  function esRaya(pts) {
    if (!pts || pts.length < 2) return false;
    var a = pts[0], b = pts[pts.length - 1];
    var cuerda = dist(a, b);
    if (cuerda < 40) return false;
    if (desviacionMax(pts) > 0.07 * cuerda) return false;
    var ang = Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI);
    if (ang > 90) ang = 180 - ang;
    if (ang > 20) return false;
    if (largo(pts) > 1.25 * cuerda) return false;
    return true;
  }

  function tachadosPorRaya(pts, trazos) {
    var res = [];
    if (!pts || pts.length < 2 || !trazos) return res;
    var a = pts[0], b = pts[pts.length - 1];
    var rx0 = Math.min(a[0], b[0]), rx1 = Math.max(a[0], b[0]);
    var dx = b[0] - a[0];
    function yRaya(x) {
      if (Math.abs(dx) < 1e-9) return (a[1] + b[1]) / 2;
      return a[1] + (b[1] - a[1]) * (x - a[0]) / dx;
    }
    // Candidatos: trazos cuya altura queda cruzada por la raya (la raya se
    // extiende para poder juzgar la palabra completa, no solo lo cubierto).
    var cand = [];
    for (var i = 0; i < trazos.length; i++) {
      var tp = trazos[i] && trazos[i].puntos;
      if (!tp || !tp.length) continue;
      var t = bbox(tp), cx = (t.x0 + t.x1) / 2, cy = (t.y0 + t.y1) / 2;
      var lo, hi;
      if (t.h < 8) { lo = cy - (4 + t.h); hi = cy + (4 + t.h); }
      else { lo = t.y0 + 0.2 * t.h; hi = t.y0 + 0.8 * t.h; }
      var yr = yRaya(cx);
      if (yr < lo || yr > hi) continue;
      cand.push({ i: i, x0: t.x0, x1: t.x1, h: t.h });
    }
    if (!cand.length) return res;
    var hProm = 0;
    for (var c = 0; c < cand.length; c++) hProm += cand[c].h;
    hProm /= cand.length;
    var sep = Math.max(12, 1.2 * hProm);
    cand.sort(function (p, q) { return p.x0 - q.x0; });
    // Agrupar en palabras
    var grupos = [], g = null;
    for (var k = 0; k < cand.length; k++) {
      var cd = cand[k];
      if (g && cd.x0 - g.x1 < sep) {
        g.items.push(cd.i);
        if (cd.x1 > g.x1) g.x1 = cd.x1;
      } else {
        g = { x0: cd.x0, x1: cd.x1, items: [cd.i] };
        grupos.push(g);
      }
    }
    for (var m = 0; m < grupos.length; m++) {
      var gr = grupos[m];
      var ancho = gr.x1 - gr.x0;
      var inter = Math.min(gr.x1, rx1) - Math.max(gr.x0, rx0);
      var cubre = ancho < 4 ? (((gr.x0 + gr.x1) / 2 >= rx0) && ((gr.x0 + gr.x1) / 2 <= rx1))
                            : (inter / ancho >= 0.7);
      if (cubre) for (var q = 0; q < gr.items.length; q++) res.push(gr.items[q]);
    }
    res.sort(function (p, q) { return p - q; });
    return res;
  }

  // ---------- Reconocer formas ----------
  function presionProm(pts) {
    var s = 0, n = 0;
    for (var i = 0; i < pts.length; i++) {
      if (typeof pts[i][2] === 'number') { s += pts[i][2]; n++; }
    }
    return n ? s / n : 0.5;
  }

  // Convierte vertices [x,y] en puntos [x,y,presion,t] consecutivos
  function armar(verts, pres, t0) {
    var out = [];
    for (var i = 0; i < verts.length; i++) out.push([verts[i][0], verts[i][1], pres, t0 + i]);
    return out;
  }

  // Densifica una polilinea a ~n puntos por segmento
  function densificar(verts, n) {
    var out = [];
    for (var i = 0; i < verts.length - 1; i++) {
      var a = verts[i], b = verts[i + 1];
      for (var k = 0; k < n; k++) {
        var f = k / n;
        out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      }
    }
    out.push(verts[verts.length - 1].slice(0, 2));
    return out;
  }

  // Angulo interno (grados) en el vertice v entre prev y sig
  function anguloInterno(prev, v, sig) {
    var ax = prev[0] - v[0], ay = prev[1] - v[1], bx = sig[0] - v[0], by = sig[1] - v[1];
    var la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (!la || !lb) return 180;
    var c = (ax * bx + ay * by) / (la * lb);
    return Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI;
  }

  // Quita vertices casi colineales (angulo > 160) de un poligono cerrado (sin repetir el primero)
  function limpiarColineales(v) {
    var cambio = true;
    while (cambio && v.length > 3) {
      cambio = false;
      var peor = -1, mayor = 160;
      for (var i = 0; i < v.length; i++) {
        var ang = anguloInterno(v[(i + v.length - 1) % v.length], v[i], v[(i + 1) % v.length]);
        if (ang > mayor) { mayor = ang; peor = i; }
      }
      if (peor >= 0) { v.splice(peor, 1); cambio = true; }
    }
    return v;
  }

  var FORMA_ELIPSE_CV = 0.09; // desv.est/media del radio normalizado al bbox

  function formaLinea(pts, cuerda, pres, t0) {
    var a = pts[0], b = pts[pts.length - 1];
    var A = [a[0], a[1]], B = [b[0], b[1]];
    var ang = Math.abs(Math.atan2(B[1] - A[1], B[0] - A[0]) * 180 / Math.PI);
    var h = Math.min(ang, 180 - ang);          // desvio respecto a la horizontal
    if (h <= 5) { var ym = (A[1] + B[1]) / 2; A[1] = B[1] = ym; }
    else if (Math.abs(ang - 90) <= 5) { var xm = (A[0] + B[0]) / 2; A[0] = B[0] = xm; }
    return { forma: 'linea', puntos: armar(densificar([A, B], 10), pres, t0) };
  }

  function formaElipse(b, pres, t0) {
    var cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    var rx = b.w / 2, ry = b.h / 2, circulo = false;
    if (Math.abs(b.w - b.h) / Math.max(b.w, b.h) < 0.10) {
      circulo = true;
      rx = ry = (rx + ry) / 2;
    }
    var v = [];
    for (var i = 0; i <= 48; i++) {
      var ang = 2 * Math.PI * i / 48;
      v.push([cx + rx * Math.cos(ang), cy + ry * Math.sin(ang)]);
    }
    return { forma: circulo ? 'circulo' : 'elipse', puntos: armar(v, pres, t0) };
  }

  function formaPoligono(pts, diag, perim, pres, t0) {
    var s = rdp(pts, Math.max(2, 0.06 * diag));
    if (s.length > 1 && dist(s[0], s[s.length - 1]) < 0.10 * perim) s = s.slice(0, s.length - 1);
    var v = limpiarColineales(s.slice());
    if (v.length === 4) {
      var okAng = true, i;
      for (i = 0; i < 4; i++) {
        var an = anguloInterno(v[(i + 3) % 4], v[i], v[(i + 1) % 4]);
        if (an < 70 || an > 110) { okAng = false; break; }
      }
      if (!okAng) return null;
      var alineado = true;
      for (i = 0; i < 4; i++) {
        var p = v[i], q = v[(i + 1) % 4];
        var ang = Math.abs(Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI);
        var d = Math.min(ang % 90, 90 - (ang % 90));
        if (d > 8) { alineado = false; break; }
      }
      var cerrado;
      if (alineado) {
        var bb = bbox(v);
        cerrado = [[bb.x0, bb.y0], [bb.x1, bb.y0], [bb.x1, bb.y1], [bb.x0, bb.y1], [bb.x0, bb.y0]];
        return { forma: 'rectangulo', puntos: armar(densificar(cerrado, 10), pres, t0) };
      }
      cerrado = v.map(function (z) { return [z[0], z[1]]; });
      cerrado.push([v[0][0], v[0][1]]);
      return { forma: 'cuadrilatero', puntos: armar(densificar(cerrado, 10), pres, t0) };
    }
    if (v.length === 3) {
      var tri = v.map(function (z) { return [z[0], z[1]]; });
      tri.push([v[0][0], v[0][1]]);
      return { forma: 'triangulo', puntos: armar(densificar(tri, 10), pres, t0) };
    }
    return null;
  }

  function formaFlecha(pts, diag, pres, t0) {
    var s = rdp(pts, Math.max(2, 0.06 * diag));
    if (s.length < 4 || s.length > 5) return null;
    // segmento principal: el mas largo; debe ser el primero (A->B)
    var mejor = 0, lmax = -1;
    for (var i = 0; i < s.length - 1; i++) {
      var l = dist(s[i], s[i + 1]);
      if (l > lmax) { lmax = l; mejor = i; }
    }
    if (mejor !== 0 || lmax <= 0) return null;
    var A = s[0], B = s[1];
    var resto = s.slice(2); // 2 o 3 puntos: ala1, [vuelta a B], ala2
    for (var k = 0, prev = B; k < resto.length; k++) {
      if (dist(prev, resto[k]) >= 0.25 * lmax) return null;
      prev = resto[k];
    }
    var ux = (A[0] - B[0]) / lmax, uy = (A[1] - B[1]) / lmax; // direccion inversa del principal
    var w1 = resto[0], w2 = resto[resto.length - 1];
    if (resto.length === 3 && dist(resto[1], B) > 0.15 * lmax) return null;
    function angLado(w) {
      var vx = w[0] - B[0], vy = w[1] - B[1], lv = Math.hypot(vx, vy);
      if (!lv) return null;
      var c = (vx * ux + vy * uy) / lv;
      var ang = Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI;
      var cruz = ux * vy - uy * vx;
      return { ang: ang, lado: cruz >= 0 ? 1 : -1 };
    }
    var a1 = angLado(w1), a2 = angLado(w2);
    if (!a1 || !a2) return null;
    if (a1.ang < 15 || a1.ang > 60) return null;
    if (a1.lado === a2.lado) return null;
    if (a2.ang > 75) return null;
    // Generar flecha limpia: A->B->ala1->B->ala2
    var ala = 0.18 * lmax, rad = 30 * Math.PI / 180;
    function rotar(sg) {
      var c = Math.cos(sg * rad), sn = Math.sin(sg * rad);
      return [B[0] + ala * (ux * c - uy * sn), B[1] + ala * (ux * sn + uy * c)];
    }
    var P1 = rotar(a1.lado), P2 = rotar(a2.lado);
    var verts = densificar([[A[0], A[1]], [B[0], B[1]]], 10);
    verts.push(P1, [B[0], B[1]], P2);
    return { forma: 'flecha', puntos: armar(verts, pres, t0) };
  }

  function reconocerForma(pts) {
    if (!pts || pts.length < 5) return null;
    var b = bbox(pts), diag = diagonal(b);
    if (diag < 20) return null;
    var perim = largo(pts);
    var pres = presionProm(pts);
    var t0 = typeof pts[0][3] === 'number' ? pts[0][3] : 0;
    var cuerda = dist(pts[0], pts[pts.length - 1]);

    // Linea
    if (cuerda > 0 && desviacionMax(pts) <= 0.06 * cuerda && perim <= 1.3 * cuerda) {
      return formaLinea(pts, cuerda, pres, t0);
    }
    // Cerrada
    if (cuerda < 0.15 * perim) {
      // Elipse / circulo: el radio normalizado al bbox es casi constante
      if (b.w > 0 && b.h > 0) {
        var cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rs = [], m = 0, i;
        for (i = 0; i < pts.length; i++) {
          var nx = (pts[i][0] - cx) / (b.w / 2), ny = (pts[i][1] - cy) / (b.h / 2);
          var r = Math.hypot(nx, ny);
          rs.push(r); m += r;
        }
        m /= rs.length;
        var vr = 0;
        for (i = 0; i < rs.length; i++) vr += (rs[i] - m) * (rs[i] - m);
        var cv = Math.sqrt(vr / rs.length) / m;
        if (cv < FORMA_ELIPSE_CV) return formaElipse(b, pres, t0);
      }
      return formaPoligono(pts, diag, perim, pres, t0);
    }
    // Flecha (abierta)
    return formaFlecha(pts, diag, pres, t0);
  }

  // ---------- Lazo de seleccion ----------
  function dentroDeLazo(poly, trazos) {
    var res = [];
    if (!poly || poly.length < 3 || !trazos) return res;
    for (var i = 0; i < trazos.length; i++) {
      var tp = trazos[i] && trazos[i].puntos;
      if (!tp || !tp.length) continue;
      var dentro = 0;
      for (var k = 0; k < tp.length; k++) if (puntoEnPoligono(tp[k], poly)) dentro++;
      if (dentro / tp.length >= 0.6) res.push(i);
    }
    return res;
  }

  var Gestos = {
    rdp: rdp,
    puntoEnPoligono: puntoEnPoligono,
    esGarabato: esGarabato,
    tapadosPorGarabato: tapadosPorGarabato,
    esRaya: esRaya,
    tachadosPorRaya: tachadosPorRaya,
    reconocerForma: reconocerForma,
    dentroDeLazo: dentroDeLazo
  };

  if (global) global.Gestos = Gestos;
  if (typeof module !== 'undefined') module.exports = Gestos;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
