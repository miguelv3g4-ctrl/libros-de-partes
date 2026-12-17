// Pruebas de la lógica pura de Revisar pantallas: node pantallas.test.js
'use strict';
var assert = require('assert');
var L = require('./pantallas.js').logica;
var ok = 0;
function t(nombre, fn) { try { fn(); ok++; } catch (e) { console.error('FALLÓ: ' + nombre + '\n', e); process.exitCode = 1; } }

/* ---- imágenes sintéticas (RGBA) ---- */
var W = 320, H = 200;
function lienzo(fondo) {
  var a = new Uint8ClampedArray(W * H * 4);
  for (var i = 0; i < W * H; i++) { a[i * 4] = fondo[0]; a[i * 4 + 1] = fondo[1]; a[i * 4 + 2] = fondo[2]; a[i * 4 + 3] = 255; }
  return a;
}
function rect(a, x0, y0, x1, y1, c) {
  for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) { var p = (y * W + x) * 4; a[p] = c[0]; a[p + 1] = c[1]; a[p + 2] = c[2]; }
}
var AMARILLO = [240, 200, 40], OSCURO = [150, 120, 20], VERDE = [40, 160, 70];
// Pantalla tipo Selogica: fila de menú (6 botones), fila de submenú (5), cuerpo con "contenido" que depende de la semilla
function pantalla(menuAct, subAct, semilla) {
  var a = lienzo([225, 228, 232]);
  for (var m = 0; m < 6; m++) rect(a, 8 + m * 50, 6, 50 + m * 50, 36, m + 1 === menuAct ? OSCURO : AMARILLO);
  for (var s = 0; s < 5; s++) rect(a, 8 + s * 50, 42, 50 + s * 50, 70, s + 1 === subAct ? OSCURO : AMARILLO);
  rect(a, 270, 6, 312, 36, VERDE);
  var r = semilla || 1;
  for (var k = 0; k < 14; k++) {          // contenido del cuerpo distinto según semilla
    r = (r * 1103515245 + 12345) & 0x7fffffff;
    var x = 10 + (r % 250), y = 80 + ((r >> 8) % 100), w = 20 + ((r >> 4) % 60), h = 8 + ((r >> 12) % 25), v = (r >> 16) % 200;
    rect(a, x, y, Math.min(W, x + w), Math.min(H, y + h), [v, 255 - v, (v * 3) % 256]);
  }
  return a;
}
function ruido(a, amp, semilla) {
  var b = new Uint8ClampedArray(a), r = semilla;
  for (var i = 0; i < b.length; i += 4) {
    r = (r * 1103515245 + 12345) & 0x7fffffff;
    var d = (r % (2 * amp + 1)) - amp;
    b[i] += d; b[i + 1] += d; b[i + 2] += d;
  }
  return b;
}
function hf(a) { return L.huella(a, W, H); }

