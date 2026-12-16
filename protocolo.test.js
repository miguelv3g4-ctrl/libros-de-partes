// Pruebas de la lógica pura de Protocolos: node protocolo.test.js
'use strict';
var assert = require('assert');
var L = require('./protocolo.js').logica;
var ok = 0;
function t(nombre, fn) { fn(); ok++; console.log('ok - ' + nombre); }

t('clavePN: mayúsculas, espacios y caracteres raros', function () {
  assert.strictEqual(L.clavePN('  AB-123  '), 'ab-123');
  assert.strictEqual(L.clavePN('A/B  C'), 'a-b c');
  assert.strictEqual(L.clavePN(''), 'sin-nombre');
  assert.strictEqual(L.clavePN(null), 'sin-nombre');
});
t('deduplicar: no repite lo que ya está (misma pn + pdf + fecha)', function () {
  var ex = [{ pn: 'PT1', pdfNombre: 'IQ.pdf', fecha: '2026-01-01T00:00:00Z' }];
  var nu = [
    { pn: 'pt1', pdfNombre: 'iq.PDF', fecha: '2026-01-01T00:00:00Z' },
    { pn: 'PT1', pdfNombre: 'OQ.pdf', fecha: '2026-01-02T00:00:00Z' },
    { pn: 'PT1', pdfNombre: 'OQ.pdf', fecha: '2026-01-02T00:00:00Z' },
    { pn: 'PT1', pdfNombre: 'OQ.pdf', fecha: '2026-02-02T00:00:00Z' }
  ];
  var r = L.deduplicar(ex, nu);
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[1].fecha, '2026-02-02T00:00:00Z');
  assert.strictEqual(L.deduplicar([], []).length, 0);
  assert.strictEqual(L.deduplicar(null, null).length, 0);
});
t('ordenarPorFecha: más reciente primero, sin fecha al final, no cambia la original', function () {
  var l = [{ id: 1, fecha: '2026-01-01' }, { id: 2, fecha: '' }, { id: 3, fecha: '2026-03-01' }, { id: 4, fecha: '2026-03-01' }];
  var o = L.ordenarPorFecha(l);
  assert.deepStrictEqual(o.map(function (x) { return x.id; }), [4, 3, 1, 2]);
  assert.strictEqual(l[0].id, 1);
});
t('masReciente', function () {
  assert.strictEqual(L.masReciente([{ id: 1, fecha: '2026-01-01' }, { id: 2, fecha: '2026-05-01' }]).id, 2);
  assert.strictEqual(L.masReciente([]), null);
});
t('numeroProtocolo lee {v} o texto y descarta «NO ENCONTRADO»', function () {
  assert.strictEqual(L.numeroProtocolo({ protocolo: { v: ' PQ-45 ' } }), 'PQ-45');
  assert.strictEqual(L.numeroProtocolo({ protocolo: 'OQ-1' }), 'OQ-1');
  assert.strictEqual(L.numeroProtocolo({ protocolo: { v: 'NO ENCONTRADO' } }), '');
  assert.strictEqual(L.numeroProtocolo({}), '');
  assert.strictEqual(L.numeroProtocolo(null), '');
});
t('fechaLarga', function () {
  assert.strictEqual(L.fechaLarga('2026-12-16T12:00:00'), '16 dic 2026');
  assert.strictEqual(L.fechaLarga(''), '');
});
t('nombresUnicos: repetidos con (2), (3) y siempre .pdf', function () {
  assert.deepStrictEqual(L.nombresUnicos(['a.pdf', 'A.pdf', 'b', '']), ['a.pdf', 'A (2).pdf', 'b.pdf', 'protocolo-4.pdf']);
});
console.log('\n' + ok + ' pruebas correctas');

(function () {
  var assert = require('assert'), E = require('./protocolo.js').logica.etiquetaGuardar;
  assert.strictEqual(E(true, false), '💾 Guardar •');
  assert.strictEqual(E(false, true), '💾 Guardado ✓');
  assert.strictEqual(E(false, false), '💾 Guardar');
  console.log('ok - etiquetaGuardar');
})();
