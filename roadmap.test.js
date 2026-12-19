// Pruebas de la lógica pura de roadmap.js:  node roadmap.test.js
'use strict';
const assert = require('assert');
const L = require('./roadmap.js').logica;

function ptsDe(r) { return r.cavidades; }
function porEtq(r) { const o = {}; r.cavidades.forEach(c => { o[c.etiqueta] = c; }); return o; }

// 1) 16 cavidades, 2 zonas (2 columnas x 1 fila), rejilla 8x1, por columnas del molde, izq->der, arr->abj
{
  const r = L.generarPatron({ zonasCols: 2, zonasFilas: 1, nZonas: 2, porZona: 8, acomodo: 'rejilla', filas: 8, cols: 1,
    numeracion: 'columnas', sentido: { h: 'izq-der', v: 'arr-abj' }, letra: 'H', inicio: 1 });
  assert.strictEqual(r.cavidades.length, 16);
  const e = porEtq(r);
  assert.strictEqual(Object.keys(e).length, 16);
  const h1 = e.H1, h8 = e.H8, h9 = e.H9, h16 = e.H16;
  assert(h1.x < 0.5 && h8.x < 0.5 && Math.abs(h1.x - h8.x) < 1e-9, 'H1 y H8 en la primera columna');
  assert(h1.y < h8.y, 'H1 arriba, H8 abajo');
  for (let i = 1; i < 8; i++) assert(e['H' + i].y < e['H' + (i + 1)].y);
  assert(h9.x > 0.5 && h9.x > h1.x, 'H9 en la segunda columna');
  assert(Math.abs(h9.y - h1.y) < 1e-9, 'H9 arriba, a la altura de H1');
  assert(h16.y > h9.y);
  assert.strictEqual(r.textos.length, 4);   // 2 zonas + 2 rótulos de columna
  assert.strictEqual(r.textos[0].texto, 'Zona 1');
  assert.deepStrictEqual(r.textos.filter(t => t.linea).map(t => t.texto), ['Columna A ↓\nH1 a H8', 'Columna B ↓\nH9 a H16']);
  assert(/^Zonas 1-2 Cavidades\n16 cavidades$/.test(r.leyenda), r.leyenda);
}

// 1b) derecha->izquierda y abajo->arriba
{
  const r = L.generarPatron({ zonasCols: 2, zonasFilas: 1, nZonas: 2, porZona: 8, filas: 8, cols: 1, numeracion: 'columnas', sentido: { h: 'der-izq', v: 'abj-arr' } });
  const e = porEtq(r);
  assert(e.H1.x > 0.5 && e.H1.y > e.H2.y, 'H1 abajo a la derecha');
}

// 2) 64 cavidades, 8 zonas 2x4, circulo de 8, por zona, horario
{
  const ang = 30;
  const r = L.generarPatron({ zonasCols: 2, zonasFilas: 4, nZonas: 8, porZona: 8, acomodo: 'circulo', anguloIni: ang,
    numeracion: 'zona', sentido: { giro: 'horario' }, letra: 'H', inicio: 1 });
  assert.strictEqual(r.cavidades.length, 64);
  const e = porEtq(r);
  assert.strictEqual(Object.keys(e).length, 64);
  for (let n = 1; n <= 64; n++) assert(e['H' + n], 'falta H' + n);
  const lay = L.zonasLayout({ area: L.opcionesBase().area, zonasCols: 2, zonasFilas: 4, nZonas: 8 });
  const orden = L.ordenDeZonas(lay, { sentido: {} });
  orden.forEach((id, rango) => {
    const z = lay[id], c = e['H' + (rango * 8 + 1)];
    const a = Math.atan2(c.x - z.cx, -(c.y - z.cy) * 9 / 16) * 180 / Math.PI;
    assert(Math.abs(((a - ang) % 360 + 360) % 360) < 0.5 || Math.abs(((a - ang) % 360 + 360) % 360 - 360) < 0.5, 'primera de la zona en el ángulo inicial');
    // la segunda sigue a favor del reloj
    const c2 = e['H' + (rango * 8 + 2)];
    const a2 = (Math.atan2(c2.x - z.cx, -(c2.y - z.cy) * 9 / 16) * 180 / Math.PI - ang + 720) % 360;
    assert(Math.abs(a2 - 45) < 0.5, 'segunda a 45° a favor del reloj');
  });
  // antihorario: la segunda queda a -45°
  const r2 = L.generarPatron({ zonasCols: 2, zonasFilas: 4, nZonas: 8, porZona: 8, acomodo: 'circulo', anguloIni: ang, numeracion: 'zona', sentido: { giro: 'antihorario' } });
  const e2 = porEtq(r2), z0 = lay[orden[0]];
  const b = (Math.atan2(e2.H2.x - z0.cx, -(e2.H2.y - z0.cy) * 9 / 16) * 180 / Math.PI - ang + 720) % 360;
  assert(Math.abs(b - 315) < 0.5, 'antihorario');
}

