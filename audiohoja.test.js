const assert = require('assert');
const A = require('./audiohoja.js');

// segDe
assert.strictEqual(A.segDe(0, 2700000), 0);
assert.strictEqual(A.segDe(2699999, 2700000), 0);
assert.strictEqual(A.segDe(2700000, 2700000), 1);
assert.strictEqual(A.segDe(5000, 0), 0);

// marcar: sin grabación no hace nada
const t0 = { tipo: 'pluma', puntos: [[100, 200]] };
A.marcar(t0, 1000);
assert.strictEqual(t0.audio, undefined);

// con grabación de reunión
A.grabando({ id: '2026-12-15_1030', t0: 1000, segMs: 2700000 });
assert.ok(A.estaGrabando());
const t1 = A.marcar({ tipo: 'pluma', puntos: [[100, 200], [140, 210]] }, 1000 + 5000);
assert.deepStrictEqual(t1.audio, { id: '2026-12-15_1030', seg: 0, ms: 5000 });
const t2 = A.marcar({ tipo: 'pluma', puntos: [[100, 400]] }, 1000 + 2700000 + 10000);
assert.deepStrictEqual(t2.audio, { id: '2026-12-15_1030', seg: 1, ms: 2710000 });
// nota con audio de texto (nombre de archivo): no se pisa
const nota = A.marcar({ x: 10, y: 10, w: 100, h: 40, audio: 'nota-voz-1.webm' }, 2000);
assert.strictEqual(nota.audio, 'nota-voz-1.webm');
// foto y texto
const foto = A.marcar({ x: 300, y: 600, w: 200, h: 150 }, 1000 + 20000);
assert.strictEqual(foto.audio.ms, 20000);
A.terminado();
assert.ok(!A.estaGrabando());
const t3 = A.marcar({ puntos: [[1, 1]] }, 9999);
assert.strictEqual(t3.audio, undefined);

const hoja = { trazos: [t1, t2, t0], textos: [], notas: [nota], imagenes: [foto] };

// conMarca / marcas sobreviven a JSON
const copia = JSON.parse(JSON.stringify(hoja));
assert.strictEqual(A.conMarca(copia).length, 3);

// renglones: t1 y=~205 -> (205-166)/56 = 0 ; t2 y=400 -> 4 ; foto y=600+56/2=628 -> 8
const R = A.renglones(hoja);
assert.deepStrictEqual([...R.keys()].sort((a, b) => a - b), [0, 4, 8]);

// buscarEnPunto
assert.strictEqual(A.buscarEnPunto(hoja, [120, 205], 18), t1);
assert.strictEqual(A.buscarEnPunto(hoja, [100, 400], 18), t2);
assert.strictEqual(A.buscarEnPunto(hoja, [350, 650], 18), foto);
assert.strictEqual(A.buscarEnPunto(hoja, [900, 900], 18), null);
assert.strictEqual(A.buscarEnPunto(hoja, [20, 400], 18), t2);   // parlante del margen
assert.strictEqual(A.buscarEnPunto(hoja, [20, 1200], 18), null);

// planear: 3 s antes
assert.deepStrictEqual(A.planear({ ms: 5000 }, { segMs: 2700000, nSegs: 1 }), { seg: 0, t: 2 });
assert.deepStrictEqual(A.planear({ ms: 1000 }, { segMs: 2700000, nSegs: 1 }), { seg: 0, t: 0 });
assert.deepStrictEqual(A.planear({ ms: 2710000 }, { segMs: 2700000, nSegs: 2 }), { seg: 1, t: 7 });
// cruza el límite hacia atrás: 1 s dentro del seg 1, menos 3 s -> seg 0 casi al final
const p = A.planear({ ms: 2701000 }, { segMs: 2700000, nSegs: 2 });
assert.strictEqual(p.seg, 0); assert.strictEqual(p.t, 2698);
// segmento que no existe (se borró una parte): se limita al último
assert.strictEqual(A.planear({ ms: 9000000 }, { segMs: 2700000, nSegs: 2 }).seg, 1);
// nota de voz (sin segmentos)
assert.deepStrictEqual(A.planear({ ms: 61000 }, { segMs: 0, nSegs: 1 }), { seg: 0, t: 58 });

// globalMs
assert.strictEqual(A.globalMs(1, 7, 2700000), 2707000);
assert.strictEqual(A.globalMs(0, 2.5, 2700000), 2500);

// resaltados: ventana de 2,5 s antes / 1,5 s después del que suena (por marca)
let S = A.resaltados(hoja, 6000, '2026-12-15_1030');
assert.ok(S.has(t1) && !S.has(t2) && !S.has(foto));
S = A.resaltados(hoja, 20000, '2026-12-15_1030');
assert.ok(S.has(foto) && !S.has(t1));
S = A.resaltados(hoja, 0, 'otra-grabacion');
assert.strictEqual(S.size, 0);
S = A.resaltados(hoja, 5000 + 1600, '2026-12-15_1030');   // t1 quedó 1,6 s atrás: fuera
assert.ok(!S.has(t1));

// renombrar
assert.strictEqual(A.renombrar(hoja, '2026-12-15_1030', '2026-12-15_1030-2'), 3);
assert.strictEqual(t1.audio.id, '2026-12-15_1030-2');
// quitarMarcas
assert.strictEqual(A.quitarMarcas(hoja), 3);
assert.strictEqual(A.conMarca(hoja).length, 0);
assert.strictEqual(nota.audio, 'nota-voz-1.webm');

console.log('audiohoja: todas las pruebas pasaron');
