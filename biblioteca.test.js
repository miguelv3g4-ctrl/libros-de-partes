// Pruebas de la lógica pura de biblioteca.js (Node): node biblioteca.test.js
var assert = require('assert');
var L = require('./biblioteca.js').logica;

assert.strictEqual(L.PALETA.length, 8);
assert.strictEqual(L.colorPN('AB-123'), L.colorPN(' ab-123 '));
assert.ok(L.PALETA.indexOf(L.colorPN('XYZ')) >= 0);
assert.strictEqual(L.fechaCorta(new Date(2026, 11, 12)), '12dic26');
assert.strictEqual(L.estadoDe({}).k, 'pendiente');
assert.strictEqual(L.estadoDe({ estado: 'aprobada' }).t, 'Aprobada');
assert.strictEqual(L.estadoDe({ estado: 'raro' }).k, 'pendiente');
var c = L.contarEstados([{ estado: 'aprobada' }, { estado: 'aprobada' }, {}, { estado: 'rechazada' }]);
assert.deepStrictEqual(c, { pendiente: 1, revision: 0, aprobada: 2, rechazada: 1 });

var d = L.datosProtocolo({ json: { numero_parte_cliente: { v: 'C-77' }, molde: { v: 'M1' }, numero_molde_cliente: { v: 'No encontrado' }, plano: { v: 'P9' }, revision_plano: { v: 'B' } } });
assert.deepStrictEqual(d, { cliente: 'C-77', molde: 'M1', plano: 'P9 rev B' });
assert.strictEqual(L.datosProtocolo(null), null);

var hojas = [
  { fecha: '2026-12-10T10:00:00', estado: 'aprobada' },
  { fecha: '2026-12-12T10:00:00', protocolo: { json: { numero_parte_cliente: 'Acme' } } }
];
var r = L.resumenLibro('P1', hojas);
assert.strictEqual(r.hojas, 2); assert.strictEqual(r.cliente, 'Acme');
assert.ok(r.ultima > r.primera);

var libros = [{ pn: 'B-10', cliente: 'Acme', ultima: 5 }, { pn: 'A-2', cliente: 'Beta', ultima: 9 }, { pn: 'A-10', cliente: '', ultima: 1 }];
assert.strictEqual(L.filtrar(libros, 'acme').length, 1);
assert.strictEqual(L.filtrar(libros, 'a-').length, 2);
assert.strictEqual(L.filtrar(libros, '').length, 3);
assert.deepStrictEqual(L.ordenar(libros, 'pn').map(function (x) { return x.pn; }), ['A-2', 'A-10', 'B-10']);
assert.deepStrictEqual(L.ordenar(libros, 'recientes').map(function (x) { return x.pn; }), ['A-2', 'B-10', 'A-10']);

var f = L.filasIndice([{ nombre: 'H1', fecha: '2026-12-12T10:00:00', estado: 'aprobada', paginasPdf: 2 }, { nombre: 'H2' }], 1);
assert.strictEqual(f[0].pagina, 3); assert.strictEqual(f[1].pagina, 5); assert.strictEqual(f[0].fecha, '12dic26');
assert.strictEqual(L.trocear([1, 2, 3], 2).length, 2);
console.log('biblioteca: todo bien');