// 3) letra vacía e inicio 101
{
  const r = L.generarPatron({ zonasCols: 1, zonasFilas: 1, nZonas: 1, porZona: 4, filas: 2, cols: 2, letra: '', inicio: 101, numeracion: 'filas' });
  assert.deepStrictEqual(r.cavidades.map(c => c.etiqueta).sort(), ['101', '102', '103', '104']);
}

// 4) todas las posiciones dentro de 0..1 (varias combinaciones)
{
  const combos = [
    { acomodo: 'rejilla', filas: 8, cols: 1, numeracion: 'columnas' },
    { acomodo: 'circulo', anguloIni: 17, numeracion: 'reloj', relojCentro: 'molde' },
    { acomodo: 'circulo', numeracion: 'zona' },
    { acomodo: 'rejilla', filas: 2, cols: 4, numeracion: 'filas' },
    { acomodo: 'circulo', porZona: 1, numeracion: 'zona' }
  ];
  combos.forEach(o => {
    const r = L.generarPatron(Object.assign({ zonasCols: 2, zonasFilas: 4, nZonas: 8, porZona: 8 }, o));
    const n = r.cavidades.length;
    assert.strictEqual(new Set(r.cavidades.map(c => c.etiqueta)).size, n, 'etiquetas únicas');
    r.cavidades.concat(r.textos).forEach(c => { assert(c.x >= 0 && c.x <= 1 && c.y >= 0 && c.y <= 1, JSON.stringify(c)); });
  });
}

// 5) reloj: alrededor del centro del molde, arranca arriba
{
  const ps = L.posicionesCirculo(0.5, 0.5, 0.2, 0.3, 4, 0);   // arriba, derecha, abajo, izquierda
  const et = L.numerar(ps, 'reloj', { giro: 'horario' }, 'H', 1, { centro: 'molde' });
  assert.deepStrictEqual(et, ['H1', 'H2', 'H3', 'H4']);
  const et2 = L.numerar(ps, 'reloj', { giro: 'antihorario' }, 'H', 1, { centro: 'molde' });
  assert.deepStrictEqual(et2, ['H1', 'H4', 'H3', 'H2']);
}

