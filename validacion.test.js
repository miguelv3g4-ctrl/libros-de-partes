// Pruebas de la lógica pura de validacion.js:  node validacion.test.js [ruta-de-salida.zip]
'use strict';
const assert = require('assert');
const fs = require('fs');
const L = require('./validacion.js').logica;

assert.strictEqual(L.crc32(Buffer.from('123456789')), 0xCBF43926);
assert.strictEqual(L.raizPorDefecto('PT00113897-R1'), 'V-PT00113897-R1');
assert.strictEqual(L.raizPorDefecto('V-PT1'), 'V-PT1');
assert.strictEqual(L.raizPorDefecto('v-pt1'), 'v-pt1');
assert.strictEqual(L.raizPorDefecto('A/B:1'), 'V-AB1');

const R = 'V-PT00113897-R1';
assert.strictEqual(L.rutaDe(R, 'datasheet', 'ficha.pdf'), R + '/Datasheet de resina/ficha.pdf');
assert.strictEqual(L.rutaDe(R, 'guia', 'a.docx'), R + '/Guía de trabajo/a.docx');
assert.strictEqual(L.rutaDe(R, 'sueltos', 'EMAR prototipo.xlsx'), R + '/EMAR prototipo.xlsx');
assert.strictEqual(L.rutaDe(R, 'su1', 'foto-001.jpg'), R + '/set up/' + R + '/1. Maquina/foto-001.jpg');
assert.strictEqual(L.rutaDe(R, 'su4', L.nombreFoto(12)), R + '/set up/' + R + '/4. Bomba Hidráulica/foto-012.jpg');
assert.strictEqual(L.nombreFoto(7), 'foto-007.jpg');
assert.strictEqual(L.nombreFoto(1234), 'foto-1234.jpg');

assert.deepStrictEqual(L.dedupe(['a.pdf', 'a.pdf', 'b.pdf', 'A.PDF', 'a.pdf']), ['a.pdf', 'a (2).pdf', 'b.pdf', 'A (3).PDF', 'a (4).pdf']);
assert.deepStrictEqual(L.dedupe(['x', 'x']), ['x', 'x (2)']);
assert.strictEqual(L.limpiarNombre('a\\b/c:d*e?f"g<h>i|j.pdf'), 'abcdefghij.pdf');
assert.strictEqual(L.limpiarNombre('  informe final. '), 'informe final');

// carpetas: 1 raíz + 8 docs + set up + set up/R + 9 fotos = 20
assert.strictEqual(L.carpetasDe(R).length, 20);
assert.strictEqual(L.ITEMS.length, 18);

// ZIP real
const ahora = Date.now();
const d1 = Buffer.from('contenido uno'), d2 = Buffer.from('foto falsa'), d3 = Buffer.from('hoja de cálculo');
const registros = [
  { id: 1, item: 'guia', nombre: 'Guía.txt', tipo: 'text/plain', blob: d1, crc: L.crc32(d1), tam: d1.length, fecha: ahora, orden: 1 },
  { id: 2, item: 'su4', nombre: 'IMG_1.jpg', tipo: 'image/jpeg', blob: d2, crc: L.crc32(d2), tam: d2.length, fecha: ahora, orden: 2 },
  { id: 3, item: 'sueltos', nombre: 'EMAR prototipo.xlsx', tipo: 'application/octet-stream', blob: d3, crc: L.crc32(d3), tam: d3.length, fecha: ahora, orden: 3 }
];
const entradas = L.entradasDe(R, registros);
assert.strictEqual(entradas.length, 23);
const zip = Buffer.concat(L.armarZip(entradas).map(p => Buffer.from(p)));
if (process.argv[2]) fs.writeFileSync(process.argv[2], zip);

