// Pruebas de vista-excel.js (modelo puro). El dibujo en canvas no se prueba en Node.
const assert = require('assert');
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const SetUp = require('./setup.js');
const VistaExcel = require('./vista-excel.js');
const inflar = (b) => new Uint8Array(zlib.inflateRawSync(Buffer.from(b)));
const RUTA = path.join(__dirname, 'plantillas', 'setup.xlsx');

(async () => {
  if (!fs.existsSync(RUTA)) { console.log('vista-excel.test.js: sin plantilla, nada que probar'); return; }
  const plantilla = new Uint8Array(fs.readFileSync(RUTA));
  const bytes = await SetUp.logica.armarXlsx(plantilla, { F7: 'Cliente de prueba', F8: 'PT00113897-R1', P10: 16, F11: '2026-12-16' }, inflar);
  const ent = await SetUp.logica.leerZip(bytes, inflar);
  const m = VistaExcel.modelo(ent);
  assert.ok(m.ncols > 10 && m.nfilas > 100, 'tamaño ' + m.ncols + 'x' + m.nfilas);
  assert.ok(m.ancho > 0 && m.alto > 0, 'ancho/alto');
  assert.ok(m.colX.every((v, i) => i === 0 || v >= m.colX[i - 1]) && m.rowY.every((v, i) => i === 0 || v >= m.rowY[i - 1]), 'acumulados crecientes');
  const valores = Object.values(m.celdas).map(c => c.v);
  assert.ok(valores.some(v => /Lleva Secado/i.test(v)), 'texto «Lleva Secado»');
  assert.strictEqual(m.celdas['7,6'].v, 'Cliente de prueba', 'F7');
  assert.strictEqual(m.celdas['8,6'].v, 'PT00113897-R1', 'F8');
  assert.ok(m.merges.some(g => g.r1 === 20 && g.c1 === 6 && g.c2 === 7), 'merge F20:G20');
  assert.ok(m.imagenes.length >= 1 && m.imagenes.every(i => i.datos && i.datos.length > 0), 'imágenes del dibujo: ' + m.imagenes.length);
  const est = m.estilos[m.celdas['7,6'].s];
  assert.ok(est && est.font && est.font.sz > 0, 'estilo de F7');
  assert.ok(Object.values(m.celdas).some(c => (m.estilos[c.s] || {}).fill), 'hay rellenos');
  assert.ok(Object.values(m.celdas).some(c => { const b = (m.estilos[c.s] || {}).border; return b && (b.left || b.top); }), 'hay bordes');
  console.log('vista-excel.test.js: ok (' + m.ncols + ' col x ' + m.nfilas + ' filas, ' + m.imagenes.length + ' imágenes, ' + m.merges.length + ' uniones)');
})().catch(e => { console.error(e); process.exit(1); });
