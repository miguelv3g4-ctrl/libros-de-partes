// Pruebas de la lógica pura de la agenda: node agenda.test.js
'use strict';
var assert = require('assert');
var L = require('./agenda.js').logica;
var ok = 0;
function t(nombre, fn) { fn(); ok++; console.log('ok - ' + nombre); }

function val(estados) { // estados: arreglo por etapa de arreglos de estados
  var v = L.nuevaValidacion({ pn: 'PT1', fechaFinal: '2026-12-20' }, 1000);
  estados.forEach(function (ee, i) { ee.forEach(function (s, j) { v.etapas[i].tareas[j].estado = s; }); });
  return v;
}

t('plantilla: 5 etapas con 10/3/5/8/24 tareas (50)', function () {
  assert.strictEqual(L.PLANTILLA.length, 5);
  assert.deepStrictEqual(L.PLANTILLA.map(function (e) { return e.tareas.length; }), [10, 3, 5, 8, 24]);
  assert.deepStrictEqual(L.PLANTILLA.map(function (e) { return e.nombre; }), ['Solicitudes', 'Programación', 'Ejecución y seteos', 'Fotos', 'Corrida']);
  var tot = 0; L.PLANTILLA.forEach(function (e) { tot += e.tareas.length; });
  assert.strictEqual(tot, 50);
  assert.ok(!JSON.stringify(L.PLANTILLA).includes('agendar máquina'));
});

t('nuevaValidacion copia profunda', function () {
  var v = L.nuevaValidacion({ pn: 'PT1' }, 5);
  v.etapas[0].tareas[0].estado = 'hecho';
  v.etapas[0].tareas.pop();
  assert.strictEqual(L.PLANTILLA[0].tareas[0].estado, 'todo');
  assert.strictEqual(L.PLANTILLA[0].tareas.length, 10);
  assert.strictEqual(v.nombre, 'V-PT1');
});

t('avanceEtapa excluye noreq', function () {
  var e = { tareas: [{ estado: 'hecho' }, { estado: 'noreq' }, { estado: 'todo' }, { estado: 'progreso' }] };
  var a = L.avanceEtapa(e);
  assert.strictEqual(a.total, 3); assert.strictEqual(a.hechas, 1);
  assert.strictEqual(a.pct, 33); assert.strictEqual(a.restantes, 67);
  assert.strictEqual(a.completa, false); assert.strictEqual(a.enProgreso, true);
});

t('etapa toda noreq o vacía = 100%', function () {
  var a = L.avanceEtapa({ tareas: [{ estado: 'noreq' }, { estado: 'noreq' }] });
  assert.strictEqual(a.pct, 100); assert.strictEqual(a.completa, true); assert.strictEqual(a.enProgreso, false);
  assert.strictEqual(L.avanceEtapa({ tareas: [] }).pct, 100);
});

t('avanceGeneral', function () {
  var v = L.nuevaValidacion({ pn: 'A' }, 1);
  var g0 = L.avanceGeneral(v);
  assert.strictEqual(g0.total, 50); assert.strictEqual(g0.pct, 0);
  assert.strictEqual(g0.etapasCompletas, 0); assert.strictEqual(g0.enProgreso, 0);
  v.etapas[1].tareas.forEach(function (x) { x.estado = 'hecho'; });   // Programación completa (3)
  v.etapas[0].tareas[0].estado = 'progreso';
  var g = L.avanceGeneral(v);
  assert.strictEqual(g.etapasCompletas, 1); assert.strictEqual(g.enProgreso, 1);
  assert.strictEqual(g.hechas, 3); assert.strictEqual(g.pct, 6);
  v.etapas.forEach(function (e) { e.tareas.forEach(function (x) { x.estado = 'hecho'; }); });
  var f = L.avanceGeneral(v);
  assert.strictEqual(f.pct, 100); assert.strictEqual(f.etapasCompletas, 5); assert.strictEqual(f.terminada, true);
});

t('diasEntre', function () {
  assert.strictEqual(L.diasEntre('2026-12-16', '2026-12-20'), 4);
  assert.strictEqual(L.diasEntre('2026-12-20', '2026-12-16'), -4);
  assert.strictEqual(L.diasEntre('2026-12-30', '2027-01-02'), 3);
  assert.strictEqual(L.diasEntre('', '2026-12-16'), null);
});

