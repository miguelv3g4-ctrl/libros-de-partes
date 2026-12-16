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
console.log('validacion.test.js: todo bien (' + nombres.length + ' entradas, ' + zip.length + ' bytes)');
