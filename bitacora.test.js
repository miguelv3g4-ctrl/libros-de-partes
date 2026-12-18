// Pruebas de la lógica pura de bitacora.js:  node bitacora.test.js
'use strict';
const assert = require('assert');
const L = require('./bitacora.js').logica;

// orden de pestañas (decisión de Miguel)
assert.deepStrictEqual(L.TABS.map(t => t.id), ['protocolo', 'checklist', 'carpetas', 'setup', 'roadmap', 'notas']);
assert.deepStrictEqual(L.TABS.map(t => t.nombre), ['Protocolo', 'Checklist', 'Carpetas de validación y Set-Up', 'Set-Up', 'Road map', 'Notas de la validación']);

// normalizar y unir PN de varias fuentes
assert.strictEqual(L.claveDe('  AB   123 '), 'ab 123');
const u = L.unirPNs([['AB-10', ' ab-2 ', ''], ['ab-10', 'AB-2', null], ['C 1'], undefined]);
assert.deepStrictEqual(u.map(x => x.pn), ['ab-2', 'AB-10', 'C 1']);   // orden natural, primer texto original
assert.deepStrictEqual(L.unirPNs([['X  Y'], ['x y']]), [{ clave: 'x y', pn: 'X Y' }]);
assert.deepStrictEqual(L.unirPNs([]), []);

// PN por defecto
assert.strictEqual(L.pnPorDefecto(' P-1 ', [{ pn: 'Z', pct: 10, modificada: 5 }]), 'P-1');
const vs = [{ pn: 'A', pct: 100, modificada: 9 }, { pn: 'B', pct: 40, modificada: 3 }, { pn: 'C', pct: 0, modificada: 7 }, { pn: '', pct: 0, modificada: 99 }];
assert.strictEqual(L.pnPorDefecto('', vs), 'C');
assert.strictEqual(L.pnPorDefecto('', [{ pn: 'A', pct: 100, modificada: 1 }]), '');
assert.strictEqual(L.pnPorDefecto(null, []), '');

// validación elegida del checklist
const av = v => ({ pct: v.pct });
const lv = [{ pn: 'A 1', pct: 100, creada: 9, modificada: 9, id: 'a' }, { pn: 'a 1', pct: 50, creada: 2, id: 'b' }, { pn: 'a  1', pct: 10, creada: 5, id: 'c' }, { pn: 'Z', pct: 0, creada: 99, id: 'z' }];
assert.strictEqual(L.elegirValidacion(lv, 'A 1', av).id, 'c');
assert.strictEqual(L.elegirValidacion([lv[0]], 'a 1', av).id, 'a');
assert.strictEqual(L.elegirValidacion(lv, 'nada', av), null);
assert.strictEqual(L.elegirValidacion(lv, '', av), null);

// estado de cada pestaña
const E = L.estadoPestana;
assert.strictEqual(E('protocolo', { fichas: 1 }), 'terminado');
assert.strictEqual(E('protocolo', { fichas: 0 }), 'vacio');
assert.strictEqual(E('checklist', { existe: false }), 'vacio');
assert.strictEqual(E('checklist', { existe: true, pct: 60 }), 'progreso');
assert.strictEqual(E('checklist', { existe: true, pct: 100 }), 'terminado');
assert.strictEqual(E('roadmap', { existe: true, aprobado: true }), 'terminado');
assert.strictEqual(E('roadmap', { existe: true, aprobado: false }), 'progreso');
assert.strictEqual(E('roadmap', {}), 'vacio');
assert.strictEqual(E('setup', { imagen: true, hoja: true }), 'terminado');
assert.strictEqual(E('setup', { imagen: false, hoja: true }), 'progreso');
assert.strictEqual(E('setup', {}), 'vacio');
assert.strictEqual(E('carpetas', { listos: 17, tot: 17, archivos: 30 }), 'terminado');
assert.strictEqual(E('carpetas', { listos: 3, tot: 17, archivos: 5 }), 'progreso');
assert.strictEqual(E('carpetas', { listos: 0, tot: 17, archivos: 0 }), 'vacio');
assert.strictEqual(E('carpetas', { listos: 0, tot: 0, archivos: 0 }), 'vacio');
assert.strictEqual(E('notas', { estados: [] }), 'vacio');
assert.strictEqual(E('notas', { estados: ['aprobada', 'aprobada'] }), 'terminado');
assert.strictEqual(E('notas', { estados: ['aprobada', 'pendiente'] }), 'progreso');
assert.strictEqual(E('notas', { estados: ['rechazada'] }), 'progreso');
assert.strictEqual(E('inexistente', {}), 'vacio');

// textos
assert.strictEqual(L.textoAvance(5, 20, 'tareas'), 'Va 5 de 20 tareas (25 %)');
assert.strictEqual(L.textoAvance(0, 0), 'Va 0 de 0 (0 %)');
assert.deepStrictEqual(['terminado', 'progreso', 'vacio'].map(L.marcaDe), ['✓', '⏳', '—']);
assert.strictEqual(L.estadoDePagina({}), 'pendiente');
assert.strictEqual(L.estadoDePagina({ estado: 'aprobada' }), 'aprobada');
assert.strictEqual(L.estadoDePagina({ estado: 'raro' }), 'pendiente');
console.log('bitacora.test.js: todo bien');

// modo de la pantalla y tarjetas del modo edición
assert.strictEqual(L.modoValido(undefined), 'ver');
assert.strictEqual(L.modoValido(''), 'ver');
assert.strictEqual(L.modoValido('otro'), 'ver');
assert.strictEqual(L.modoValido('editar'), 'editar');
assert.strictEqual(L.modoValido('ver'), 'ver');
assert.deepStrictEqual(L.TARJETAS.map(t => t.id), L.TABS.map(t => t.id));
assert.deepStrictEqual(L.TARJETAS.map(t => t.ir), ['protocolo', 'agenda', 'validacion', 'setup', 'roadmap', 'notas']);
assert.strictEqual(L.textoCorto('carpetas', { listos: 12, tot: 18 }), '12 de 18 puntos');
assert.strictEqual(L.textoCorto('roadmap', { aprobado: true }), 'Aprobado');
assert.strictEqual(L.textoCorto('notas', { infos: [1, 2, 3] }), '3 hojas');
console.log('ok - modos y tarjetas');
