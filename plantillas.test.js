// Pruebas de plantillas.js (Node): node plantillas.test.js
var assert = require('assert');
var store = {};
global.localStorage = { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); } };
var P = require('./plantillas.js');

function ctxFalso() {
  var n = { fill: 0, stroke: 0, ys: [] };
  var c = { n: n };
  ['save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'rect', 'arc', 'clip', 'setTransform'].forEach(function (m) { c[m] = function () {}; });
  c.lineTo = function (x, y) { n.ys.push(y); };
  c.fillRect = function () { n.fill++; };
  c.fill = function () { n.fill++; };
  c.stroke = function () { n.stroke++; };
  c.fillText = function () {};
  return c;
}
P.lista.forEach(function (f) {
  var c = ctxFalso();
  P.dibujarFondo(c, { fondo: f.id }, 1240, 1754, { ui: true });
  var c2 = ctxFalso();
  P.dibujarFondo(c2, { fondo: f.id }, 1240, 100000, { ui: true, y0: 5000, y1: 6000 });
  if (f.id !== 'croquis') c2.n.ys.forEach(function (y) { assert(y >= 4900 && y <= 6100 + 1000, f.id + ' fuera de franja ' + y); });
});
// rayado: solo en pantalla
var a = ctxFalso(); P.dibujarFondo(a, {}, 1240, 1754, { ui: false }); assert.strictEqual(a.n.stroke, 0);
var b = ctxFalso(); P.dibujarFondo(b, {}, 1240, 1754, { ui: true }); assert(b.n.stroke > 0);
// fondo desconocido -> rayado
var d = ctxFalso(); P.dibujarFondo(d, { fondo: 'nada' }, 1240, 1754, { ui: true }); assert(d.n.stroke > 0);
// preferencia por PN
assert.strictEqual(P.fondoParaNueva('ABC 1'), 'rayado');
P.guardarFondoPN(' abc  1 ', 'puntos');
assert.strictEqual(P.fondoParaNueva('ABC 1'), 'puntos');
P.guardarFondoPN('ABC 1', null);
assert.strictEqual(P.fondoParaNueva('ABC 1'), 'rayado');
assert.strictEqual(P.fondoParaNueva(''), 'rayado');
console.log('plantillas: ok');