// 6) numerar por filas
{
  const ps = L.posicionesRejilla({ x: 0, y: 0, w: 1, h: 1 }, 2, 3, 0);
  assert.deepStrictEqual(L.numerar(ps, 'filas', { h: 'izq-der', v: 'arr-abj' }, 'A', 1), ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']);
  assert.deepStrictEqual(L.numerar(ps, 'filas', { h: 'der-izq', v: 'abj-arr' }, '', 1), ['6', '5', '4', '3', '2', '1']);
  assert.deepStrictEqual(L.numerar(ps, 'columnas', { h: 'izq-der', v: 'arr-abj' }, '', 1), ['1', '3', '5', '2', '4', '6']);
}

// 7) orden manual de zonas
{
  const r = L.generarPatron({ zonasCols: 2, zonasFilas: 1, nZonas: 2, porZona: 1, filas: 1, cols: 1, numeracion: 'zona', ordenZonasModo: 'manual', ordenZonas: [1, 0] });
  assert(r.cavidades[0].x > 0.5 && r.cavidades[0].etiqueta === 'H1', 'la zona 2 (derecha) va primero');
}

// 8) nuevoMapa y fecha
{
  const m = L.nuevoMapa('PT1', '2026-12-16');
  assert.strictEqual(m.titulo, 'Road Map PT1');
  assert.strictEqual(m.actualizado, '2026-12-16');
  assert.strictEqual(m.fondo.opacidad, 0.35);
  assert.strictEqual(m.aprobado, null);
  assert.deepStrictEqual(Object.keys(m.pos).sort(), ['actualizado', 'leyenda', 'titulo', 'vista']);
  assert.strictEqual(L.fechaCorta('2026-12-16'), '16/12/26');
  assert.strictEqual(L.fechaCorta(''), '');
  assert.strictEqual(L.normPN('  PT001-R1 '), 'pt001-r1');
}

// 9) imagen de la pieza: quitar fondo (con inundación) y tinte
{
  // 5x5 fondo blanco, cuadro 3x3 negro con un hueco blanco en el centro (no se debe quitar)
  const w = 5, h = 5, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, dentro = x >= 1 && x <= 3 && y >= 1 && y <= 3, hueco = x === 2 && y === 2;
    const v = dentro && !hueco ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  const q = L.quitarFondo(d, w, h, 30);
  assert.strictEqual(q, 16, 'solo el fondo exterior');
  assert.strictEqual(d[(2 * w + 2) * 4 + 3], 255, 'el hueco interior se queda');
  assert.strictEqual(d[3], 0);
  assert.deepStrictEqual(L.cajaOpaca(d, w, h, 8), { x: 1, y: 1, w: 3, h: 3 });
  L.tintar(d, '#B48CFF');
  const i = (1 * w + 1) * 4, j = (2 * w + 2) * 4;   // negro -> sombra del tinte; blanco -> casi el color
  assert(d[i] < 40 && d[j] === Math.min(255, Math.round(180)));
}

{ // patronDePlaca: placa real de Miguel (vertical, TOP arriba, sin espejo)
  const zonas = [];
  for (let i = 0; i < 8; i++) zonas.push({ n: 1 + i, tipo: 'cavidad', cavidad: 1 + i, x: 0.40, y: 0.10 + i * 0.10 });
  for (let i = 0; i < 8; i++) zonas.push({ n: 16 - i, tipo: 'cavidad', cavidad: 16 - i, x: 0.60, y: 0.10 + i * 0.10 });
  for (let i = 0; i < 12; i++) zonas.push({ n: 17 + i, tipo: 'manifold', cavidad: null, x: 0.45 + (i % 4) * 0.033, y: 0.15 + i * 0.05 });
  zonas.push({ n: 29, tipo: 'sprue', cavidad: null, x: 0.5, y: 0.5 });
  const lect = { molde: 'EP-0380', zonas };
  const r = L.patronDePlaca(lect, { espejo: true });
  assert.strictEqual(r.cavidades.length, 16);
  const e = porEtq(r);
  assert(e['Zona 1 C1'] && e['Zona 16 C16'], 'etiquetas');
  assert(e['Zona 1 C1'].x > e['Zona 16 C16'].x, 'Z1 a la derecha con espejo');
  assert(e['Zona 1 C1'].y < e['Zona 2 C2'].y, 'Z1 arriba de Z2');
  assert(e['Zona 16 C16'].y < e['Zona 15 C15'].y, 'Z16 arriba de Z15');
  assert(e['Zona 9 C9'].y > e['Zona 16 C16'].y, 'Z9 abajo');
  assert.strictEqual(r.cavidades[0].etiqueta, 'Zona 1 C1');
  assert.strictEqual(r.textos.length, 13);
  assert.strictEqual(r.textos[0].texto, 'Zona 17\nManifold');
  assert.strictEqual(r.textos[12].texto, 'Zona 29\nSprue');
  assert.strictEqual(r.leyenda, 'Zonas 1-16 Cavidades\nZonas 17-28 Manifold\nZona 29 Sprue\n16 cavidades');
  assert(/^Se leyeron 29 zonas: 16 cavidades, 12 de manifold y 1 sprue \(Zona 29\)\. Molde EP-0380\.$/.test(r.resumen), r.resumen);
  const sin = L.patronDePlaca(lect, { espejo: false });
  assert(porEtq(sin)['Zona 1 C1'].x < porEtq(sin)['Zona 16 C16'].x, 'sin espejo Z1 a la izquierda');
  assert.throws(() => L.patronDePlaca({ zonas: [{ n: 1, tipo: 'manifold', x: 0.5, y: 0.5 }] }), /cavidad legibles/);
  assert.throws(() => L.patronDePlaca({}), /cavidad legibles/);
  assert(/TOP OF MOLD/.test(L.INSTR_PLACA));
}

console.log('roadmap.test.js: todo bien');

(function () {
  var assert = require('assert'), E = require('./roadmap.js').logica.etiquetaGuardar;
  assert.strictEqual(E(true, false), '💾 Guardar •');
  assert.strictEqual(E(false, true), '💾 Guardado ✓');
  assert.strictEqual(E(false, false), '💾 Guardar');
  console.log('ok - etiquetaGuardar');
})();

// recorrido de columnas: zigzag y salteado, con rótulos que dicen qué columna lleva la cav 1
{
  const base = { zonasCols: 2, zonasFilas: 1, nZonas: 2, porZona: 4, filas: 4, cols: 1, numeracion: 'columnas', letra: 'H', inicio: 1 };
  const z = L.generarPatron(Object.assign({}, base, { recorrido: 'zigzag' })), ez = porEtq(z);
  assert(ez.H4.y > ez.H1.y && Math.abs(ez.H5.y - ez.H4.y) < 1e-9 && ez.H8.y < ez.H5.y, 'zigzag: la 2.ª columna sube');
  assert.deepStrictEqual(z.textos.filter(t => t.linea).map(t => t.texto), ['Columna A ↓\nH1 a H4', 'Columna B ↑\nH5 a H8']);
  const st = L.generarPatron(Object.assign({}, base, { recorrido: 'salteado' })), es = porEtq(st);
  assert(es.H1.x < 0.5 && es.H2.x > 0.5 && es.H3.x < 0.5 && Math.abs(es.H3.y - es.H4.y) < 1e-9, 'salteado: 1 en A, 2 en B, 3 en A');
  assert.deepStrictEqual(st.textos.filter(t => t.linea).map(t => t.texto), ['Columna A ↓\nH1, H3, H5, H7', 'Columna B ↓\nH2, H4, H6, H8']);
  const dr = L.generarPatron(Object.assign({}, base, { sentido: { h: 'der-izq' } }));
  assert.deepStrictEqual(dr.textos.filter(t => t.linea).map(t => t.texto), ['Columna A ↓\nH5 a H8', 'Columna B ↓\nH1 a H4'], 'derecha a izquierda: la cav 1 queda en la B');
  const sin = L.generarPatron(Object.assign({}, base, { rotulosLineas: false }));
  assert.strictEqual(sin.textos.filter(t => t.linea).length, 0);
  assert.strictEqual(L.letraCol(0), 'A'); assert.strictEqual(L.letraCol(26), 'AA');
  const una = L.generarPatron(Object.assign({}, base, { zonasCols: 1, nZonas: 1 }));
  assert.strictEqual(una.textos.filter(t => t.linea).length, 0, 'una sola columna: sin rótulo');
  console.log('ok - recorrido y rótulos de columnas');
}
