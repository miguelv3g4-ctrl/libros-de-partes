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
t('tipoDeTexto: etapas en números, nombres y frases', function () {
  var T = L.tipoDeTexto;
  assert.strictEqual(T('OQ/PQ-CAH-PT00113897-26'), 'OQ/PQ');
  assert.strictEqual(T('OQ-PQ-PT00113897 TH FO#1 rev 7 - signed.pdf'), 'OQ/PQ');
  assert.strictEqual(T('IQOQ_123.pdf'), 'IQ/OQ'); assert.strictEqual(T('IOQ 5'), 'IQ/OQ'); assert.strictEqual(T('pq12'), 'PQ');
  assert.strictEqual(T('Performance Qualification Protocol'), 'PQ'); assert.strictEqual(T('Calificación de operación'), 'OQ');
  assert.strictEqual(T('EQUIPO-PQR 7'), ''); assert.strictEqual(T('FAI 22'), 'FAI'); assert.strictEqual(T(null), '');
});
t('tipoDe: manda lo escogido, luego lo leído, el número, el PDF y las etapas', function () {
  assert.strictEqual(L.tipoDe({ tipo: 'PQ', json: { tipo_protocolo: { v: 'OQ' } } }), 'PQ');
  assert.strictEqual(L.tipoDe({ json: { tipo_protocolo: { v: 'IQ/OQ' }, protocolo: { v: 'PQ-1' } } }), 'IQ/OQ');
  assert.strictEqual(L.tipoDe({ json: { protocolo: { v: 'VAL-9' } }, pdfNombre: 'PQ molde.pdf' }), 'PQ');
  assert.strictEqual(L.tipoDe({ json: { etapas: [{ etapa: 'OQ alto' }, { etapa: 'PQ' }] } }), 'OQ/PQ');
  assert.strictEqual(L.tipoDe({ json: {} }), ''); assert.strictEqual(L.tipoDe(null), '');
});
t('faltan: normal IQ/OQ (o solo OQ) y PQ', function () {
  var x = function (t) { return { tipo: t }; };
  assert.deepStrictEqual(L.faltan([]), []); assert.deepStrictEqual(L.faltan([x('OQ')]), ['PQ']); assert.deepStrictEqual(L.faltan([x('PQ')]), ['OQ']);
  assert.deepStrictEqual(L.faltan([x('IQ/OQ'), x('PQ')]), []); assert.deepStrictEqual(L.faltan([x('OQ/PQ')]), []);
  assert.deepStrictEqual(L.faltan([x('IQ')]), ['OQ', 'PQ']); assert.deepStrictEqual(L.faltan([x('PQ'), { json: {} }]), []);
});
t('tipoAlSubir, orden por etapa y nombre en el ZIP', function () {
  assert.strictEqual(L.tipoAlSubir('OQ/PQ', 'PQ'), ''); assert.strictEqual(L.tipoAlSubir('OQ', 'IQ/OQ'), ''); assert.strictEqual(L.tipoAlSubir('OQ', 'PQ'), 'PQ'); assert.strictEqual(L.tipoAlSubir('', ''), '');
  assert.deepStrictEqual(L.ordenarPorEtapa([{ id: 1, tipo: 'PQ', fecha: '2026-05-01' }, { id: 2, tipo: 'OQ', fecha: '2026-01-01' }, { id: 3, fecha: '2026-06-01' }]).map(function (r) { return r.id; }), [2, 1, 3]);
  assert.strictEqual(L.nombreConTipo('abc.pdf', 'IQ/OQ'), 'IQ-OQ - abc.pdf'); assert.strictEqual(L.nombreConTipo('OQ-PQ x.pdf', 'OQ/PQ'), 'OQ-PQ x.pdf');
});
t('fichaUnida: la más reciente, completada con las otras sin cambiarlas', function () {
  var a = { fecha: '2026-02-01', json: { cliente: { v: 'NO ENCONTRADO' }, molde: { v: 'M2' } } }, b = { fecha: '2026-01-01', json: { cliente: { v: 'Cliente A' }, molde: { v: 'M1' } } };
  var u = L.fichaUnida([b, a]);
  assert.strictEqual(u.cliente.v, 'Cliente A'); assert.strictEqual(u.molde.v, 'M2'); assert.strictEqual(a.json.cliente.v, 'NO ENCONTRADO'); assert.strictEqual(L.fichaUnida([]), null);
});
t('incompleta: hoja de firmas no cuenta, y nunca es la base del Set-Up', function () {
  var NE = { v: 'NO ENCONTRADO' }, firma = { id: 1, fecha: '2026-12-21', pdfNombre: 'IOQ-1 signature.pdf', json: { cliente: { v: 'Otro' }, maquina: NE, etapas: [], muestreo: [], criterios_estadisticos: [], dimensiones_criticas: [], pq: { numero_lotes: NE, por_lote: [] } } };
  var pq = { id: 2, fecha: '2026-12-20', tipo: 'PQ', json: { cliente: { v: 'Cliente A' }, maquina: { v: 'INY 48', p: '3', n: 'x' }, etapas: [{ etapa: 'PQ' }], muestreo: [] } };
  assert.strictEqual(L.incompleta(firma.json), true); assert.strictEqual(L.incompleta(pq.json), false); assert.strictEqual(L.incompleta({}), false); assert.strictEqual(L.incompleta(null), false);
  assert.deepStrictEqual(L.faltan([firma, pq]), ['OQ']); assert.strictEqual(L.fichaUnida([firma, pq]).cliente.v, 'Cliente A');
  var v = L.conVecinas(firma, [firma, pq]);
  assert.deepStrictEqual(v.maquina, { v: 'INY 48', n: 'x · del protocolo PQ' }); assert.strictEqual(v.cliente.v, 'Otro'); assert.strictEqual(firma.json.maquina.v, 'NO ENCONTRADO'); assert.strictEqual(L.incompleta(v), true);
  var m = L.mezclar(firma.json, pq.json);
  assert.strictEqual(m.maquina.v, 'INY 48'); assert.strictEqual(m.cliente.v, 'Otro'); assert.strictEqual(m.etapas.length, 1); assert.strictEqual(L.mezclar(pq.json, null), pq.json);
  assert.strictEqual(L.pobre(firma.json), true); assert.strictEqual(L.paginasPdf('/Type /Pages /Count 3 /Type /Page /Type/Page '), 3); assert.strictEqual(L.paginasPdf('x'), 0);
});
console.log('\n' + ok + ' pruebas correctas');

(function () {
  var assert = require('assert'), E = require('./protocolo.js').logica.etiquetaGuardar;
  assert.strictEqual(E(true, false), '💾 Guardar •');
  assert.strictEqual(E(false, true), '💾 Guardado ✓');
  assert.strictEqual(E(false, false), '💾 Guardar');
  console.log('ok - etiquetaGuardar');
})();
