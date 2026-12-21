// Pruebas de la lógica pura de bitacora.js:  node bitacora.test.js
'use strict';
const assert = require('assert');
const L = require('./bitacora.js').logica;

// orden de pestañas (decisión de Miguel)
assert.deepStrictEqual(L.TABS.map(t => t.id), ['protocolo', 'checklist', 'carpetas', 'setup', 'roadmap', 'notas']);
assert.deepStrictEqual(L.TABS.map(t => t.nombre), ['Protocolo', 'Checklist', 'Carpetas para Set-Up', 'Set-Up', 'Road map', 'Notas de la validación']);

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
assert.strictEqual(E('protocolo', { fichas: 1, faltan: ['PQ'] }), 'progreso');
assert.strictEqual(E('protocolo', { fichas: 2, faltan: [] }), 'terminado');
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
// sección cerrada a mano => terminada, sin importar el avance
['protocolo', 'checklist', 'roadmap', 'setup', 'carpetas', 'notas'].forEach(t => {
  assert.strictEqual(E(t, { cerrada: 1700000000000 }), 'terminado');
  assert.strictEqual(E(t, { cerrada: 1700000000000, existe: true, pct: 10, listos: 1, tot: 17, estados: ['pendiente'] }), 'terminado');
});
assert.strictEqual(E('checklist', { cerrada: 0, existe: true, pct: 10 }), 'progreso');
assert.strictEqual(E('carpetas', { cerrada: 0, listos: 0, tot: 17, archivos: 0 }), 'vacio');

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

// estante: orden por última actividad (más reciente primero; empate por PN natural)
const est = [{ clave: 'b-10', pn: 'B-10', act: 5 }, { clave: 'b-2', pn: 'B-2', act: 5 }, { clave: 'a', pn: 'A', act: 9 }, { clave: 'z', pn: 'Z', act: 0 }];
assert.deepStrictEqual(L.ordenarEstante(est).map(x => x.pn), ['A', 'B-2', 'B-10', 'Z']);
assert.strictEqual(est[0].pn, 'B-10');                       // no cambia la lista original
assert.deepStrictEqual(L.ordenarEstante(null), []);
// última actividad por PN: la fecha más reciente entre todas las fuentes (número, ISO o vacío)
const ac = L.actividadPorPN([[{ pn: 'A 1', ts: 100 }, { pn: 'B', ts: 5 }], [{ pn: 'a  1', ts: 300 }, { pn: '', ts: 999 }], [{ pn: 'B', ts: '2026-12-18T10:00:00Z' }, { pn: 'C', ts: null }], undefined]);
assert.strictEqual(ac['a 1'], 300); assert.strictEqual(ac['b'], Date.parse('2026-12-18T10:00:00Z')); assert.strictEqual(ac['c'], 0);
assert.strictEqual(L.tsDe('basura'), 0);
// buscador: sin importar mayúsculas, espacios ni guiones
const fe = [{ pn: 'AB-123 X' }, { pn: 'zz 9' }, { pn: 'Ab_45' }];
assert.deepStrictEqual(L.filtrarEstante(fe, 'ab123').map(x => x.pn), ['AB-123 X']);
assert.deepStrictEqual(L.filtrarEstante(fe, ' AB - 1 ').map(x => x.pn), ['AB-123 X']);
assert.deepStrictEqual(L.filtrarEstante(fe, 'z z9').map(x => x.pn), ['zz 9']);
assert.deepStrictEqual(L.filtrarEstante(fe, 'ab45').map(x => x.pn), ['Ab_45']);
assert.strictEqual(L.filtrarEstante(fe, '').length, 3);
assert.strictEqual(L.filtrarEstante(fe, 'nada').length, 0);
// separadores: mismo orden e ids que TABS, con etiqueta corta
assert.deepStrictEqual(L.separadores().map(s => s.id), L.TABS.map(t => t.id));
assert.deepStrictEqual(L.separadores().map(s => s.corto), ['Protocolo', 'Checklist', 'Carpetas para Set-Up', 'Set-Up', 'Road map', 'Notas de validación']);
// fecha corta 18dic26 y color estable por PN
assert.strictEqual(L.fechaCorta(new Date(2026, 11, 18).getTime()), '18dic26');
assert.strictEqual(L.fechaCorta(0), '');
assert.strictEqual(L.colorPN('AB 1'), L.colorPN(' ab 1 '));
console.log('bitacora.test.js: estante ok');