const fin = zip.length - 22;
assert.strictEqual(zip.readUInt32LE(fin), 0x06054b50);
assert.strictEqual(zip.readUInt16LE(fin + 10), 23);
let p = zip.readUInt32LE(fin + 16);
assert.strictEqual(p + zip.readUInt32LE(fin + 12), fin);
const nombres = [];
for (let i = 0; i < 23; i++) {
  assert.strictEqual(zip.readUInt32LE(p), 0x02014b50);
  const flags = zip.readUInt16LE(p + 8), crc = zip.readUInt32LE(p + 16), tam = zip.readUInt32LE(p + 24);
  const nl = zip.readUInt16LE(p + 28), el = zip.readUInt16LE(p + 30), off = zip.readUInt32LE(p + 42);
  assert.ok(flags & 0x0800, 'bit UTF-8');
  assert.strictEqual(zip.readUInt32LE(off), 0x04034b50);
  const nom = zip.slice(p + 46, p + 46 + nl).toString('utf8');
  assert.strictEqual(zip.slice(off + 30, off + 30 + nl).toString('utf8'), nom);
  assert.strictEqual(zip.readUInt16LE(p + 46 + nl), 0x7075);
  const datos = zip.slice(off + 30 + nl + el, off + 30 + nl + el + tam);
  assert.strictEqual(L.crc32(datos), crc);
  nombres.push(nom);
  p += 46 + nl + el;
}
assert.ok(nombres.includes(R + '/Guía de trabajo/Guía.txt'));
assert.ok(nombres.includes(R + '/set up/' + R + '/4. Bomba Hidráulica/foto-001.jpg'));
assert.ok(nombres.includes(R + '/EMAR prototipo.xlsx'));
assert.ok(nombres.includes(R + '/ROAD MAP/'));
// extras: el Excel de Set-Up entra en R/set up/R/
const dx = Buffer.from('xlsx falso');
const extra = [{ ruta: L.rutaSetUp(R, 'Set Up PT-1.xlsx'), datos: dx, crc: L.crc32(dx), tam: dx.length, fecha: ahora }];
assert.strictEqual(L.rutaSetUp(R, 'Set Up PT-1.xlsx'), R + '/set up/' + R + '/Set Up PT-1.xlsx');
const conExtra = L.entradasDe(R, registros, extra);
assert.strictEqual(conExtra.length, 24);
assert.strictEqual(conExtra[23].ruta, R + '/set up/' + R + '/Set Up PT-1.xlsx');
assert.strictEqual(L.entradasDe(R, registros).length, 23);
const zipX = Buffer.concat(L.armarZip(conExtra).map(p => Buffer.from(p)));
assert.ok(zipX.includes(Buffer.from(R + '/set up/' + R + '/Set Up PT-1.xlsx')));
// ---- subir carpetas ----
assert.strictEqual(L.normalizarCarpeta('1. Máquina'), '1. maquina');
assert.strictEqual(L.normalizarCarpeta('1.maquina'), '1. maquina');
assert.strictEqual(L.normalizarCarpeta('  1.   MAQUINA '), '1. maquina');
assert.strictEqual(L.normalizarCarpeta('Guía  de   trabajo'), 'guia de trabajo');
assert.strictEqual(L.itemDeCarpeta('1. Máquina').id, 'su1');
assert.strictEqual(L.itemDeCarpeta('9.Cámara').id, 'su9');
assert.strictEqual(L.itemDeCarpeta('Road Map').id, 'roadmap');
assert.strictEqual(L.itemDeCarpeta('Documentación').id, 'documentacion');
assert.strictEqual(L.itemDeCarpeta('otra cosa'), null);
assert.strictEqual(L.itemDeCarpeta(''), null);
// el ejemplo real de Miguel
assert.strictEqual(L.asignarRuta(['set up', 'V-PT00113897-R1', '1. Maquina', 'foto.png']).item, 'su1');
assert.strictEqual(L.asignarRuta(['V-PT00113897-R1', 'set up', 'V-PT00113897-R1', '1. Maquina', 'sub', 'foto.png']).item, 'su1');
assert.strictEqual(L.asignarRuta(['V-PT00113897-R1', 'datasheet de resina', 'a.pdf']).item, 'datasheet');
assert.strictEqual(L.asignarRuta(['V-PT00113897-R1', 'Datasheet', 'a.pdf']).item, null);
assert.strictEqual(L.asignarRuta(['foto.png']).item, 'sueltos');
assert.strictEqual(L.asignarRuta(['foto.png'], '3. V-PT1').item, 'sueltos');
assert.strictEqual(L.asignarRuta(['a.png'], '1. Maquina').item, 'su1');
assert.deepStrictEqual(L.asignarRuta(['Extra', 'x', 'a.png']), { item: null, carpeta: 'x' });
// orden natural
assert.deepStrictEqual(['10.png', '2.png', '1.png', 'B.png', 'a.png'].sort(L.compararNatural), ['1.png', '2.png', '10.png', 'a.png', 'B.png']);
assert.ok(L.compararRutas(['a', '2.png'], ['a', '10.png']) < 0);
assert.ok(L.compararRutas(['a', 'z.png'], ['b', '1.png']) < 0);
// repartir
const arch = [
  { partes: ['set up', 'V-X', '1. Maquina', '10.png'] }, { partes: ['set up', 'V-X', '1. Maquina', '2.png'] },
  { partes: ['set up', 'V-X', '1. Maquina', 'doc.pdf'] }, { partes: ['set up', 'V-X', '9. Camara', 'c.jpg'] },
  { partes: ['V-X', 'datasheet de resina', 'a.pdf'] }, { partes: ['V-X', 'Thumbs.db'] }, { partes: ['V-X', 'misc', 'q.png'] },
  { partes: ['V-X', 'misc', 'r.png'] }, { partes: ['excel.xlsx'] }
];
const rep = L.repartir(arch, '3. V-X');
assert.deepStrictEqual(rep.puntos.su1.map(a => a.partes[3]), ['2.png', '10.png']);
assert.strictEqual(rep.puntos.su9.length, 1);
assert.strictEqual(rep.puntos.datasheet.length, 1);
assert.strictEqual(rep.puntos.sueltos.length, 1);
assert.deepStrictEqual(rep.sinPunto, { misc: 2 });
assert.deepStrictEqual(rep.noAceptados, { su1: 1 });
const res = L.resumenTexto(rep);
assert.strictEqual(res.total, 5);
assert.ok(res.texto.includes('1. Máquina: 2 imágenes') && res.texto.includes('Sin punto: carpeta misc'));
// si se escoge directamente la carpeta del punto
assert.strictEqual(L.repartir([{ partes: ['a.png'] }, { partes: ['s', 'b.png'] }], '1. Máquina').puntos.su1.length, 2);
assert.strictEqual(L.resumenTexto(L.repartir([], 'x')).total, 0);
assert.ok(L.aceptaArchivo(L.itemPorId('guia'), 'a.docx', ''));
assert.ok(!L.aceptaArchivo(L.itemPorId('su2'), 'a.pdf', 'application/pdf'));
assert.ok(L.aceptaArchivo(L.itemPorId('su2'), 'a.HEIC', ''));
// repetidos por crc + tamaño
const cl = L.clavesDe([{ item: 'su1', crc: 123, tam: 10 }, { item: 'su2', crc: 5, tam: 1 }], 'su1');
assert.ok(L.esRepetido(cl, 'su1', 123, 10));
assert.ok(!L.esRepetido(cl, 'su1', 123, 11));
assert.ok(!L.esRepetido(cl, 'su2', 5, 1));
assert.ok(L.esRepetido({ [L.claveDup('su1', 0xFFFFFFFF, 3)]: true }, 'su1', -1, 3));

