// Pruebas de la lógica pura de libro-animado.js:  node libro-animado.test.js
'use strict';
const assert = require('assert');
const L = require('./libro-animado.js').logica;
const casi = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' != ' + b);

// guia: extremos
assert.deepStrictEqual(L.guia(0), L.GUIA[0]);
assert.deepStrictEqual(L.guia(4), L.GUIA[0]);
assert.deepStrictEqual(L.guia(99), L.GUIA[L.GUIA.length - 1]);
// guia: puntos exactos de la tabla y un intermedio
assert.deepStrictEqual(L.guia(4.05).slice(1), [843, 72]);
const g = L.guia(4.15);
casi(g[0], 4.15); casi(g[1], 843 - 30 * (0.1 / 0.15)); casi(g[2], 72 - 12 * (0.1 / 0.15));

// ladoDe para los 6 pestañas
for (let a = 0; a < 6; a++) for (let i = 0; i < 6; i++) assert.strictEqual(L.ladoDe(i, a), i < a ? 'izq' : 'der');

// encuadre: región visible x 165..1025, y 20..570 (860 x 550)
assert.strictEqual(L.VW, 860); assert.strictEqual(L.VH, 550);
let e = L.encuadre(165, 20, 860, 550);
casi(e.l, 0); casi(e.t, 0); casi(e.w, 100); casi(e.h, 100);
e = L.encuadre(556, 58, 276, 470);
casi(e.l, (556 - 165) / 860 * 100); casi(e.t, 38 / 550 * 100); casi(e.w, 276 / 860 * 100); casi(e.h, 470 / 550 * 100);
// hojas.bin: el archivo real trae todas las fotos completas (JPEG) y cubre la animación
const b = require('fs').readFileSync(__dirname + '/bitacora-img/animado/hojas.bin');
const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const d = L.desempacar(ab);
assert.strictEqual(d.apertura.length, 32); assert.strictEqual(d.hojas.length, 48);
d.apertura.concat(d.hojas).forEach(([i, f]) => { assert.strictEqual(b.readUInt16BE(i), 0xFFD8); assert.strictEqual(b.readUInt16BE(f - 2), 0xFFD9); });
assert.strictEqual(d.hojas[47][1], b.length);
assert.throws(() => L.desempacar(ab.slice(0, 5000)));
console.log('libro-animado.test.js: todo bien');