// lomo: alto estable por PN y dentro de 280-320
['A', 'AB-123 X', 'zz 9', '', '12345-678', 'Ab_45'].forEach(pn => { const a = L.altoLomo(pn); assert.ok(a >= 280 && a <= 320, pn + ' ' + a); assert.strictEqual(a, L.altoLomo(pn)); });
assert.strictEqual(L.altoLomo(' ab 1 '), L.altoLomo('AB 1'));
// portada: pieza del Road map (texto, Blob u objeto) → miniatura de la hoja 1 → ninguna
assert.deepStrictEqual(L.imagenPortada('data:image/png;base64,AAA', 'blob:m'), { tipo: 'pieza', src: 'data:image/png;base64,AAA' });
assert.deepStrictEqual(L.imagenPortada(null, 'blob:m'), { tipo: 'mini', src: 'blob:m' });
assert.deepStrictEqual(L.imagenPortada('  ', ''), { tipo: 'ninguna' });
assert.deepStrictEqual(L.imagenPortada(undefined, undefined), { tipo: 'ninguna' });
const bl = new Blob(['x'], { type: 'image/png' });
assert.strictEqual(L.imagenPortada(bl, 'm').blob, bl);
assert.strictEqual(L.imagenPortada({ blob: bl }, null).blob, bl);
assert.deepStrictEqual(L.imagenPortada({ src: 'data:x' }, null), { tipo: 'pieza', src: 'data:x' });
assert.strictEqual(L.imagenPortada(new Blob([]), 'm').tipo, 'mini');
console.log('bitacora.test.js: lomo y portada ok');

// PN especial: su libro y su lomo son las imágenes originales (la clave contiene pt00113897-r1)
assert.strictEqual(L.esPNEspecial('PT00113897-R1'), true);
assert.strictEqual(L.esPNEspecial('V-PT00113897-R1'), true);
assert.strictEqual(L.esPNEspecial('PT 00113897-R1'), true);
assert.strictEqual(L.esPNEspecial('  v - pt00113897-r1 '), true);
assert.strictEqual(L.esPNEspecial('PT00113897-R2'), false);
assert.strictEqual(L.esPNEspecial('PT00113897-RI'), false);
assert.strictEqual(L.esPNEspecial(''), false);
assert.strictEqual(L.esPNEspecial(null), false);
// repisas: el primer estante pierde sitio en la de arriba (el libro original ocupa el comienzo)
assert.deepStrictEqual(L.cabenPorRepisa(), [6, 11, 10]);
assert.deepStrictEqual(L.cabenPorRepisa(L.REPISAS, 1), [8, 11, 10]);   // estante vacío: repisa de arriba completa
// posiciones: el lomo 0 queda en la repisa de arriba, justo a la derecha del libro original, con su alto
let pe = L.posicionesEstante(0);
assert.strictEqual(pe.estantes, 1); assert.deepStrictEqual(pe.pos, []);
pe = L.posicionesEstante(3);
assert.strictEqual(pe.estantes, 1);
assert.strictEqual(pe.pos[0].repisa, 0); assert.strictEqual(pe.pos[0].estante, 0);
assert.ok(Math.abs(pe.pos[0].x - (L.LIBRO_ESP.x + L.PASO_LOMO * (L.LIBRO_ESP.x2 - L.LIBRO_ESP.x))) < 1e-9);   // tapa casi toda la tapa lateral del original (queda una franja)
assert.ok(Math.abs(pe.pos[0].y + pe.pos[0].h - L.REPISAS[0].b) < 1e-9);   // parado sobre el piso
assert.ok(Math.abs(pe.pos[0].w - pe.pos[0].h * 1284 / 1225 * 150 / 360) < 1e-9);
assert.ok(Math.abs(pe.pos[1].x - (pe.pos[0].x + pe.pos[0].w * L.PASO_LOMO)) < 1e-9);   // cada uno tapa casi toda la tapa lateral del anterior
// la séptima ya cae en la repisa de en medio, empezando a la izquierda
pe = L.posicionesEstante(7);
assert.strictEqual(pe.pos[5].repisa, 0); assert.strictEqual(pe.pos[6].repisa, 1); assert.ok(Math.abs(pe.pos[6].x - 0.116) < 1e-9);
assert.ok(Math.abs(pe.pos[6].h - 0.92 * (0.615 - 0.407)) < 1e-9);
// al llenarse las 3 repisas (6 + 11 + 10 = 27) se agrega un segundo estante
assert.strictEqual(L.posicionesEstante(27).estantes, 1);
pe = L.posicionesEstante(28);
assert.strictEqual(pe.estantes, 2); assert.strictEqual(pe.pos[27].estante, 1); assert.strictEqual(pe.pos[27].repisa, 0);
assert.ok(Math.abs(pe.pos[27].x - 0.116) < 1e-9);
// nunca se pasa del interior útil
L.posicionesEstante(80).pos.forEach(p => { assert.ok(p.x >= 0.116 - 1e-9 && p.x + p.w <= 0.882 + 1e-9, JSON.stringify(p)); });
console.log('bitacora.test.js: estante de madera ok');