// resolverNombres: choques al renombrar un punto
var regsN = [{ id: 1, nombre: 'a.jpg' }, { id: 2, nombre: 'b.jpg' }, { id: 3, nombre: '1.1.jpg' }, { id: 4, nombre: 'c.jpg' }];
assert.deepStrictEqual(L.resolverNombres([{ id: 1, nombre: '1.1.jpg' }], regsN), [{ id: 1, nombre: '1.1-2.jpg' }]);
assert.deepStrictEqual(L.resolverNombres([{ id: 1, nombre: '1.1.jpg' }, { id: 3, nombre: '2.jpg' }], regsN), [{ id: 1, nombre: '1.1.jpg' }, { id: 3, nombre: '2.jpg' }]);
assert.deepStrictEqual(L.resolverNombres([{ id: 1, nombre: '2.jpg' }, { id: 2, nombre: '2.jpg' }, { id: 4, nombre: '2.JPG' }], regsN),
  [{ id: 1, nombre: '2.jpg' }, { id: 2, nombre: '2-2.jpg' }, { id: 4, nombre: '2-3.JPG' }]);
assert.deepStrictEqual(L.resolverNombres([{ id: 2, nombre: 'b.jpg' }], regsN), [{ id: 2, nombre: 'b.jpg' }]);

