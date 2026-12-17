// Revisar pantallas: capturas de la pantalla de la máquina (puntos 1. Máquina … 9. Cámara de Validación).
// Dos revisiones: (1) capturas repetidas, sin internet (huella de imagen); (2) árbol de menús (menú principal › submenú › sub-submenú)
// leído con Gemini, para avisar qué botones no tienen captura. Nada se borra solo.
// JS puro, sin dependencias. Exporta window.Pantallas (y module.exports en Node, solo la lógica pura en .logica).
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  var NIVELES = ['menu', 'submenu', 'subsubmenu'];
  var MAX_BOTONES = 30;
  var LOTE = 8;
  var EPS_HASH = 3;   // diferencia mínima (de 255) para contar un bit: así el ruido en zonas planas no lo cambia
  var UMBRAL = { igual64: 4, igual256: 16, igualMad: 3, igualCelda: 40, igualColor: 8, parecida64: 10 };

  // ---- huella de imagen ----
  // Reduce un arreglo RGBA (w×h) a tw×th en gris, promediando cada casilla.
  function reducir(rgba, w, h, tw, th) {
    var out = new Float32Array(tw * th);
    for (var j = 0; j < th; j++) {
      var y0 = Math.floor(j * h / th), y1 = Math.max(y0 + 1, Math.floor((j + 1) * h / th));
      for (var i = 0; i < tw; i++) {
        var x0 = Math.floor(i * w / tw), x1 = Math.max(x0 + 1, Math.floor((i + 1) * w / tw));
        var s = 0, n = 0;
        for (var y = y0; y < y1 && y < h; y++) {
          for (var x = x0; x < x1 && x < w; x++) {
            var p = (y * w + x) * 4;
            s += 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]; n++;
          }
        }
        out[j * tw + i] = n ? s / n : 0;
      }
    }
    return out;
  }
  // dHash: compara cada casilla con su vecina de la derecha. gris = (cols+1)×filas → cols×filas bits.
  function dhash(gris, cols, filas) {
    var tw = cols + 1, b = '';
    for (var j = 0; j < filas; j++) for (var i = 0; i < cols; i++) b += gris[j * tw + i + 1] - gris[j * tw + i] > EPS_HASH ? '1' : '0';
    return b;
  }
  function hamming(a, b) {
    if (!a || !b || a.length !== b.length) return Infinity;
    var d = 0;
    for (var i = 0; i < a.length; i++) if (a.charCodeAt(i) !== b.charCodeAt(i)) d++;
    return d;
  }
  // Huella completa: h64 (9×8), h256 (17×16), g (gris 32×32 como números 0..255 redondeados) y color medio.
  function huella(rgba, w, h) {
    var g9 = reducir(rgba, w, h, 9, 8), g17 = reducir(rgba, w, h, 17, 16), g32 = reducir(rgba, w, h, 32, 32);
    var r = 0, g = 0, b = 0, n = w * h;
    for (var p = 0; p < n * 4; p += 4) { r += rgba[p]; g += rgba[p + 1]; b += rgba[p + 2]; }
    var gg = []; for (var i = 0; i < g32.length; i++) gg.push(Math.round(g32[i]));
    return { h64: dhash(g9, 8, 8), h256: dhash(g17, 16, 16), g: gg, color: [r / n, g / n, b / n] };
  }
  function difGris(a, b) {
    if (!a || !b || a.length !== b.length) return { mad: Infinity, celda: Infinity };
    var s = 0, mx = 0;
    for (var i = 0; i < a.length; i++) { var d = Math.abs(a[i] - b[i]); s += d; if (d > mx) mx = d; }
    return { mad: s / a.length, celda: mx };
  }
  function difColor(a, b) {
    if (!a || !b) return Infinity;
    return (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;
  }
  // 'igual' | 'parecida' | null
  function comparar(f1, f2) {
    var d64 = hamming(f1.h64, f2.h64);
    if (d64 > UMBRAL.parecida64) return null;
    var d256 = hamming(f1.h256, f2.h256), dg = difGris(f1.g, f2.g), dc = difColor(f1.color, f2.color);
    if (d64 <= UMBRAL.igual64 && d256 <= UMBRAL.igual256 && dg.mad <= UMBRAL.igualMad && dg.celda <= UMBRAL.igualCelda && dc <= UMBRAL.igualColor) return 'igual';
    return 'parecida';
  }
  function unir(padre, a) { while (padre[a] !== a) { padre[a] = padre[padre[a]]; a = padre[a]; } return a; }
  // items: [{id, f}] → [{tipo:'iguales'|'parecidas', ids:[...]}]. Primero grupos de iguales; luego las parecidas
  // se agrupan usando un solo representante por grupo de iguales (para no mezclar la misma imagen en dos listas).
  function agruparRepetidas(items) {
    var n = items.length, p = [], i, j;
    for (i = 0; i < n; i++) p.push(i);
    var rel = {};
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
      var c = comparar(items[i].f, items[j].f);
      if (c) rel[i + '|' + j] = c;
      if (c === 'igual') p[unir(p, i)] = unir(p, j);
    }
    var gr = {}, grupos = [];
    for (i = 0; i < n; i++) { var r = unir(p, i); (gr[r] = gr[r] || []).push(i); }
    var reps = [];
    Object.keys(gr).forEach(function (k) {
      var m = gr[k]; reps.push(m[0]);
      if (m.length > 1) grupos.push({ tipo: 'iguales', ids: m.map(function (x) { return items[x].id; }) });
    });
    var q = {}, a, b;
    reps.forEach(function (x) { q[x] = x; });
    for (a = 0; a < reps.length; a++) for (b = a + 1; b < reps.length; b++) {
      var x = Math.min(reps[a], reps[b]), y = Math.max(reps[a], reps[b]);
      if (rel[x + '|' + y]) q[unir(q, x)] = unir(q, y);
    }
    var cl = {};
    reps.forEach(function (x) { var r = unir(q, x); (cl[r] = cl[r] || []).push(x); });
    Object.keys(cl).forEach(function (k) {
      if (cl[k].length > 1) grupos.push({ tipo: 'parecidas', ids: cl[k].map(function (x) { return items[x].id; }) });
    });
    return grupos;
  }

  // ---- respuesta de Gemini ----
  function entero(v) {
    if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) v = parseInt(v, 10);
    return (typeof v === 'number' && isFinite(v) && Math.floor(v) === v) ? v : null;
  }
  function cajaValida(c) {
    if (!Array.isArray(c) || c.length !== 4) return null;
    for (var i = 0; i < 4; i++) if (typeof c[i] !== 'number' || !isFinite(c[i]) || c[i] < 0 || c[i] > 1000) return null;
    if (c[0] >= c[2] || c[1] >= c[3]) return null;
    return c.slice();
  }
  function filaValida(f) {
    if (!f || NIVELES.indexOf(f.nivel) < 0) return null;
    var n = entero(f.botones);
    if (n === null || n < 1 || n > MAX_BOTONES) return null;
    var a = entero(f.activo);
    if (a !== null && (a < 1 || a > n)) a = null;
    var cajas = [];
    if (Array.isArray(f.cajas) && f.cajas.length === n) for (var i = 0; i < n; i++) cajas.push(cajaValida(f.cajas[i]));
    else for (var k = 0; k < n; k++) cajas.push(null);
    return { nivel: f.nivel, botones: n, activo: a, cajas: cajas, nota: typeof f.nota === 'string' ? f.nota : '' };
  }
  // Valida una imagen de la respuesta → {filas, titulo, seguro} o null
  function lecturaValida(im) {
    if (!im || typeof im !== 'object') return null;
    var filas = [], vistos = {};
    (Array.isArray(im.filas) ? im.filas : []).forEach(function (f) {
      var v = filaValida(f);
      if (v && !vistos[v.nivel]) { vistos[v.nivel] = true; filas.push(v); }
    });
    var nulo = filas.some(function (f) { return f.activo === null; });
    return {
      filas: filas,
      titulo: typeof im.titulo_pantalla === 'string' ? im.titulo_pantalla.trim() : '',
      seguro: im.seguro === true && !nulo
    };
  }
  // obj = JSON de Gemini; n = cuántas imágenes se mandaron → arreglo de n (lectura o null)
  function validarRespuesta(obj, n) {
    var out = [], i;
    for (i = 0; i < n; i++) out.push(null);
    var lista = obj && Array.isArray(obj.imagenes) ? obj.imagenes : [];
    lista.forEach(function (im, pos) {
      var idx = entero(im && im.i);
      if (idx === null) idx = pos + 1;
      if (idx >= 1 && idx <= n && !out[idx - 1]) out[idx - 1] = lecturaValida(im);
    });
    return out;
  }

  // ---- árbol de menús ----
  function filaDe(l, nivel) { for (var i = 0; i < l.filas.length; i++) if (l.filas[i].nivel === nivel) return l.filas[i]; return null; }
  function faltan(n, vistos) { var o = []; for (var k = 1; k <= n; k++) if (!vistos[k]) o.push(k); return o; }
  function claveDe(l) {
    var m = filaDe(l, 'menu'), s = filaDe(l, 'submenu'), ss = filaDe(l, 'subsubmenu');
    return [m ? m.activo : null, s ? s.activo : null, ss ? ss.activo : null];
  }
  function normTitulo(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  }
  // lecturas: [{id, nombre, filas, titulo, seguro}]
  function construirArbol(lecturas) {
    var menu = { n: 0, vistos: {} }, ramas = {}, incompletas = [], porClave = {};
    lecturas.forEach(function (l) {
      var m = filaDe(l, 'menu'), s = filaDe(l, 'submenu'), ss = filaDe(l, 'subsubmenu');
      if (!m) { incompletas.push({ id: l.id, motivo: 'No se vio la fila del menú principal' }); return; }
      if (m.botones > menu.n) menu.n = m.botones;
      if (m.activo === null) { incompletas.push({ id: l.id, motivo: 'No se distingue el menú activo' }); return; }
      menu.vistos[m.activo] = true;
      var r = ramas[m.activo] = ramas[m.activo] || { nSub: 0, vistos: {}, hijos: {} };
      if (!s) return;
      if (s.botones > r.nSub) r.nSub = s.botones;
      if (s.activo === null) { incompletas.push({ id: l.id, motivo: 'No se distingue el submenú activo' }); return; }
      r.vistos[s.activo] = true;
      var h = r.hijos[s.activo] = r.hijos[s.activo] || { nSS: 0, vistos: {} };
      if (!ss) return;
      if (ss.botones > h.nSS) h.nSS = ss.botones;
      if (ss.activo === null) { incompletas.push({ id: l.id, motivo: 'No se distingue el sub-submenú activo' }); return; }
      h.vistos[ss.activo] = true;
    });
    var nodos = Object.keys(ramas).map(Number).sort(function (a, b) { return a - b; }).map(function (m) {
      var r = ramas[m];
      return {
        m: m, nSub: r.nSub, faltan: faltan(r.nSub, r.vistos),
        hijos: Object.keys(r.hijos).map(Number).sort(function (a, b) { return a - b; }).filter(function (s) { return r.hijos[s].nSS > 0; }).map(function (s) {
          var h = r.hijos[s];
          return { s: s, nSS: h.nSS, faltan: faltan(h.nSS, h.vistos) };
        })
      };
    });
    return { menus: { n: menu.n, faltan: faltan(menu.n, menu.vistos) }, nodos: nodos, incompletas: incompletas };
  }

  // Repetidas lógicas: misma clave (menú, submenú, sub-submenú) en 2+ capturas seguras, salvo si el título de pantalla difiere.
  function repetidasLogicas(lecturas) {
    var por = {}, out = [];
    lecturas.forEach(function (l) {
      if (!l.seguro) return;
      var c = claveDe(l);
      if (c[0] === null) return;
      (por[c.join('.')] = por[c.join('.')] || []).push(l);
    });
    Object.keys(por).forEach(function (k) {
      var g = por[k];
      if (g.length < 2) return;
      var cubos = {}, claves = [];
      g.forEach(function (l) { var t = normTitulo(l.titulo); if (!cubos[t]) { cubos[t] = []; claves.push(t); } cubos[t].push(l); });
      var conTitulo = claves.filter(function (t) { return t !== ''; });
      var grupos = [];
      if (conTitulo.length <= 1) grupos.push(g);
      else conTitulo.forEach(function (t) { grupos.push(cubos[t]); });
      grupos.forEach(function (gr) {
        if (gr.length > 1) out.push({ clave: k.split('.').map(function (x) { return x === 'null' ? null : Number(x); }), ids: gr.map(function (l) { return l.id; }) });
      });
    });
    return out;
  }

  // ¿Gemini ubica al menos dos de estas capturas en posiciones (menú, submenú, sub-submenú) distintas? lecturas: [{id, filas, ...}]
  function posicionesDistintas(ids, lecturas) {
    var por = {}, vistas = {};
    lecturas.forEach(function (l) { por[l.id] = l; });
    (ids || []).forEach(function (id) {
      var l = por[id]; if (!l) return;
      var c = claveDe(l); if (c[0] === null) return;
      vistas[c.join('.')] = true;
    });
    return Object.keys(vistas).length > 1;
  }

  // Caja del botón k de la fila `nivel`, en una captura cuya ruta coincide: ruta = [] | [menu] | [menu, submenu]
  function buscarIcono(lecturas, nivel, ruta, k) {
    var mejor = null;
    for (var i = 0; i < lecturas.length; i++) {
      var l = lecturas[i], fila = filaDe(l, nivel);
      if (!fila || !fila.cajas[k - 1]) continue;
      var m = filaDe(l, 'menu'), s = filaDe(l, 'submenu');
      if (ruta.length >= 1 && !(m && m.activo === ruta[0])) continue;
      if (ruta.length >= 2 && !(s && s.activo === ruta[1])) continue;
      var c = { id: l.id, caja: fila.cajas[k - 1], seguro: !!l.seguro };
      if (c.seguro) return c;
      if (!mejor) mejor = c;
    }
    return mejor;
  }

  // Lista plana de lo que falta, con dónde sacar cada icono
  function listaFaltantes(lecturas, arbol) {
    var out = [];
    function iconos(nivel, ruta, ks) { return ks.map(function (k) { return { n: k, icono: buscarIcono(lecturas, nivel, ruta, k) }; }); }
    if (arbol.menus.faltan.length) out.push({ nivel: 'menu', ruta: [], padre: null, faltan: iconos('menu', [], arbol.menus.faltan) });
    arbol.nodos.forEach(function (nd) {
      if (nd.faltan.length) out.push({ nivel: 'submenu', ruta: [nd.m], padre: [{ nivel: 'menu', ruta: [], n: nd.m, icono: buscarIcono(lecturas, 'menu', [], nd.m) }], faltan: iconos('submenu', [nd.m], nd.faltan) });
      nd.hijos.forEach(function (h) {
        if (h.faltan.length) out.push({
          nivel: 'subsubmenu', ruta: [nd.m, h.s],
          padre: [{ nivel: 'menu', ruta: [], n: nd.m, icono: buscarIcono(lecturas, 'menu', [], nd.m) },
                  { nivel: 'submenu', ruta: [nd.m], n: h.s, icono: buscarIcono(lecturas, 'submenu', [nd.m], h.s) }],
          faltan: iconos('subsubmenu', [nd.m, h.s], h.faltan)
        });
      });
    });
    return out;
  }

  // Nombre de un botón por su posición: ruta [1,2] + n 3 → «1.2.3»
  function etiquetaPos(ruta, n) { return (ruta || []).concat([n]).join('.'); }
  // Todo lo que falta con la numeración del árbol: ['1.2', '1.5', '3.1.4']
  function etiquetasFaltantes(lista) {
    var out = [];
    lista.forEach(function (it) { it.faltan.forEach(function (x) { out.push(etiquetaPos(it.ruta, x.n)); }); });
    out.sort(function (a, b) {
      var pa = a.split('.').map(Number), pb = b.split('.').map(Number);
      for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
        var d = (pa[i] === undefined ? -1 : pa[i]) - (pb[i] === undefined ? -1 : pb[i]);
        if (d) return d;
      }
      return 0;
    });
    return out;
  }

  // Las que no tienen menú conservan su nombre (si antes quedó «sin-ubicar-…», se le quita).
  function sinPrefijo(n) { return String(n || '').replace(/^(sin-ubicar-)+/, ''); }
  function extDe(n) { var m = /(\.[A-Za-z0-9]{1,5})$/.exec(String(n || '')); return m ? m[1] : ''; }
  // Nombre de cada captura por su lugar en el árbol: 1.1.1, 1.2, 3… (+ «-a», «-b» si la misma clave tiene páginas con distinto título).
  // No ubicadas (seguro false o activo null): conservan el nombre que tenían (sin el viejo «sin-ubicar-»).
  // lecturas: [{id, nombre, filas, titulo, seguro}] en el orden de las capturas → [{id, nombre, nuevo, clave}]
  function nombresPorArbol(lecturas) {
    var out = [], grupos = {}, orden = [];
    lecturas.forEach(function (l) {
      var c = claveDe(l), it = { id: l.id, nombre: l.nombre, nuevo: null, clave: null, ext: extDe(l.nombre), tit: normTitulo(l.titulo) };
      out.push(it);
      if (!l.seguro || c[0] === null) { it.nuevo = sinPrefijo(l.nombre); return; }
      var partes = [c[0]];
      if (c[1] !== null) { partes.push(c[1]); if (c[2] !== null) partes.push(c[2]); }
      it.clave = partes.join('.');
      if (!grupos[it.clave]) { grupos[it.clave] = []; orden.push(it.clave); }
      grupos[it.clave].push(it);
    });
    orden.forEach(function (k) {
      var g = grupos[k], tits = [];
      g.forEach(function (it) { if (it.tit !== '' && tits.indexOf(it.tit) < 0) tits.push(it.tit); });
      g.forEach(function (it) {
        var suf = '';
        if (tits.length > 1) {
          var p = it.tit === '' ? 0 : tits.indexOf(it.tit);
          suf = '-' + (p < 26 ? String.fromCharCode(97 + p) : 'p' + (p + 1));
        }
        it.nuevo = k + suf + it.ext;
      });
    });
    return out.map(function (it) { return { id: it.id, nombre: it.nombre, nuevo: it.nuevo, clave: it.clave }; });
  }

  // Hueco en el orden: capturas tomadas recorriendo los menús en orden. Si una captura X cae en la misma posición que la anterior P (o la siguiente S)
  // del mismo padre y el índice P+1 no lo tiene nadie (y S está en P+2 o más, o no hay S), Gemini leyó mal el botón activo: X pasa a P+1.
  // lecs: [{id, filas, titulo, seguro, ...}] en el orden de toma → copia en el mismo orden; las reubicadas llevan corregida:true y filas ajustadas.
  function corregirPorOrden(lecs) {
    var info = [], occ = {}, ultimo = {};
    function nivelFinal(c) { return c[2] !== null ? 2 : (c[1] !== null ? 1 : 0); }
    lecs.forEach(function (l) {
      var c = claveDe(l), o = null;
      if (l.seguro && c[0] !== null) {
        var d = nivelFinal(c);
        o = { d: d, idx: c[d], padre: d + '|' + c.slice(0, d).join('.'), tit: normTitulo(l.titulo) };
        (occ[o.padre] = occ[o.padre] || {})[o.idx] = true;
      }
      info.push(o);
    });
    var nuevoIdx = {};
    function mismoTit(a, b) { return a === '' || b === '' || a === b; }
    for (var i = 0; i < lecs.length; i++) {
      var x = info[i]; if (!x) continue;
      var P = ultimo[x.padre] || null, S = null;
      for (var j = i + 1; j < lecs.length; j++) if (info[j] && info[j].padre === x.padre) { S = info[j]; break; }
      var libre = P && !occ[x.padre][P.idx + 1], nuevo = null;
      if (P && libre && mismoTit(x.tit, P.tit)) {
        if (x.idx === P.idx && (!S || S.idx >= P.idx + 2)) nuevo = P.idx + 1;
        else if (S && x.idx === S.idx && S.idx >= P.idx + 2 && mismoTit(x.tit, S.tit)) nuevo = P.idx + 1;
      }
      if (nuevo !== null) { occ[x.padre][nuevo] = true; nuevoIdx[i] = nuevo; ultimo[x.padre] = { idx: nuevo, tit: x.tit }; }
      else ultimo[x.padre] = { idx: x.idx, tit: x.tit };
    }
    return lecs.map(function (l, i) {
      if (nuevoIdx[i] === undefined) return l;
      var d = info[i].d, niv = ['menu', 'submenu', 'subsubmenu'][d], copia = {};
      Object.keys(l).forEach(function (k) { copia[k] = l[k]; });
      copia.filas = l.filas.map(function (f) {
        if (f.nivel !== niv) return f;
        var g = {}; Object.keys(f).forEach(function (k) { g[k] = f[k]; }); g.activo = nuevoIdx[i]; return g;
      });
      copia.corregida = true;
      return copia;
    });
  }

  function sinExt(n) { n = String(n || ''); var e = extDe(n); return e ? n.slice(0, n.length - e.length) : n; }
  function cmpRegistros(a, b) { return ((a.orden - b.orden) || (a.id - b.id)); }
  // Capturas repetidas para «Verificar y nombrar»: solo cuentan los grupos 'logica' (misma posición según Gemini); 'iguales'/'parecidas' de imagen no cuentan (pueden ser submenús distintos).
  // En cada grupo (los que comparten alguna captura se unen) la primera por (orden, id) es la original. → {idRepetida: idOriginal}
  function repetidasDe(grupos, registros) {
    var padre = {}, por = {}, de = {};
    registros.forEach(function (r) { padre[r.id] = r.id; });
    function raiz(a) { while (padre[a] !== a) { padre[a] = padre[padre[a]]; a = padre[a]; } return a; }
    (grupos || []).forEach(function (g) {
      if (!g || g.tipo !== 'logica') return; // criterio de Miguel: repetida = mismo menú/submenú según Gemini, no por la imagen
      var ids = (g.ids || []).filter(function (id) { return padre[id] !== undefined; });
      for (var i = 1; i < ids.length; i++) padre[raiz(ids[i])] = raiz(ids[0]);
    });
    registros.forEach(function (r) { var k = raiz(r.id); (por[k] = por[k] || []).push(r); });
    Object.keys(por).forEach(function (k) {
      var m = por[k].slice().sort(cmpRegistros);
      for (var i = 1; i < m.length; i++) de[m[i].id] = m[0].id;
    });
    return de;
  }
  // Marcas (verde/rojo) y nombres nuevos. registros: [{id, nombre, orden}]; nombres: salida de nombresPorArbol (de las NO repetidas);
  // nulos: {id:true} de las que no se pudieron leer (sin marca). Las repetidas se llaman «<nombre de su original> repetida» (+ « 2», « 3»…).
  // → { marcas: {id:{estado:'ok'|'repetida'|null, de?}}, cambios: [{id, nombre}] }
  function marcasDe(grupos, registros, nombres, nulos) {
    var de = repetidasDe(grupos, registros), nuevoDe = {}, porId = {}, marcas = {}, cambios = [], cont = {};
    (nombres || []).forEach(function (n) { if (n && n.nuevo) nuevoDe[n.id] = n.nuevo; });
    registros.forEach(function (r) { porId[r.id] = r; });
    registros.slice().sort(cmpRegistros).forEach(function (r) {
      var o = de[r.id];
      if (o === undefined) {
        marcas[r.id] = { estado: (nulos && nulos[r.id]) ? null : 'ok' };
        if (nuevoDe[r.id] && nuevoDe[r.id] !== r.nombre) cambios.push({ id: r.id, nombre: nuevoDe[r.id] });
        return;
      }
      cont[o] = (cont[o] || 0) + 1;
      var base = sinExt(nuevoDe[o] || porId[o].nombre), nuevo = base + ' repetida' + (cont[o] > 1 ? ' ' + cont[o] : '') + extDe(r.nombre);
      marcas[r.id] = { estado: 'repetida', de: o };
      if (nuevo !== r.nombre) cambios.push({ id: r.id, nombre: nuevo });
    });
    return { marcas: marcas, cambios: cambios };
  }

  // Franja de la imagen que se manda a Gemini: solo la barra de botones de menú (fracciones del ancho/alto de la foto original)
  var RECORTE_MENU = { x0: 0, y0: 0, x1: 1, y1: 0.30 };
  var VERSION_LECTURA = 2; // las lecturas hechas con la imagen completa (sin v:2) ya no valen
  function lecturaVigente(l) { return !!l && l.v === VERSION_LECTURA; }
  // Las cajas vienen 0-1000 sobre la imagen RECORTADA [ymin,xmin,ymax,xmax]; se pasan a 0-1000 sobre la imagen completa. Devuelve filas nuevas.
  function cajasACompleta(filas, rec) {
    rec = rec || RECORTE_MENU;
    function cv(c) {
      if (!c) return c;
      return [rec.y0 * 1000 + c[0] * (rec.y1 - rec.y0), rec.x0 * 1000 + c[1] * (rec.x1 - rec.x0), rec.y0 * 1000 + c[2] * (rec.y1 - rec.y0), rec.x0 * 1000 + c[3] * (rec.x1 - rec.x0)];
    }
    return (filas || []).map(function (f) {
      var g = {}; Object.keys(f).forEach(function (k) { g[k] = f[k]; });
      g.cajas = (f.cajas || []).map(cv);
      return g;
    });
  }
  // Repetidas = fotos cuyo nombre nuevo (sin extensión) es IGUAL al de otra. Las «sin-ubicar» no se comparan.
  // nombres: salida de nombresPorArbol de TODAS las capturas → grupos [{tipo:'logica', ids}] (para repetidasDe/marcasDe)
  function gruposPorNombre(nombres) {
    var por = {}, orden = [];
    (nombres || []).forEach(function (n) {
      if (!n || !n.nuevo || n.clave === null || n.clave === undefined) return;
      var ex = extDe(n.nombre), k = (ex && n.nuevo.slice(-ex.length) === ex) ? n.nuevo.slice(0, n.nuevo.length - ex.length) : n.nuevo;   // quita solo la extensión del archivo ("1.1" sin extensión no se corta)
      if (!por[k]) { por[k] = []; orden.push(k); }
      por[k].push(n.id);
    });
    return orden.filter(function (k) { return por[k].length > 1; }).map(function (k) { return { tipo: 'logica', ids: por[k] }; });
  }

  var INSTR = 'Cada imagen es SOLO la barra de botones de navegación (franja superior de la pantalla) del panel de una máquina de inyección de plástico (por ejemplo, control Selogica de Arburg). ' +
    'La barra tiene filas de botones con iconos sin texto, de arriba a abajo: una fila de modo (botones de modo, que no son navegación), la fila de MENÚ PRINCIPAL, debajo una fila de SUBMENÚ, y a veces una fila de SUB-SUBMENÚ. ' +
    'Para CADA imagen devuelve las filas de navegación que se vean. Cuenta SOLO botones de navegación con icono; no cuentes indicadores de estado, luces, valores ni botones de acción sueltos. ' +
    'En cada fila, el botón ACTIVO es el que se ve resaltado (amarillo, verde, o más oscuro/hundido) frente a sus vecinos. Numere los botones de izquierda a derecha empezando en 1. ' +
    'Si no se distingue cuál es el activo, pon "activo": null y "seguro": false. Si hay un título de la pantalla visible, cópialo en "titulo_pantalla" (si no, ""). ' +
    'Cada caja de botón es [ymin,xmin,ymax,xmax] en una escala de 0 a 1000 sobre esa imagen recortada; da una caja por botón, en el mismo orden. ' +
    'Responde SOLO JSON con esta forma: {"imagenes":[{"i":1,"filas":[{"nivel":"menu","botones":6,"activo":2,"cajas":[[0,0,0,0]],"nota":""}],"titulo_pantalla":"","seguro":true}]}. ' +
    'Los niveles son "menu", "submenu" y "subsubmenu". Si en una imagen no hay filas de botones de navegación, devuelve "filas":[] para esa imagen.';
  function instruccionLote(nombres) {
    var l = nombres.map(function (n, i) { return 'imagen ' + (i + 1) + ' = ' + n; }).join('; ');
    return INSTR + ' Las imágenes llegan en este orden: ' + l + '. Usa "i" con ese número.';
  }

  /* ---- Arburg por color: el botón accionado se ve hundido (bisel invertido) ---- */
  var ARBURG = { W: 962, H: 770, FILAS: [57, 116, 176], X0: 32, PASO: 58.9, UMBRAL: 25 };
  // lum: función (x,y)→luminosidad, o arreglo RGBA (ancho w; puede traer solo la franja de arriba). Devuelve 3 filas × 13 biseles
  // (borde de arriba − borde de abajo de cada botón: normal ≈ +70, hundido ≈ −70, vacío ≈ 0).
  function biselDe(lum, w, h) {
    var sx = w / ARBURG.W, sy = h / ARBURG.H, f = lum;
    if (typeof lum !== 'function') {
      f = function (x, y) {
        var i = (y * w + x) * 4;
        return (lum[i] + lum[i + 1] + lum[i + 2]) / 3;
      };
    }
    function L(x, y) { x = Math.max(0, Math.min(w - 1, Math.round(x * sx))); y = Math.max(0, Math.round(y * sy)); return f(x, y); }
    return ARBURG.FILAS.map(function (cy) {
      var fila = [];
      for (var k = 0; k < 13; k++) {
        var cx = ARBURG.X0 + ARBURG.PASO * k, t = 0, b = 0, n = 0;
        for (var x = cx - 18; x <= cx + 18; x += 2) { t += L(x, cy - 26) + L(x, cy - 25); b += L(x, cy + 24) + L(x, cy + 25); n += 2; }
        fila.push(Math.round((t - b) / n));
      }
      return fila;
    });
  }
  // ¿Es pantalla Arburg? Firma de la fila de grupos: un solo botón hundido entre los 4 primeros, el 5.º en relieve y nada más a la derecha.
  // Las fotos de otras máquinas no la cumplen: se dejan con su nombre, sin marca.
  function esArburg(filas) {
    var a = (filas && filas[0]) || [], U = ARBURG.UMBRAL, hund = [];
    if (a.length < 13) return false;
    for (var k = 0; k < 4; k++) { if (a[k] > U) return false; if (a[k] < -U) hund.push(k); }
    if (hund.length !== 1 || !(a[4] > U)) return false;
    for (var j = 5; j < 13; j++) if (Math.abs(a[j]) > U) return false;
    return true;
  }
  // filas: salida de biselDe → {nombre:'1.1.1', seguro, cuentas:[nA,nB,nC]} (cuentas = botones presentes por fila)
  function nombrePorBisel(filas) {
    var partes = [], cuentas = [0, 0, 0], seguro = true;
    for (var r = 0; r < 3; r++) {
      var cel = (filas && filas[r]) || [], ult = -1, act = [];
      cel.forEach(function (v, k) { if (Math.abs(v) > ARBURG.UMBRAL) ult = k; });
      if (ult < 0) { if (r === 0) seguro = false; break; }
      cuentas[r] = ult + 1;
      cel.slice(0, ult + 1).forEach(function (v, k) { if (v < -ARBURG.UMBRAL) act.push(k + 1); });
      if (act.length !== 1) { seguro = false; break; }
      partes.push(act[0]);
    }
    return { nombre: partes.join('.'), seguro: seguro, cuentas: cuentas };
  }
  function cmpEtiqueta(a, b) {
    var pa = a.split('.').map(Number), pb = b.split('.').map(Number);
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var d = (pa[i] === undefined ? -1 : pa[i]) - (pb[i] === undefined ? -1 : pb[i]);
      if (d) return d;
    }
    return 0;
  }
  // lecturas: [{nombre:'1.1.1', cuentas:[nA,nB,nC]}] de capturas seguras → ['1.2', '1.1.3'] lo que no tiene foto
  // (por cada grupo visto: sus nB menús; por cada menú visto: sus nC submenús; un menú sin ninguna foto se reporta solo como a.b)
  function faltantesPorBisel(lecturas) {
    var vistos = {}, nB = {}, nC = {}, grupos = {};
    (lecturas || []).forEach(function (l) {
      if (!l || !l.nombre) return;
      var p = String(l.nombre).split('.'), c = l.cuentas || [0, 0, 0];
      vistos[p.join('.')] = true;
      grupos[p[0]] = true;
      nB[p[0]] = Math.max(nB[p[0]] || 0, c[1] || 0);
      if (p.length >= 2) nC[p[0] + '.' + p[1]] = Math.max(nC[p[0] + '.' + p[1]] || 0, c[2] || 0);
    });
    var prefijos = {};
    Object.keys(vistos).forEach(function (n) {
      var p = n.split('.');
      for (var i = 1; i <= p.length; i++) prefijos[p.slice(0, i).join('.')] = true;
    });
    var out = [];
    Object.keys(grupos).forEach(function (a) {
      for (var b = 1; b <= (nB[a] || 0); b++) {
        var kb = a + '.' + b;
        if (!prefijos[kb]) { out.push(kb); continue; }
        for (var c = 1; c <= (nC[kb] || 0); c++) if (!prefijos[kb + '.' + c]) out.push(kb + '.' + c);
      }
    });
    return out.sort(cmpEtiqueta);
  }

  var Logica = {
    ARBURG: ARBURG, esArburg: esArburg, biselDe: biselDe, nombrePorBisel: nombrePorBisel, faltantesPorBisel: faltantesPorBisel,
    UMBRAL: UMBRAL, MAX_BOTONES: MAX_BOTONES, LOTE: LOTE, reducir: reducir, dhash: dhash, hamming: hamming, huella: huella, comparar: comparar,
    agruparRepetidas: agruparRepetidas, validarRespuesta: validarRespuesta, lecturaValida: lecturaValida, construirArbol: construirArbol,
    repetidasLogicas: repetidasLogicas, posicionesDistintas: posicionesDistintas, buscarIcono: buscarIcono, listaFaltantes: listaFaltantes, instruccionLote: instruccionLote, normTitulo: normTitulo,
    RECORTE_MENU: RECORTE_MENU, VERSION_LECTURA: VERSION_LECTURA, lecturaVigente: lecturaVigente, cajasACompleta: cajasACompleta, gruposPorNombre: gruposPorNombre,
    etiquetaPos: etiquetaPos, etiquetasFaltantes: etiquetasFaltantes, nombresPorArbol: nombresPorArbol,
    repetidasDe: repetidasDe, marcasDe: marcasDe, corregirPorOrden: corregirPorOrden,
    etiquetaGuardar: function (sucio, reciente) { return sucio ? '💾 Guardar •' : (reciente ? '💾 Guardado ✓' : '💾 Guardar'); }
  };

  /* =================== Pantalla (solo en el navegador) =================== */
  var Pantallas = (function () {
    if (!global || !global.document) return { init: function () {}, revisar: function () {}, verificar: function () { return Promise.resolve(null); }, guardarAhora: function () { return Promise.resolve(false); }, logica: Logica };

    var doc = global.document;
    var app = null, raiz = null, cuerpo = null, cssPuesto = false, dbp = null;
    var estado = null, urls = [], pestana = 'faltantes', corriendo = false, parar = false, tok = 0;

    var CSS = '' +
      '#pa-raiz{position:fixed;inset:0;z-index:140;display:none;flex-direction:column;background:linear-gradient(160deg,#f8f5ef 0%,#efeadf 100%);color:#1f2430;font-family:system-ui,"Segoe UI",Roboto,sans-serif;font-size:16px}' +
      '#pa-raiz *{box-sizing:border-box}' +
      '.pa-cab{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 16px;background:rgba(255,255,255,.92);border-bottom:1px solid rgba(15,23,42,.08)}' +
      '.pa-cab h2{margin:0;font-size:21px;font-weight:600;flex:1 1 200px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.pa-btn{min-height:44px;min-width:44px;padding:0 16px;border-radius:14px;border:1px solid rgba(15,23,42,.12);background:#fff;color:#1f2430;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation}' +
      '.pa-btn.prim{background:#2a5db0;color:#fff;border-color:#2a5db0}.pa-btn.rojo{background:#b3261e;color:#fff;border-color:#b3261e}.pa-btn[disabled]{opacity:.5;cursor:default}' +
      '.pa-aviso{margin:0;padding:10px 16px;background:#fff6dc;border-bottom:1px solid #e8d9a3;font-size:15px}' +
      '.pa-tabs{display:flex;gap:8px;padding:10px 16px 0}' +
      '.pa-tab{min-height:44px;padding:0 18px;border-radius:12px 12px 0 0;border:1px solid rgba(15,23,42,.12);border-bottom:none;background:#e7e2d6;font:inherit;font-weight:600;cursor:pointer}' +
      '.pa-tab.on{background:#fff}' +
      '.pa-prog{padding:8px 16px;display:flex;align-items:center;gap:12px;font-size:15px}' +
      '.pa-cuerpo{flex:1;overflow:auto;padding:12px 16px 40px;background:#fff;margin:0 16px 16px;border-radius:0 12px 12px 12px;border:1px solid rgba(15,23,42,.08)}' +
      '.pa-fila{padding:10px 0;border-bottom:1px solid rgba(15,23,42,.08);display:flex;flex-wrap:wrap;align-items:center;gap:8px;line-height:1.5}' +
      '.pa-ico{display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border-radius:10px;background:#eef1f6;border:1px solid rgba(15,23,42,.12);font-weight:700}' +
      '.pa-ico img{height:44px;width:auto;max-width:96px;object-fit:contain;border-radius:6px;background:#fff}' +
      '.pa-sin{color:#6b7280;font-weight:400;font-size:14px}' +
      '.pa-ok{color:#1b7a3a;font-weight:600}' +
      '.pa-grupo{margin:12px 0;padding:10px;border:1px solid rgba(15,23,42,.12);border-radius:14px;background:#fbfaf6}' +
      '.pa-grupo h3{margin:0 0 8px;font-size:17px}' +
      '.pa-mini{display:flex;flex-wrap:wrap;gap:12px}' +
      '.pa-m{display:flex;flex-direction:column;gap:4px;width:180px}' +
      '.pa-m img{width:180px;height:120px;object-fit:contain;background:#222;border-radius:8px;cursor:zoom-in}' +
      '.pa-m label{display:flex;align-items:center;gap:8px;min-height:44px;font-size:14px;word-break:break-all}' +
      '.pa-m input{width:24px;height:24px;flex:none}' +
      '.pa-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}' +
      '.pa-zoom{position:fixed;inset:0;z-index:150;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;padding:12px}' +
      '.pa-zoom img{max-width:100%;max-height:100%}' +
      '.pa-pie{margin-top:16px;color:#6b7280;font-size:13px;text-align:center}';

    function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
    function toast(m, ms) { try { app.toast(m, ms); } catch (e) { /* nada */ } }

    /* ---- IndexedDB propia ---- */
    function abrirDb() {
      if (dbp) return dbp;
      dbp = new Promise(function (ok, no) {
        var q = global.indexedDB.open('ldp-pantallas', 1);
        q.onupgradeneeded = function () { var d = q.result; if (!d.objectStoreNames.contains('lecturas')) d.createObjectStore('lecturas'); if (!d.objectStoreNames.contains('huellas')) d.createObjectStore('huellas'); };
        q.onsuccess = function () { ok(q.result); };
        q.onerror = function () { dbp = null; no(q.error); };
      });
      return dbp;
    }
    function dbOp(store, modo, fn) {
      return abrirDb().then(function (d) {
        return new Promise(function (ok, no) {
          var t = d.transaction(store, modo), r = fn(t.objectStore(store));
          t.oncomplete = function () { if (modo === 'readwrite' && global.Sync) global.Sync.pronto(); ok(r && r.result); }; t.onerror = t.onabort = function () { no(t.error); };
        });
      });
    }
    function dbGet(s, k) { return dbOp(s, 'readonly', function (o) { return o.get(k); }).catch(function () { return undefined; }); }
    function dbPut(s, k, v) { return dbOp(s, 'readwrite', function (o) { return o.put(v, k); }).catch(function () { /* sin guardar */ }); }
    function dbDel(s, k) { return dbOp(s, 'readwrite', function (o) { return o.delete(k); }).catch(function () { /* nada */ }); }
    function dbLimpiarPrefijo(prefijo) {
      return abrirDb().then(function (d) {
        return Promise.all(['lecturas', 'huellas'].map(function (s) {
          return new Promise(function (ok) {
            var t = d.transaction(s, 'readwrite'), os = t.objectStore(s), q = os.openCursor();
            q.onsuccess = function () { var c = q.result; if (c) { if (String(c.key).indexOf(prefijo) === 0) c.delete(); c.continue(); } };
            t.oncomplete = t.onerror = t.onabort = function () { ok(); };
          });
        }));
      }).catch(function () { /* nada */ });
    }

    /* ---- imágenes ---- */
    function cargarImg(blob) {
      return new Promise(function (ok, no) {
        var u = URL.createObjectURL(blob), im = new Image();
        im.onload = function () { URL.revokeObjectURL(u); ok(im); };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error('No se pudo abrir la imagen')); };
        im.src = u;
      });
    }
    // Nombre de la captura por el color del botón hundido (sin Gemini). null si no es pantalla Arburg (otra proporción o sin la firma).
    function leerPorColor(blob) {
      return cargarImg(blob).then(function (im) {
        var W = im.naturalWidth || im.width, H = im.naturalHeight || im.height;
        if (!W || !H || W < 300) return null;
        var razon = (W / H) / (ARBURG.W / ARBURG.H);
        if (razon < 0.97 || razon > 1.03) return null;
        var c = lienzo(W, H), x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0);
        var franja = Math.min(H, Math.ceil(216 * H / ARBURG.H) + 1);
        var d = x.getImageData(0, 0, W, franja);
        var filas = biselDe(d.data, W, H);
        return esArburg(filas) ? nombrePorBisel(filas) : null;
      });
    }
    function lienzo(w, h) { var c = doc.createElement('canvas'); c.width = w; c.height = h; return c; }
    function huellaDe(blob) {
      return cargarImg(blob).then(function (im) {
        var c = lienzo(256, 256), x = c.getContext('2d', { willReadFrequently: true });
        x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256);
        x.drawImage(im, 0, 0, 256, 256);
        var d = x.getImageData(0, 0, 256, 256);
        return huella(d.data, 256, 256);
      });
    }
    // Recorta la franja de menús (RECORTE_MENU) y la manda con buena resolución (hasta 1600 px de ancho, JPEG 0.9)
    function reducirJpeg(blob) {
      return cargarImg(blob).then(function (im) {
        var W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, R = RECORTE_MENU;
        var sx = R.x0 * W, sy = R.y0 * H, sw = Math.max(1, (R.x1 - R.x0) * W), sh = Math.max(1, (R.y1 - R.y0) * H), k = Math.min(1, 1000 / sw);
        var c = lienzo(Math.max(1, Math.round(sw * k)), Math.max(1, Math.round(sh * k)));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
        return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('No se pudo reducir la imagen')); }, 'image/jpeg', 0.85); });
      });
    }
    var cacheImg = {};
    function imgDe(r) { if (!cacheImg[r.id]) cacheImg[r.id] = cargarImg(r.blob); return cacheImg[r.id]; }
    // Recorta el icono (caja 0..1000) con un poco de margen → data URL
    function recorteIcono(r, caja) {
      return imgDe(r).then(function (im) {
        var W = im.naturalWidth || im.width, H = im.naturalHeight || im.height;
        var y0 = caja[0] / 1000 * H, x0 = caja[1] / 1000 * W, y1 = caja[2] / 1000 * H, x1 = caja[3] / 1000 * W;
        var mx = (x1 - x0) * 0.12, my = (y1 - y0) * 0.12;
        x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my); x1 = Math.min(W, x1 + mx); y1 = Math.min(H, y1 + my);
        var sw = Math.max(1, x1 - x0), sh = Math.max(1, y1 - y0), k = Math.min(1, 96 / Math.max(sw, sh));
        var c = lienzo(Math.max(1, Math.round(sw * k)), Math.max(1, Math.round(sh * k)));
        c.getContext('2d').drawImage(im, x0, y0, sw, sh, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', 0.85);
      });
    }

    /* ---- lectura con Gemini ---- */
    function hayLlave() { try { return !!(global.localStorage.getItem('ldp.gemini.key') || '').trim(); } catch (e) { return true; } }
    function prefijo(st) { st = st || estado; return st.pn + '|' + st.item + '|'; }

    function leerLote(lote) {
      return Promise.all(lote.map(function (r) { return reducirJpeg(r.blob); })).then(function (blobs) {
        var partes = blobs.map(function (b) { return { mime: 'image/jpeg', blob: b }; });
        return app.gemini(partes, instruccionLote(lote.map(function (r) { return r.nombre; })), { temperature: 0.1, responseMimeType: 'application/json', thinkingConfig: { thinkingBudget: 0 } });   // sin «pensar»: mucho más rápido
      }).then(function (t) {
        var o;
        try { o = app.parsearJSON(t); } catch (e) { var er = new Error('No se pudo entender la respuesta de Gemini'); er.parseo = true; throw er; }
        return validarRespuesta(o, lote.length).map(function (l) { return l ? { filas: cajasACompleta(l.filas), titulo: l.titulo, seguro: l.seguro } : l; });
      });
    }
    // st: estado de trabajo (por omisión el de «Revisar pantallas»; «Verificar» trae el suyo, sin pantalla)
    async function guardarLectura(r, lec, st) {
      st = st || estado;
      var v = { v: VERSION_LECTURA, filas: lec.filas, titulo: lec.titulo, seguro: lec.seguro, nombre: r.nombre, fecha: new Date().toISOString() };
      st.lecturas[r.id] = v;
      pendG++; recienG = false; refrescarG();
      try { await dbPut('lecturas', prefijo(st) + r.id, v); } finally { pendG--; refrescarG(); }
    }
    // botón «Guardar»: las lecturas se guardan al momento; esto vuelve a escribirlas todas y espera la confirmación
    var botonG = null, pendG = 0, recienG = false, recienT = null;
    function refrescarG() { if (botonG && botonG.isConnected) botonG.textContent = Logica.etiquetaGuardar(pendG > 0, recienG); }
    function guardarAhora() {
      if (!estado) return Promise.resolve(false);
      var pre = prefijo(), lecs = estado.lecturas;
      return dbOp('lecturas', 'readwrite', function (o) {
        Object.keys(lecs).forEach(function (id) { o.put(lecs[id], pre + id); });
        return null;
      }).then(function () {
        recienG = true; clearTimeout(recienT);
        recienT = setTimeout(function () { recienG = false; refrescarG(); }, 3000);
        refrescarG(); toast('Guardado ✓', 2500); return true;
      }).catch(function (e) { refrescarG(); toast('No se pudo guardar: ' + ((e && e.message) || e), 5000); return false; });
    }
    // avisa el avance: en «Revisar pantallas» con su barra; en «Verificar» con el texto que recibe alProgreso
    function prog(st, hechas, total, txt) {
      if (st.alProgreso) { st.alProgreso(hechas === null ? null : (txt || 'Leyendo ' + hechas + ' de ' + total + '…')); return; }
      if (st === estado) pintarProgreso(hechas, total);
    }
    function repintar(st) { if (st === estado && !st.alProgreso) pintar(); }
    async function leerTodo(miTok, st) {
      st = st || estado;
      var pend = st.registros.filter(function (r) { return !st.lecturas[r.id]; });
      var total = st.registros.length, hechas = total - pend.length, fallos = 0;
      corriendo = true; parar = false; prog(st, hechas, total);
      try {
        var lotes = [];
        for (var i = 0; i < pend.length; i += LOTE) lotes.push(pend.slice(i, i + LOTE));
        var sig = 0;
        async function unLote(lote) {
          var res = null;
          try { res = await leerLote(lote); }
          catch (e) {
            if (!e.parseo) throw e;
            res = [];                                            // la respuesta no se entendió: reintentar de una en una
            for (var j = 0; j < lote.length && !parar; j++) {
              try { res.push((await leerLote([lote[j]]))[0]); } catch (e2) { if (!e2.parseo) throw e2; res.push(null); }
            }
          }
          for (var k = 0; k < lote.length; k++) {
            if (miTok !== tok) return;
            if (res[k]) await guardarLectura(lote[k], res[k], st); else fallos++;
          }
          hechas += lote.length; prog(st, Math.min(hechas, total), total); repintar(st);
        }
        async function trabajador() {               // 3 pedidos a Gemini a la vez
          while (sig < lotes.length && !parar && miTok === tok) { var l = lotes[sig++]; await unLote(l); }
        }
        await Promise.all([trabajador(), trabajador(), trabajador()]);
      } catch (e) {
        var m = (e && e.message) || String(e);
        if (m.indexOf('Falta la llave') < 0) toast(m, 8000);
        st.errorLectura = m.indexOf('Falta la llave') >= 0 ? 'sinllave' : m;
      }
      corriendo = false;
      if (miTok === tok) { st.sinLeer = fallos; prog(st, null); repintar(st); }
    }

    /* ---- huellas (sin internet) ---- */
    async function calcularHuellas(miTok, st) {
      st = st || estado;
      for (var i = 0; i < st.registros.length && miTok === tok; i++) {
        var r = st.registros[i];
        if (st.huellas[r.id]) continue;
        var f = await dbGet('huellas', prefijo(st) + r.id);
        if (!f) { try { f = await huellaDe(r.blob); await dbPut('huellas', prefijo(st) + r.id, f); } catch (e) { f = null; } }
        if (f) st.huellas[r.id] = f;
        if (i % 6 === 5) {
          if (st.alProgreso) st.alProgreso('Comparando ' + (i + 1) + ' de ' + st.registros.length + '…');
          else { st.msgHuellas = 'Comparando ' + (i + 1) + ' de ' + st.registros.length + '…'; repintar(st); }
          await new Promise(function (ok) { setTimeout(ok, 0); });
        }
      }
      if (miTok === tok) { st.msgHuellas = ''; st.gruposImg = agruparRepetidas(st.registros.filter(function (r) { return st.huellas[r.id]; }).map(function (r) { return { id: r.id, f: st.huellas[r.id] }; })); repintar(st); }
    }

    /* ---- pantalla ---- */
    function ponerCss() {
      if (cssPuesto) return; cssPuesto = true;
      var s = doc.createElement('style'); s.textContent = CSS; doc.head.appendChild(s);
    }
    function crear() {
      if (raiz) return;
      ponerCss();
      raiz = el('div'); raiz.id = 'pa-raiz';
      var cab = el('div', 'pa-cab');
      var b = el('button', 'pa-btn', '← Cerrar'); b.id = 'pa-cerrar'; b.addEventListener('click', cerrar);
      cab.appendChild(b);
      var h = el('h2', '', ''); h.id = 'pa-titulo'; cab.appendChild(h);
      var rl = el('button', 'pa-btn', 'Leer todo de nuevo'); rl.id = 'pa-relee'; rl.addEventListener('click', releer); cab.appendChild(rl);
      botonG = el('button', 'pa-btn', Logica.etiquetaGuardar(false, false)); botonG.type = 'button'; botonG.id = 'pa-guardar'; botonG.setAttribute('aria-label', 'Guardar información'); botonG.addEventListener('click', guardarAhora); cab.appendChild(botonG);
      raiz.appendChild(cab);
      var av = el('p', 'pa-aviso', 'Revisión automática: confirme en la máquina antes de dar por completo.'); raiz.appendChild(av);
      var tabs = el('div', 'pa-tabs');
      [['faltantes', 'Faltantes'], ['repetidas', 'Repetidas']].forEach(function (t) {
        var x = el('button', 'pa-tab', t[1]); x.dataset.t = t[0];
        x.addEventListener('click', function () { pestana = t[0]; pintar(); });
        tabs.appendChild(x);
      });
      raiz.appendChild(tabs);
      var pg = el('div', 'pa-prog'); pg.id = 'pa-prog'; pg.style.display = 'none'; raiz.appendChild(pg);
      cuerpo = el('div', 'pa-cuerpo'); raiz.appendChild(cuerpo);
      doc.body.appendChild(raiz);
    }
    function pintarProgreso(hechas, total) {
      var pg = doc.getElementById('pa-prog'); if (!pg) return;
      pg.textContent = '';
      if (hechas === null || hechas === undefined) { pg.style.display = 'none'; return; }
      pg.style.display = 'flex';
      pg.appendChild(el('span', '', 'Leyendo ' + hechas + ' de ' + total + '…'));
      var d = el('button', 'pa-btn', 'Detener'); d.addEventListener('click', function () { parar = true; d.disabled = true; d.textContent = 'Deteniendo…'; });
      pg.appendChild(d);
    }
    function registro(id) { for (var i = 0; i < estado.registros.length; i++) if (estado.registros[i].id === id) return estado.registros[i]; return null; }
    function urlDe(r) { var u = URL.createObjectURL(r.blob); urls.push(u); return u; }
    function ampliar(r) {
      var z = el('div', 'pa-zoom'), im = el('img'); im.src = urlDe(r); z.appendChild(im);
      z.addEventListener('click', function () { z.remove(); }); doc.body.appendChild(z);
    }
    function soltarUrls() { urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* nada */ } }); urls = []; }

    function lecturasLista(st) {
      st = st || estado;
      var out = [];
      st.registros.forEach(function (r) { var l = st.lecturas[r.id]; if (l) out.push({ id: r.id, nombre: r.nombre, filas: l.filas, titulo: l.titulo, seguro: l.seguro }); });
      return out;
    }

    function pintar() {
      if (!raiz || !estado) return;
      doc.getElementById('pa-titulo').textContent = 'Revisar pantallas · ' + estado.etiqueta;
      var ts = raiz.querySelectorAll('.pa-tab');
      for (var i = 0; i < ts.length; i++) ts[i].className = 'pa-tab' + (ts[i].dataset.t === pestana ? ' on' : '');
      var rl = doc.getElementById('pa-relee'); rl.disabled = corriendo;
      var sc = cuerpo.scrollTop;
      cuerpo.textContent = ''; soltarUrls();
      if (pestana === 'faltantes') pintarFaltantes(); else pintarRepetidas();
      var pie = el('div', 'pa-pie', '© IMMD Injection Molding & Medical Devices'); cuerpo.appendChild(pie);
      cuerpo.scrollTop = sc;
    }

    function iconoEl(info, nivelEtiqueta) {
      var s = el('span', 'pa-ico');
      if (nivelEtiqueta !== undefined) s.appendChild(el('span', '', String(nivelEtiqueta)));
      if (info && info.icono) {
        var r = registro(info.icono.id), im = el('img');
        if (r) { recorteIcono(r, info.icono.caja).then(function (u) { im.src = u; }).catch(function () { im.remove(); }); s.insertBefore(im, s.firstChild); }
      }
      return s;
    }

    function pintarFaltantes() {
      if (estado.errorLectura === 'sinllave' || (!hayLlave() && !Object.keys(estado.lecturas).length)) {
        cuerpo.appendChild(el('p', '', 'Necesita la llave de Gemini (Ajustes).'));
        cuerpo.appendChild(el('p', 'pa-sin', 'La pestaña «Repetidas» funciona sin internet.'));
        return;
      }
      var lecs = lecturasLista();
      if (!lecs.length) { cuerpo.appendChild(el('p', '', corriendo ? 'Leyendo las capturas…' : 'Todavía no hay capturas leídas.')); return; }
      if (estado.vistaNombres) { pintarNombres(); return; }
      var arbol = construirArbol(lecs), lista = listaFaltantes(lecs, arbol);
      var res = el('p', '', 'Capturas leídas: ' + lecs.length + ' de ' + estado.registros.length + '.' + (corriendo ? ' (Sigue leyendo…)' : ''));
      cuerpo.appendChild(res);
      if (estado.renombrar) {
        var bn = el('button', 'pa-btn prim', 'Ponerle nombre 1.1.1 a las capturas'); bn.id = 'pa-nombres'; bn.disabled = corriendo;
        bn.addEventListener('click', function () {
          var cs = nombresPorArbol(lecturasLista()).filter(function (c) { return c.nombre !== c.nuevo; });
          if (!cs.length) { toast('Las capturas ya tienen esos nombres'); return; }
          estado.vistaNombres = cs; pintar();
        });
        var bb0 = el('div', 'pa-barra'); bb0.appendChild(bn); cuerpo.appendChild(bb0);
      }
      var etq = etiquetasFaltantes(lista);
      if (etq.length) cuerpo.appendChild(el('p', '', 'Faltan: ' + etq.join(', ')));
      if (estado.sinLeer) cuerpo.appendChild(el('p', 'pa-sin', 'No se pudieron leer ' + estado.sinLeer + ' captura(s); toque «Leer todo de nuevo» para reintentar.'));
      if (estado.errorLectura && estado.errorLectura !== 'sinllave') cuerpo.appendChild(el('p', 'pa-sin', 'Se detuvo: ' + estado.errorLectura));
      if (!lista.length && !corriendo) cuerpo.appendChild(el('p', 'pa-ok', 'No se detectaron botones sin captura. Confirme en la máquina.'));
      var nom = { menu: 'menús principales', submenu: 'submenús', subsubmenu: 'sub-submenús' };
      lista.forEach(function (it) {
        var f = el('div', 'pa-fila');
        if (it.padre) {
          f.appendChild(el('span', '', 'Menú'));
          it.padre.forEach(function (p, idx) { if (idx) f.appendChild(el('span', '', '› Submenú')); f.appendChild(iconoEl(p, etiquetaPos(p.ruta, p.n))); });
          f.appendChild(el('span', '', '→ faltan ' + nom[it.nivel] + ':'));
        } else f.appendChild(el('span', '', 'Faltan ' + nom[it.nivel] + ':'));
        it.faltan.forEach(function (x) { f.appendChild(iconoEl(x, etiquetaPos(it.ruta, x.n))); });
        cuerpo.appendChild(f);
      });
      if (arbol.incompletas.length) {
        var d = el('details'); d.appendChild(el('summary', '', 'Capturas que no se pudieron ubicar (' + arbol.incompletas.length + ')'));
        arbol.incompletas.forEach(function (x) { var r = registro(x.id); d.appendChild(el('div', 'pa-sin', (r ? r.nombre : x.id) + ' — ' + x.motivo)); });
        cuerpo.appendChild(d);
      }
    }

    function pintarNombres() {
      var cs = estado.vistaNombres;
      cuerpo.appendChild(el('p', '', 'Se van a cambiar ' + cs.length + ' nombre(s). Revise la lista y confirme.'));
      var barra = el('div', 'pa-barra');
      var ok = el('button', 'pa-btn prim', 'Cambiar nombres'); ok.id = 'pa-nombres-ok';
      var no = el('button', 'pa-btn', 'Cancelar');
      no.addEventListener('click', function () { estado.vistaNombres = null; pintar(); });
      ok.addEventListener('click', async function () {
        ok.disabled = no.disabled = true;
        var final = cs.map(function (c) { return { id: c.id, nombre: c.nuevo }; });
        try {
          var r = await estado.renombrar(final);
          if (Array.isArray(r)) final = r;
        } catch (e) { toast('No se pudo cambiar los nombres: ' + ((e && e.message) || e), 6000); ok.disabled = no.disabled = false; return; }
        final.forEach(function (c) { var reg = registro(c.id); if (reg) reg.nombre = c.nombre; });
        estado.vistaNombres = null;
        toast(final.length + ' nombre(s) cambiado(s)'); pintar();
      });
      barra.appendChild(ok); barra.appendChild(no); cuerpo.appendChild(barra);
      cs.forEach(function (c) {
        var f = el('div', 'pa-fila');
        f.appendChild(el('span', 'pa-sin', c.nombre));
        f.appendChild(el('span', '', '→'));
        f.appendChild(el('strong', '', c.nuevo));
        cuerpo.appendChild(f);
      });
    }

    function tarjeta(r, marcas) {
      var m = el('div', 'pa-m'), im = el('img'); im.src = urlDe(r); im.alt = r.nombre;
      im.addEventListener('click', function () { ampliar(r); }); m.appendChild(im);
      var lb = el('label'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!marcas[r.id];
      cb.addEventListener('change', function () { if (cb.checked) marcas[r.id] = true; else delete marcas[r.id]; actualizarBorrar(); });
      lb.appendChild(cb); lb.appendChild(el('span', '', 'Borrar · ' + r.nombre)); m.appendChild(lb);
      return m;
    }
    function actualizarBorrar() {
      var b = doc.getElementById('pa-borrar'); if (!b) return;
      var n = Object.keys(estado.marcas).length; b.textContent = 'Borrar marcadas (' + n + ')'; b.disabled = !n;
    }
    function bloque(titulo, aviso, grupos) {
      if (!grupos.length) return;
      cuerpo.appendChild(el('h3', '', titulo));
      if (aviso) cuerpo.appendChild(el('p', 'pa-sin', aviso));
      grupos.forEach(function (g) {
        var rs = g.ids.map(registro).filter(Boolean);
        if (rs.length < 2) return;
        var box = el('div', 'pa-grupo');
        var bar = el('div', 'pa-barra');
        bar.appendChild(el('strong', '', rs.length + ' capturas'));
        var mk = el('button', 'pa-btn', 'Marcar todas menos la primera');
        mk.addEventListener('click', function () { rs.forEach(function (r, i) { if (i) estado.marcas[r.id] = true; }); pintar(); });
        bar.appendChild(mk); box.appendChild(bar);
        var mini = el('div', 'pa-mini'); rs.forEach(function (r) { mini.appendChild(tarjeta(r, estado.marcas)); }); box.appendChild(mini);
        cuerpo.appendChild(box);
      });
    }
    function pintarRepetidas() {
      if (estado.msgHuellas) cuerpo.appendChild(el('p', '', estado.msgHuellas));
      var lecs = lecturasLista();
      var gl = repetidasLogicas(lecs).map(function (g) { return { tipo: 'logica', ids: g.ids }; });
      // Por imagen: solo ayuda. Si Gemini ubica las capturas en menús distintos, no son repetidas.
      var dist = [], gi = [], gp = [];
      (estado.gruposImg || []).forEach(function (g) {
        if (posicionesDistintas(g.ids, lecs)) dist.push(g);
        else if (g.tipo === 'iguales') gi.push(g);
        else if (g.tipo === 'parecidas') gp.push(g);
      });
      var barra = el('div', 'pa-barra');
      var bb = el('button', 'pa-btn rojo', 'Borrar marcadas (0)'); bb.id = 'pa-borrar'; bb.disabled = true; bb.addEventListener('click', borrarMarcadas);
      barra.appendChild(bb); cuerpo.appendChild(barra);
      bloque('Misma pantalla (mismo menú y submenú)', 'Gemini las ubica en el mismo menú, submenú y sub-submenú.', gl);
      bloque('Parecidas en la imagen (solo ayuda)', 'Se parecen en la imagen, pero Gemini las ubica en menús distintos: no son repetidas.', dist);
      bloque('Capturas iguales en la imagen', 'Misma imagen (cambia solo el archivo), sin lectura de Gemini que las distinga. Revise y marque las que sobran.', gi);
      bloque('Muy parecidas', 'Las pantallas de una misma máquina se parecen mucho; puede ser un botón distinto. Compare antes de marcar.', gp);
      if (!gi.length && !gp.length && !gl.length && !dist.length && !estado.msgHuellas) cuerpo.appendChild(el('p', 'pa-ok', 'No se encontraron capturas repetidas.'));
      actualizarBorrar();
    }

    async function borrarMarcadas() {
      var ids = Object.keys(estado.marcas);
      if (!ids.length) return;
      if (!global.confirm('¿Borrar ' + ids.length + ' captura(s)? No se puede deshacer.')) return;
      try {
        await estado.borrar(ids);
      } catch (e) { toast('No se pudo borrar: ' + ((e && e.message) || e), 6000); return; }
      for (var i = 0; i < ids.length; i++) {
        await dbDel('lecturas', prefijo() + ids[i]); await dbDel('huellas', prefijo() + ids[i]);
        delete estado.lecturas[ids[i]]; delete estado.huellas[ids[i]]; delete cacheImg[ids[i]];
      }
      estado.registros = estado.registros.filter(function (r) { return ids.indexOf(r.id) < 0; });
      estado.marcas = {};
      estado.gruposImg = agruparRepetidas(estado.registros.filter(function (r) { return estado.huellas[r.id]; }).map(function (r) { return { id: r.id, f: estado.huellas[r.id] }; }));
      toast(ids.length + ' captura(s) borrada(s)'); pintar();
    }

    async function releer() {
      if (corriendo || !estado) return;
      if (!global.confirm('¿Volver a leer todas las capturas con Gemini? Gasta más uso de la llave.')) return;
      await dbLimpiarPrefijo(prefijo());
      estado.lecturas = {}; estado.huellas = {}; estado.errorLectura = ''; estado.sinLeer = 0; estado.gruposImg = [];
      pintar(); arrancar();
    }
    function arrancar() {
      var miTok = ++tok;
      calcularHuellas(miTok);
      if (!hayLlave() && !Object.keys(estado.lecturas).length) { estado.errorLectura = 'sinllave'; pintar(); return; }
      if (estado.registros.some(function (r) { return !estado.lecturas[r.id]; })) leerTodo(miTok);
      else pintar();
    }
    function cerrar() {
      tok++; parar = true; corriendo = false; soltarUrls(); cacheImg = {};
      if (raiz) raiz.style.display = 'none';
      estado = null;
    }

    return {
      init: function (a) {
        app = a;
        // llegaron cambios de otro aparato: con la revisión abierta solo se avisa (lo que se está viendo no se pisa)
        global.addEventListener('ldp:datos', function (ev) {
          var b = ev.detail && ev.detail.bases;
          if (b && (b.indexOf('ldp-pantallas') >= 0 || b.indexOf('ldp-validacion') >= 0) && raiz && raiz.style.display === 'flex') toast('Llegaron cambios de otro aparato; guarde y vuelva a abrir para verlos', 6000);
        });
      },
      guardarAhora: guardarAhora,
      // opc: { pn, item, etiqueta, registros:[{id, nombre, blob, tipo}], borrar: async(ids), renombrar: async(cambios [{id, nombre}]) → opcional: cambios finales }
      revisar: async function (opc) {
        if (!app) return;
        var regs = ((opc && opc.registros) || []).filter(function (r) { return r && r.blob && (!r.tipo || /^image\//.test(r.tipo) || !/\//.test(r.tipo)); });
        if (!regs.length) { toast('No hay fotos en este punto para revisar'); return; }
        if (!global.indexedDB) { toast('Este navegador no puede guardar la revisión'); return; }
        tok++; parar = true;
        crear();
        estado = { pn: String(opc.pn || '').trim().toLowerCase(), item: opc.item, etiqueta: opc.etiqueta || '', registros: regs, borrar: opc.borrar || (async function () {}),
          renombrar: typeof opc.renombrar === 'function' ? opc.renombrar : null, vistaNombres: null,
          lecturas: {}, huellas: {}, marcas: {}, gruposImg: [], msgHuellas: '', errorLectura: '', sinLeer: 0 };
        cacheImg = {}; pestana = 'faltantes';
        raiz.style.display = 'flex'; pintarProgreso(null); cuerpo.textContent = 'Preparando…';
        for (var i = 0; i < regs.length; i++) {
          var l = await dbGet('lecturas', prefijo() + regs[i].id);
          if (lecturaVigente(l)) estado.lecturas[regs[i].id] = l;
        }
        pintar(); arrancar();
      },
      // «Verificar y nombrar» (sin pantalla): nombra por el color del botón hundido (sin Gemini; Gemini solo de respaldo), busca repetidas y renombra de una vez.
      // opc: como revisar + alProgreso(texto|null). → { marcas:{id:{estado:'ok'|'repetida'|null, de?}}, renombradas, repetidas, sinLeer, sinNombres }
      verificar: async function (opc) {
        var vacio = { marcas: {}, renombradas: 0, repetidas: 0, sinLeer: 0, sinNombres: false };
        if (!app) return vacio;
        var regs = ((opc && opc.registros) || []).filter(function (r) { return r && r.blob && (!r.tipo || /^image\//.test(r.tipo) || !/\//.test(r.tipo)); }).sort(cmpRegistros);
        if (!regs.length || !global.indexedDB) return vacio;
        var st = { pn: String(opc.pn || '').trim().toLowerCase(), item: opc.item, etiqueta: opc.etiqueta || '', registros: regs,
          lecturas: {}, huellas: {}, gruposImg: [], msgHuellas: '', errorLectura: '', sinLeer: 0, alProgreso: typeof opc.alProgreso === 'function' ? opc.alProgreso : function () {} };
        var miTok = ++tok; parar = false;
        try {
          // 1) por color, en el navegador y sin Gemini
          var color = {}, noPantalla = {}, dudosasReg = [];
          for (var i = 0; i < regs.length; i++) {
            var rc = null, fallo = false;
            try { rc = await leerPorColor(regs[i].blob); } catch (ec) { fallo = true; }
            if (miTok !== tok) return vacio;
            if (fallo || rc === null) noPantalla[regs[i].id] = true;   // no es Arburg (o no se pudo abrir): se queda como está
            else if (!fallo && rc.seguro && rc.nombre) color[regs[i].id] = rc;
            else dudosasReg.push(regs[i]);
            if (i % 4 === 3 || i === regs.length - 1) {
              st.alProgreso('Leyendo colores ' + (i + 1) + ' de ' + regs.length + '…');
              await new Promise(function (ok) { setTimeout(ok, 0); });
            }
          }
          var regsP = regs.filter(function (r) { return !noPantalla[r.id]; });   // las que no son pantalla: sin nombre ni marca
          // 2) Gemini solo para las que el color no resolvió (y solo si hay llave)
          var conLlave = hayLlave(), sinLeer = 0, nulos = {};
          st.registros = dudosasReg;
          if (dudosasReg.length && conLlave) {
            for (var j = 0; j < dudosasReg.length; j++) {
              var lv = await dbGet('lecturas', prefijo(st) + dudosasReg[j].id);
              if (lecturaVigente(lv)) st.lecturas[dudosasReg[j].id] = lv;
            }
            if (dudosasReg.some(function (r) { return !st.lecturas[r.id]; })) await leerTodo(miTok, st);
            if (miTok !== tok) return vacio;
          }
          var grupos = []; // solo grupos 'logica': la imagen sola ya no marca rojo
          var lecs = corregirPorOrden(lecturasLista(st));
          function nombresColor() {
            return regsP.filter(function (r) { return color[r.id]; }).map(function (r) { return { id: r.id, nombre: r.nombre, nuevo: color[r.id].nombre + extDe(r.nombre), clave: color[r.id].nombre }; });
          }
          // segunda opinión: cada captura de Gemini dentro de un grupo de repetidas se vuelve a leer SOLA; solo cuentan si siguen en la misma posición
          if (conLlave && lecs.length) {
            var dudosas = {}, listaD = [];
            gruposPorNombre(nombresPorArbol(lecs).concat(nombresColor())).forEach(function (g) { g.ids.forEach(function (id) { if (!color[id] && !dudosas[id]) { dudosas[id] = true; listaD.push(id); } }); });
            for (var d = 0; d < listaD.length && miTok === tok; d++) {
              var rd = null;
              for (var q = 0; q < regs.length; q++) if (regs[q].id === listaD[d]) { rd = regs[q]; break; }
              if (!rd) continue;
              st.alProgreso('Revisando dudosas ' + (d + 1) + ' de ' + listaD.length + '…');
              try { var nl = (await leerLote([rd]))[0]; if (nl && miTok === tok) await guardarLectura(rd, nl, st); } catch (e3) { /* se queda la lectura anterior */ }
            }
            if (miTok !== tok) return vacio;
            lecs = corregirPorOrden(lecturasLista(st));
          }
          var nGem = lecs.length, nColor = Object.keys(color).length;
          dudosasReg.forEach(function (r) { if (!st.lecturas[r.id]) { nulos[r.id] = true; if (conLlave) sinLeer++; } });
          var todos = nombresPorArbol(lecs).concat(nombresColor());
          gruposPorNombre(todos).forEach(function (g) { grupos.push(g); });
          var infos = regsP.map(function (r) { return { id: r.id, nombre: r.nombre, orden: r.orden }; });
          var de = Logica.repetidasDe(grupos, infos);
          var nombres = nombresPorArbol(lecs.filter(function (x) { return de[x.id] === undefined; })).concat(nombresColor());
          if (!conLlave) dudosasReg.forEach(function (r) { if (!st.lecturas[r.id]) nombres.push({ id: r.id, nombre: r.nombre, nuevo: sinPrefijo(r.nombre), clave: null }); });
          var sinNombres = nGem === 0 && nColor === 0 && dudosasReg.length > 0 && !conLlave;
          var res = Logica.marcasDe(grupos, infos, nombres, nulos);
          var cambios = res.cambios, renombradas = 0;
          regs.forEach(function (r) { if (noPantalla[r.id] && sinPrefijo(r.nombre) !== r.nombre) cambios.push({ id: r.id, nombre: sinPrefijo(r.nombre) }); });   // fotos sin menú: vuelven a su nombre
          if (cambios.length && typeof opc.renombrar === 'function') { await opc.renombrar(cambios); renombradas = cambios.length; }
          var faltan = null;
          if (nGem + nColor > 0) {
            var paraFalt = regsP.filter(function (r) { return color[r.id]; }).map(function (r) { return { nombre: color[r.id].nombre, cuentas: color[r.id].cuentas }; });
            lecs.forEach(function (l) {
              var c = claveDe(l); if (!l.seguro || c[0] === null) return;
              var p = [c[0]]; if (c[1] !== null) { p.push(c[1]); if (c[2] !== null) p.push(c[2]); }
              paraFalt.push({ nombre: p.join('.'), cuentas: ['menu', 'submenu', 'subsubmenu'].map(function (nv) { var f = filaDe(l, nv); return f ? (f.botones || 0) : 0; }) });
            });
            faltan = faltantesPorBisel(paraFalt);
          }
          return { marcas: res.marcas, renombradas: renombradas, repetidas: Object.keys(de).length, sinLeer: sinLeer, sinNombres: sinNombres, faltan: faltan, sinPantalla: Object.keys(noPantalla).length };
        } finally { corriendo = false; st.alProgreso(null); }
      },
      logica: Logica
    };
  })();

  if (global) global.Pantallas = Pantallas;
  if (typeof module !== 'undefined' && module.exports) module.exports = { logica: Logica };
})(typeof window !== 'undefined' ? window : null);
