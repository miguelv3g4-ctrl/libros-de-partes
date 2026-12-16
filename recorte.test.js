// Pruebas de la lógica pura de recorte.js:  node recorte.test.js
'use strict';
const assert = require('assert');
const L = require('./recorte.js').logica;

// limitarRect
assert.deepStrictEqual(L.limitarRect({ x: -5, y: -5, w: 50, h: 50 }, 200, 100, 20), { x: 0, y: 0, w: 50, h: 50 });
assert.deepStrictEqual(L.limitarRect({ x: 190, y: 90, w: 50, h: 50 }, 200, 100, 20), { x: 150, y: 50, w: 50, h: 50 });
assert.deepStrictEqual(L.limitarRect({ x: 10, y: 10, w: 5, h: 500 }, 200, 100, 20), { x: 10, y: 0, w: 20, h: 100 });
assert.deepStrictEqual(L.limitarRect({ x: 0, y: 0, w: 10, h: 10 }, 12, 12, 20), { x: 0, y: 0, w: 12, h: 12 });   // imagen menor que el mínimo

// moverTirador: mover
const r0 = { x: 50, y: 40, w: 100, h: 60 };
assert.deepStrictEqual(L.moverTirador(r0, 'mover', 10, -5, 400, 300, 20), { x: 60, y: 35, w: 100, h: 60 });
assert.deepStrictEqual(L.moverTirador(r0, 'mover', -500, 500, 400, 300, 20), { x: 0, y: 240, w: 100, h: 60 });
// lados
assert.deepStrictEqual(L.moverTirador(r0, 'e', 30, 99, 400, 300, 20), { x: 50, y: 40, w: 130, h: 60 });
assert.deepStrictEqual(L.moverTirador(r0, 'e', 999, 0, 400, 300, 20), { x: 50, y: 40, w: 350, h: 60 });
assert.deepStrictEqual(L.moverTirador(r0, 'e', -999, 0, 400, 300, 20), { x: 50, y: 40, w: 20, h: 60 });
assert.deepStrictEqual(L.moverTirador(r0, 'o', 20, 0, 400, 300, 20), { x: 70, y: 40, w: 80, h: 60 });
assert.deepStrictEqual(L.moverTirador(r0, 'o', -999, 0, 400, 300, 20), { x: 0, y: 40, w: 150, h: 60 });
assert.deepStrictEqual(L.moverTirador(r0, 'o', 999, 0, 400, 300, 20), { x: 130, y: 40, w: 20, h: 60 });
assert.deepStrictEqual(L.moverTirador(r0, 'n', 0, -10, 400, 300, 20), { x: 50, y: 30, w: 100, h: 70 });
assert.deepStrictEqual(L.moverTirador(r0, 'n', 0, 999, 400, 300, 20), { x: 50, y: 80, w: 100, h: 20 });
assert.deepStrictEqual(L.moverTirador(r0, 's', 0, 50, 400, 300, 20), { x: 50, y: 40, w: 100, h: 110 });
assert.deepStrictEqual(L.moverTirador(r0, 's', 0, -999, 400, 300, 20), { x: 50, y: 40, w: 100, h: 20 });
// esquinas
assert.deepStrictEqual(L.moverTirador(r0, 'se', 10, 10, 400, 300, 20), { x: 50, y: 40, w: 110, h: 70 });
assert.deepStrictEqual(L.moverTirador(r0, 'no', 10, 10, 400, 300, 20), { x: 60, y: 50, w: 90, h: 50 });
assert.deepStrictEqual(L.moverTirador(r0, 'ne', 10, -10, 400, 300, 20), { x: 50, y: 30, w: 110, h: 70 });
assert.deepStrictEqual(L.moverTirador(r0, 'so', -10, 10, 400, 300, 20), { x: 40, y: 40, w: 110, h: 70 });
assert.deepStrictEqual(L.moverTirador(r0, 'se', 9999, 9999, 400, 300, 20), { x: 50, y: 40, w: 350, h: 260 });
// el original no se modifica
assert.deepStrictEqual(r0, { x: 50, y: 40, w: 100, h: 60 });

// escalar
assert.deepStrictEqual(L.escalar(1000, 500, 50), { w: 500, h: 250 });
assert.deepStrictEqual(L.escalar(1000, 500, 25), { w: 250, h: 125 });
assert.deepStrictEqual(L.escalar(1001, 3, 100), { w: 1001, h: 3 });
assert.deepStrictEqual(L.escalar(1, 1, 25), { w: 1, h: 1 });
assert.deepStrictEqual(L.escalar(10, 10, 0), { w: 10, h: 10 });

// rotarRect: imagen 400x300 -> girada 300x400
assert.deepStrictEqual(L.rotarRect({ x: 0, y: 0, w: 400, h: 300 }, 400, 300), { x: 0, y: 0, w: 300, h: 400 });
assert.deepStrictEqual(L.rotarRect({ x: 0, y: 0, w: 100, h: 50 }, 400, 300), { x: 250, y: 0, w: 50, h: 100 });   // esquina arriba-izq pasa a arriba-der
assert.deepStrictEqual(L.rotarRect({ x: 300, y: 250, w: 100, h: 50 }, 400, 300), { x: 0, y: 300, w: 50, h: 100 }); // abajo-der pasa a abajo-izq
// cuatro giros devuelven el original
let q = { x: 30, y: 70, w: 120, h: 40 }, a = 400, b = 300;
for (let i = 0; i < 4; i++) { q = L.rotarRect(q, a, b); const t = a; a = b; b = t; }
assert.deepStrictEqual(q, { x: 30, y: 70, w: 120, h: 40 });
console.log('recorte.test.js: todo bien');
