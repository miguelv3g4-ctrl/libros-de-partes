// Pruebas de nombres.js (Node): node nombres.test.js
var assert = require('assert');
var N = require('./nombres.js');
var d = new Date(2026, 11, 12);

assert.strictEqual(N.fechaCorta(d), '12dic26');
assert.strictEqual(N.fechaCorta(new Date(2026, 0, 5)), '05ene26');

assert.strictEqual(N.terminaEnFecha('Hoja 1 12dic26'), true);
assert.strictEqual(N.terminaEnFecha('Hoja 1'), false);

assert.strictEqual(N.nombreConFecha('hoja1', d), 'hoja1 12dic26');
assert.strictEqual(N.nombreConFecha('  hoja   1  ', d), 'hoja 1 12dic26');
assert.strictEqual(N.nombreConFecha('', d), 'Hoja 12dic26');
assert.strictEqual(N.nombreConFecha('Hoja 1 05ene26', d), 'Hoja 1 05ene26');
assert.strictEqual(N.nombreConFecha('Hoja 1 05ene26', d, { reemplazar: true }), 'Hoja 1 12dic26');
assert.strictEqual(N.nombrePorDefecto(3), 'Hoja 3');

assert.strictEqual(N.limpiarArchivo('a\\b/c:d*e?f"g<h>i|j'), 'a-b-c-d-e-f-g-h-i-j');
assert.strictEqual(N.limpiarArchivo('  a   b  ...'), 'a b');
assert.strictEqual(N.limpiarArchivo('x'.repeat(100)).length, 80);

assert.strictEqual(N.base(1, 'Hoja 1 12dic26'), '001 Hoja 1 12dic26');
assert.strictEqual(N.base(12, 'a/b'), '012 a-b');

function p(f, numero, base, sufijo, ext) {
  assert.deepStrictEqual(N.parseArchivo(f), { numero: numero, base: base, sufijo: sufijo, ext: ext }, f);
}
p('001 Hoja 1 12dic26.json', 1, '001 Hoja 1 12dic26', '', 'json');
p('001 Hoja 1 12dic26-B.png', 1, '001 Hoja 1 12dic26', '-B', 'png');
p('001 Hoja 1 12dic26-B2.png', 1, '001 Hoja 1 12dic26', '-B2', 'png');
p('001 Hoja 1 12dic26-B3.png', 1, '001 Hoja 1 12dic26', '-B3', 'png');
p('001 Hoja 1 12dic26-protocolo.pdf', 1, '001 Hoja 1 12dic26', '-protocolo', 'pdf');
p('001 Hoja 1 12dic26-protocolo.csv', 1, '001 Hoja 1 12dic26', '-protocolo', 'csv');
p('pagina-001.json', 1, 'pagina-001', '', 'json');
p('pagina-001-B.png', 1, 'pagina-001', '-B', 'png');
p('pagina-001-protocolo.pdf', 1, 'pagina-001', '-protocolo', 'pdf');
p('012 Hoja 1-A 12dic26.json', 12, '012 Hoja 1-A 12dic26', '', 'json');
p('012 Hoja 1-A 12dic26-B.png', 12, '012 Hoja 1-A 12dic26', '-B', 'png');
assert.strictEqual(N.parseArchivo('libro-1.html'), null);
assert.strictEqual(N.parseArchivo('protocolo-resumen.pdf'), null);
assert.strictEqual(N.parseArchivo('protocolo-resumen.csv'), null);
assert.strictEqual(N.parseArchivo('nota-voz-3.webm'), null);
assert.strictEqual(N.parseArchivo(''), null);

assert.deepStrictEqual(
  N.ordenar(['010 B 1ene26.json', '002 A 1ene26.json', '002 A 1ene26-B.png', 'pagina-001.json', 'libro-1.html', 'nota-voz-1.webm']),
  ['pagina-001.json', '002 A 1ene26.json', '010 B 1ene26.json']
);

console.log('OK: todas las pruebas pasaron');