t('estaAtrasada', function () {
  var v = L.nuevaValidacion({ pn: 'A', fechaFinal: '2026-12-10' }, 1);
  assert.strictEqual(L.estaAtrasada(v, '2026-12-16'), true);
  assert.strictEqual(L.estaAtrasada(v, '2026-12-10'), false);
  v.fechaFinal = '';
  assert.strictEqual(L.estaAtrasada(v, '2026-12-16'), false);
  v.fechaFinal = '2026-12-10';
  v.etapas.forEach(function (e) { e.tareas.forEach(function (x) { x.estado = 'hecho'; }); });
  assert.strictEqual(L.estaAtrasada(v, '2026-12-16'), false);
});

t('vencenPronto', function () {
  var a = L.nuevaValidacion({ pn: 'A', nombre: 'V-A' }, 1);
  var b = L.nuevaValidacion({ pn: 'B', nombre: 'V-B' }, 2);
  a.etapas[0].tareas[0].fin = '2026-12-14';             // vencida
  a.etapas[0].tareas[1].fin = '2026-12-20';             // dentro de 7 días
  a.etapas[0].tareas[2].fin = '2026-12-30';             // lejos
  a.etapas[0].tareas[3].fin = '2026-12-17'; a.etapas[0].tareas[3].estado = 'hecho';
  a.etapas[0].tareas[4].fin = '2026-12-17'; a.etapas[0].tareas[4].estado = 'noreq';
  b.etapas[1].tareas[0].fin = '2026-12-16';
  var r = L.vencenPronto([a, b], '2026-12-16', 7);
  assert.deepStrictEqual(r.map(function (x) { return x.fin; }), ['2026-12-14', '2026-12-16', '2026-12-20']);
  assert.strictEqual(r[0].vencida, true); assert.strictEqual(r[1].vencida, false);
  assert.strictEqual(r[1].valNombre, 'V-B');
  b.etapas.forEach(function (e) { e.tareas.forEach(function (x) { x.estado = 'hecho'; }); });  // terminada: no cuenta
  assert.strictEqual(L.vencenPronto([a, b], '2026-12-16', 7).length, 2);
});

t('ordenarValidaciones', function () {
  var hoy = '2026-12-16';
  var sin = L.nuevaValidacion({ pn: 'sin' }, 1);
  var lejos = L.nuevaValidacion({ pn: 'lejos', fechaFinal: '2027-01-30' }, 2);
  var cerca = L.nuevaValidacion({ pn: 'cerca', fechaFinal: '2026-12-18' }, 3);
  var atras = L.nuevaValidacion({ pn: 'atras', fechaFinal: '2026-12-01' }, 4);
  var orig = [sin, lejos, cerca, atras];
  var o = L.ordenarValidaciones(orig, hoy);
  assert.deepStrictEqual(o.map(function (v) { return v.pn; }), ['atras', 'cerca', 'lejos', 'sin']);
  assert.strictEqual(orig[0], sin);  // no muta
});

t('nombrePorDefecto', function () {
  assert.strictEqual(L.nombrePorDefecto('PT1'), 'V-PT1');
  assert.strictEqual(L.nombrePorDefecto('V-PT1'), 'V-PT1');
});

t('duplicarValidacion', function () {
  var v = L.nuevaValidacion({ pn: 'A', cliente: 'X' }, 1);
  v.etapas[0].tareas[0].estado = 'hecho'; v.etapas[0].tareas[0].fin = '2026-12-20'; v.etapas[0].tareas[0].texto = 'cambiada';
  var d = L.duplicarValidacion(v, 'B', 2);
  assert.strictEqual(d.pn, 'B'); assert.strictEqual(d.nombre, 'V-B'); assert.strictEqual(d.cliente, 'X');
  assert.strictEqual(d.etapas[0].tareas[0].texto, 'cambiada');
  assert.strictEqual(d.etapas[0].tareas[0].estado, 'todo'); assert.strictEqual(d.etapas[0].tareas[0].fin, '');
  assert.notStrictEqual(d.id, v.id);
});

console.log('\n' + ok + ' pruebas correctas');

t('etiquetaGuardar: sucio, reciente y limpio', function () {
  assert.strictEqual(L.etiquetaGuardar(true, false), '💾 Guardar •');
  assert.strictEqual(L.etiquetaGuardar(true, true), '💾 Guardar •');
  assert.strictEqual(L.etiquetaGuardar(false, true), '💾 Guardado ✓');
  assert.strictEqual(L.etiquetaGuardar(false, false), '💾 Guardar');
});