console.log('validacion.test.js: todo bien (' + nombres.length + ' entradas, ' + zip.length + ' bytes)');

(function () {
  var assert = require('assert'), E = require('./validacion.js').logica.etiquetaGuardar;
  assert.strictEqual(E(true, false), '💾 Guardar •');
  assert.strictEqual(E(false, true), '💾 Guardado ✓');
  assert.strictEqual(E(false, false), '💾 Guardar');
  console.log('ok - etiquetaGuardar');
})();

(function () {
  var assert = require('assert'), A = require('./validacion.js').logica.avanceDe;
  var v0 = A([], null);
  assert.strictEqual(v0.listos, 0); assert.ok(v0.tot > 0);
  var v1 = A([{ item: 'su1' }, { item: 'su1' }, { item: 'sueltos' }], { noAplica: { su2: true } });
  assert.strictEqual(v1.listos, 2); // su1 con archivos + su2 no aplica; «sueltos» es opcional y no cuenta
  assert.strictEqual(v1.tot, v0.tot);
  var s1 = v1.items.filter(function (i) { return i.id === 'su1'; })[0];
  assert.ok(s1.listo && s1.n === 2 && !s1.noAplica);
  assert.ok(v1.items.filter(function (i) { return i.id === 'su2'; })[0].noAplica);
  console.log('ok - avanceDe');
})();

(function () {
  var regs = [
    { id: 2, item: 'su1', orden: 2, nombre: 'b.png', tipo: 'image/png', blob: 'B', tam: 10 },
    { id: 1, item: 'su1', orden: 1, nombre: 'a.jpg', tipo: 'image/jpeg', blob: 'A', tam: 5 },
    { id: 3, item: 'guia', orden: 1, nombre: 'x.pdf', tipo: 'application/pdf', blob: 'P', tam: 7 },
    { id: 4, item: 'guia', orden: 2, nombre: 'x.pdf', tipo: 'application/pdf', blob: 'Q', tam: 8 },
    { id: 5, item: 'sueltos', orden: 1, nombre: 'emar.xlsx', tipo: '', blob: 'E', tam: 9 }
  ];
  var r = L.ramasDe(regs, { noAplica: { su2: true } });
  var set = r[r.length - 1];
  assert.strictEqual(set.carpeta, 'set up');
  assert.strictEqual(set.items.length, 9);
  var s1 = set.items[0];
  assert.deepStrictEqual(s1.archivos.map(a => a.nombre), ['foto-001.jpg', 'foto-002.png']);
  assert.strictEqual(s1.archivos[0].blob, 'A');
  assert.ok(s1.listo && set.items[1].noAplica && set.items[1].listo && !set.items[2].listo);
  var guia = r.filter(x => x.carpeta === 'Guía de trabajo')[0];
  assert.deepStrictEqual(guia.items[0].archivos.map(a => a.nombre), ['x.pdf', 'x (2).pdf']);
  var sue = r.filter(x => x.carpeta === '')[0];
  assert.strictEqual(sue.items[0].archivos[0].nombre, 'emar.xlsx');
  assert.ok(sue.items[0].opcional);
  assert.strictEqual(r.length, 10);
  console.log('ok - ramasDe');
})();

(function () {
  var C = L.estaCerrada;
  assert.strictEqual(C({ cerradas: { setup: 123 } }, 'setup'), true);
  assert.strictEqual(C({ cerradas: { setup: 123 } }, 'roadmap'), false);
  assert.strictEqual(C({ cerradas: {} }, 'setup'), false);
  assert.strictEqual(C({ cerradas: { setup: 0 } }, 'setup'), false);
  assert.strictEqual(C({}, 'setup'), false);
  assert.strictEqual(C(null, 'setup'), false);
  assert.strictEqual(C({ cerradas: { setup: 1 } }, ''), false);
  console.log('ok - estaCerrada');
})();