// nueva bitácora: unión sin duplicados y validación del número de parte
const nu = L.unirNuevas([{ pn: ' ab  1 ', creada: 50 }, { pn: '', creada: 1 }], [{ pn: 'AB 1', creada: 20 }, { pn: 'C-2', creada: 7 }, null]);
assert.deepStrictEqual(nu, [{ pn: 'ab 1', creada: 20 }, { pn: 'C-2', creada: 7 }]);
const ent = [{ pn: 'X', creada: 3 }]; L.unirNuevas(ent, [{ pn: 'x', creada: 1 }]);
assert.deepStrictEqual(ent, [{ pn: 'X', creada: 3 }]);   // no muta
assert.deepStrictEqual(L.unirNuevas(null, undefined), []);
const ex = [{ clave: 'ab 1', pn: 'AB 1' }];
assert.deepStrictEqual(L.validarNuevoPN('   ', ex), { ok: false, motivo: 'vacio' });
assert.deepStrictEqual(L.validarNuevoPN(null, ex), { ok: false, motivo: 'vacio' });
assert.deepStrictEqual(L.validarNuevoPN(' ab   1 ', ex), { ok: false, motivo: 'existe', clave: 'ab 1' });
assert.strictEqual(L.validarNuevoPN('PT00113897-R1', []).motivo, 'existe');
assert.strictEqual(L.validarNuevoPN('x'.repeat(61), ex).motivo, 'largo');
assert.strictEqual(L.validarNuevoPN('x'.repeat(60), ex).ok, true);
assert.deepStrictEqual(L.validarNuevoPN('  Z  9 ', ex), { ok: true, pn: 'Z 9', clave: 'z 9' });
console.log('bitacora.test.js: nueva bitácora ok');