t('hamming y dhash básicos', function () {
  assert.strictEqual(L.hamming('1010', '1001'), 2);
  assert.strictEqual(L.hamming('10', '100'), Infinity);
  var g = new Float32Array([10, 20, 30, 30, 20, 10]);      // 2 filas × (2+1) columnas
  assert.strictEqual(L.dhash(g, 2, 2), '1100');
});
t('misma imagen: distancia 0 e igual', function () {
  var a = pantalla(2, 3, 7);
  assert.strictEqual(L.hamming(hf(a).h64, hf(a).h64), 0);
  assert.strictEqual(L.comparar(hf(a), hf(a)), 'igual');
});
t('ruido leve sigue siendo igual', function () {
  var a = pantalla(2, 3, 7), b = ruido(a, 4, 99);
  var d = L.hamming(hf(a).h64, hf(b).h64);
  assert.ok(d <= L.UMBRAL.igual64, 'd64=' + d);
  assert.strictEqual(L.comparar(hf(a), hf(b)), 'igual');
});
t('misma pantalla con otro botón activo: no es igual (parecida)', function () {
  var c = L.comparar(hf(pantalla(2, 3, 7)), hf(pantalla(2, 4, 7)));
  assert.strictEqual(c, 'parecida');
  var c2 = L.comparar(hf(pantalla(2, 3, 7)), hf(pantalla(3, 3, 7)));
  assert.strictEqual(c2, 'parecida');
});
t('pantallas con contenido distinto no se marcan', function () {
  var n = 0;
  for (var s = 1; s <= 8; s++) if (L.comparar(hf(pantalla(2, 3, 7)), hf(pantalla(2, 3, 7 + s * 31)))) n++;
  assert.ok(n <= 1, 'demasiados falsos: ' + n);
});
t('imagen totalmente distinta', function () {
  var b = lienzo([20, 20, 20]); rect(b, 0, 0, 160, 200, [250, 250, 250]);
  assert.strictEqual(L.comparar(hf(pantalla(1, 1, 3)), hf(b)), null);
});
t('agruparRepetidas: iguales y parecidas', function () {
  var base = pantalla(2, 3, 7);
  var items = [
    { id: 'a', f: hf(base) }, { id: 'b', f: hf(ruido(base, 3, 5)) }, { id: 'c', f: hf(ruido(base, 3, 6)) },
    { id: 'd', f: hf(pantalla(2, 4, 7)) },                    // parecida al grupo
    { id: 'e', f: hf(pantalla(4, 1, 900)) }                   // distinta
  ];
  var g = L.agruparRepetidas(items);
  var iguales = g.filter(function (x) { return x.tipo === 'iguales'; });
  assert.strictEqual(iguales.length, 1);
  assert.deepStrictEqual(iguales[0].ids.slice().sort(), ['a', 'b', 'c']);
  var par = g.filter(function (x) { return x.tipo === 'parecidas'; });
  assert.strictEqual(par.length, 1);
  assert.ok(par[0].ids.indexOf('d') >= 0 && par[0].ids.length === 2, JSON.stringify(par));
  assert.ok(JSON.stringify(g).indexOf('"e"') < 0);
});
t('agruparRepetidas sin repetidas', function () {
  assert.deepStrictEqual(L.agruparRepetidas([{ id: 'a', f: hf(pantalla(1, 1, 11)) }, { id: 'b', f: hf(pantalla(5, 5, 400)) }]).filter(function (x) { return x.tipo === 'iguales'; }), []);
});

/* ---- respuestas de Gemini inventadas ---- */
function fila(nivel, n, act, cajas) {
  var c = cajas || []; if (!cajas) for (var i = 0; i < n; i++) c.push([10, 10 + i * 100, 60, 90 + i * 100]);
  return { nivel: nivel, botones: n, activo: act, cajas: c, nota: '' };
}
function img(i, filas, titulo, seguro) { return { i: i, filas: filas, titulo_pantalla: titulo || '', seguro: seguro !== false }; }
function lecs(resp, nombres) {
  var v = L.validarRespuesta({ imagenes: resp }, resp.length);
  return v.map(function (x, i) { return x ? { id: 'f' + (i + 1), nombre: (nombres && nombres[i]) || 'img' + (i + 1), filas: x.filas, titulo: x.titulo, seguro: x.seguro } : null; }).filter(Boolean);
}

