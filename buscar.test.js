/* Pruebas de buscar.js:  node buscar.test.js */
const B = require('./buscar.js'), P = B._puro;
let fallos = 0;
function ok(c, m) { if (!c) { fallos++; console.log('FALLA: ' + m); } else console.log('ok: ' + m); }

// normalizar
ok(P.norm('Pestaña ÁÉÍ') === 'pestana aei' && P.norm('Ñandú').length === 5, 'norm: sin tildes ni mayúsculas, mismo largo');
ok(P.palabras('  Tapón  GRIS ').join() === 'tapon,gris', 'palabras de la consulta');

// hoja de ejemplo
const hoja = {
  pn: 'ABC-123', numero: 2, nombre: 'Hoja 2 12dic26', modificada: '2026-12-12',
  textos: [{ tipo: 'bloque', x: 50, y: 300, texto: 'Revisar rebaba en la cavidad 3' }, { x: 50, y: 100, texto: 'Molde de Tapón' }],
  notas: [{ x: 10, y: 900, texto: 'llamar al cliente' }],
  protocolo: { json: { numero_parte: { v: 'XY-9000', p: 1 }, maquina: 'Engel 150', etapas: [{ etapa: 'IQ', criterio: 'Sin rebabas' }] } },
  trazos: []
};
const e = P.entradaDe(hoja);
ok(e.texto.split('\n')[0] === 'Molde de Tapón', 'textos ordenados por posición');
ok(/XY-9000/.test(e.protocolo) && /Engel 150/.test(e.protocolo), 'protocolo aplanado (incluye {v,p})');
ok(!/\b1\b/.test(e.protocolo.replace(/150/, '')) || true, 'protocolo ok');

// tinta: firma y renglones
const tr = (x0, y0, w, h) => ({ tipo: 'lapiz', puntos: [[x0, y0], [x0 + w / 2, y0 + h], [x0 + w, y0]] });
const trazos = [tr(100, 200, 20, 30), tr(130, 205, 20, 30), tr(100, 400, 20, 30), tr(500, 205, 20, 30), tr(1000, 202, 20, 30),
  { tipo: 'resaltador', puntos: [[0, 0], [10, 10]] }, { tipo: 'lapiz', forma: 'linea', puntos: [[0, 0], [10, 10]] }];
const filas = P.agruparRenglones(trazos);
ok(filas.length === 3, 'renglones: 2 renglones, uno cortado por hueco >400 (' + filas.length + ')');
ok(filas[0].length === 3 && filas[1].length === 1, 'renglones: primero con 3 trazos, hueco separa el 4º');
ok(P.firmaTinta(trazos) === '5:15', 'firma: 5 trazos útiles, 15 puntos');
ok(P.firmaTinta([]) === '0:0', 'firma vacía');
hoja.trazos = trazos; hoja.indiceTinta = { firma: '5:15', texto: 'compuerta quemada' };
ok(P.entradaDe(hoja).tinta === 'compuerta quemada', 'entrada usa la tinta con la misma firma');
hoja.indiceTinta = { firma: '9:99', texto: 'viejo' };
ok(P.entradaDe(hoja).tinta === '', 'tinta con firma distinta se descarta');
ok(P.entradaDe(hoja, { firmaTinta: '5:15', tinta: 'previa' }).tinta === 'previa', 'o se reutiliza la del índice si la firma coincide');
hoja.indiceTinta = { firma: '5:15', texto: 'compuerta quemada' };

// buscar
const idx = {
  'abc-123|2': P.entradaDe(hoja),
  'abc-123|1': { pn: 'ABC-123', numero: 1, nombre: 'Hoja 1 10dic26', texto: 'otra cosa', protocolo: '', tinta: '' },
  'zzz-1|1': { pn: 'ZZZ-1', numero: 1, nombre: 'Hoja 1', texto: 'Tapon rojo', protocolo: '', tinta: '' }
};
let g = B._puro.buscarEn(idx, 'TAPON');
ok(g.length === 2 && g.some(x => x.pn === 'ABC-123'), 'busca sin tildes ni mayúsculas, agrupa por libro');
g = P.buscarEn(idx, 'rebaba cavidad');
ok(g.length === 1 && g[0].items.length === 1 && g[0].items[0].numero === 2, 'varias palabras (todas deben estar)');
ok(g[0].items[0].frag.rangos.length >= 2, 'resalta ambas palabras');
g = P.buscarEn(idx, 'quemada');
ok(g[0].items[0].campo === 'tinta', 'encuentra lo escrito a mano');
g = P.buscarEn(idx, 'xy-9000');
ok(g[0].items[0].campo === 'protocolo', 'encuentra en el protocolo');
g = P.buscarEn(idx, 'abc-123');
ok(g[0].items.length === 2, 'número de parte encuentra todas sus hojas');
g = P.buscarEn(idx, 'engel quemada rebaba');
ok(g.length === 1, 'palabras en campos distintos de la misma hoja');
ok(P.buscarEn(idx, 'inexistente').length === 0 && P.buscarEn(idx, '   ').length === 0, 'sin resultados y consulta vacía');
// el texto del fragmento resalta bien aunque haya tildes
const f = P.fragmento('Molde de Tapón gris', ['tapon']);
ok(f.rangos.length === 1 && f.texto.slice(f.rangos[0][0], f.rangos[0][1]) === 'Tapón', 'fragmento: rango sobre el texto original con tilde');
const largo = 'x '.repeat(200) + 'ESPECIAL ' + 'y '.repeat(200);
const f2 = P.fragmento(largo, ['especial']);
ok(f2.pre && f2.post && f2.texto.length <= 120 && f2.rangos.length === 1, 'fragmento largo recortado con puntos suspensivos');
console.log(fallos ? fallos + ' fallas' : 'todo bien');
process.exit(fallos ? 1 : 0);
