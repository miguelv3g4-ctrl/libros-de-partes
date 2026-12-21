// Road map de un molde (por número de parte): fotos, propuesta de cavidades, ajuste a mano, PowerPoint y PNG.
// JS puro, sin dependencias. Exporta window.Roadmap (y module.exports en Node, solo la lógica pura en .logica).
// Posiciones del modelo: fracciones 0..1 de la diapositiva (centro del elemento). Ver CONTRATO-ROADMAP.md.
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  var ASPECTO = 9 / 16;   // alto / ancho de la diapositiva
  var SENTIDO_BASE = { h: 'izq-der', v: 'arr-abj', giro: 'horario' };

  function r5(n) { return Math.round(n * 1e5) / 1e5; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }

  function hoyISO(d) { d = d || new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  // '2026-12-16' -> '16/12/26'
  function fechaCorta(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? m[3] + '/' + m[2] + '/' + m[1].slice(2) : '';
  }
  function normPN(pn) { return String(pn == null ? '' : pn).trim().toLowerCase(); }

  var POS_BASE = {
    titulo: { x: 0.5, y: 0.06, tam: 40 },
    vista: { x: 0.9, y: 0.1, tam: 14 },
    leyenda: { x: 0.16, y: 0.9, tam: 20 },
    actualizado: { x: 0.9, y: 0.93, tam: 12 }
  };

  function copiaPos(base) {
    var o = {};
    ['titulo', 'vista', 'leyenda', 'actualizado'].forEach(function (k) {
      var b = (base && base[k]) || POS_BASE[k];
      o[k] = { x: b.x, y: b.y, tam: b.tam };
    });
    return o;
  }

  function nuevoMapa(pn, hoy, posDef) {
    return {
      pn: pn,
      titulo: 'Road Map ' + pn,
      vista: 'Vista del molde\nLado fijo',
      actualizado: hoy || '',
      leyenda: '',
      fondo: { src: null, opacidad: 0.35 },
      pieza: { src: null, ancho: 0.07, aspecto: 0.62 },
      estiloCavidad: 'pieza',
      ladoEtiqueta: 'derecha',
      cavidades: [],
      textos: [],
      pos: copiaPos(posDef),
      aprobado: null
    };
  }

  // Rejilla de filas x cols dentro de rect {x,y,w,h} (esquina superior izquierda); pad = margen interno (fracción del rect)
  function posicionesRejilla(rect, filas, cols, pad) {
    pad = pad == null ? 0.1 : pad;
    var x0 = rect.x + rect.w * pad, y0 = rect.y + rect.h * pad, w = rect.w * (1 - 2 * pad), h = rect.h * (1 - 2 * pad), out = [];
    for (var f = 0; f < filas; f++) for (var c = 0; c < cols; c++)
      out.push({ x: r5(x0 + (c + 0.5) * w / cols), y: r5(y0 + (f + 0.5) * h / filas), f: f, c: c, tipo: 'rejilla' });
    return out;
  }

  // n puntos alrededor de (cx, cy); rx, ry radios (en fracciones de ancho y de alto); ang = ángulo inicial en grados (0 = arriba, a favor del reloj)
  function posicionesCirculo(cx, cy, rx, ry, n, ang) {
    var out = [];
    for (var k = 0; k < n; k++) {
      var a = ((ang || 0) + k * 360 / n) * Math.PI / 180;
      out.push(n === 1 ? { x: r5(cx), y: r5(cy), k: 0, n: 1, tipo: 'circulo' }
        : { x: r5(cx + rx * Math.sin(a)), y: r5(cy - ry * Math.cos(a)), k: k, n: n, tipo: 'circulo' });
    }
    return out;
  }

  // reparto de las zonas en el área: [{ id, col, row, rect, cx, cy }]
  function zonasLayout(o) {
    var a = o.area, cols = Math.max(1, o.zonasCols | 0), filas = Math.max(1, o.zonasFilas | 0), n = o.nZonas > 0 ? o.nZonas | 0 : cols * filas;
    var out = [], w = a.w / cols, h = a.h / filas;
    for (var i = 0; i < n; i++) {
      var col = i % cols, row = Math.floor(i / cols);
      var rect = { x: a.x + col * w, y: a.y + row * h, w: w, h: h };
      out.push({ id: i, col: col, row: row, rect: rect, cx: rect.x + w / 2, cy: rect.y + h / 2 });
    }
    return out;
  }

  // orden de las zonas (lista de ids): manual si viene completo; si no por filas o por columnas del molde
  function ordenDeZonas(layout, o) {
    var s = Object.assign({}, SENTIDO_BASE, o.sentido || {});
    var dh = s.h === 'der-izq' ? -1 : 1, dv = s.v === 'abj-arr' ? -1 : 1;
    var man = o.ordenZonas;
    if (man && man.length === layout.length) {
      var vistos = {}, ok = true;
      man.forEach(function (id) { if (vistos[id] || id < 0 || id >= layout.length) ok = false; vistos[id] = 1; });
      if (ok) return man.slice();
    }
    var ls = layout.slice();
    var porCol = o.ordenZonasModo === 'columnas';
    ls.sort(function (a, b) {
      var pa = porCol ? [a.col * dh, a.row * dv] : [a.row * dv, a.col * dh];
      var pb = porCol ? [b.col * dh, b.row * dv] : [b.row * dv, b.col * dh];
      return pa[0] - pb[0] || pa[1] - pb[1];
    });
    return ls.map(function (z) { return z.id; });
  }

  // Columnas (modo 'columnas') o filas ('filas') del molde: { grupos: [[índices en el sentido base]] en el orden de recorrido,
  // fisico: [índice de cada grupo contado de izquierda a derecha / de arriba hacia abajo] }
  function lineasDe(ps, modo, s) {
    var dh = s.h === 'der-izq' ? -1 : 1, dv = s.v === 'abj-arr' ? -1 : 1, EPS = 0.004;
    var pri = modo === 'columnas' ? 'x' : 'y', sec = modo === 'columnas' ? 'y' : 'x';
    var dp = modo === 'columnas' ? dh : dv, ds = modo === 'columnas' ? dv : dh;
    var idx = ps.map(function (_, i) { return i; }).sort(function (a, b) { return ps[a][pri] - ps[b][pri]; });
    var grupos = [], ref = null;
    idx.forEach(function (i) {
      if (!grupos.length || ps[i][pri] - ref > EPS) { grupos.push([i]); ref = ps[i][pri]; } else grupos[grupos.length - 1].push(i);
    });
    grupos.forEach(function (g) { g.sort(function (a, b) { return (ps[a][sec] - ps[b][sec]) * ds; }); });
    var fisico = grupos.map(function (_, k) { return k; });
    if (dp < 0) { grupos.reverse(); fisico.reverse(); }
    return { grupos: grupos, fisico: fisico };
  }
  function letraCol(k) { var t = ''; k++; while (k > 0) { var m = (k - 1) % 26; t = String.fromCharCode(65 + m) + t; k = Math.floor((k - 1) / 26); } return t; }
  // «H1 a H8» si van seguidas; si no, la lista (corta con «…» si son muchas)
  function rangoEtiquetas(ets, nums) {
    if (!ets.length) return '';
    if (ets.length === 1) return ets[0];
    var seguidas = nums.every(function (n, i) { return i === 0 || n - nums[i - 1] === nums[1] - nums[0]; }) && Math.abs(nums[1] - nums[0]) === 1;
    if (seguidas) return ets[0] + ' a ' + ets[ets.length - 1];
    if (ets.length <= 5) return ets.join(', ');
    return ets.slice(0, 3).join(', ') + ' … ' + ets[ets.length - 1];
  }
  // Rótulo de cada columna (o fila): «Columna B ↓» + qué cavidades lleva. Letras de izquierda a derecha (filas: 1, 2… de arriba hacia abajo).
  // Devuelve [{ nombre, flecha, rango, primera (lleva la cavidad inicial), x, y, texto }] en orden físico.
  function rotulosLineas(ps, etiquetas, modo, sentido, ex) {
    if (modo !== 'columnas' && modo !== 'filas') return [];
    var s = Object.assign({}, SENTIDO_BASE, sentido || {});
    ex = ex || {};
    var L = lineasDe(ps, modo, s), orden = ordenar(ps, modo, s, ex), lugar = {};
    if (L.grupos.length < 2) return [];
    orden.forEach(function (i, k) { lugar[i] = k; });
    var col = modo === 'columnas', out = [];
    L.grupos.forEach(function (g, k) {
      var mias = g.slice().sort(function (a, b) { return lugar[a] - lugar[b]; });
      var nums = mias.map(function (i) { return lugar[i]; });
      var baja = (col ? ps[mias[mias.length - 1]].y - ps[mias[0]].y : ps[mias[mias.length - 1]].x - ps[mias[0]].x) >= 0;
      var flecha = mias.length < 2 ? '' : col ? (baja ? '↓' : '↑') : (baja ? '→' : '←');
      if (ex.recorrido === 'salteado') flecha = mias.length < 2 ? '' : flecha;
      var nombre = (col ? 'Columna ' + letraCol(L.fisico[k]) : 'Fila ' + (L.fisico[k] + 1));
      var x = 0, y = 0, mn = Infinity;
      g.forEach(function (i) { x += ps[i].x; y += ps[i].y; mn = Math.min(mn, col ? ps[i].y : ps[i].x); });
      x /= g.length; y /= g.length;
      if (col) y = Math.max(0.03, mn - 0.065); else x = Math.max(0.05, mn - 0.08);
      var rango = rangoEtiquetas(mias.map(function (i) { return etiquetas[i]; }), nums);
      out.push({ nombre: nombre, flecha: flecha, rango: rango, primera: nums[0] === 0, fisico: L.fisico[k], x: r5(x), y: r5(y), texto: nombre + (flecha ? ' ' + flecha : '') + '\n' + rango });
    });
    return out.sort(function (a, b) { return a.fisico - b.fisico; });
  }

  // Devuelve los índices de `ps` en el orden en que se numeran.
  // ex: { ordenZonas: [ids], centro: 'zona' | 'molde' }
  function ordenar(ps, modo, sentido, ex) {
    var s = Object.assign({}, SENTIDO_BASE, sentido || {});
    ex = ex || {};
    var dh = s.h === 'der-izq' ? -1 : 1, dv = s.v === 'abj-arr' ? -1 : 1, anti = s.giro === 'antihorario';
    var idx = ps.map(function (_, i) { return i; });
    var EPS = 0.004;

    if (modo === 'columnas' || modo === 'filas') {
      var grupos = lineasDe(ps, modo, s).grupos, res = [];
      if (ex.recorrido === 'salteado') {          // cav 1 en la 1.ª columna, cav 2 en la 2.ª… y vuelve a empezar
        var maxL = 0; grupos.forEach(function (g) { maxL = Math.max(maxL, g.length); });
        for (var r = 0; r < maxL; r++) grupos.forEach(function (g) { if (r < g.length) res.push(g[r]); });
        return res;
      }
      grupos.forEach(function (g, k) { res = res.concat(ex.recorrido === 'zigzag' && k % 2 ? g.slice().reverse() : g); });   // zigzag: una baja, la otra sube
      return res;
    }

    // grupos por zona, en el orden de las zonas
    var ids = [];
    ps.forEach(function (p) { var z = p.zona || 0; if (ids.indexOf(z) < 0) ids.push(z); });
    var orden = (ex.ordenZonas || []).filter(function (z) { return ids.indexOf(z) >= 0; });
    ids.sort(function (a, b) { return a - b; }).forEach(function (z) { if (orden.indexOf(z) < 0) orden.push(z); });
    var porZona = orden.map(function (z) { return idx.filter(function (i) { return (ps[i].zona || 0) === z; }); });

    if (modo === 'reloj') {
      var grupos2 = ex.centro === 'molde' ? [idx] : porZona;
      var out = [];
      grupos2.forEach(function (g) {
        var cx = 0, cy = 0;
        g.forEach(function (i) { cx += ps[i].x; cy += ps[i].y; });
        cx /= g.length; cy /= g.length;
        var ang = {};
        g.forEach(function (i) {
          var a = Math.atan2(ps[i].x - cx, -(ps[i].y - cy));
          if (a < 0) a += 2 * Math.PI;
          if (a > 2 * Math.PI - 1e-6) a = 0;
          if (anti) a = (2 * Math.PI - a) % (2 * Math.PI);
          ang[i] = a;
        });
        g.sort(function (a, b) { return ang[a] - ang[b]; });
        out = out.concat(g);
      });
      return out;
    }

    // 'zona'
    var res2 = [];
    porZona.forEach(function (g) {
      g.sort(function (a, b) {
        var pa = ps[a], pb = ps[b];
        if (pa.tipo === 'circulo' && pb.tipo === 'circulo') {
          var ka = anti ? (pa.n - pa.k) % pa.n : pa.k, kb = anti ? (pb.n - pb.k) % pb.n : pb.k;
          return ka - kb;
        }
        var fa = (pa.f || 0) * dv, fb = (pb.f || 0) * dv;
        return fa - fb || ((pa.c || 0) * dh - (pb.c || 0) * dh);
      });
      res2 = res2.concat(g);
    });
    return res2;
  }

  // Etiquetas alineadas con `posiciones`: letra + (inicio + lugar en el orden)
  function numerar(posiciones, modo, sentido, letra, inicio, ex) {
    var orden = ordenar(posiciones, modo, sentido, ex);
    var ini = inicio == null || isNaN(inicio) ? 1 : Number(inicio), L = letra == null ? '' : String(letra);
    var out = new Array(posiciones.length);
    orden.forEach(function (i, k) { out[i] = L + (ini + k); });
    return out;
  }

  function opcionesBase() {
    return {
      zonasCols: 2, zonasFilas: 4, nZonas: 8, porZona: 8,
      acomodo: 'rejilla', filas: 8, cols: 1, anguloIni: 0,
      numeracion: 'zona', sentido: { h: 'izq-der', v: 'arr-abj', giro: 'horario' }, recorrido: 'igual', rotulosLineas: true,
      ordenZonasModo: 'filas', ordenZonas: [], relojCentro: 'zona',
      letra: 'H', inicio: 1, tamZona: 14,
      area: { x: 0.04, y: 0.14, w: 0.92, h: 0.78 }
    };
  }

  // Propuesta completa: { cavidades, textos, leyenda }
  function generarPatron(opciones) {
    var o = Object.assign(opcionesBase(), opciones || {});
    o.sentido = Object.assign({}, SENTIDO_BASE, o.sentido || {});
    o.area = Object.assign({}, opcionesBase().area, o.area || {});
    var layout = zonasLayout(o);
    var orden = ordenDeZonas(layout, o);
    var rango = {};
    orden.forEach(function (id, r) { rango[id] = r; });
    var porZona = Math.max(1, o.porZona | 0), cols = Math.max(1, o.cols | 0);
    var filas = Math.max(o.filas | 0, Math.ceil(porZona / cols), 1);
    var ps = [];
    orden.forEach(function (id) {
      var z = layout[id], lista;
      if (o.acomodo === 'circulo') {
        var rx = 0.4 * Math.min(z.rect.w, z.rect.h * ASPECTO);
        lista = posicionesCirculo(z.cx, z.cy, rx, rx / ASPECTO, porZona, o.anguloIni);
      } else {
        lista = posicionesRejilla(z.rect, filas, cols, 0.1).slice(0, porZona);
      }
      lista.forEach(function (p) { p.zona = id; p.rango = rango[id]; p.x = clamp(p.x, 0, 1); p.y = clamp(p.y, 0, 1); ps.push(p); });
    });
    var exO = { ordenZonas: orden, centro: o.relojCentro, recorrido: o.recorrido };
    var etqs = numerar(ps, o.numeracion, o.sentido, o.letra, o.inicio, exO);
    var ord = ordenar(ps, o.numeracion, o.sentido, exO);
    var cavidades = ord.map(function (i, k) {
      return { id: 'c' + (k + 1), etiqueta: etqs[i], x: ps[i].x, y: ps[i].y, rot: 0, escala: 1 };
    });
    var textos = [];
    orden.forEach(function (id, r) {
      var mias = ps.filter(function (p) { return p.zona === id; });
      if (!mias.length) return;
      var cx = 0, cy = 0;
      mias.forEach(function (p) { cx += p.x; cy += p.y; });
      textos.push({ id: 't' + (r + 1), texto: 'Zona ' + (r + 1), x: r5(cx / mias.length), y: r5(cy / mias.length), tam: o.tamZona || 14, auto: true });
    });
    if (o.rotulosLineas !== false) rotulosLineas(ps, etqs, o.numeracion, o.sentido, exO).forEach(function (rt, k) {
      textos.push({ id: 'tl' + (k + 1), texto: rt.texto, x: rt.x, y: rt.y, tam: Math.max(9, Math.round((o.tamZona || 14) * 0.85)), auto: true, linea: true });
    });
    var leyenda = 'Zonas 1-' + layout.length + ' Cavidades\n' + cavidades.length + ' cavidades';
    return { cavidades: cavidades, textos: textos, leyenda: leyenda };
  }

  /* ---- imagen de la pieza (sobre un arreglo RGBA plano) ---- */
  // Vuelve transparente el color del fondo (promedio de las 4 esquinas), por inundación desde los bordes.
  // tol = distancia máxima de color (0..441). Devuelve cuántos píxeles quitó.
  function quitarFondo(d, w, h, tol) {
    if (!w || !h) return 0;
    var esq = [0, w - 1, (h - 1) * w, h * w - 1], R = 0, G = 0, B = 0;
    esq.forEach(function (i) { R += d[i * 4]; G += d[i * 4 + 1]; B += d[i * 4 + 2]; });
    R /= 4; G /= 4; B /= 4;
    var lim = tol * tol, vis = new Uint8Array(w * h), pila = new Int32Array(w * h), n = 0, quitados = 0;
    function cerca(i) {
      var dr = d[i * 4] - R, dg = d[i * 4 + 1] - G, db = d[i * 4 + 2] - B;
      return dr * dr + dg * dg + db * db <= lim;
    }
    function semilla(i) { if (!vis[i] && cerca(i)) { vis[i] = 1; pila[n++] = i; } }
    var x, y;
    for (x = 0; x < w; x++) { semilla(x); semilla((h - 1) * w + x); }
    for (y = 0; y < h; y++) { semilla(y * w); semilla(y * w + w - 1); }
    while (n > 0) {
      var i = pila[--n], px = i % w, py = (i - px) / w;
      d[i * 4 + 3] = 0; quitados++;
      if (px > 0) semilla(i - 1);
      if (px < w - 1) semilla(i + 1);
      if (py > 0) semilla(i - w);
      if (py < h - 1) semilla(i + w);
    }
    return quitados;
  }
  function hexRGB(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return null;
    return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
  }
  // Tinte que conserva las sombras: color x luminancia
  function tintar(d, hex) {
    var t = hexRGB(hex);
    if (!t) return;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      var lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255, f = 0.15 + 0.85 * lum;
      d[i] = Math.min(255, Math.round(t[0] * f)); d[i + 1] = Math.min(255, Math.round(t[1] * f)); d[i + 2] = Math.min(255, Math.round(t[2] * f));
    }
  }
  // caja de lo que no es transparente: { x, y, w, h } o null
  function cajaOpaca(d, w, h, umbral) {
    umbral = umbral == null ? 8 : umbral;
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > umbral) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  /* ---- Desde la placa del hot runner (foto → Gemini → patrón) ---- */
  var INSTR_PLACA = [
    'Esta foto es la placa de un sistema de colada caliente (hot runner) de un molde de inyección: trae un diagrama con las zonas de calentamiento Z1, Z2… y una tabla de potencias (por ejemplo «Z1-Z16:250W/220V»). La foto puede venir girada: tome como ARRIBA el lado que dice «TOP OF MOLD» (o «TOP»). No espeje nada: use el diagrama tal como está grabado.',
    'Devuelva SOLO este JSON:',
    '{"molde":"número de molde o MOLD NO.","material":"MAT","parte":"PART NAME","zonas":[{"n":1,"tipo":"cavidad","cavidad":1,"lado":"","w":250,"x":0.00,"y":0.00}]}',
    'Una entrada por CADA zona Zn de la placa, sin repetir.',
    '- tipo: "cavidad" = boquilla (drop) que llena una cavidad; suelen ser muchas iguales, de la potencia más baja, y su número de zona es el de la cavidad. "sprue" = la boquilla central de entrada donde apoya la boquilla de la máquina (cerca de «ENTRY», «SR», «SPRUE» o en el centro del manifold). "manifold" = calentadores del distribuidor (TOP/BOT, extremos, centro).',
    '- cavidad: número de cavidad (solo si tipo es "cavidad"; si no, null).',
    '- lado: "TOP" o "BOT" si la placa lo dice junto a la zona; si no, "".',
    '- w: watts de esa zona según la tabla (número) o null.',
    '- x, y: posición del elemento al que apunta la flecha de la etiqueta Zn (no la posición del texto), como fracción 0 a 1 del rectángulo que encierra el diagrama, con ARRIBA = «TOP OF MOLD»; x desde la izquierda, y desde arriba.'
  ].join('\n');

  function patronDePlaca(lectura, opc) {
    opc = opc || {};
    var espejo = opc.espejo !== false, letra = opc.letra == null ? 'C' : String(opc.letra);
    var cj = Object.assign({ x0: 0.2, x1: 0.72, y0: 0.12, y1: 0.92 }, opc.caja || {});
    var lista = lectura && Array.isArray(lectura.zonas) ? lectura.zonas : [];
    var vistos = {}, zs = [];
    lista.forEach(function (z) {
      if (!z) return;
      var n = Number(z.n), x = Number(z.x), y = Number(z.y);
      if (z.n == null || z.x == null || z.y == null || !isFinite(n) || !isFinite(x) || !isFinite(y)) return;
      if (vistos[n]) return;
      vistos[n] = true;
      var tipo = z.tipo === 'cavidad' ? 'cavidad' : (z.tipo === 'sprue' ? 'sprue' : 'manifold');
      var cv = Number(z.cavidad);
      zs.push({ n: n, tipo: tipo, cavidad: z.cavidad != null && isFinite(cv) && cv > 0 ? cv : null, x: x, y: y });
    });
    if (!zs.some(function (z) { return z.tipo === 'cavidad'; })) throw new Error('La placa no trae zonas de cavidad legibles');
    var xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    zs.forEach(function (z) { xmin = Math.min(xmin, z.x); xmax = Math.max(xmax, z.x); ymin = Math.min(ymin, z.y); ymax = Math.max(ymax, z.y); });
    if (xmax === xmin) { xmin = 0; xmax = 1; }
    if (ymax === ymin) { ymin = 0; ymax = 1; }
    zs.forEach(function (z) {
      var xn = (z.x - xmin) / (xmax - xmin), yn = (z.y - ymin) / (ymax - ymin);
      if (espejo) xn = 1 - xn;
      z.X = cj.x0 + xn * (cj.x1 - cj.x0);
      z.Y = cj.y0 + yn * (cj.y1 - cj.y0);
    });
    // cavidades en columnas
    var cav = zs.filter(function (z) { return z.tipo === 'cavidad'; }).sort(function (a, b) { return a.X - b.X; });
    var cols = [];
    cav.forEach(function (z, i) {
      if (i === 0 || z.X - cav[i - 1].X > 0.08) cols.push([]);
      cols[cols.length - 1].push(z);
    });
    var cavidades = [];
    cols.forEach(function (col) {
      col.sort(function (a, b) { return a.Y - b.Y; });
      var xm = col.reduce(function (s, z) { return s + z.X; }, 0) / col.length;
      col.forEach(function (z, k) {
        z.cx = clamp(r5(xm + (k % 2 === 1 ? 0.013 : 0)), 0, 1);
        z.cy = clamp(r5(cj.y0 + (k + 0.5) * (cj.y1 - cj.y0) / col.length), 0, 1);
      });
    });
    cav.sort(function (a, b) { return (a.cavidad || a.n) - (b.cavidad || b.n); });
    cav.forEach(function (z, i) {
      cavidades.push({ id: 'c' + (i + 1), etiqueta: 'Zona ' + z.n + ' ' + letra + (z.cavidad || z.n), x: z.cx, y: z.cy, rot: 0, escala: 1, zonaPlaca: z.n });
    });
    // textos de manifold y sprue
    var textos = [], k = 0;
    zs.slice().sort(function (a, b) { return a.n - b.n; }).forEach(function (z) {
      if (z.tipo === 'cavidad') return;
      k++;
      textos.push({ id: 't' + k, texto: 'Zona ' + z.n + '\n' + (z.tipo === 'sprue' ? 'Sprue' : 'Manifold'), x: clamp(r5(z.X), 0, 1), y: clamp(r5(z.Y), 0, 1), tam: opc.tamZona || 14, auto: true });
    });
    // leyenda: rangos consecutivos por tipo
    var ord = zs.slice().sort(function (a, b) { return a.n - b.n; }), rangos = [];
    ord.forEach(function (z) {
      var u = rangos[rangos.length - 1];
      if (u && u.tipo === z.tipo && z.n === u.fin + 1) u.fin = z.n;
      else rangos.push({ tipo: z.tipo, ini: z.n, fin: z.n });
    });
    var NOM = { cavidad: 'Cavidades', manifold: 'Manifold', sprue: 'Sprue' };
    var lineas = rangos.map(function (r) {
      var nom = r.tipo === 'cavidad' && r.ini === r.fin ? 'Cavidad' : NOM[r.tipo];
      return r.ini === r.fin ? 'Zona ' + r.ini + ' ' + nom : 'Zonas ' + r.ini + '-' + r.fin + ' ' + nom;
    });
    lineas.push(cavidades.length + (cavidades.length === 1 ? ' cavidad' : ' cavidades'));
    // resumen
    var nMan = zs.filter(function (z) { return z.tipo === 'manifold'; }).length;
    var sp = zs.filter(function (z) { return z.tipo === 'sprue'; });
    var res = 'Se leyeron ' + zs.length + ' zonas: ' + cavidades.length + (cavidades.length === 1 ? ' cavidad' : ' cavidades') + ', ' + nMan + ' de manifold y ' + sp.length + ' sprue' +
      (sp.length ? ' (' + sp.map(function (z) { return 'Zona ' + z.n; }).join(', ') + ')' : '') + '.';
    var molde = lectura && lectura.molde ? String(lectura.molde).trim() : '';
    if (molde) res += ' Molde ' + molde + '.';
    return { cavidades: cavidades, textos: textos, leyenda: lineas.join('\n'), resumen: res };
  }

  var Logica = {
    INSTR_PLACA: INSTR_PLACA, patronDePlaca: patronDePlaca,
    nuevoMapa: nuevoMapa, generarPatron: generarPatron, numerar: numerar, ordenar: ordenar, rotulosLineas: rotulosLineas, letraCol: letraCol,
    posicionesRejilla: posicionesRejilla, posicionesCirculo: posicionesCirculo, fechaCorta: fechaCorta,
    zonasLayout: zonasLayout, ordenDeZonas: ordenDeZonas, opcionesBase: opcionesBase, hoyISO: hoyISO, normPN: normPN,
    quitarFondo: quitarFondo, tintar: tintar, cajaOpaca: cajaOpaca, POS_BASE: POS_BASE,
    etiquetaGuardar: function (sucio, reciente) { return sucio ? '💾 Guardar •' : (reciente ? '💾 Guardado ✓' : '💾 Guardar'); }
  };

  var Roadmap = { logica: Logica };

  /* =================== Interfaz (solo en el navegador) =================== */
  if (global && global.document) (function () {
    var doc = global.document;
    var app = null, cssPuesto = false, abierto = false, dbP = null;

    var ESTILO_BASE = {
      fuente: 'Courier New', titulo: { tam: 40 }, zona: { tam: 14 }, leyenda: { tam: 20 }, etiqueta: { tam: 10 },
      vista: { tam: 14 }, actualizado: { tam: 12 }, colorTexto: '#000000',
      circulo: { borde: '#000000', relleno: '#FFFFFF', tam: 24 }
    };
    function col(c, def) {
      if (typeof c !== 'string') return def;
      if (/^[0-9a-f]{6}$/i.test(c)) return '#' + c;
      return /^#[0-9a-f]{3,8}$/i.test(c) ? c : def;
    }
    function estilo() {
      var e = (global.RoadmapPPT && global.RoadmapPPT.ESTILO) || {}, b = ESTILO_BASE;
      function sub(k) { return Object.assign({}, b[k], e[k] || {}); }
      return {
        fuente: e.fuente || b.fuente, titulo: sub('titulo'), zona: sub('zona'), leyenda: sub('leyenda'), etiqueta: sub('etiqueta'),
        vista: sub('vista'), actualizado: sub('actualizado'), colorTexto: col(e.colorTexto, b.colorTexto),
        circulo: { borde: col((e.circulo || {}).borde, b.circulo.borde), relleno: col((e.circulo || {}).relleno, b.circulo.relleno), tam: (e.circulo && e.circulo.tam) || b.circulo.tam }
      };
    }
    function posDefecto() {
      var p = global.RoadmapPPT && global.RoadmapPPT.POS_DEFECTO;
      var o = copiaPos(p), e = estilo();
      if (!p) { o.titulo.tam = e.titulo.tam; o.vista.tam = e.vista.tam; o.leyenda.tam = e.leyenda.tam; o.actualizado.tam = e.actualizado.tam; }
      return o;
    }
    function completar(m) {
      var base = nuevoMapa(m.pn || '', hoyISO(), posDefecto());
      Object.keys(base).forEach(function (k) { if (m[k] == null) m[k] = base[k]; });
      m.fondo = Object.assign({ src: null, opacidad: 0.35 }, m.fondo || {});
      m.pieza = Object.assign({ src: null, ancho: 0.07, aspecto: 0.62 }, m.pieza || {});
      var pd = posDefecto();
      m.pos = m.pos || {};
      Object.keys(pd).forEach(function (k) { if (!m.pos[k]) m.pos[k] = pd[k]; });
      m.cavidades = m.cavidades || []; m.textos = m.textos || [];
      return m;
    }

    /* ---------- dibujo (vista previa y PNG) ---------- */
    // Devuelve las cajas de cada elemento (en px del canvas) para tocarlos.
    function dibujar(ctx, m, W, H, im, op) {
      op = op || {};
      var E = estilo(), k = W / 960, cajas = [];
      var fam = '"' + E.fuente + '", monospace';
      function fnt(pt) { return Math.max(6, pt * k) + 'px ' + fam; }
      ctx.save();
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      if (im && im.fondo) { ctx.globalAlpha = m.fondo.opacidad; ctx.drawImage(im.fondo, 0, 0, W, H); ctx.globalAlpha = 1; }
      ctx.fillStyle = E.colorTexto; ctx.textBaseline = 'middle';

      function texto(str, cx, cy, pt, align) {
        var lineas = String(str).split('\n'), lh = pt * k * 1.2, ancho = 0;
        ctx.font = fnt(pt);
        lineas.forEach(function (l) { ancho = Math.max(ancho, ctx.measureText(l).width); });
        var y0 = cy - lh * (lineas.length - 1) / 2;
        ctx.textAlign = align || 'center';
        lineas.forEach(function (l, i) { ctx.fillText(l, cx, y0 + i * lh); });
        var x0 = align === 'left' ? cx : align === 'right' ? cx - ancho : cx - ancho / 2;
        return { x0: x0, y0: cy - lh * lineas.length / 2, x1: x0 + ancho, y1: cy + lh * lineas.length / 2 };
      }
      function unir(a, b) { return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }; }

      m.cavidades.forEach(function (c) {
        var cx = c.x * W, cy = c.y * H, esc = c.escala || 1, caja;
        if (m.estiloCavidad === 'circulo') {
          var d = E.circulo.tam * k * esc;
          ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2);
          ctx.fillStyle = E.circulo.relleno; ctx.fill();
          ctx.lineWidth = Math.max(1, 1.5 * k); ctx.strokeStyle = E.circulo.borde; ctx.stroke();
          ctx.fillStyle = E.colorTexto;
          texto(c.etiqueta, cx, cy, E.etiqueta.tam * esc, 'center');
          caja = { x0: cx - d / 2, y0: cy - d / 2, x1: cx + d / 2, y1: cy + d / 2 };
        } else {
          var w = m.pieza.ancho * W * esc, h = w * m.pieza.aspecto, rot = (c.rot || 0) * Math.PI / 180;
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
          if (im && im.pieza) ctx.drawImage(im.pieza, -w / 2, -h / 2, w, h);
          else {
            ctx.fillStyle = '#d9d9e8'; ctx.fillRect(-w / 2, -h / 2, w, h);
            ctx.strokeStyle = '#8a8ab0'; ctx.lineWidth = Math.max(1, k); ctx.strokeRect(-w / 2, -h / 2, w, h);
          }
          ctx.restore();
          var bw = Math.abs(w * Math.cos(rot)) + Math.abs(h * Math.sin(rot)), bh = Math.abs(w * Math.sin(rot)) + Math.abs(h * Math.cos(rot));
          caja = { x0: cx - bw / 2, y0: cy - bh / 2, x1: cx + bw / 2, y1: cy + bh / 2 };
          ctx.fillStyle = E.colorTexto;
          var pt = E.etiqueta.tam * esc, lado = m.ladoEtiqueta;
          var lb = lado === 'izquierda' ? texto(c.etiqueta, cx - bw / 2 - 3 * k, cy, pt, 'right')
            : lado === 'centro' ? texto(c.etiqueta, cx, cy, pt, 'center')
            : texto(c.etiqueta, cx + bw / 2 + 3 * k, cy, pt, 'left');
          caja = unir(caja, lb);
        }
        caja.t = 'cav'; caja.id = c.id; cajas.push(caja);
      });

      ctx.fillStyle = E.colorTexto;
      m.textos.forEach(function (t) {
        var b = texto(t.texto, t.x * W, t.y * H, t.tam || E.zona.tam, 'center');
        b.t = 'txt'; b.id = t.id; cajas.push(b);
      });
      var cab = [['titulo', m.titulo], ['vista', m.vista], ['leyenda', m.leyenda], ['actualizado', 'Actualizado\n' + fechaCorta(m.actualizado)]];
      cab.forEach(function (c) {
        var p = m.pos[c[0]];
        if (!c[1] || (c[0] === 'actualizado' && !m.actualizado)) return;
        var b = texto(c[1], p.x * W, p.y * H, p.tam, 'center');
        b.t = 'pos'; b.id = c[0]; cajas.push(b);
      });

      if (op.sel) cajas.forEach(function (b) {
        if (b.t === op.sel.t && b.id === op.sel.id) {
          ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.strokeStyle = '#2F6FED';
          ctx.strokeRect(b.x0 - 4, b.y0 - 4, b.x1 - b.x0 + 8, b.y1 - b.y0 + 8); ctx.setLineDash([]);
        }
      });
      if (op.encima) op.encima(ctx, W, H);
      ctx.restore();
      return cajas;
    }

    /* ---------- imágenes ---------- */
    function cargarImg(src) {
      return new Promise(function (res, rej) {
        var i = new global.Image();
        i.onload = function () { res(i); };
        i.onerror = function () { rej(new Error('No se pudo leer la imagen')); };
        i.src = src;
      });
    }
    function lienzo(w, h) { var c = doc.createElement('canvas'); c.width = w; c.height = h; return c; }

    function elegirArchivo(captura, raiz) {
      return new Promise(function (res) {
        var i = doc.createElement('input');
        i.type = 'file'; i.accept = 'image/*';
        if (captura) i.setAttribute('capture', 'environment');
        i.style.display = 'none';
        i.onchange = function () { var f = i.files && i.files[0] || null; if (i.parentNode) i.parentNode.removeChild(i); res(f); };
        (raiz || doc.body).appendChild(i);
        i.click();
      });
    }
    async function recortar(blob, titulo) {
      if (global.Recorte && global.Recorte.abrir) {
        var r = await global.Recorte.abrir(blob, { titulo: titulo, conTamano: false, fondo: '#fff' });
        return r ? r.canvas : null;
      }
      var url = global.URL.createObjectURL(blob);
      try {
        var img = await cargarImg(url), c = lienzo(img.naturalWidth, img.naturalHeight), x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0);
        return c;
      } finally { global.URL.revokeObjectURL(url); }
    }
    // foto del molde: queda en una caja 16:9 (máx. 1920 px) con bordes blancos, para que coincida con la diapositiva
    function ajustarFondo(c) {
      var w = c.width, h = c.height, bw = Math.max(w, h * 16 / 9), esc = bw > 1920 ? 1920 / bw : 1;
      bw *= esc;
      var bh = bw * 9 / 16, out = lienzo(Math.round(bw), Math.round(bh)), x = out.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, out.width, out.height);
      var dw = w * esc, dh = h * esc;
      x.drawImage(c, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);
      return out;
    }
    function reducir(c, max) {
      var esc = Math.min(1, max / Math.max(c.width, c.height));
      if (esc === 1) return c;
      var o = lienzo(Math.max(1, Math.round(c.width * esc)), Math.max(1, Math.round(c.height * esc)));
      o.getContext('2d').drawImage(c, 0, 0, o.width, o.height);
      return o;
    }
    function bajar(blob, nombre) {
      var url = global.URL.createObjectURL(blob), a = doc.createElement('a');
      a.href = url; a.download = nombre; a.style.display = 'none';
      doc.body.appendChild(a); a.click();
      global.setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); global.URL.revokeObjectURL(url); }, 4000);
    }
    function nombreBase(m) { return ('Road Map ' + m.pn).replace(/[\\\/:*?"<>|]/g, '-').trim(); }

    async function generarPNG(m) {
      var im = {};
      if (m.fondo.src) im.fondo = await cargarImg(m.fondo.src);
      if (m.pieza.src) im.pieza = await cargarImg(m.pieza.src);
      var c = lienzo(1920, 1080);
      dibujar(c.getContext('2d'), m, 1920, 1080, im, {});
      return new Promise(function (res, rej) { c.toBlob(function (b) { b ? res(b) : rej(new Error('No se pudo crear la imagen')); }, 'image/png'); });
    }

    /* ---------- base de datos ---------- */
    function db() {
      if (dbP) return dbP;
      dbP = new Promise(function (res, rej) {
        if (!global.indexedDB) { rej(new Error('Este navegador no puede guardar el road map')); return; }
        var q = global.indexedDB.open('ldp-roadmap', 1);
        q.onupgradeneeded = function () { if (!q.result.objectStoreNames.contains('mapas')) q.result.createObjectStore('mapas', { keyPath: 'clave' }); };
        q.onsuccess = function () { res(q.result); };
        q.onerror = function () { rej(q.error || new Error('No se pudo abrir la base de datos')); };
      });
      dbP.catch(function () { dbP = null; });
      return dbP;
    }
    function leerMapa(pn) {
      return db().then(function (d) {
        return new Promise(function (res, rej) {
          var q = d.transaction('mapas', 'readonly').objectStore('mapas').get(normPN(pn));
          q.onsuccess = function () { res(q.result || null); };
          q.onerror = function () { rej(q.error); };
        });
      });
    }
    function todosMapas() {
      return db().then(function (d) {
        return new Promise(function (res, rej) {
          var q = d.transaction('mapas', 'readonly').objectStore('mapas').getAll();
          q.onsuccess = function () { res(q.result || []); };
          q.onerror = function () { rej(q.error); };
        });
      });
    }
    function guardarMapa(m) {
      return db().then(function (d) {
        return new Promise(function (res, rej) {
          var rec = Object.assign({}, m, { clave: normPN(m.pn) });
          var t = d.transaction('mapas', 'readwrite');
          t.objectStore('mapas').put(rec);
          t.oncomplete = function () { if (global.Sync) global.Sync.pronto(); res(); };
          t.onerror = function () { rej(t.error); };
        });
      });
    }

    /* ---------- estilos ---------- */
    var CSS = '' +
      '#rm-raiz{position:fixed;inset:0;z-index:125;display:flex;flex-direction:column;background:#10131a;color:#f3f5f8;font-family:system-ui,"Segoe UI",Roboto,sans-serif;font-size:16px}' +
      '#rm-raiz *{box-sizing:border-box}' +
      '.rm-top{flex:none;display:flex;align-items:center;gap:8px;padding:6px 10px;background:#1a1f2b;border-bottom:1px solid rgba(255,255,255,.1);min-height:56px}' +
      '.rm-tit{flex:1;min-width:0;font-size:18px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.rm-est{flex:none;padding:6px 10px;border-radius:14px;font-size:14px;background:#3a3f4d}' +
      '.rm-est.ok{background:#1f7a3f}.rm-est.no{background:#a8650f}' +
      '#rm-raiz button{min-height:44px;min-width:44px;padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:#262d3d;color:#f3f5f8;font-size:16px;cursor:pointer;touch-action:manipulation}' +
      '#rm-raiz button:disabled{opacity:.4}' +
      '#rm-raiz button.rm-pri{background:#2F6FED;border-color:#2F6FED;font-weight:600}' +
      '#rm-raiz button.rm-pel{background:#8a2430;border-color:#8a2430}' +
      '#rm-raiz button.rm-on{background:#2F6FED;border-color:#2F6FED}' +
      '.rm-cuerpo{flex:1 1 auto;display:flex;min-height:0}' +
      '.rm-izq{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:8px;padding:8px;overflow:auto}' +
      '.rm-lienzo{position:relative;width:100%;aspect-ratio:16/9;background:#fff;border-radius:6px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.5);flex:none}' +
      '.rm-lienzo canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;-webkit-user-select:none;user-select:none}' +
      '.rm-barra{flex:none;min-height:56px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:6px 8px;background:#1a1f2b;border-radius:10px}' +
      '.rm-barra .rm-nota{opacity:.7;font-size:14px}' +
      '.rm-der{flex:none;width:390px;display:flex;flex-direction:column;border-left:1px solid rgba(255,255,255,.1);min-height:0}' +
      '.rm-pasos{flex:none;display:flex;gap:6px;padding:8px;background:#161a24}' +
      '.rm-pasos button{flex:1;padding:8px 4px;font-size:14px;line-height:1.15;min-height:44px;white-space:normal}.rm-pasos button:nth-child(2){flex:1.8}' +
      '.rm-panel{flex:1 1 auto;overflow-y:auto;padding:10px 12px 40px;display:flex;flex-direction:column;gap:10px}' +
      '.rm-panel h3{margin:6px 0 0;font-size:17px}' +
      '.rm-panel label{display:flex;flex-direction:column;gap:4px;font-size:14px;opacity:.95}' +
      '.rm-panel input[type=text],.rm-panel input[type=number],.rm-panel input[type=date],.rm-panel select,.rm-panel textarea,.rm-barra input[type=text],.rm-barra textarea{min-height:44px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:#0c0f15;color:#f3f5f8;font-size:16px;font-family:inherit;width:100%}' +
      '.rm-barra input[type=text]{width:110px}.rm-barra textarea{width:200px;min-height:44px;height:44px}' +
      '.rm-panel input[type=range]{width:100%;min-height:36px}' +
      '.rm-fila{display:flex;gap:8px;flex-wrap:wrap;align-items:center}' +
      '.rm-fila>label{flex:1 1 110px}' +
      '.rm-caja{padding:10px;border:1px solid rgba(255,255,255,.12);border-radius:10px;display:flex;flex-direction:column;gap:8px;background:#141824}' +
      '.rm-nota{font-size:14px;opacity:.75}' +
      '@media (orientation:portrait){.rm-cuerpo{flex-direction:column}.rm-izq{flex:none;overflow:visible}.rm-der{width:100%;flex:1 1 auto;border-left:0;border-top:1px solid rgba(255,255,255,.1)}}';

    /* ---------- estado ---------- */
    var S = null;   // { m, paso, sel, hist, rehacer, cache, ordenando, ordenTmp, ... }
    var R = {};     // nodos
    var tGuardar = null, tPieza = null, tDibujo = null;

    function aviso(msg, ms) { if (app && app.toast) app.toast(msg, ms || 3500); }
    function el(tag, props, kids) {
      var e = doc.createElement(tag);
      if (props) Object.keys(props).forEach(function (k) {
        if (k === 'class') e.className = props[k];
        else if (k === 'text') e.textContent = props[k];
        else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), props[k]);
        else if (props[k] != null && props[k] !== false) e.setAttribute(k, props[k] === true ? '' : props[k]);
      });
      (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
      return e;
    }
    function boton(texto, fn, clase, titulo) { return el('button', { text: texto, onclick: fn, class: clase || '', type: 'button', title: titulo || '' }); }

    /* historial: copias del mapa sin las imágenes (así 50 copias no pesan) */
    function snap() {
      var m = S.m;
      return JSON.stringify(Object.assign({}, m, { fondo: { opacidad: m.fondo.opacidad }, pieza: { ancho: m.pieza.ancho, aspecto: m.pieza.aspecto }, piezaOrig: null }));
    }
    function empujar(s) { S.hist.push(s); if (S.hist.length > 50) S.hist.shift(); S.rehacer = []; botonesHist(); }
    function restaurar(s) {
      var o = JSON.parse(s), m = S.m;
      o.fondo.src = m.fondo.src; o.pieza.src = m.pieza.src; o.pieza.aspecto = m.pieza.aspecto; o.piezaOrig = m.piezaOrig; o.aprobado = null;
      S.m = o;
      if (S.sel && !obtener(S.sel)) S.sel = null;
      guardarLuego(); pintarTodo();
    }
    function deshacer() { if (!S.hist.length) return; S.rehacer.push(snap()); restaurar(S.hist.pop()); botonesHist(); }
    function rehacer() { if (!S.rehacer.length) return; S.hist.push(snap()); restaurar(S.rehacer.pop()); botonesHist(); }
    function botonesHist() { if (R.undo) { R.undo.disabled = !S.hist.length; R.redo.disabled = !S.rehacer.length; } }

    var sucioG = false, recienG = false, recienT = null;
    function refrescarG() { if (R && R.guardar) R.guardar.textContent = Logica.etiquetaGuardar(sucioG, recienG); }
    function guardarLuego() {
      sucioG = true; recienG = false; refrescarG();
      if (tGuardar) global.clearTimeout(tGuardar);
      tGuardar = global.setTimeout(guardarYa, 500);
    }
    function guardarYa() {
      if (tGuardar) { global.clearTimeout(tGuardar); tGuardar = null; }
      if (!S) return Promise.resolve();
      sucioG = false;
      return guardarMapa(S.m).then(function () { refrescarG(); try { global.dispatchEvent(new global.CustomEvent('ldp:local', { detail: { bases: ['ldp-roadmap'] } })); } catch (e) { /* nada */ } })
        .catch(function (e) { sucioG = true; refrescarG(); aviso('No se pudo guardar: ' + (e && e.message || e)); });
    }
    // botón «Guardar»: guarda YA lo pendiente y espera a que IndexedDB confirme
    function guardarAhora() {
      try { var a = global.document.activeElement; if (a && a !== global.document.body && a.blur) a.blur(); } catch (e) { /* nada */ }
      if (tGuardar) { global.clearTimeout(tGuardar); tGuardar = null; }
      if (!S) return Promise.resolve(false);
      sucioG = false;
      return guardarMapa(S.m).then(function () {
        recienG = true; global.clearTimeout(recienT);
        recienT = global.setTimeout(function () { recienG = false; refrescarG(); }, 3000);
        refrescarG(); aviso('Guardado ✓', 2500); return true;
      }).catch(function (e) { sucioG = true; refrescarG(); aviso('No se pudo guardar: ' + (e && e.message || e), 5000); return false; });
    }
    // algo cambió: se pierde la aprobación
    function cambio() { S.m.aprobado = null; guardarLuego(); estado(); redibujar(); }
    function mutar(fn) { empujar(snap()); fn(); cambio(); }

    function estado() {
      if (!R.est) return;
      var ap = S.m.aprobado;
      R.est.className = 'rm-est ' + (ap ? 'ok' : 'no');
      R.est.textContent = ap ? 'Aprobado ' + fechaCorta(ap) : 'Cambios sin aprobar';
      if (S.paso === 4) pintarPanel();
    }

    /* ---------- selección y elementos ---------- */
    function obtener(sel) {
      if (!sel) return null;
      var m = S.m, lista;
      if (sel.t === 'cav') lista = m.cavidades; else if (sel.t === 'txt') lista = m.textos;
      else if (sel.t === 'pos') return m.pos[sel.id] || null;
      else return null;
      for (var i = 0; i < lista.length; i++) if (lista[i].id === sel.id) return lista[i];
      return null;
    }
    function idNuevo(lista, pref) {
      var n = lista.length + 1;
      while (lista.some(function (x) { return x.id === pref + n; })) n++;
      return pref + n;
    }

    /* ---------- vista previa ---------- */
    function ajustarLienzo() {
      var r = R.cv.getBoundingClientRect(), dpr = Math.min(2, global.devicePixelRatio || 1);
      var w = Math.max(320, Math.round(r.width * dpr));
      if (R.cv.width !== w) { R.cv.width = w; R.cv.height = Math.round(w * 9 / 16); }
      S.dpr = dpr;
    }
    function redibujar() {
      if (tDibujo) return;
      tDibujo = global.requestAnimationFrame(function () { tDibujo = null; pintarLienzo(); });
    }
    function pintarLienzo() {
      if (!S || !R.cv) return;
      ajustarLienzo();
      var W = R.cv.width, H = R.cv.height, ctx = R.cv.getContext('2d');
      S.cajas = dibujar(ctx, S.m, W, H, S.im, { sel: S.sel, encima: encima });
    }
    // guías que solo se ven en pantalla: el área útil y las zonas
    function encima(ctx, W, H) {
      if (S.paso !== 2) return;
      var p = S.m.patron, a = p.area;
      ctx.save();
      ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.strokeStyle = '#2F6FED';
      ctx.strokeRect(a.x * W, a.y * H, a.w * W, a.h * H);
      ctx.setLineDash([]);
      var lay = zonasLayout(p), orden = S.ordenando ? S.ordenTmp : ordenDeZonas(lay, p);
      ctx.font = 'bold ' + Math.round(W / 40) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      lay.forEach(function (z) {
        ctx.strokeStyle = S.ordenando ? '#e8a317' : 'rgba(47,111,237,.5)'; ctx.lineWidth = S.ordenando ? 3 : 1;
        ctx.strokeRect(z.rect.x * W, z.rect.y * H, z.rect.w * W, z.rect.h * H);
        var r = orden.indexOf(z.id);
        if (S.ordenando) { ctx.fillStyle = r >= 0 ? 'rgba(232,163,23,.35)' : 'rgba(47,111,237,.12)'; ctx.fillRect(z.rect.x * W, z.rect.y * H, z.rect.w * W, z.rect.h * H); }
        if (S.ordenando ? r >= 0 : true) { ctx.fillStyle = 'rgba(47,111,237,.9)'; ctx.fillText(String(r + 1), (z.rect.x + 0.02) * W + 6, (z.rect.y + 0.035) * H); }
      });
      ctx.restore();
    }
    async function cargarImgs() {
      var m = S.m, c = S.cache;
      try {
        if (m.fondo.src !== c.fondoSrc) { c.fondoSrc = m.fondo.src; S.im.fondo = m.fondo.src ? await cargarImg(m.fondo.src) : null; }
        if (m.pieza.src !== c.piezaSrc) { c.piezaSrc = m.pieza.src; S.im.pieza = m.pieza.src ? await cargarImg(m.pieza.src) : null; }
      } catch (e) { aviso('No se pudo leer una imagen'); }
      redibujar();
    }

    /* ---------- tocar y arrastrar ---------- */
    function punto(e) {
      var r = R.cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * R.cv.width / r.width, y: (e.clientY - r.top) * R.cv.height / r.height };
    }
    function golpe(p) {
      var min = 44 * (S.dpr || 1) / 2, cajas = S.cajas || [], mejor = null, mejorA = Infinity;
      for (var i = cajas.length - 1; i >= 0; i--) {
        var b = cajas[i], cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
        var hx = Math.max(min, (b.x1 - b.x0) / 2), hy = Math.max(min, (b.y1 - b.y0) / 2);
        if (Math.abs(p.x - cx) <= hx && Math.abs(p.y - cy) <= hy) {
          var a = hx * hy;
          if (a < mejorA) { mejor = b; mejorA = a; }
        }
      }
      return mejor;
    }
    function tocarZona(p) {
      var lay = zonasLayout(S.m.patron), W = R.cv.width, H = R.cv.height;
      for (var i = 0; i < lay.length; i++) {
        var r = lay[i].rect;
        if (p.x >= r.x * W && p.x <= (r.x + r.w) * W && p.y >= r.y * H && p.y <= (r.y + r.h) * H) {
          if (S.ordenTmp.indexOf(lay[i].id) < 0) S.ordenTmp.push(lay[i].id);
          break;
        }
      }
      if (S.ordenTmp.length >= lay.length) {
        S.m.patron.ordenZonas = S.ordenTmp.slice(); S.m.patron.ordenZonasModo = 'manual'; S.ordenando = false;
        guardarLuego(); aviso('Orden de las zonas guardado'); pintarPanel();
      }
      redibujar();
    }
    function engancharLienzo() {
      var cv = R.cv;
      cv.addEventListener('pointerdown', function (e) {
        if (S.ptr != null) return;
        e.preventDefault();
        var p = punto(e);
        if (S.ordenando) { tocarZona(p); return; }
        var h = golpe(p);
        S.ptr = e.pointerId;
        S.down = { x: p.x, y: p.y, h: h, snap: snap(), movido: false };
        S.sel = h ? { t: h.t, id: h.id } : null;
        var o = obtener(S.sel);
        if (o) { S.down.x0 = o.x; S.down.y0 = o.y; }
        try { cv.setPointerCapture(e.pointerId); } catch (er) { /* nada */ }
        redibujar(); pintarBarra();
      });
      cv.addEventListener('pointermove', function (e) {
        if (e.pointerId !== S.ptr || !S.down || !S.down.h) return;
        var p = punto(e), d = S.down, o = obtener(S.sel);
        if (!o) return;
        if (!d.movido) {
          if (Math.hypot(p.x - d.x, p.y - d.y) < 6 * (S.dpr || 1)) return;
          d.movido = true; empujar(d.snap);
        }
        o.x = r5(clamp(d.x0 + (p.x - d.x) / cv.width, 0, 1));
        o.y = r5(clamp(d.y0 + (p.y - d.y) / cv.height, 0, 1));
        S.m.aprobado = null; estado0(); redibujar();
      });
      function fin(e) {
        if (e.pointerId !== S.ptr) return;
        var movido = S.down && S.down.movido;
        S.ptr = null; S.down = null;
        if (movido) { guardarLuego(); estado(); }
        pintarBarra();
      }
      cv.addEventListener('pointerup', fin);
      cv.addEventListener('pointercancel', fin);
    }
    function estado0() {   // solo el rótulo, sin repintar el panel (se usa al arrastrar)
      if (!R.est) return;
      R.est.className = 'rm-est no'; R.est.textContent = 'Cambios sin aprobar';
    }

    /* ---------- barra de edición ---------- */
    // un campo de texto que guarda un solo paso de «deshacer» por edición
    function vincular(inp, leer, poner) {
      var pend = null;
      inp.addEventListener('focus', function () { pend = snap(); });
      inp.addEventListener('input', function () { poner(inp.value); S.m.aprobado = null; guardarLuego(); estado0(); redibujar(); });
      inp.addEventListener('blur', function () {
        if (pend != null && snap() !== pend) { empujar(pend); estado(); }
        pend = null;
      });
      inp.value = leer();
      return inp;
    }
    function pintarBarra() {
      var b = R.barra;
      b.textContent = '';
      var o = obtener(S.sel);
      if (!o) { b.appendChild(el('span', { class: 'rm-nota', text: 'Toque una cavidad o un texto para editarlo. Arrastre para moverlo.' })); return; }
      var t = S.sel.t;
      function sub(txt, fn, cls, tit) { b.appendChild(boton(txt, fn, cls, tit)); }
      if (t === 'cav') {
        var inp = el('input', { type: 'text', 'aria-label': 'Etiqueta de la cavidad', maxlength: 12 });
        b.appendChild(vincular(inp, function () { return o.etiqueta; }, function (v) { o.etiqueta = v; }));
        if (S.m.estiloCavidad !== 'circulo') {
          sub('⟲ 90', function () { mutar(function () { o.rot = ((o.rot || 0) - 90) % 360; }); }, '', 'Girar 90° a la izquierda');
          sub('⟲ 15', function () { mutar(function () { o.rot = ((o.rot || 0) - 15) % 360; }); }, '', 'Girar 15° a la izquierda');
          sub('15 ⟳', function () { mutar(function () { o.rot = ((o.rot || 0) + 15) % 360; }); }, '', 'Girar 15° a la derecha');
          sub('90 ⟳', function () { mutar(function () { o.rot = ((o.rot || 0) + 90) % 360; }); }, '', 'Girar 90° a la derecha');
        }
        sub('Más chica', function () { mutar(function () { o.escala = r5(clamp((o.escala || 1) - 0.1, 0.3, 4)); }); });
        sub('Más grande', function () { mutar(function () { o.escala = r5(clamp((o.escala || 1) + 0.1, 0.3, 4)); }); });
        sub('Duplicar', function () {
          mutar(function () {
            var n = Object.assign({}, o, { id: idNuevo(S.m.cavidades, 'c'), x: clamp(o.x + 0.03, 0, 1), y: clamp(o.y + 0.04, 0, 1) });
            S.m.cavidades.push(n); S.sel = { t: 'cav', id: n.id };
          });
          pintarBarra();
        });
        sub('Borrar', function () { mutar(function () { S.m.cavidades = S.m.cavidades.filter(function (c) { return c !== o; }); S.sel = null; }); pintarBarra(); }, 'rm-pel');
      } else if (t === 'txt') {
        var ta = el('textarea', { 'aria-label': 'Texto' });
        b.appendChild(vincular(ta, function () { return o.texto; }, function (v) { o.texto = v; }));
        sub('Letra −', function () { mutar(function () { o.tam = clamp((o.tam || 14) - 1, 6, 120); }); });
        sub('Letra +', function () { mutar(function () { o.tam = clamp((o.tam || 14) + 1, 6, 120); }); });
        sub('Borrar', function () { mutar(function () { S.m.textos = S.m.textos.filter(function (x) { return x !== o; }); S.sel = null; }); pintarBarra(); }, 'rm-pel');
      } else if (t === 'pos') {
        b.appendChild(el('span', { class: 'rm-nota', text: 'Texto fijo de la hoja' }));
        sub('Letra −', function () { mutar(function () { o.tam = clamp(o.tam - 2, 6, 120); }); });
        sub('Letra +', function () { mutar(function () { o.tam = clamp(o.tam + 2, 6, 120); }); });
        sub('Volver a su lugar', function () {
          mutar(function () { var d = posDefecto()[S.sel.id]; o.x = d.x; o.y = d.y; o.tam = d.tam; });
        });
      }
    }

    /* ---------- panel de pasos ---------- */
    function pintarPasos() {
      var nombres = ['1 Fotos', '2 Patrón o placa del hot runner', '3 Ajustar', '4 Aprobar'];
      R.pasos.textContent = '';
      nombres.forEach(function (n, i) {
        R.pasos.appendChild(boton(n, function () { S.paso = i + 1; S.ordenando = false; pintarPasos(); pintarPanel(); redibujar(); }, S.paso === i + 1 ? 'rm-on' : ''));
      });
    }
    function pintarPanel() {
      var p = R.panel, y = p.scrollTop;
      p.textContent = '';
      [null, panel1, panel2, panel3, panel4][S.paso](p);
      p.scrollTop = y;
    }
    function pintarTodo() { pintarPasos(); pintarPanel(); pintarBarra(); estado(); botonesHist(); cargarImgs(); redibujar(); }

    function rango(etq, min, max, paso, valor, fmt, fn) {
      var sp = el('span', { text: etq + ': ' + fmt(valor) });
      var inp = el('input', { type: 'range', min: min, max: max, step: paso });
      inp.value = valor;
      inp.addEventListener('input', function () { var v = Number(inp.value); sp.textContent = etq + ': ' + fmt(v); fn(v, false); });
      inp.addEventListener('change', function () { fn(Number(inp.value), true); });
      return el('label', null, [sp, inp]);
    }
    function sel(etq, opciones, valor, fn) {
      var s = el('select');
      opciones.forEach(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (o[0] === valor) op.selected = true; s.appendChild(op); });
      s.addEventListener('change', function () { fn(s.value); });
      return el('label', null, [etq, s]);
    }
    function num(etq, valor, min, max, fn) {
      var i = el('input', { type: 'number', inputmode: 'numeric', min: min, max: max, step: 1 });
      i.value = valor;
      i.addEventListener('change', function () { var v = clamp(Math.round(Number(i.value)) || min, min, max); i.value = v; fn(v); });
      return el('label', null, [etq, i]);
    }

    /* ----- reciclar: copiar un road map parecido (de la app o de un archivo) y cambiar solo lo distinto ----- */
    var EXT_COPIA = '.roadmap.json';
    function aplicarReciclado(origen, desc) {
      if (!origen || typeof origen !== 'object' || !Array.isArray(origen.cavidades)) { aviso('Ese archivo no es un road map de la app', 5000); return; }
      var m = S.m, pn = m.pn, viejo = String(origen.pn || '').trim();
      var hay = m.cavidades.length || m.fondo.src || m.pieza.src || (m.textos || []).length;
      if (hay && !global.confirm('Esto reemplaza el road map de «' + pn + '» con una copia de ' + desc + '.\nDespués cambie solo las fotos o cavidades que sean distintas.\n\n¿Seguir?')) return;
      var o = JSON.parse(JSON.stringify(origen));
      delete o.clave;
      o.pn = pn;
      o.titulo = viejo && o.titulo ? String(o.titulo).split(viejo).join(pn) : 'Road Map ' + pn;
      o.aprobado = null; o.actualizado = hoyISO();
      o = completar(o);
      var base = opcionesBase();
      o.patron = Object.assign(base, o.patron || {});
      o.patron.sentido = Object.assign({}, base.sentido, o.patron.sentido || {});
      o.patron.area = Object.assign({}, base.area, o.patron.area || {});
      if (o.piezaOrig && !o.piezaAj) o.piezaAj = { quitar: true, tol: 25, color: 'original' };
      S.m = o; S.sel = null; S.hist = []; S.rehacer = []; S.cache = {}; S.im = {};
      S.paso = o.cavidades.length ? 3 : 1;
      guardarLuego(); pintarTodo();
      aviso('Road map copiado de ' + desc + '. Cambie solo lo que sea distinto y apruébelo.', 7000);
    }
    function panelReciclar(p) {
      var m = S.m, c = el('div', { class: 'rm-caja' });
      p.appendChild(el('h3', { text: 'Reciclar un road map parecido' }));
      c.appendChild(el('div', { class: 'rm-nota', text: 'Copia fotos, cavidades y textos de otro road map; después solo cambie lo distinto.' }));
      var s = el('select'); s.appendChild(el('option', { value: '', text: 'Cargando road maps guardados…' }));
      var usar = boton('Copiar este', function () {
        var o = lista[Number(s.value)];
        if (!o) { aviso('Escoja primero un road map de la lista'); return; }
        aplicarReciclado(o, 'la parte «' + o.pn + '»');
      }, 'rm-pri');
      usar.disabled = true;
      var lista = [];
      todosMapas().then(function (l) {
        lista = l.filter(function (x) { return x && x.clave !== normPN(m.pn) && (x.cavidades || []).length; })
          .sort(function (a, b) { return String(b.actualizado || '').localeCompare(String(a.actualizado || '')); });
        s.textContent = '';
        if (!lista.length) { s.appendChild(el('option', { value: '', text: 'No hay otros road maps guardados' })); return; }
        s.appendChild(el('option', { value: '', text: 'Escoja un road map (' + lista.length + ')' }));
        lista.forEach(function (x, i) { s.appendChild(el('option', { value: String(i), text: x.pn + ' · ' + (x.cavidades || []).length + ' cavidades' + (x.actualizado ? ' · ' + x.actualizado : '') })); });
        usar.disabled = false;
      }).catch(function () { s.textContent = ''; s.appendChild(el('option', { value: '', text: 'No se pudo leer la lista' })); });
      c.appendChild(el('label', null, ['De otro número de parte', s]));
      var inp = el('input', { type: 'file', accept: '.json,application/json' }); inp.style.display = 'none';
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0]; inp.value = '';
        if (!f) return;
        f.text().then(function (t) { var o; try { o = JSON.parse(t); } catch (e) { aviso('Ese archivo no es un road map de la app', 5000); return; } aplicarReciclado(o, 'el archivo «' + f.name + '»'); })
          .catch(function () { aviso('No se pudo leer el archivo', 5000); });
      });
      c.appendChild(el('div', { class: 'rm-fila' }, [usar,
        boton('Subir road map (archivo)', function () { inp.click(); }),
        boton('Guardar copia para reciclar', function () {
          var o = JSON.parse(JSON.stringify(S.m)); delete o.clave;
          bajar(new Blob([JSON.stringify(o)], { type: 'application/json' }), nombreBase(S.m) + EXT_COPIA);
          aviso('Copia descargada: súbala en otro road map con «Subir road map (archivo)»', 6000);
        }), inp]));
      p.appendChild(c);
    }

    /* ----- paso 1: fotos ----- */
    function panel1(p) {
      var m = S.m;
      panelReciclar(p);
      p.appendChild(el('h3', { text: 'Foto del molde (lado fijo)' }));
      var c1 = el('div', { class: 'rm-caja' });
      c1.appendChild(el('div', { class: 'rm-nota', text: m.fondo.src ? 'Foto lista.' : 'Foto desde el lado operador de la parte fija.' }));
      c1.appendChild(el('div', { class: 'rm-fila' }, [
        boton('Elegir foto', function () { ponerFoto('fondo', false); }),
        boton('Tomar foto', function () { ponerFoto('fondo', true); }),
        m.fondo.src ? boton('Quitar', function () { mutar(function () { m.fondo.src = null; }); cargarImgs(); pintarPanel(); }, 'rm-pel') : null
      ]));
      c1.appendChild(rango('Transparencia del fondo', 15, 100, 1, Math.round(m.fondo.opacidad * 100), function (v) { return v + ' %'; }, function (v, fin) {
        if (fin) { empujar(S._snapSlider); S._snapSlider = null; return; }
        if (S._snapSlider == null) S._snapSlider = snap();
        m.fondo.opacidad = v / 100; S.m.aprobado = null; guardarLuego(); estado0(); redibujar();
      }));
      c1.appendChild(el('div', { class: 'rm-nota', text: 'A la derecha la foto se ve más fuerte; a la izquierda, más clara.' }));
      p.appendChild(c1);

      p.appendChild(el('h3', { text: 'Foto de la pieza' }));
      var c2 = el('div', { class: 'rm-caja' });
      c2.appendChild(el('div', { class: 'rm-nota', text: m.piezaOrig ? 'Foto lista.' : 'Una foto de la pieza sola, de preferencia con fondo liso.' }));
      c2.appendChild(el('div', { class: 'rm-fila' }, [
        boton('Elegir foto', function () { ponerFoto('pieza', false); }),
        boton('Tomar foto', function () { ponerFoto('pieza', true); }),
        m.piezaOrig ? boton('Quitar', function () { mutar(function () { m.piezaOrig = null; m.pieza.src = null; }); cargarImgs(); pintarPanel(); }, 'rm-pel') : null
      ]));
      if (m.piezaOrig) {
        var aj = m.piezaAj;
        var chk = el('input', { type: 'checkbox', style: 'width:28px;height:28px' });
        chk.checked = !!aj.quitar;
        chk.addEventListener('change', function () { aj.quitar = chk.checked; reprocesarLuego(true); pintarPanel(); });
        c2.appendChild(el('label', { style: 'flex-direction:row;align-items:center;gap:10px' }, [chk, 'Quitar fondo']));
        if (aj.quitar) c2.appendChild(rango('Cuánto fondo quitar', 0, 100, 1, aj.tol, function (v) { return String(v); }, function (v) { aj.tol = v; reprocesarLuego(false); }));
        c2.appendChild(sel('Color de la pieza', [['original', 'Original'], ['morado', 'Morado'], ['azul', 'Azul'], ['gris', 'Gris']], aj.color, function (v) { aj.color = v; reprocesarLuego(true); }));
      }
      c2.appendChild(rango('Tamaño de la pieza', 3, 15, 0.5, Math.round(m.pieza.ancho * 1000) / 10, function (v) { return v + ' %'; }, function (v, fin) {
        if (fin) { empujar(S._snapSlider); S._snapSlider = null; return; }
        if (S._snapSlider == null) S._snapSlider = snap();
        m.pieza.ancho = v / 100; S.m.aprobado = null; guardarLuego(); estado0(); redibujar();
      }));
      p.appendChild(c2);
    }
    async function ponerFoto(cual, captura) {
      var archivo = await elegirArchivo(captura, R.raiz);
      if (!archivo) return;
      try {
        var c = await recortar(archivo, cual === 'fondo' ? 'Recortar foto del molde' : 'Recortar foto de la pieza');
        if (!c) return;
        empujar(snap());
        if (cual === 'fondo') {
          S.m.fondo.src = ajustarFondo(c).toDataURL('image/jpeg', 0.85);
        } else {
          S.m.piezaOrig = reducir(c, 600).toDataURL('image/jpeg', 0.92);
          S.m.piezaAj = { quitar: true, tol: 25, color: 'original' };
          await reprocesar();
        }
        cambio(); cargarImgs(); pintarPanel();
      } catch (e) { aviso('No se pudo usar la foto: ' + (e && e.message || e)); }
    }
    var COLORES = { original: null, morado: '#B48CFF', azul: '#4A90E2', gris: '#9AA0A6' };
    async function reprocesar() {
      var m = S.m;
      if (!m.piezaOrig) return;
      var aj = m.piezaAj || (m.piezaAj = { quitar: true, tol: 25, color: 'original' });
      var img = await cargarImg(m.piezaOrig), c = lienzo(img.naturalWidth, img.naturalHeight), x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      var id = x.getImageData(0, 0, c.width, c.height);
      if (aj.quitar) quitarFondo(id.data, c.width, c.height, aj.tol * 2.2);
      if (COLORES[aj.color]) tintar(id.data, COLORES[aj.color]);
      var caja = aj.quitar ? cajaOpaca(id.data, c.width, c.height, 8) : null;
      x.putImageData(id, 0, 0);
      var fin = c;
      if (caja) { fin = lienzo(caja.w, caja.h); fin.getContext('2d').drawImage(c, caja.x, caja.y, caja.w, caja.h, 0, 0, caja.w, caja.h); }
      m.pieza.src = fin.toDataURL('image/png');
      m.pieza.aspecto = r5(fin.height / fin.width);
    }
    function reprocesarLuego() {
      if (tPieza) global.clearTimeout(tPieza);
      tPieza = global.setTimeout(async function () {
        tPieza = null;
        try { await reprocesar(); } catch (e) { aviso('No se pudo procesar la pieza'); }
        S.m.aprobado = null; guardarLuego(); estado0(); cargarImgs();
      }, 150);
    }

    /* ----- paso 2: patrón ----- */
    var NUMERACIONES = [['zona', 'Por zona (zona 1 completa, luego zona 2…)'], ['columnas', 'Por columnas del molde'], ['filas', 'Por filas del molde'], ['reloj', 'A favor del reloj']];
    var confirmaProponer = null;
    function panel2(p) {
      var m = S.m, o = m.patron, s = o.sentido;
      function guardaOpc() { guardarLuego(); redibujar(); }
      p.appendChild(el('h3', { text: 'Desde la placa del hot runner' }));
      var cp = el('div', { class: 'rm-caja' });
      cp.appendChild(el('div', { class: 'rm-nota', text: 'Foto de la placa del fabricante (la que trae Z1, Z2… y TOP OF MOLD). La lee Gemini y acomoda cavidades y zonas solas.' }));
      cp.appendChild(el('div', { class: 'rm-fila' }, [
        boton('Elegir foto', function () { leerPlaca(false); }, 'rm-pri'),
        boton('Tomar foto', function () { leerPlaca(true); })
      ]));
      var chkE = el('input', { type: 'checkbox', style: 'width:28px;height:28px' });
      chkE.checked = m.placaEspejo !== false;
      chkE.addEventListener('change', function () {
        m.placaEspejo = chkE.checked; guardarLuego();
        if (m.placa) aplicarPlaca();
      });
      cp.appendChild(el('label', { style: 'flex-direction:row;align-items:center;gap:10px' }, [chkE, 'La placa es vista desde la boquilla (espejar)']));
      if (m.placa) cp.appendChild(boton('Volver a acomodar desde la placa', function () { aplicarPlaca(); }));
      p.appendChild(cp);
      p.appendChild(el('h3', { text: 'Zonas' }));
      var c = el('div', { class: 'rm-caja' });
      c.appendChild(el('div', { class: 'rm-fila' }, [
        num('Zonas a lo ancho', o.zonasCols, 1, 12, function (v) { o.zonasCols = v; o.nZonas = o.zonasCols * o.zonasFilas; o.ordenZonas = []; if (o.ordenZonasModo === 'manual') o.ordenZonasModo = 'filas'; guardaOpc(); pintarPanel(); }),
        num('Zonas a lo alto', o.zonasFilas, 1, 12, function (v) { o.zonasFilas = v; o.nZonas = o.zonasCols * o.zonasFilas; o.ordenZonas = []; if (o.ordenZonasModo === 'manual') o.ordenZonasModo = 'filas'; guardaOpc(); pintarPanel(); })
      ]));
      c.appendChild(el('div', { class: 'rm-fila' }, [
        num('Número de zonas', o.nZonas, 1, o.zonasCols * o.zonasFilas, function (v) { o.nZonas = v; o.ordenZonas = []; if (o.ordenZonasModo === 'manual') o.ordenZonasModo = 'filas'; guardaOpc(); pintarPanel(); }),
        num('Cavidades por zona', o.porZona, 1, 64, function (v) { o.porZona = v; guardaOpc(); pintarPanel(); })
      ]));
      c.appendChild(el('div', { class: 'rm-nota', text: 'Total: ' + (o.nZonas * o.porZona) + ' cavidades' }));
      p.appendChild(c);

      p.appendChild(el('h3', { text: 'Área útil del molde' }));
      var ca = el('div', { class: 'rm-caja' });
      var a = o.area;
      function pct(v) { return Math.round(v * 100) + ' %'; }
      ca.appendChild(rango('Desde la izquierda', 0, 50, 1, Math.round(a.x * 100), pct, function (v) { a.x = v / 100; a.w = Math.min(a.w, 1 - a.x); guardaOpc(); }));
      ca.appendChild(rango('Desde arriba', 0, 50, 1, Math.round(a.y * 100), pct, function (v) { a.y = v / 100; a.h = Math.min(a.h, 1 - a.y); guardaOpc(); }));
      ca.appendChild(rango('Ancho', 20, 100, 1, Math.round(a.w * 100), pct, function (v) { a.w = Math.min(v / 100, 1 - a.x); guardaOpc(); }));
      ca.appendChild(rango('Alto', 20, 100, 1, Math.round(a.h * 100), pct, function (v) { a.h = Math.min(v / 100, 1 - a.y); guardaOpc(); }));
      ca.appendChild(el('div', { class: 'rm-nota', text: 'El recuadro azul punteado de la vista previa es el área.' }));
      p.appendChild(ca);

      p.appendChild(el('h3', { text: 'Acomodo en cada zona' }));
      var cb = el('div', { class: 'rm-caja' });
      cb.appendChild(sel('Forma', [['rejilla', 'Rejilla (filas y columnas)'], ['circulo', 'Círculo']], o.acomodo, function (v) { o.acomodo = v; guardaOpc(); pintarPanel(); }));
      if (o.acomodo === 'rejilla') {
        cb.appendChild(el('div', { class: 'rm-fila' }, [
          num('Filas', o.filas, 1, 32, function (v) { o.filas = v; guardaOpc(); }),
          num('Columnas', o.cols, 1, 32, function (v) { o.cols = v; guardaOpc(); })
        ]));
      } else {
        cb.appendChild(num('Ángulo inicial (0 = arriba)', o.anguloIni, 0, 359, function (v) { o.anguloIni = v; guardaOpc(); }));
      }
      p.appendChild(cb);

      p.appendChild(el('h3', { text: 'Numeración' }));
      var cn = el('div', { class: 'rm-caja' });
      cn.appendChild(sel('Cómo se numera', NUMERACIONES, o.numeracion, function (v) { o.numeracion = v; guardaOpc(); pintarPanel(); }));
      {
        cn.appendChild(el('div', { class: 'rm-fila' }, [
          sel('Horizontal', [['izq-der', 'Izquierda a derecha'], ['der-izq', 'Derecha a izquierda']], s.h, function (v) { s.h = v; guardaOpc(); }),
          sel('Vertical', [['arr-abj', 'Arriba a abajo'], ['abj-arr', 'Abajo a arriba']], s.v, function (v) { s.v = v; guardaOpc(); })
        ]));
        cn.appendChild(sel('Giro (círculo y reloj)', [['horario', 'A favor del reloj'], ['antihorario', 'En contra del reloj']], s.giro, function (v) { s.giro = v; guardaOpc(); }));
      }
      if (o.numeracion === 'columnas' || o.numeracion === 'filas') {
        var esCol = o.numeracion === 'columnas';
        cn.appendChild(sel(esCol ? 'Recorrido de las columnas' : 'Recorrido de las filas', [
          ['igual', esCol ? 'Todas igual (cada columna en el mismo sentido)' : 'Todas igual (cada fila en el mismo sentido)'],
          ['zigzag', esCol ? 'En zigzag (una baja, la siguiente sube)' : 'En zigzag (una va, la siguiente vuelve)'],
          ['salteado', esCol ? 'Salteado entre columnas (1 en A, 2 en B, 3 en A…)' : 'Salteado entre filas (1 en la 1, 2 en la 2, 3 en la 1…)']
        ], o.recorrido || 'igual', function (v) { o.recorrido = v; guardaOpc(); }));
        var chkR = el('input', { type: 'checkbox', style: 'width:28px;height:28px' });
        chkR.checked = o.rotulosLineas !== false;
        chkR.addEventListener('change', function () { o.rotulosLineas = chkR.checked; guardaOpc(); });
        cn.appendChild(el('label', { style: 'flex-direction:row;align-items:center;gap:10px' }, [chkR, esCol ? 'Rótulo en cada columna («Columna A ↓ · H1 a H8»)' : 'Rótulo en cada fila («Fila 1 → · H1 a H8»)']));
      }
      if (o.numeracion === 'reloj') cn.appendChild(sel('Alrededor de', [['zona', 'El centro de cada zona'], ['molde', 'El centro del molde']], o.relojCentro, function (v) { o.relojCentro = v; guardaOpc(); }));
      if (o.numeracion === 'zona') {
        cn.appendChild(sel('Orden de las zonas', [['filas', 'Por filas del molde'], ['columnas', 'Por columnas del molde'], ['manual', 'Tocándolas en orden']], o.ordenZonasModo, function (v) {
          o.ordenZonasModo = v;
          if (v === 'manual' && o.ordenZonas.length !== o.nZonas) { S.ordenando = true; S.ordenTmp = []; }
          guardaOpc(); pintarPanel();
        }));
        if (S.ordenando) {
          cn.appendChild(el('div', { class: 'rm-nota', text: 'Toque las zonas en la vista previa, una por una, en el orden que quiera (van ' + S.ordenTmp.length + ' de ' + o.nZonas + ').' }));
          cn.appendChild(boton('Cancelar', function () { S.ordenando = false; o.ordenZonasModo = 'filas'; pintarPanel(); redibujar(); }));
        } else if (o.ordenZonasModo === 'manual') {
          cn.appendChild(boton('Volver a tocar las zonas', function () { S.ordenando = true; S.ordenTmp = []; pintarPanel(); redibujar(); }));
        }
      }
      cn.appendChild(el('div', { class: 'rm-fila' }, [
        el('label', null, ['Letra delante', vincularSimple(el('input', { type: 'text', maxlength: 4 }), o.letra, function (v) { o.letra = v; guardarLuego(); })]),
        num('Número inicial', o.inicio, 0, 9999, function (v) { o.inicio = v; guardaOpc(); })
      ]));
      p.appendChild(cn);

      p.appendChild(el('h3', { text: 'Cómo se ve cada cavidad' }));
      var cc = el('div', { class: 'rm-caja' });
      cc.appendChild(sel('Estilo', [['pieza', 'Imagen de la pieza'], ['circulo', 'Círculo con número']], m.estiloCavidad, function (v) { mutar(function () { m.estiloCavidad = v; }); pintarPanel(); pintarBarra(); }));
      if (m.estiloCavidad === 'pieza') cc.appendChild(sel('Etiqueta', [['derecha', 'A la derecha'], ['izquierda', 'A la izquierda'], ['centro', 'Encima de la pieza']], m.ladoEtiqueta, function (v) { mutar(function () { m.ladoEtiqueta = v; }); }));
      p.appendChild(cc);

      var bp = boton(confirmaProponer ? 'Toque otra vez para reemplazar' : 'Proponer', function () {
        var hay = m.cavidades.length > 0 || m.textos.some(function (t) { return t.auto; });
        if (hay && !confirmaProponer) {
          confirmaProponer = global.setTimeout(function () { confirmaProponer = null; if (S && S.paso === 2) pintarPanel(); }, 4000);
          pintarPanel(); return;
        }
        if (confirmaProponer) { global.clearTimeout(confirmaProponer); confirmaProponer = null; }
        proponer();
      }, 'rm-pri');
      p.appendChild(bp);
      p.appendChild(el('div', { class: 'rm-nota', text: 'Reemplaza las cavidades y los textos «Zona N» y «Columna». Los demás textos se quedan.' }));
    }
    function vincularSimple(inp, valor, fn) {
      inp.value = valor;
      inp.addEventListener('input', function () { fn(inp.value); });
      return inp;
    }
    // aplica m.placa (ya leída) al road map, sin gastar otra lectura
    function aplicarPlaca() {
      var m = S.m;
      if (!m.placa) return;
      var r;
      try { r = patronDePlaca(m.placa, { espejo: m.placaEspejo !== false, tamZona: estilo().zona.tam }); }
      catch (e) { aviso('No se pudo leer la placa: ' + (e && e.message || e), 6000); return; }
      var hay = m.cavidades.length > 0 || m.textos.some(function (t) { return t.auto; });
      if (hay && !global.confirm('Esto reemplaza las cavidades y los textos «Zona». ¿Seguir?')) { pintarPanel(); return; }
      mutar(function () {
        m.cavidades = r.cavidades;
        m.textos = m.textos.filter(function (t) { return !t.auto; });
        r.textos.forEach(function (t) { t.id = idNuevo(m.textos, 't'); m.textos.push(t); });
        m.leyenda = r.leyenda;
        m.estiloCavidad = 'pieza';
        S.sel = null;
      });
      aviso(r.resumen + ' Revíselo en el paso 3.', 7000);
      pintarBarra(); pintarPanel();
    }
    async function leerPlaca(captura) {
      if (!app || typeof app.gemini !== 'function') { aviso('Para leer la placa se necesita la llave de Gemini (Ajustes)', 6000); return; }
      var archivo = await elegirArchivo(captura, R.raiz);
      if (!archivo) return;
      var m = S.m;
      try {
        aviso('Leyendo la placa con Gemini…', 60000);
        var url = global.URL.createObjectURL(archivo), c;
        try {
          var img = await cargarImg(url), l = lienzo(img.naturalWidth, img.naturalHeight), x = l.getContext('2d');
          x.fillStyle = '#fff'; x.fillRect(0, 0, l.width, l.height); x.drawImage(img, 0, 0);
          c = reducir(l, 2000);
        } finally { global.URL.revokeObjectURL(url); }
        var blob = await new Promise(function (res, rej) { c.toBlob(function (b) { b ? res(b) : rej(new Error('No se pudo preparar la foto')); }, 'image/jpeg', 0.9); });
        var texto = await app.gemini([{ mime: 'image/jpeg', blob: blob }], INSTR_PLACA, { temperature: 0, responseMimeType: 'application/json', modelo: 'gemini-2.5-pro' });
        var lectura = app.parsearJSON(texto);
        if (S.m !== m) return;
        m.placa = lectura; guardarLuego();
        aplicarPlaca();
      } catch (e) { aviso('No se pudo leer la placa: ' + (e && e.message || e), 6000); }
    }
    function proponer() {
      var m = S.m, o = m.patron;
      var r = generarPatron(Object.assign({}, o, { tamZona: estilo().zona.tam }));
      mutar(function () {
        m.cavidades = r.cavidades;
        m.textos = m.textos.filter(function (t) { return !t.auto; });
        r.textos.forEach(function (t) { t.id = idNuevo(m.textos, 't'); m.textos.push(t); });
        m.leyenda = r.leyenda;
        S.sel = null;
      });
      aviso('Propuesta lista: ' + r.cavidades.length + ' cavidades. Ajústelas en el paso 3.');
      pintarBarra();
    }

    /* ----- paso 3: ajustar ----- */
    function panel3(p) {
      var m = S.m;
      p.appendChild(el('div', { class: 'rm-nota', text: 'En la vista previa: arrastre para mover; toque una cavidad o un texto para cambiarlo, girarlo, duplicarlo o borrarlo.' }));
      p.appendChild(el('div', { class: 'rm-fila' }, [
        boton('+ Cavidad', function () {
          mutar(function () {
            var L = m.patron.letra == null ? '' : m.patron.letra, mx = 0;
            m.cavidades.forEach(function (c) { var n = parseInt(String(c.etiqueta).replace(/\D+/g, ''), 10); if (n > mx) mx = n; });
            var n = { id: idNuevo(m.cavidades, 'c'), etiqueta: L + (mx + 1), x: 0.5, y: 0.5, rot: 0, escala: 1 };
            m.cavidades.push(n); S.sel = { t: 'cav', id: n.id };
          });
          pintarBarra();
        }),
        boton('+ Texto', function () {
          mutar(function () {
            var n = { id: idNuevo(m.textos, 't'), texto: 'Manifold', x: 0.5, y: 0.5, tam: estilo().zona.tam };
            m.textos.push(n); S.sel = { t: 'txt', id: n.id };
          });
          pintarBarra();
        })
      ]));
      p.appendChild(el('div', { class: 'rm-nota', text: 'Use «+ Texto» para Manifold, Sprue y lo que haga falta. Una cavidad de repuesto: «+ Cavidad» y cámbiele la etiqueta.' }));
      p.appendChild(el('h3', { text: 'Textos de la hoja' }));
      var cx = el('div', { class: 'rm-caja' });
      cx.appendChild(el('label', null, ['Título', vincular(el('input', { type: 'text' }), function () { return m.titulo; }, function (v) { m.titulo = v; })]));
      cx.appendChild(el('label', null, ['Vista', vincular(el('textarea', { rows: 2 }), function () { return m.vista; }, function (v) { m.vista = v; })]));
      cx.appendChild(el('label', null, ['Leyenda', vincular(el('textarea', { rows: 3 }), function () { return m.leyenda; }, function (v) { m.leyenda = v; })]));
      var fe = el('input', { type: 'date' });
      fe.value = m.actualizado || '';
      var pendF = null;
      fe.addEventListener('focus', function () { pendF = snap(); });
      fe.addEventListener('change', function () { m.actualizado = fe.value; cambio(); if (pendF != null) { empujar(pendF); pendF = null; } });
      cx.appendChild(el('label', null, ['Fecha de «Actualizado»', fe]));
      p.appendChild(cx);
      p.appendChild(el('div', { class: 'rm-nota', text: 'El título, la vista, la leyenda y «Actualizado» también se pueden arrastrar en la vista previa.' }));
    }

    /* ----- paso 4: aprobar ----- */
    function panel4(p) {
      var m = S.m;
      p.appendChild(el('div', { class: 'rm-caja' }, [
        el('div', { text: m.cavidades.length + ' cavidades · ' + m.textos.length + ' textos' }),
        el('div', { class: 'rm-nota', text: m.aprobado ? 'Aprobado el ' + fechaCorta(m.aprobado) + '.' : 'Cambios sin aprobar.' })
      ]));
      p.appendChild(boton(m.aprobado ? 'Aprobar de nuevo' : 'Aprobar y generar', async function () {
        var hoy = hoyISO();
        S.m.aprobado = hoy; S.m.actualizado = hoy;
        await guardarYa();
        estado(); redibujar();
        aviso('Aprobado. Ya puede bajar el PowerPoint o la imagen.');
      }, 'rm-pri'));
      if (m.aprobado) {
        p.appendChild(el('div', { class: 'rm-fila' }, [
          boton('PowerPoint', async function (e) {
            var b = e.currentTarget;
            if (!global.RoadmapPPT || !global.RoadmapPPT.generar) { aviso('El generador de PowerPoint no está disponible en esta versión'); return; }
            b.disabled = true;
            try { bajar(await global.RoadmapPPT.generar(S.m), nombreBase(S.m) + '.pptx'); }
            catch (er) { aviso('No se pudo crear el PowerPoint: ' + (er && er.message || er), 6000); }
            b.disabled = false;
          }, 'rm-pri'),
          boton('Imagen PNG', async function (e) {
            var b = e.currentTarget;
            b.disabled = true;
            try { bajar(await generarPNG(S.m), nombreBase(S.m) + '.png'); }
            catch (er) { aviso('No se pudo crear la imagen: ' + (er && er.message || er), 6000); }
            b.disabled = false;
          }, 'rm-pri')
        ]));
        p.appendChild(el('div', { class: 'rm-nota', text: 'Estos dos archivos también se guardan solos en la carpeta ROAD MAP de la validación.' }));
      } else {
        p.appendChild(el('div', { class: 'rm-nota', text: 'Al aprobar se pone la fecha de hoy en «Actualizado». Si cambia algo después, hay que aprobar otra vez.' }));
      }
    }

    /* ---------- abrir / cerrar ---------- */
    function cerrar() {
      if (!abierto) return;
      guardarYa();
      if (tDibujo) { global.cancelAnimationFrame(tDibujo); tDibujo = null; }
      if (tPieza) { global.clearTimeout(tPieza); tPieza = null; }
      if (R.ro) R.ro.disconnect();
      global.removeEventListener('resize', alCambiarTam);
      if (R.raiz && R.raiz.parentNode) R.raiz.parentNode.removeChild(R.raiz);
      R = {}; S = null; abierto = false;
    }
    function alCambiarTam() { redibujar(); }

    function construir() {
      var raiz = el('div', { id: 'rm-raiz' });
      R.raiz = raiz;
      R.est = el('span', { class: 'rm-est no', text: 'Cambios sin aprobar' });
      R.guardar = boton('', guardarAhora); R.guardar.title = 'Guardar información'; R.guardar.textContent = Logica.etiquetaGuardar(sucioG, recienG);
      R.undo = boton('↶ Deshacer', deshacer); R.redo = boton('Rehacer ↷', rehacer);
      raiz.appendChild(el('div', { class: 'rm-top' }, [
        boton('✕ Cerrar', global.Secciones && global.Secciones.cerrarA ? global.Secciones.cerrarA(cerrar) : cerrar),
        el('div', { class: 'rm-tit', text: 'Road map · ' + S.m.pn }),
        R.est, R.guardar, R.undo, R.redo
      ]));
      if (global.Secciones) { var sec = global.Secciones.barra('roadmap', S.m.pn, cerrar, ''); sec.style.cssText = 'flex:none;padding:6px 10px;background:#1a1f2b;border-bottom:1px solid rgba(255,255,255,.1)'; raiz.appendChild(sec); }
      R.cv = el('canvas');
      R.barra = el('div', { class: 'rm-barra' });
      R.pasos = el('div', { class: 'rm-pasos' });
      R.panel = el('div', { class: 'rm-panel' });
      raiz.appendChild(el('div', { class: 'rm-cuerpo' }, [
        el('div', { class: 'rm-izq' }, [el('div', { class: 'rm-lienzo' }, [R.cv]), R.barra]),
        el('div', { class: 'rm-der' }, [R.pasos, R.panel])
      ]));
      doc.body.appendChild(raiz);
      engancharLienzo();
      global.addEventListener('resize', alCambiarTam);
      if (global.ResizeObserver) { R.ro = new global.ResizeObserver(alCambiarTam); R.ro.observe(R.cv); }
    }

    Roadmap.init = function (a) {
      app = a || null;
      // llegaron cambios de otro aparato (o se cargó/borró un libro archivado)
      global.addEventListener('ldp:datos', function (ev) {
        var b = ev.detail && ev.detail.bases;
        if (!b || b.indexOf('ldp-roadmap') < 0 || !abierto || !S) return;
        if (sucioG || tGuardar) { aviso('Llegaron cambios de otro aparato; guarde y vuelva a abrir para verlos', 6000); return; }
        var pn = S.m.pn; S = null; cerrar(); Roadmap.abrir(pn);
      });
    };
    Roadmap.guardarAhora = guardarAhora;
    Roadmap.abrir = async function (pn) {
      pn = String(pn == null ? '' : pn).trim();
      if (!pn) { aviso('Escriba primero el número de parte'); return; }
      if (abierto) return;
      abierto = true; sucioG = false; recienG = false;
      if (!cssPuesto) { var st = doc.createElement('style'); st.textContent = CSS; doc.head.appendChild(st); cssPuesto = true; }
      var m = null;
      try { m = await leerMapa(pn); } catch (e) { aviso(e && e.message || 'No se pudo abrir el road map'); }
      if (m) { delete m.clave; m = completar(m); } else m = completar(nuevoMapa(pn, hoyISO(), posDefecto()));
      var base = opcionesBase();
      m.patron = Object.assign(base, m.patron || {});
      m.patron.sentido = Object.assign({}, base.sentido, m.patron.sentido || {});
      m.patron.area = Object.assign({}, base.area, m.patron.area || {});
      if (m.piezaOrig && !m.piezaAj) m.piezaAj = { quitar: true, tol: 25, color: 'original' };
      S = { m: m, paso: 1, sel: null, hist: [], rehacer: [], im: {}, cache: {}, ordenando: false, ordenTmp: [], ptr: null, cajas: [], dpr: 1 };
      construir();
      S.paso = m.cavidades.length ? 3 : 1;
      pintarTodo();
    };

    Roadmap.archivosPara = async function (pn) {
      try {
        var rec = await leerMapa(pn);
        if (!rec || !rec.aprobado) return [];
        delete rec.clave;
        var m = completar(rec), out = [], base = nombreBase(m);
        if (global.RoadmapPPT && global.RoadmapPPT.generar) {
          try { out.push({ nombre: base + '.pptx', blob: await global.RoadmapPPT.generar(m) }); } catch (e) { /* sin pptx */ }
        }
        try { out.push({ nombre: base + '.png', blob: await generarPNG(m) }); } catch (e) { /* sin png */ }
        return out;
      } catch (e) { return []; }
    };
  })();
  else {
    Roadmap.init = function () {};
    Roadmap.abrir = function () { return Promise.resolve(); };
    Roadmap.archivosPara = function () { return Promise.resolve([]); };
  }

  if (global) global.Roadmap = Roadmap;
  if (typeof module !== 'undefined' && module.exports) module.exports = { logica: Logica };
})(typeof window !== 'undefined' ? window : null);