t('validarRespuesta: descarta cajas fuera de rango y N absurdos', function () {
  var v = L.validarRespuesta({ imagenes: [
    img(1, [fila('menu', 3, 1, [[0, 0, 50, 50], [0, 60, 50, 1200], [60, 60, 50, 100]]), fila('submenu', 99, 2), fila('rareza', 4, 1)])
  ] }, 1);
  var f = v[0].filas;
  assert.strictEqual(f.length, 1);                       // submenu con 99 botones y nivel raro descartados
  assert.deepStrictEqual(f[0].cajas, [[0, 0, 50, 50], null, null]);   // >1000 y ymin>ymax descartadas
});
t('validarRespuesta: activo fuera de 1..N pasa a null; cajas con largo distinto se descartan', function () {
  var f = L.validarRespuesta({ imagenes: [img(1, [fila('menu', 4, 9, [[0, 0, 5, 5]])])] }, 1)[0];
  assert.strictEqual(f.filas[0].activo, null);
  assert.strictEqual(f.seguro, false);                   // activo null fuerza seguro false
  assert.deepStrictEqual(f.filas[0].cajas, [null, null, null, null]);
});
t('validarRespuesta: índices, faltantes y basura', function () {
  var v = L.validarRespuesta({ imagenes: [img(2, [fila('menu', 5, 1)]), 'x', null] }, 3);
  assert.strictEqual(v[0], null); assert.ok(v[1]); assert.strictEqual(v[2], null);
  assert.deepStrictEqual(L.validarRespuesta(null, 2), [null, null]);
  assert.deepStrictEqual(L.validarRespuesta({ imagenes: 5 }, 1), [null]);
});
t('validarRespuesta: una sola fila por nivel y número en texto', function () {
  var f = L.validarRespuesta({ imagenes: [img(1, [{ nivel: 'menu', botones: '5', activo: '2' }, fila('menu', 7, 1)])] }, 1)[0];
  assert.strictEqual(f.filas.length, 1); assert.strictEqual(f.filas[0].botones, 5); assert.strictEqual(f.filas[0].activo, 2);
});