// ---- clientes: un estante por cliente ----
assert.strictEqual(L.claveCliente('  Cardinal   HEALTH '), 'cardinal health');
assert.strictEqual(L.claveCliente(null), '');
// unirNuevas conserva el cliente
assert.deepStrictEqual(L.unirNuevas([{ pn: 'A', creada: 5, cliente: 'Uno' }], [{ pn: 'a', creada: 9 }]), [{ pn: 'A', creada: 5, cliente: 'Uno' }]);
assert.deepStrictEqual(L.unirNuevas([{ pn: 'A', creada: 5, cliente: 'Uno' }], [{ pn: 'a', creada: 9, cliente: ' Dos ' }]), [{ pn: 'A', creada: 5, cliente: 'Dos' }]);
assert.deepStrictEqual(L.unirNuevas([{ pn: 'A', creada: 5 }], [{ pn: 'a', creada: 9, cliente: 'Dos' }]), [{ pn: 'A', creada: 5, cliente: 'Dos' }]);
// validarCliente
assert.deepStrictEqual(L.validarCliente('   '), { ok: false, motivo: 'vacio' });
assert.deepStrictEqual(L.validarCliente(null), { ok: false, motivo: 'vacio' });
assert.deepStrictEqual(L.validarCliente('x'.repeat(41)), { ok: false, motivo: 'largo' });
assert.strictEqual(L.validarCliente('x'.repeat(40)).ok, true);
assert.deepStrictEqual(L.validarCliente('  Cardinal   Health '), { ok: true, cliente: 'Cardinal Health' });
// clientesPorPN: prioridad nuevas > Agenda > Set-Up > ficha > libros
const fu = {
  nuevas: [{ pn: 'P1', cliente: 'De Nueva' }, { pn: '', cliente: 'Sin pn' }],
  vals: [{ pn: 'p1', cliente: 'Agenda1', modificada: 5 }, { pn: 'P2', cliente: 'Agenda viejo', modificada: 1 }, { pn: 'p2', cliente: 'Agenda nuevo', modificada: 8 }, { pn: 'P3', cliente: '' }],
  setups: [{ pn: 'P2', valores: { F7: 'SetUp2' }, modificada: 9 }, { pn: 'P3', valores: { F7: 'Viejo' }, modificada: 1 }, { pn: 'p3', valores: { F7: 'SetUp3' }, modificada: 4 }, { valores: { F7: 'x' } }, { pn: 'P4', valores: { F7: '  ' }, modificada: 3 }],
  fichas: [{ pn: 'P4', pnTexto: 'P4', json: { cliente: { v: 'Ficha4' } }, fecha: 5 }, { pn: 'P5', json: { cliente: 'No encontrado' }, fecha: 9 }, { pn: 'P6', json: { cliente: 'Ficha6' }, fecha: 1 }, { pn: 'P6', json: { cliente: 'Ficha6 nueva' }, fecha: 7 }],
  libros: [{ pn: 'P5', cliente: 'Libro5' }, { pn: 'P6', cliente: 'Libro6' }, { pn: 'P7', cliente: 'Libro7' }, { cliente: 'nada' }]
};
assert.deepStrictEqual(L.clientesPorPN(fu), { p1: 'De Nueva', p2: 'Agenda nuevo', p3: 'SetUp3', p4: 'Ficha4', p6: 'Ficha6 nueva', p5: 'Libro5', p7: 'Libro7' });
assert.deepStrictEqual(L.clientesPorPN(null), {});
// agruparPorCliente
const it = (pn, act, cliente) => ({ clave: pn.toLowerCase(), pn, act, cliente });
const gr = L.agruparPorCliente([it('A', 90, 'Cardinal Health'), it('B', 80, 'Otro'), it('C', 70, 'CARDINAL HEALTH'), it('D', 60, ''), it('E', 95, 'Otro'), it('F', 50)]);
assert.deepStrictEqual(gr.map(g => g.clave), ['otro', 'cardinal health', '']);
assert.deepStrictEqual(gr.map(g => g.nombre), ['Otro', 'Cardinal Health', '']);
assert.deepStrictEqual(gr[0].items.map(x => x.pn), ['B', 'E']);
assert.deepStrictEqual(gr[1].items.map(x => x.pn), ['A', 'C']);
assert.deepStrictEqual(gr[2].items.map(x => x.pn), ['D', 'F']);
assert.deepStrictEqual(L.agruparPorCliente([]), []);
assert.deepStrictEqual(L.agruparPorCliente([it('Z', 1, '')]).map(g => g.clave), ['']);
// posicionesEstante sin libro original
const sinO = L.posicionesEstante(3, L.REPISAS, false);
assert.strictEqual(sinO.pos[0].x, 0.116);
assert.strictEqual(sinO.estantes, 1);
const capSin = L.cabenPorRepisa(L.REPISAS, 1);
assert.strictEqual(L.posicionesEstante(capSin[0], L.REPISAS, false).pos.filter(p => p.repisa === 0).length, capSin[0]);
assert.strictEqual(L.posicionesEstante(capSin[0] + 1, L.REPISAS, false).pos[capSin[0]].repisa, 1);
assert.strictEqual(L.posicionesEstante(1, L.REPISAS).pos[0].x > 0.116, true);   // por defecto reserva el libro original
console.log('bitacora.test.js: clientes ok');

// libro animado: textos de la vista previa
assert.strictEqual(L.textoFaltan([]), '');
assert.strictEqual(L.textoFaltan(['A']), 'Falta: A');
assert.strictEqual(L.textoFaltan(['A', 'B']), 'Falta: A, B');
assert.strictEqual(L.textoFaltan(['A', 'B', 'C', 'D', 'E']), 'Falta: A, B y 3 más');
const hc = L.htmlCarpetas([{ etiqueta: '<b>Uno</b>', listo: true, n: 3 }, { etiqueta: 'Dos', n: 0 }, { etiqueta: 'Tres', noAplica: true }, { etiqueta: 'Cuatro', listo: true, n: 1 }]);
assert.ok(hc.indexOf('&lt;b&gt;Uno&lt;/b&gt;') > 0 && hc.indexOf('<b>Uno') < 0);
assert.ok(hc.indexOf('✓ 3 archivos') > 0 && hc.indexOf('Pendiente') > 0 && hc.indexOf('No aplica') > 0 && hc.indexOf('✓ 1 archivo<') > 0);
// imagen del Set-Up: 10 % vacío a la derecha con una rayita suelta
(function () {
  const W = 100, H = 200, px = new Uint8ClampedArray(W * H * 4).fill(255);
  const p = (x, y) => { px[(y * W + x) * 4] = px[(y * W + x) * 4 + 1] = 0; };
  for (let y = 0; y < H; y++) { p(2, y); p(89, y); } p(96, 50);
  assert.deepStrictEqual(L.orillas(px, W, H), { izq: 1, der: 9 });
  assert.strictEqual(L.orillas(new Uint8ClampedArray(W * H * 4).fill(255), W, H), null);
})();
console.log('bitacora.test.js: libro animado ok');