t('árbol de 2 niveles: faltan submenús', function () {
  var L2 = lecs([
    img(1, [fila('menu', 4, 1), fila('submenu', 3, 1)]),
    img(2, [fila('menu', 4, 1), fila('submenu', 3, 2)]),
    img(3, [fila('menu', 4, 2), fila('submenu', 5, 1)]),
    img(4, [fila('menu', 4, 2), fila('submenu', 5, 2)]),
    img(5, [fila('menu', 4, 2), fila('submenu', 5, 4)]),
    img(6, [fila('menu', 4, 4)])                                    // menú 4 sin submenús
  ]);
  var a = L.construirArbol(L2);
  assert.strictEqual(a.menus.n, 4); assert.deepStrictEqual(a.menus.faltan, [3]);
  assert.deepStrictEqual(a.nodos.map(function (n) { return [n.m, n.nSub, n.faltan]; }), [[1, 3, [3]], [2, 5, [3, 5]], [4, 0, []]]);
  var lf = L.listaFaltantes(L2, a);
  assert.strictEqual(lf.length, 3);                    // menús, submenús de 1, submenús de 2
  assert.strictEqual(lf[0].nivel, 'menu'); assert.strictEqual(lf[0].faltan[0].n, 3);
  assert.ok(lf[0].faltan[0].icono, 'icono del menú 3 sale de la caja de otra fila');
  assert.strictEqual(lf[2].padre[0].n, 2);
});
t('árbol de 3 niveles: faltan sub-submenús y rutas de icono', function () {
  var L3 = lecs([
    img(1, [fila('menu', 3, 1), fila('submenu', 2, 1), fila('subsubmenu', 4, 1)]),
    img(2, [fila('menu', 3, 1), fila('submenu', 2, 1), fila('subsubmenu', 4, 3)]),
    img(3, [fila('menu', 3, 1), fila('submenu', 2, 2)]),
    img(4, [fila('menu', 3, 2), fila('submenu', 2, 1)]),
    img(5, [fila('menu', 3, 2), fila('submenu', 2, 2)]),
    img(6, [fila('menu', 3, 3)])
  ]);
  var a = L.construirArbol(L3);
  assert.deepStrictEqual(a.menus.faltan, []);
  var n1 = a.nodos[0];
  assert.deepStrictEqual(n1.faltan, []);
  assert.deepStrictEqual(n1.hijos, [{ s: 1, nSS: 4, faltan: [2, 4] }]);
  var lf = L.listaFaltantes(L3, a);
  assert.strictEqual(lf.length, 1);
  assert.strictEqual(lf[0].nivel, 'subsubmenu'); assert.deepStrictEqual(lf[0].ruta, [1, 1]);
  assert.deepStrictEqual(lf[0].faltan.map(function (x) { return x.n; }), [2, 4]);
  assert.strictEqual(lf[0].faltan[0].icono.id, 'f1');   // caja del botón 2 en una captura con esa ruta
  var ic = L.buscarIcono(L3, 'subsubmenu', [2, 1], 1);   // menú 2 no tiene sub-submenús
  assert.strictEqual(ic, null);
});
t('activo null: va a incompletas y no cuenta como visto', function () {
  var A = lecs([
    img(1, [fila('menu', 3, 1), fila('submenu', 3, null)], '', false),
    img(2, [fila('menu', 3, 1), fila('submenu', 3, 2)]),
    img(3, [fila('menu', 3, null)], '', false),
    img(4, [fila('submenu', 3, 1)])                       // sin fila de menú
  ]);
  var a = L.construirArbol(A);
  assert.strictEqual(a.incompletas.length, 3);
  assert.deepStrictEqual(a.nodos[0].faltan, [1, 3]);
  assert.deepStrictEqual(a.menus.faltan, [2, 3]);
});
t('repetidas lógicas: misma clave; título distinto = páginas distintas; inseguras se ignoran', function () {
  var A = lecs([
    img(1, [fila('menu', 4, 2), fila('submenu', 3, 1)], 'Temperaturas'),
    img(2, [fila('menu', 4, 2), fila('submenu', 3, 1)], 'temperaturas '),
    img(3, [fila('menu', 4, 2), fila('submenu', 3, 2)], 'Presión'),
    img(4, [fila('menu', 4, 2), fila('submenu', 3, 2)], 'Velocidad'),        // misma clave que 3 pero otro título
    img(5, [fila('menu', 4, 3), fila('submenu', 3, 1)], '', false),
    img(6, [fila('menu', 4, 3), fila('submenu', 3, 1)], '', false),          // inseguras
    img(7, [fila('menu', 4, 1)]), img(8, [fila('menu', 4, 1)], 'Inicio')     // título vacío + uno con título: se agrupan
  ]);
  var r = L.repetidasLogicas(A);
  assert.deepStrictEqual(r.map(function (x) { return x.ids.join(','); }).sort(), ['f1,f2', 'f7,f8']);
  assert.deepStrictEqual(r[0].clave.length, 3);
});
t('repetidas lógicas: tres títulos distintos y vacío ignorado', function () {
  var A = lecs([
    img(1, [fila('menu', 4, 1)], 'A'), img(2, [fila('menu', 4, 1)], 'B'), img(3, [fila('menu', 4, 1)], ''),
    img(4, [fila('menu', 4, 1)], 'A')
  ]);
  var r = L.repetidasLogicas(A);
  assert.strictEqual(r.length, 1); assert.deepStrictEqual(r[0].ids, ['f1', 'f4']);
});
t('instruccionLote numera las imágenes', function () {
  var s = L.instruccionLote(['uno.jpg', 'dos.jpg']);
  assert.ok(s.indexOf('imagen 1 = uno.jpg') >= 0 && s.indexOf('imagen 2 = dos.jpg') >= 0);
});

function nm(r) { return r.map(function (x) { return x.nuevo; }); }
t('nombresPorArbol: 3, 2 y 1 niveles con extensión', function () {
  var A = lecs([
    img(1, [fila('menu', 4, 1), fila('submenu', 3, 1), fila('subsubmenu', 2, 1)]),
    img(2, [fila('menu', 4, 1), fila('submenu', 3, 1), fila('subsubmenu', 2, 2)]),
    img(3, [fila('menu', 4, 1), fila('submenu', 3, 2)]),
    img(4, [fila('menu', 4, 3)])
  ], ['a.jpg', 'b.PNG', 'c.jpeg', 'd.jpg']);
  assert.deepStrictEqual(nm(L.nombresPorArbol(A)), ['1.1.1.jpg', '1.1.2.PNG', '1.2.jpeg', '3.jpg']);
});
t('nombresPorArbol: páginas distintas de una pantalla llevan -a, -b', function () {
  var A = lecs([
    img(1, [fila('menu', 4, 2)], 'Temperaturas'), img(2, [fila('menu', 4, 2)], 'Presiones'),
    img(3, [fila('menu', 4, 2)], 'temperaturas'), img(4, [fila('menu', 4, 1)], 'X'), img(5, [fila('menu', 4, 2)], '')
  ], ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg']);
  assert.deepStrictEqual(nm(L.nombresPorArbol(A)), ['2-a.jpg', '2-b.jpg', '2-a.jpg', '1.jpg', '2-a.jpg']);
});
t('nombresPorArbol: mismo título sin sufijo; sin ubicar conserva el nombre', function () {
  var A = lecs([
    img(1, [fila('menu', 4, 2)], 'A'), img(2, [fila('menu', 4, 2)], 'A'),
    img(3, [fila('menu', 4, 2)], 'A', false), img(4, [fila('menu', 4, null)]), img(5, [])
  ], ['a.jpg', 'b.jpg', 'c.jpg', 'd.png', 'sin-ubicar-e.jpg']);
  var r = L.nombresPorArbol(A);
  assert.deepStrictEqual(nm(r), ['2.jpg', '2.jpg', 'c.jpg', 'd.png', 'e.jpg']);
  assert.strictEqual(r[0].id, 'f1'); assert.strictEqual(r[2].clave, null);
});
t('etiquetasFaltantes: numeración del árbol', function () {
  var A = lecs([
    img(1, [fila('menu', 3, 1), fila('submenu', 3, 1), fila('subsubmenu', 4, 1)]),
    img(2, [fila('menu', 3, 1), fila('submenu', 3, 3)]),
    img(3, [fila('menu', 3, 2)])
  ]);
  var lista = L.listaFaltantes(A, L.construirArbol(A));
  assert.deepStrictEqual(L.etiquetasFaltantes(lista), ['1.1.2', '1.1.3', '1.1.4', '1.2', '3']);
  assert.strictEqual(L.etiquetaPos([1, 2], 3), '1.2.3');
});

t('marcasDe: originales verdes, repetidas rojas con nombre de su original; parecidas no cuentan', function () {
  var regs = [
    { id: 1, nombre: 'a.png', orden: 1 }, { id: 2, nombre: 'b.jpg', orden: 2 }, { id: 3, nombre: 'c.png', orden: 3 },
    { id: 4, nombre: 'd.png', orden: 4 }, { id: 5, nombre: 'e.png', orden: 5 }, { id: 6, nombre: 'f.png', orden: 6 }
  ];
  var grupos = [{ tipo: 'iguales', ids: [3, 1] }, { tipo: 'logica', ids: [3, 4] }, { tipo: 'parecidas', ids: [5, 6] }];
  var nombres = [{ id: 1, nuevo: '1.1.1.png' }, { id: 2, nuevo: '1.2.jpg' }, { id: 5, nuevo: '2.png' }];
  var r = L.marcasDe(grupos, regs, nombres, { 6: true });
  assert.deepStrictEqual(r.marcas[1], { estado: 'ok' });
  assert.deepStrictEqual(r.marcas[3], { estado: 'ok' }); // el grupo 'iguales' (imagen) ya no marca rojo
  assert.deepStrictEqual(r.marcas[4], { estado: 'repetida', de: 3 });
  assert.deepStrictEqual(r.marcas[5], { estado: 'ok' });
  assert.deepStrictEqual(r.marcas[6], { estado: null });
  assert.deepStrictEqual(r.cambios, [
    { id: 1, nombre: '1.1.1.png' }, { id: 2, nombre: '1.2.jpg' },
    { id: 4, nombre: 'c repetida.png' }, { id: 5, nombre: '2.png' }
  ]);
  // Gemini manda: dos capturas casi idénticas en la imagen pero en submenús distintos no son repetidas
  var f = L.lecturaValida;
  var l1 = f({ filas: [{ nivel: 'menu', botones: 3, activo: 1 }, { nivel: 'submenu', botones: 12, activo: 10 }], titulo_pantalla: 'A', seguro: true });
  var l2 = f({ filas: [{ nivel: 'menu', botones: 3, activo: 1 }, { nivel: 'submenu', botones: 12, activo: 11 }], titulo_pantalla: 'A', seguro: true });
  var ls = [Object.assign({ id: 'x', nombre: 'x.png' }, l1), Object.assign({ id: 'y', nombre: 'y.png' }, l2)];
  assert.deepStrictEqual(L.repetidasLogicas(ls), []);
  assert.strictEqual(L.posicionesDistintas(['x', 'y'], ls), true);
  ls[1] = Object.assign({ id: 'y', nombre: 'y.png' }, l1);
  assert.strictEqual(L.posicionesDistintas(['x', 'y'], ls), false);
  assert.strictEqual(L.repetidasLogicas(ls).length, 1);
  assert.strictEqual(L.posicionesDistintas(['x', 'z'], ls), false); // una sin lectura: no se afirma nada
  assert.deepStrictEqual(L.repetidasDe([], regs), {});
});


t('corregirPorOrden: hueco en el orden (1.1.10, X=1.1.10, 1.1.12) → X pasa a 1.1.11', function () {
  function ls(a) { return lecs(a.map(function (p, i) { return img(i + 1, [fila('menu', 3, p[0]), fila('submenu', 12, p[1]), fila('subsubmenu', 15, p[2])]); })); }
  var l = ls([[1, 1, 10], [1, 1, 10], [1, 1, 12]]);
  assert.strictEqual(L.repetidasLogicas(l).length, 1);
  var c = L.corregirPorOrden(l);
  assert.deepStrictEqual(nm(L.nombresPorArbol(c)), ['1.1.10', '1.1.11', '1.1.12']);
  assert.strictEqual(L.repetidasLogicas(c).length, 0);
  assert.strictEqual(c[1].corregida, true);
  assert.strictEqual(l[1].filas[2].activo, 10); // la lectura guardada no se toca
  // el caso 1.10.4, X, 1.11.1
  var c2 = L.corregirPorOrden(ls([[1, 10, 4], [1, 10, 4], [1, 11, 1]]).map(function (x) { return x; }));
  assert.strictEqual(L.repetidasLogicas(c2).length, 0);
});
t('corregirPorOrden: repetida de verdad (1.1.11 ya existe) sigue repetida', function () {
  var l = lecs([[1, 1, 10], [1, 1, 10], [1, 1, 11]].map(function (p, i) { return img(i + 1, [fila('menu', 3, p[0]), fila('submenu', 12, p[1]), fila('subsubmenu', 15, p[2])]); }));
  var c = L.corregirPorOrden(l);
  assert.strictEqual(L.repetidasLogicas(c).length, 1);
  assert.ok(!c[1].corregida);
});

t('cajasACompleta: cajas del recorte (0-1000) pasan a la imagen completa', function () {
  var f = [{ nivel: 'menu', botones: 2, activo: 1, cajas: [[0, 0, 500, 500], null], nota: '' }];
  var r = L.cajasACompleta(f, { x0: 0, y0: 0, x1: 1, y1: 0.30 });
  assert.deepStrictEqual(r[0].cajas, [[0, 0, 150, 500], null]);
  assert.deepStrictEqual(f[0].cajas[0], [0, 0, 500, 500]); // no toca la original
  var r2 = L.cajasACompleta(f, { x0: 0.2, y0: 0.1, x1: 0.6, y1: 0.5 });
  assert.deepStrictEqual(r2[0].cajas[0], [100, 200, 300, 400]);
  assert.strictEqual(L.RECORTE_MENU.y1, 0.30);
});
t('lecturaVigente: sin v:2 se ignora', function () {
  assert.strictEqual(L.lecturaVigente({ filas: [] }), false);
  assert.strictEqual(L.lecturaVigente({ v: 1, filas: [] }), false);
  assert.strictEqual(L.lecturaVigente(undefined), false);
  assert.strictEqual(L.lecturaVigente({ v: 2, filas: [] }), true);
});
t('repetidas por nombre igual: la primera verde, las demás rojas; sin-ubicar no se comparan; títulos distintos no repiten', function () {
  var A = lecs([
    img(1, [fila('menu', 4, 1), fila('submenu', 3, 1)]), img(2, [fila('menu', 4, 1), fila('submenu', 3, 1)]),
    img(3, [fila('menu', 4, 1), fila('submenu', 3, 2)]), img(4, [fila('menu', 4, 1), fila('submenu', 3, 1)]),
    { i: 5, filas: [], titulo_pantalla: '', seguro: false }, { i: 6, filas: [], titulo_pantalla: '', seguro: false }
  ], ['a.png', 'b.png', 'c.png', 'd.png', 'e.png', 'f.png']);
  var g = L.gruposPorNombre(L.nombresPorArbol(A));
  assert.strictEqual(g.length, 1); assert.deepStrictEqual(g[0].ids, ['f1', 'f2', 'f4']); // sin-ubicar (f5, f6) no entran
  var regs = A.map(function (l, i) { return { id: l.id, nombre: l.nombre, orden: i + 1 }; });
  var de = L.repetidasDe(g, regs);
  assert.deepStrictEqual(de[A[1].id], A[0].id); assert.deepStrictEqual(de[A[3].id], A[0].id);
  assert.strictEqual(de[A[0].id], undefined); assert.strictEqual(de.f6, undefined);
  var T = lecs([img(1, [fila('menu', 4, 1)], 'A'), img(2, [fila('menu', 4, 1)], 'B')], ['a.png', 'b.png']);
  assert.deepStrictEqual(L.gruposPorNombre(L.nombresPorArbol(T)), []);
});

t('esArburg: firma de la fila de grupos', function () {
  var z = function (a) { var r = a.slice(); while (r.length < 13) r.push(0); return [r, [], []]; };
  assert.strictEqual(L.esArburg(z([-70, 0, 0, 0, 70])), true);
  assert.strictEqual(L.esArburg(z([0, 0, -70, 0, 70])), true);
  assert.strictEqual(L.esArburg(z([0, 0, 0, 0, 70])), false);          // ninguno hundido
  assert.strictEqual(L.esArburg(z([-70, -70, 0, 0, 70])), false);      // dos hundidos
  assert.strictEqual(L.esArburg(z([-70, 70, 0, 0, 70])), false);       // otro diseño
  assert.strictEqual(L.esArburg(z([-70, 0, 0, 0, 70, 0, 70])), false); // botones de más a la derecha
  assert.strictEqual(L.esArburg(null), false);
});
console.log('pantallas.test.js: ' + ok + ' pruebas');

(function () {
  var assert = require('assert'), E = require('./pantallas.js').logica.etiquetaGuardar;
  assert.strictEqual(E(true, false), '💾 Guardar •');
  assert.strictEqual(E(false, true), '💾 Guardado ✓');
  assert.strictEqual(E(false, false), '💾 Guardar');
  console.log('ok - etiquetaGuardar');
})();

/* ---- Arburg por color ---- */
(function () {
  var assert = require('assert'), L = require('./pantallas.js').logica;
  function filaB(presentes, hundido) { var f = []; for (var k = 0; k < 13; k++) f.push(k >= presentes ? 2 : (k === hundido ? -70 : 70)); return f; }
  function n(a, b, c, nA, nB, nC) { return L.nombrePorBisel([filaB(nA || 6, a), b === undefined ? filaB(0) : filaB(nB || 6, b), c === undefined ? filaB(0) : filaB(nC || 4, c)]); }
  var r = n(0, 0, 0); assert.strictEqual(r.nombre, '1.1.1'); assert.strictEqual(r.seguro, true); assert.deepStrictEqual(r.cuentas, [6, 6, 4]);
  r = n(2, 1, 3); assert.strictEqual(r.nombre, '3.2.4'); assert.strictEqual(r.seguro, true);
  r = n(0, 5); assert.strictEqual(r.nombre, '1.6'); assert.deepStrictEqual(r.cuentas, [6, 6, 0]);
  var dos = filaB(6, 0); dos[2] = -70;
  r = L.nombrePorBisel([filaB(6, 0), dos, filaB(4, 0)]); assert.strictEqual(r.seguro, false);
  r = L.nombrePorBisel([filaB(6, 0), filaB(6, 0), filaB(4, 0)].map(function (f, i) { return i === 2 ? filaB(4, -1) : f; })); assert.strictEqual(r.seguro, false); // 0 hundidos
  assert.strictEqual(L.nombrePorBisel([filaB(0), filaB(0), filaB(0)]).seguro, false);
  // faltantes
  assert.deepStrictEqual(L.faltantesPorBisel([{ nombre: '1.1.1', cuentas: [6, 3, 1] }, { nombre: '1.3.1', cuentas: [6, 3, 1] }]), ['1.2']);
  assert.deepStrictEqual(L.faltantesPorBisel([{ nombre: '1.1.1', cuentas: [6, 1, 4] }, { nombre: '1.1.2', cuentas: [6, 1, 4] }, { nombre: '1.1.4', cuentas: [6, 1, 4] }]), ['1.1.3']);
  assert.deepStrictEqual(L.faltantesPorBisel([{ nombre: '1.1.1', cuentas: [6, 3, 1] }, { nombre: '1.2.1', cuentas: [6, 3, 1] }, { nombre: '1.3.1', cuentas: [6, 3, 1] }]), []);
  assert.deepStrictEqual(L.faltantesPorBisel([{ nombre: '1.1', cuentas: [6, 12, 0] }, { nombre: '1.2', cuentas: [6, 12, 0] }, { nombre: '1.10', cuentas: [6, 12, 0] }]).slice(0, 3), ['1.3', '1.4', '1.5']);
  // biselDe con imagen RGBA sintética 962x770: un botón normal (arriba claro, abajo oscuro) y uno invertido
  var W2 = 962, H2 = 770, a = new Uint8ClampedArray(W2 * H2 * 4);
  for (var i = 0; i < a.length; i += 4) { a[i] = a[i + 1] = a[i + 2] = 120; a[i + 3] = 255; }
  function franja(cx, cy, arriba, abajo) {
    for (var x = cx - 20; x <= cx + 20; x++) {
      for (var y = cy - 27; y <= cy - 25; y++) { var p = (y * W2 + x) * 4; a[p] = a[p + 1] = a[p + 2] = arriba; }
      for (var y2 = cy + 24; y2 <= cy + 26; y2++) { var p2 = (y2 * W2 + x) * 4; a[p2] = a[p2 + 1] = a[p2 + 2] = abajo; }
    }
  }
  franja(32, 57, 190, 50);                       // fila A, k=0: normal
  franja(Math.round(32 + 58.9), 57, 50, 190);    // fila A, k=1: hundido
  var bs = L.biselDe(a, W2, H2);
  assert.strictEqual(bs.length, 3); assert.strictEqual(bs[0].length, 13);
  assert.ok(bs[0][0] > 60, 'normal ' + bs[0][0]); assert.ok(bs[0][1] < -60, 'hundido ' + bs[0][1]); assert.ok(Math.abs(bs[0][5]) <= 25); assert.ok(Math.abs(bs[1][0]) <= 25);
  r = L.nombrePorBisel(bs); assert.strictEqual(r.nombre, '2'); assert.strictEqual(r.seguro, true); assert.deepStrictEqual(r.cuentas, [2, 0, 0]);
  // con función de luminosidad
  assert.deepStrictEqual(L.biselDe(function () { return 100; }, 962, 770)[0].every(function (v) { return v === 0; }), true);
  console.log('ok - Arburg por color');
})();
