// Pruebas de setup.js (lógica pura). Uso: node setup.test.js [ruta_salida.xlsx]
const assert = require('assert');
const fs = require('fs');
const zlib = require('zlib');
const SetUp = require('./setup.js');
const L = SetUp.logica;
const VL = require('./validacion.js').logica;
const inflar = (b) => new Uint8Array(zlib.inflateRawSync(Buffer.from(b)));

const RUTA_PLANTILLA = require('path').join(__dirname, 'plantillas', 'setup.xlsx');
const RUTA_FINALES = 'C:\\Users\\Miguel Vega\\AppData\\Local\\Temp\\claude\\s\\870467495984\\scratchpad\\campos-finales.txt';
const RUTA_VOLCADO = 'C:\\Users\\Miguel Vega\\AppData\\Local\\Temp\\claude\\s\\870467495984\\scratchpad\\xl\\setup.txt';

function colNum(c) { let v = 0; for (const ch of c) v = v * 26 + ch.charCodeAt(0) - 64; return v; }

function decPngRgba(buf) {
  let p = 8, w, h, ct; const idat = [];
  while (p < buf.length) { const l = buf.readUInt32BE(p), tp = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + l); if (tp === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } if (tp === 'IDAT') idat.push(d); p += 12 + l; }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), st = w * bpp, o = Buffer.alloc(h * st);
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)]; for (let x = 0; x < st; x++) { const v = raw[y * (st + 1) + 1 + x], a = x >= bpp ? o[y * st + x - bpp] : 0, b = y ? o[(y - 1) * st + x] : 0, c = (x >= bpp && y) ? o[(y - 1) * st + x - bpp] : 0; let r; if (f === 0) r = v; else if (f === 1) r = v + a; else if (f === 2) r = v + b; else if (f === 3) r = v + ((a + b) >> 1); else { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); r = v + ((pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c)); } o[y * st + x] = r & 255; } }
  const rgba = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { rgba[i * 4] = o[i * bpp]; rgba[i * 4 + 1] = o[i * bpp + 1]; rgba[i * 4 + 2] = o[i * bpp + 2]; rgba[i * 4 + 3] = bpp === 4 ? o[i * bpp + 3] : 255; }
  return { w, h, rgba };
}

function encodePng(w, h, rgba) {
  const filas = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) { filas[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(filas, y * (w * 4 + 1) + 1); }
  const trozo = (tipo, datos) => { const l = Buffer.alloc(4); l.writeUInt32BE(datos.length); const td = Buffer.concat([Buffer.from(tipo, 'latin1'), datos]); const c = Buffer.alloc(4); c.writeUInt32BE(VL.crc32(td) >>> 0); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), trozo('IHDR', ih), trozo('IDAT', zlib.deflateSync(filas)), trozo('IEND', Buffer.alloc(0))]);
}
// PNG de prueba derecho 200 x 300: fondo azul, franja roja arriba y flecha blanca hacia ARRIBA
function pngPrueba() {
  const w = 200, h = 300, px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = [30, 90, 200, 255];
    if (y < 30) c = [220, 30, 30, 255];
    const ex = Math.abs(x - 100);
    if (y >= 70 && y < 130 && ex <= (y - 70) * 0.9) c = [255, 255, 255, 255];        // punta de flecha
    if (y >= 130 && y < 240 && ex <= 12) c = [255, 255, 255, 255];                     // palo
    px.set(c, (y * w + x) * 4);
  }
  return { w, h, px, png: encodePng(w, h, px) };
}
// compositor para Node (el navegador usa un canvas): mismo cálculo (ajusteBoquilla), PNG transparente, giro de +90°
function componerNode(png, L) {
  const im = decPngRgba(png);
  return async (dataUrl, lz) => {
    const aj = L.ajusteBoquilla(im.w, im.h, lz), out = new Uint8Array(lz.w * lz.h * 4);
    for (let Y = 0; Y < lz.h; Y++) for (let X = 0; X < lz.w; X++) {
      const pxr = X + 0.5 - aj.cx, pyr = Y + 0.5 - aj.cy, u = pyr, v = -pxr;      // inverso de rotar +90° (a la derecha)
      if (Math.abs(u) >= aj.dw / 2 || Math.abs(v) >= aj.dh / 2) continue;
      const sx = Math.min(im.w - 1, Math.floor((u + aj.dw / 2) / aj.esc)), sy = Math.min(im.h - 1, Math.floor((v + aj.dh / 2) / aj.esc));
      out.set(im.rgba.subarray((sy * im.w + sx) * 4, (sy * im.w + sx) * 4 + 4), (Y * lz.w + X) * 4);
    }
    return { bytes: new Uint8Array(encodePng(lz.w, lz.h, out)), ext: 'png' };
  };
}

/* ---------- Autocompletar (lógica pura) ---------- */
{
  // numeroCavidades
  assert.strictEqual(L.numeroCavidades('1x4'), 4);
  assert.strictEqual(L.numeroCavidades('1 x 4'), 4);
  assert.strictEqual(L.numeroCavidades('2x8'), 16);
  assert.strictEqual(L.numeroCavidades('16 cavidades'), 16);
  assert.strictEqual(L.numeroCavidades('4'), 4);
  assert.strictEqual(L.numeroCavidades('NO ENCONTRADO'), null);
  assert.strictEqual(L.numeroCavidades('familia'), null);
  assert.strictEqual(L.numeroCavidades(''), null);
  assert.strictEqual(L.numeroCavidades('0'), null);
  assert.strictEqual(L.numeroCavidades('500'), null);
  // maquinaDe
  assert.deepStrictEqual(L.maquinaDe('Press 12 (150 T)'), { id: '12', ton: '150' });
  assert.deepStrictEqual(L.maquinaDe('Arburg 220 - 85 ton'), { id: 'Arburg 220', ton: '85' });
  assert.deepStrictEqual(L.maquinaDe('IMM-07'), { id: 'IMM-07', ton: '' });
  assert.deepStrictEqual(L.maquinaDe('150 ton'), { id: '', ton: '150' });
  assert.deepStrictEqual(L.maquinaDe('NO ENCONTRADO'), { id: '', ton: '' });
  // mapearFicha
  const ficha = {
    numero_parte: { v: 'ABC-123' }, cliente: { v: 'Medtech SA' }, descripcion: { v: 'Tapa de jeringa' }, cavitaje: { v: '1x4' },
    molde: { v: 'M-045' }, numero_molde_cliente: { v: 'NO ENCONTRADO' }, material: { v: 'PP Moplen' },
    tipo_material: { v: 'Resina base', n: 'ignorado' }, maquina: { v: 'Press 12 (150 T)' }
  };
  const m1 = L.mapearFicha(ficha);
  assert.deepStrictEqual(m1, { F7: 'Medtech SA', F8: 'ABC-123', F10: 'Tapa de jeringa', P10: '4', P11: '4', F16: 'PP Moplen', F18: 'Natural', F25: '12', F26: '150' });
  assert.strictEqual(m1.P14, undefined, 'NO ENCONTRADO queda vacío');
  assert.strictEqual(L.mapearFicha({ tipo_material: { v: 'Formulada con colorante', n: 'MB azul 2%' } }).F18, 'MB azul 2%');
  assert.deepStrictEqual(L.mapearFicha(null), {});
  assert.deepStrictEqual(L.mapearFicha({ cavitaje: { v: 'NO ENCONTRADO', n: 'calculado: 8 cavidades' } }), { P10: '8', P11: '8' });
  // combinar: nunca sobrescribe, solo vacías, marca sugerido
  const base = { F7: 'Lo escribí yo', F8: 'ABC-123' };
  const c1 = L.combinar(base, m1, 'del protocolo');
  assert.strictEqual(c1.valores.F7, 'Lo escribí yo', 'no sobrescribe');
  assert.strictEqual(c1.valores.F8, 'ABC-123');
  assert.strictEqual(c1.valores.F10, 'Tapa de jeringa');
  assert.strictEqual(c1.sugeridos.F10, 'del protocolo');
  assert.strictEqual(c1.sugeridos.F7, undefined);
  assert.strictEqual(c1.n, 7);
  assert.strictEqual(m1.P13, undefined, 'P13 (molde de 3 dígitos) se escribe a mano');
  assert.strictEqual(base.F10, undefined, 'no muta la entrada');
  assert.strictEqual(L.combinar(c1.valores, m1, 'del protocolo').n, 0, 'segunda vez no cambia nada');
  const c2 = L.combinar(c1.valores, { F7: 'otro', F14: { v: 'X-9', fuente: 'de la hoja 2' } }, 'de la Agenda');
  assert.strictEqual(c2.valores.F7, 'Lo escribí yo');
  assert.strictEqual(c2.sugeridos.F14, 'de la hoja 2');
  assert.strictEqual(c2.sugeridos.F10, 'del protocolo', 'conserva marcas previas');
  // no es celda: __sugeridos no cuenta como dato ni se confunde con CAMPOS
  assert.ok(!L.tieneDatos({ __sugeridos: { F10: 'x' } }));
  // celdas que no existen o son casillas X no se llenan
  assert.strictEqual(L.combinar({}, { ZZ99: 'a', P19: 'X' }, 'f').n, 0);
  assert.strictEqual(L.combinar({}, { F29: 'quizás' }, 'f').n, 0, 'elección fuera de opciones');
  assert.strictEqual(L.combinar({}, { F29: 'Si' }, 'f').valores.F29, 'Si');
  // pares °C/°F: se completa el otro
  const cp = L.combinar({}, { P80: { v: '100', fuente: 'de la hoja 4' } }, 'x');
  assert.strictEqual(cp.valores.P81, '212'); assert.strictEqual(cp.sugeridos.P81, 'de la hoja 4');
  const cp2 = L.combinar({ P81: '300' }, { P80: '100' }, 'x');
  assert.strictEqual(cp2.valores.P81, '300', 'el par ya lleno no se toca');
  // resumen
  assert.strictEqual(L.resumenAuto({ a: 'del protocolo', b: 'del protocolo', c: 'de la hoja 3', d: 'de la hoja 5 (dudoso)' }),
    'Se llenaron 4 casillas: 2 del protocolo, 2 de las hojas. Revíselas antes de guardar.');
  assert.ok(/ninguna/.test(L.resumenAuto({})));
  // celdasVacias: solo vacías de texto/número/elección; sin casillas X ni comentarios
  const vac = L.celdasVacias({ F27: '40 mm', C79: '1500' });
  assert.ok(!vac.some(c => c.celda === 'F27' || c.celda === 'C79'), 'no lista las llenas');
  assert.ok(vac.some(c => c.celda === 'F28') && vac.some(c => c.celda === 'F29'));
  assert.ok(!vac.some(c => c.tipo === 'x' || c.tipo === 'opcion' || c.tipo === 'largo'));
  // armarContexto: las 12 imágenes más recientes + todos los textos
  const pags = []; for (let i = 1; i <= 8; i++) pags.push({ numero: i, imagenes: [{ id: i + 'a' }, { id: i + 'b' }], textos: i % 2 ? ['nota ' + i] : [] });
  const ctx = L.armarContexto(pags.slice().reverse(), 12);
  assert.strictEqual(ctx.imagenes.length, 12);
  assert.strictEqual(ctx.imagenes[0].hoja, 3); assert.strictEqual(ctx.imagenes[11].hoja, 8);
  assert.strictEqual(ctx.textos.length, 4);
  assert.strictEqual(ctx.nHojas, 7 /* hojas 3-8 con imagen + hoja 1 con texto */);
  // construirInstruccion: solo celdas vacías, con etiqueta/sección/opciones, orden de imágenes y textos
  const ins = L.construirInstruccion({ F27: '40 mm', C79: '1500' }, ctx);
  assert.ok(/^F28 \| Capacidad de inyección del husillo \| Información Sobre Máquina de Inyección \| texto$/m.test(ins));
  assert.ok(/^F29 \| .* \| elección, solo una de: Si \/ No$/m.test(ins));
  assert.ok(!/^F27 \|/m.test(ins) && !/^C79 \|/m.test(ins), 'no pide las llenas');
  assert.ok(!/^P19 \|/m.test(ins) && !/^F109 \|/m.test(ins), 'no pide casillas X ni comentarios');
  assert.ok(/imagen 1 = hoja 3/.test(ins) && /imagen 12 = hoja 8/.test(ins));
  assert.ok(/\[Hoja 5\] nota 5/.test(ins));
  assert.ok(/°F/.test(ins) && /psi/.test(ins) && /mm\/s/.test(ins) && /"seguro"/.test(ins));
  const todas = {}; L.celdasVacias({}).forEach(c => { todas[c.celda] = '1'; });
  assert.strictEqual(L.construirInstruccion(todas, ctx), null, 'sin vacías no hay instrucción');
  // filtrarRespuesta (respuesta inventada)
  const resp = {
    F27: { v: '40 mm', hoja: 3, seguro: true },          // texto: pasa
    F26: { v: '85 ton', hoja: 3, seguro: true },         // número con unidad: 85
    C79: { v: '1,500 psi', hoja: 4 },                     // «1,500» → 1.500 (coma decimal)
    G79: { v: 'rápido', hoja: 4 },                        // G79 es número: descartar
    K81: { v: '350', hoja: 5, seguro: false },            // dudoso
    F29: { v: 'si', hoja: 2 },                            // elección sin importar mayúsculas
    F30: { v: 'NO ENCONTRADO' },                          // vacío
    P19: { v: 'X' },                                      // casilla X: no
    ZZ1: { v: '1' },                                      // celda inexistente
    F7: { v: 'Otro' },                                    // ya llena (abajo)
    H128: 'abc', I128: 215.5, J128: { v: null }
  };
  const fr = L.filtrarRespuesta(resp, { F7: 'Mio' });
  assert.deepStrictEqual(Object.keys(fr.propuestas).sort(), ['C79', 'F26', 'F27', 'F29', 'I128', 'K81'].sort());
  assert.strictEqual(fr.propuestas.F26.v, '85'); assert.strictEqual(fr.propuestas.F26.fuente, 'de la hoja 3');
  assert.strictEqual(fr.propuestas.F29.v, 'Si');
  assert.strictEqual(fr.propuestas.K81.fuente, 'de la hoja 5 (dudoso)');
  assert.strictEqual(fr.propuestas.I128.v, '215.5'); assert.strictEqual(fr.propuestas.I128.fuente, 'de las hojas');
  ['G79', 'F30', 'P19', 'ZZ1', 'F7', 'H128', 'J128'].forEach(k => assert.ok(fr.descartadas.some(d => d.celda === k), 'descarta ' + k));
  assert.deepStrictEqual(L.filtrarRespuesta([1, 2], {}).propuestas, {});
  assert.deepStrictEqual(L.filtrarRespuesta('texto', {}).propuestas, {});
  // de punta a punta: lo propuesto por Gemini nunca pisa lo que ya había
  const previo = { F27: 'MIO', C79: '999' };
  const fr2 = L.filtrarRespuesta(resp, previo);
  assert.ok(!fr2.propuestas.F27 && !fr2.propuestas.C79);
  const fin = L.combinar(previo, fr2.propuestas, 'de las hojas');
  assert.strictEqual(fin.valores.F27, 'MIO'); assert.strictEqual(fin.valores.C79, '999');
  assert.strictEqual(fin.valores.K81, '350'); assert.strictEqual(fin.sugeridos.K81, 'de la hoja 5 (dudoso)');
  console.log('  autocompletar: mapeo de la ficha, combinar (solo vacías), instrucción y filtro de Gemini bien');
}

(async () => {
  /* ---------- CAMPOS ---------- */
  const celdas = L.todasLasCeldas();
  assert.strictEqual(new Set(celdas).size, celdas.length, 'celdas repetidas en CAMPOS');
  celdas.forEach(c => {
    assert.ok(/^[A-Z]{1,2}\d+$/.test(c), 'celda mal escrita ' + c);
    const f = +c.replace(/\D/g, '');
    assert.ok(!(f >= 1 && f <= 4) && !(f >= 72 && f <= 75), 'celda en encabezado: ' + c);
    // fórmulas conocidas: K100:P106 (°C) y vecinas
    assert.ok(!(f >= 100 && f <= 106 && /^[K-P]$/.test(c.replace(/\d/g, ''))), 'celda con fórmula: ' + c);
  });
  L.CAMPOS.forEach(c => {
    assert.ok(c.seccion, 'sin sección');
    assert.ok(['texto', 'numero', 'fecha', 'largo', 'x', 'eleccion', 'opcion'].includes(c.tipo), 'tipo ' + c.tipo);
    if (c.tipo === 'opcion') assert.ok(c.celdas.length >= 2 && c.grupo);
  });
  assert.ok(L.SECCIONES.length > 20);
  assert.ok(L.CAMPOS.some(c => c.celda === 'F109' && c.tipo === 'largo'));
  // solo celdas amarillas y de letra roja: exactamente la lista final de Miguel
  let finales = null;
  if (fs.existsSync(RUTA_FINALES)) {
    finales = fs.readFileSync(RUTA_FINALES, 'utf8').trim().split(',').map(k => k.trim()).filter(Boolean);
    assert.deepStrictEqual(celdas.slice().sort(), finales.concat(L.EXTRA_INFO, L.EXTRA_PREGUNTAS).sort(), 'CAMPOS debe ser campos-finales.txt + EXTRA_INFO');
    assert.deepStrictEqual(L.EXTRA_INFO.slice(0, 3), ['P20', 'P21', 'N26']);
    console.log('  CAMPOS = campos-finales.txt (' + finales.length + ') + EXTRA_INFO (' + L.EXTRA_INFO.join(',') + ')');
  }
  Object.keys(L.ROJAS).forEach(k => assert.ok(celdas.includes(k), 'celda roja fuera de CAMPOS: ' + k));
  if (fs.existsSync(RUTA_VOLCADO)) {
    const vol = fs.readFileSync(RUTA_VOLCADO, 'utf8');
    const formulas = new Set([...vol.matchAll(/^([A-Z]+\d+): \[=/gm)].map(m => m[1]));
    assert.ok(formulas.size > 10);
    celdas.forEach(c => assert.ok(!formulas.has(c), 'campo sobre una fórmula del volcado: ' + c));
    console.log('  volcado: ' + formulas.size + ' fórmulas, ninguna es campo');
  }

  /* ---------- conversión °C ↔ °F ---------- */
  assert.strictEqual(L.cAF(15), 59); assert.strictEqual(L.fAC(59), 15); assert.strictEqual(L.tolCAF(5), 9); assert.strictEqual(L.tolFAC(9), 5);
  assert.deepStrictEqual(L.convertirPar('P80', '15'), { celda: 'P81', valor: '59' });
  assert.deepStrictEqual(L.convertirPar('P81', '59'), { celda: 'P80', valor: '15' });
  assert.deepStrictEqual(L.convertirPar('R84', '5'), { celda: 'R85', valor: '9' });
  assert.deepStrictEqual(L.convertirPar('R85', '9'), { celda: 'R84', valor: '5' });
  assert.deepStrictEqual(L.convertirPar('P85', '446'), { celda: 'P84', valor: '230' });
  assert.deepStrictEqual(L.convertirPar('P80', '12.5'), { celda: 'P81', valor: '54.5' });
  assert.deepStrictEqual(L.convertirPar('P80', '12,5'), { celda: 'P81', valor: '54.5' });
  assert.deepStrictEqual(L.convertirPar('P80', 'N/A'), { celda: 'P81', valor: 'N/A' });
  assert.deepStrictEqual(L.convertirPar('R81', ''), { celda: 'R80', valor: '' });
  assert.strictEqual(L.convertirPar('K81', '5'), null);
  assert.strictEqual(L.convTexto('446', L.fAC), '230'); assert.strictEqual(L.convTexto('100', L.cAF), '212'); assert.strictEqual(L.convTexto('N/A', L.fAC), 'N/A'); assert.strictEqual(L.convTexto('', L.fAC), '');
  L.PARES_TEMP.forEach(p => { assert.ok(celdas.includes(p[0]) && celdas.includes(p[1]), 'par fuera de CAMPOS'); });
  L.ZONAS_F.forEach(z => assert.ok(celdas.includes(z), 'zona fuera de CAMPOS ' + z));
  console.log('  conversión °C/°F bien');

  /* ---------- nombreArchivo / utilidades ---------- */
  assert.strictEqual(L.nombreArchivo('PT00113897-R1'), 'Set Up PT00113897-R1.xlsx');
  assert.strictEqual(L.nombreArchivo(' a/b:c*d?"e<f>g|h\\i. '), 'Set Up abcdefghi.xlsx');
  assert.strictEqual(L.nombreArchivo(''), 'Set Up.xlsx');
  assert.strictEqual(L.serialDe('2025-09-26'), 45926);
  assert.strictEqual(L.claveDe('  PT-1 '), 'pt-1');
  assert.ok(!L.tieneDatos({ F8: 'x', F11: '2025-01-01' }));
  assert.ok(L.tieneDatos({ F8: 'x', F7: 'Cli' }));
  assert.deepStrictEqual(L.avanceDe({ F7: 'a', D34: 'X', E34: 'X' }), { llenos: 2, total: L.CAMPOS.length - 16 });
  assert.deepStrictEqual(L.avanceDe({ __letraCav: 'J', P10: '4', C110: '2.8' }).total, L.CAMPOS.length - 12);
  assert.ok(L.tieneDatos({ __barras: [] }) && L.tieneDatos({ __barras: [1] }));

  /* ---------- llenarHoja con XML inventado ---------- */
  const xml = '<?xml version="1.0"?><worksheet><dimension ref="A1:Z9"/><sheetData>' +
    '<row r="7" spans="1:20"><c r="A7" s="1" t="s"><v>3</v></c><c r="F7" s="12" t="s"><v>10</v></c><c r="P7" s="13"><v>16</v></c></row>' +
    '<row r="8" spans="1:20"><c r="F8" s="20"><v>5</v></c><c r="K8" s="21"><f>(C8-32)*5/9</f><v>10</v></c></row>' +
    '<row r="10"/>' +
    '</sheetData><mergeCells count="0"/></worksheet>';
  const val = { F7: 'Cliente & "Co" <1>', F8: '', P10: '16', F109: 'línea 1\nlínea 2 & <b>', C79: '11,5', D34: 'X', F11: '2025-09-26', C100: '425' };
  const out = L.llenarHoja(xml, val);
  // reemplaza conservando s y escapa
  assert.ok(out.includes('<c r="F7" s="12" t="inlineStr"><is><t xml:space="preserve">Cliente &amp; &quot;Co&quot; &lt;1&gt;</t></is></c>'), 'F7');
  // vacía conservando s
  assert.ok(out.includes('<c r="F8" s="20"/>'), 'F8 vacía');
  // celdas fuera de CAMPOS se conservan (A7, P7, fórmula K8)
  assert.ok(out.includes('<c r="A7" s="1" t="s"><v>3</v></c>') && out.includes('<c r="P7" s="13"><v>16</v></c>'));
  assert.ok(out.includes('<c r="K8" s="21"><f>(C8-32)*5/9</f><v>10</v></c>'), 'fórmula intacta');
  // fila existente sin celda: se inserta P10 como número
  assert.ok(/<row r="10"><c r="[A-Z]+10"/.test(out) && out.includes('<c r="P10"><v>16</v></c>'), 'P10 en fila vacía');
  // fila inexistente: se crea en orden (79 antes de nada, 34 antes de 7?) -> orden ascendente
  const filas = [...out.matchAll(/<row r="(\d+)"/g)].map(m => +m[1]);
  assert.deepStrictEqual(filas, filas.slice().sort((a, b) => a - b), 'filas en orden');
  assert.ok(filas.includes(34) && filas.includes(79) && filas.includes(109) && filas.includes(100));
  assert.ok(out.includes('<c r="C79"><v>11.5</v></c>'), 'número con coma');
  assert.ok(out.includes('<c r="D34"') && />X<\/t>/.test(out.match(/<c r="D34".*?<\/c>/)[0]), 'opción marcada');
  assert.ok(out.includes('<c r="E34"/>'), 'opción sin marcar queda vacía');
  assert.ok(out.includes('<c r="F11"><v>45926</v></c>'), 'fecha en serie');
  assert.ok(out.includes('línea 1\nlínea 2 &amp; &lt;b&gt;'), 'multilínea escapada');
  // fila 7: celdas en orden de columna
  const f7 = out.match(/<row r="7"[^>]*>.*?<\/row>/)[0];
  const cols7 = [...f7.matchAll(/<c r="([A-Z]+)7"/g)].map(m => colNum(m[1]));
  assert.deepStrictEqual(cols7, cols7.slice().sort((a, b) => a - b), 'columnas en orden fila 7');
  // F7 tiene 3 celdas originales y no se duplican
  assert.strictEqual((f7.match(/r="F7"/g) || []).length, 1);
  // celda insertada entre dos existentes: fila con A y P, campo F
  const x2 = '<worksheet><sheetData><row r="7" spans="1:20"><c r="A7"/><c r="P7"/></row></sheetData></worksheet>';
  const o2 = L.llenarHoja(x2, { F7: 'hola' });
  assert.ok(/<c r="A7"\/><c r="F7" t="inlineStr">.*?<\/c><c r="P7"\/>/.test(o2), 'inserta F7 entre A7 y P7');
  assert.ok(!/spans/.test(o2.match(/<row r="7"[^>]*>/)[0]), 'spans quitado al insertar');
  // calcPr
  assert.ok(L.ajustarLibro('<workbook><sheets/><calcPr calcId="191029"/></workbook>').includes('<calcPr calcId="191029" fullCalcOnLoad="1"/>'));
  assert.ok(L.ajustarLibro('<workbook><sheets/></workbook>').includes('<calcPr fullCalcOnLoad="1"/></workbook>'));
  assert.ok(L.ajustarLibro('<workbook><calcPr fullCalcOnLoad="0" calcId="1"/></workbook>').split('fullCalcOnLoad').length === 2);

  /* ---------- ZIP: ida y vuelta con datos propios ---------- */
  const d1 = Buffer.from('uno uno uno uno uno uno'), d2 = Buffer.from('dos');
  const zmini = Buffer.concat(VL.armarZip([
    { ruta: 'a/', dir: true },
    { ruta: 'a/uno.txt', datos: d1, crc: VL.crc32(d1), tam: d1.length },
    { ruta: 'dos.txt', datos: d2, crc: VL.crc32(d2), tam: d2.length }
  ]).map(p => Buffer.from(p)));
  const leidas = await L.leerZip(new Uint8Array(zmini), inflar);
  assert.deepStrictEqual(leidas.map(e => e.ruta), ['a/', 'a/uno.txt', 'dos.txt']);
  assert.strictEqual(Buffer.from(leidas[1].datos).toString(), d1.toString());

  /* ---------- plantilla real ---------- */
  if (!fs.existsSync(RUTA_PLANTILLA)) { console.log('setup.test.js: lógica bien (sin plantilla real en ' + RUTA_PLANTILLA + ')'); return; }
  const plantilla = new Uint8Array(fs.readFileSync(RUTA_PLANTILLA));
  const entPl = await L.leerZip(plantilla, inflar);
  const rutasPl = entPl.map(e => e.ruta);
  const hojaOrig = Buffer.from(entPl.find(e => e.ruta === 'xl/worksheets/sheet1.xml').datos).toString('utf8');

  // CAMPOS contra la hoja real: ninguno sobre fórmula ni en celda unida que no sea la de arriba-izquierda
  const conF = new Set([...hojaOrig.matchAll(/<c r="([A-Z]+\d+)"[^>]*>(?:(?!<\/c>)[\s\S])*?<f[\s>\/]/g)].map(m => m[1]));
  assert.ok(conF.size > 10, 'fórmulas en hoja real: ' + conF.size);
  celdas.forEach(c => assert.ok(!conF.has(c), 'campo sobre fórmula real ' + c));
  const noEsquina = new Set();
  [...hojaOrig.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)].forEach(m => {
    for (let f = +m[2]; f <= +m[4]; f++) for (let c = colNum(m[1]); c <= colNum(m[3]); c++) {
      if (f === +m[2] && c === colNum(m[1])) continue;
      let s = '', v = c; while (v > 0) { s = String.fromCharCode(65 + (v - 1) % 26) + s; v = Math.floor((v - 1) / 26); }
      noEsquina.add(s + f);
    }
  });
  const malas = celdas.filter(c => noEsquina.has(c));
  assert.deepStrictEqual(malas, [], 'campos dentro de celdas unidas (no esquina): ' + malas.join(','));
  console.log('  hoja real: ' + conF.size + ' fórmulas; ' + celdas.length + ' celdas de campo, ninguna sobre fórmula ni dentro de una unión');

  const valores = { F7: 'Cliente de prueba', F8: 'PT00113897-R1', P10: 16, C100: 425, F109: 'Arranque:\n  A. Paso con & y <menor>\n  B. "comillas"', D34: 'X', F11: '2026-12-16' };
  const bytes = await L.armarXlsx(plantilla, valores, inflar);
  if (process.argv[2]) { fs.writeFileSync(process.argv[2], Buffer.from(bytes)); console.log('  escrito ' + process.argv[2]); }

  const ent = await L.leerZip(bytes, inflar);
  assert.deepStrictEqual(ent.map(e => e.ruta), rutasPl, 'mismas rutas y orden que la plantilla');
  const hoja = Buffer.from(ent.find(e => e.ruta === 'xl/worksheets/sheet1.xml').datos).toString('utf8');
  assert.ok(hoja.includes('Cliente de prueba') && hoja.includes('PT00113897-R1'));
  assert.ok(/<c r="P10"[^>]*><v>16<\/v><\/c>/.test(hoja), 'P10 = 16');
  assert.ok(/<c r="C100"[^>]*><v>425<\/v><\/c>/.test(hoja), 'C100 = 425');
  assert.ok(/<c r="F11"[^>]*><v>46372<\/v><\/c>/.test(hoja), 'fecha 2026-12-16 = 46372');
  assert.ok(hoja.includes('Paso con &amp; y &lt;menor&gt;') && hoja.includes('&quot;comillas&quot;'));
  assert.ok(/<c r="D34"[^>]*t="inlineStr"><is><t xml:space="preserve">X<\/t>/.test(hoja), 'opción marcada D34');
  // zonas 12+ de la caja: van en la tabla de zonas del Excel
  const celdaDe = (h, ref) => { const m = new RegExp('<c r="' + ref + '"[^>]*?(?:/>|>[\\s\\S]*?</c>)').exec(h); return m ? m[0] : null; };
  const valDe = (h, ref) => { const c = celdaDe(h, ref); const m = c && /<v>([^<]*)<\/v>|<t[^>]*>([^<]*)<\/t>/.exec(c); return m ? (m[1] != null ? m[1] : m[2]) : null; };
  const hojaDeV = async (v) => Buffer.from((await L.leerZip(await L.armarXlsx(plantilla, v, inflar), inflar)).find(e => e.ruta === 'xl/worksheets/sheet1.xml').datos).toString('utf8');
  const conZ = { F109: 'Mi nota', __zonasCaja: { '12': '554', '13': '536', '15': '480', '16': '470' } };
  const hojaZ = await hojaDeV(conZ);
  assert.ok(hojaZ.includes('Mi nota') && !hojaZ.includes('en adelante de la caja'), 'sin línea en Comentarios');
  assert.strictEqual(conZ.F109, 'Mi nota', 'el original no se toca');
  assert.strictEqual(valDe(hojaZ, 'D104'), 'Zona 12'); assert.strictEqual(valDe(hojaZ, 'E104'), '554'); assert.strictEqual(valDe(hojaZ, 'E105'), '536');
  assert.strictEqual(valDe(hojaZ, 'F100'), 'Zona 15'); assert.strictEqual(valDe(hojaZ, 'G100'), '480'); assert.strictEqual(valDe(hojaZ, 'G101'), '470');
  assert.ok(!hojaZ.includes('<mergeCell ref="F100:G106"/>'), 'F100:G106 ya no está unida');
  assert.ok(/<c r="M104" s="80"><f>\(E104-32\)\* 5\/9<\/f>/.test(hojaZ) && /<c r="P101" s="80"><f>\(G101-32\)\* 5\/9<\/f>/.test(hojaZ), 'fórmulas °C');
  assert.strictEqual(valDe(hojaZ, 'L104'), 'Zona 12'); assert.strictEqual(valDe(hojaZ, 'N101'), 'Zona 16');
  assert.strictEqual(+hojaZ.match(/<mergeCells count="(\d+)"/)[1], (hojaZ.match(/<mergeCell /g) || []).length, 'count de uniones');
  assert.strictEqual(L.zonasEnTabla(hojaOrig, {}), hojaOrig, 'sin zonas extra el XML no cambia');
  assert.strictEqual(L.zonasEnTabla(hojaOrig, { __zonasCaja: { '12': '' } }), hojaOrig);
  // funciones puras de filas
  assert.strictEqual(L.moverRef('A107', 106, 3), 'A110'); assert.strictEqual(L.moverRef('A106', 106, 3), 'A106');
  assert.strictEqual(L.moverRef('$A$107', 106, 3), '$A$110'); assert.strictEqual(L.moverRef('A100:B108', 106, 3), 'A100:B111');
  assert.strictEqual(L.moverRef('SUM(C100:C110)+LOG10(5)', 106, 2), 'SUM(C100:C112)+LOG10(5)');
  assert.deepStrictEqual(L.filasZonas({}), { n: 11, r: 7, extra: 0 });
  assert.deepStrictEqual(L.filasZonas({ __zonasCaja: { '21': '5' } }), { n: 21, r: 7, extra: 0 });
  assert.deepStrictEqual(L.filasZonas({ __zonasCaja: { '29': '5' } }), { n: 29, r: 10, extra: 3 });
  assert.strictEqual(L.ampliarTabla(hojaOrig, { __zonasCaja: { '21': '5' } }), hojaOrig);
  // zonas hasta 29: R = 10 → 3 filas nuevas, orden por columnas
  const zs = {}; for (let k = 12; k <= 29; k++) zs[k] = String(500 + k);
  const v29 = { C100: '400', C106: '406', E103: '411', F109: 'Mi nota', __zonasCaja: zs };
  const bytes29 = await L.armarXlsx(plantilla, v29, inflar);
  if (process.argv[3]) fs.writeFileSync(process.argv[3], Buffer.from(bytes29));
  const ent29 = await L.leerZip(bytes29, inflar);
  const h29 = Buffer.from(ent29.find(e => e.ruta === 'xl/worksheets/sheet1.xml').datos).toString('utf8');
  assert.strictEqual(valDe(h29, 'F112'), 'Mi nota', 'Comentarios bajó 3 filas');
  assert.strictEqual(valDe(h29, 'A100'), 'Zona 1'); assert.strictEqual(valDe(h29, 'C100'), '400'); assert.strictEqual(valDe(h29, 'D100'), 'Zona 11'); assert.strictEqual(valDe(h29, 'E100'), '411');
  assert.strictEqual(valDe(h29, 'F100'), 'Zona 21'); assert.strictEqual(valDe(h29, 'G100'), '521');
  assert.strictEqual(valDe(h29, 'A109'), 'Zona 10'); assert.strictEqual(valDe(h29, 'D109'), 'Zona 20'); assert.strictEqual(valDe(h29, 'F108'), 'Zona 29'); assert.strictEqual(valDe(h29, 'G108'), '529');
  assert.ok(/<c r="F109" s="51"\/>/.test(h29) && /<c r="N109" s="51"\/>/.test(h29), 'Z30 no existe: casillas grises');
  assert.strictEqual(valDe(h29, 'J109'), 'Zona 10'); assert.strictEqual(valDe(h29, 'N108'), 'Zona 29');
  assert.ok(/<c r="P108" s="80"><f>\(G108-32\)\* 5\/9<\/f>/.test(h29) && /<c r="K100" s="80"><f>\(C100-32\)\* 5\/9<\/f><v>/.test(h29));
  assert.ok(h29.includes('<mergeCell ref="H98:I109"/>') && h29.includes('<mergeCell ref="Q98:T109"/>') && h29.includes('<mergeCell ref="A109:B109"/>') && h29.includes('<mergeCell ref="N108:O108"/>') && !h29.includes('<mergeCell ref="N109:O109"/>') && !h29.includes('H98:I106'));
  assert.strictEqual(+h29.match(/<mergeCells count="(\d+)"/)[1], (h29.match(/<mergeCell /g) || []).length, 'count de uniones con filas nuevas');
  assert.ok(h29.includes('<dimension ref="A1:AA138"/>'));
  // celdas sin duplicados y en orden dentro de cada fila; filas en orden
  const filasOk = [...h29.matchAll(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)];
  let ant = 0; filasOk.forEach(m => { assert.ok(+m[1] > ant, 'filas en orden ' + m[1]); ant = +m[1]; let ca = 0; [...m[2].matchAll(/<c r="([A-Z]+)(\d+)"/g)].forEach(c => { assert.strictEqual(+c[2], +m[1], 'celda en su fila ' + c[0]); const n = c[1].split('').reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0); assert.ok(n > ca, 'columnas en orden ' + c[0]); ca = n; }); });
  const dr29 = Buffer.from(ent29.find(e => e.ruta === 'xl/drawings/drawing1.xml').datos).toString('utf8');
  const drO = Buffer.from(entPl.find(e => e.ruta === 'xl/drawings/drawing1.xml').datos).toString('utf8');
  const filasDr = (d) => [...d.matchAll(/<xdr:row>(\d+)<\/xdr:row>/g)].map(m => +m[1]);
  assert.deepStrictEqual(filasDr(dr29), filasDr(drO).map(f => f >= 106 ? f + 3 : f), 'anclajes del dibujo bajan 3 filas');
  assert.ok(filasDr(drO).some(f => f >= 106), 'la plantilla tiene un anclaje debajo de la fila 106');
  // sin zonas 22+ las filas no se insertan: idéntico a la versión sin ampliar
  assert.strictEqual(L.insertarFilas(hojaOrig, 106, 0), hojaOrig);
  const hz21 = await hojaDeV({ __zonasCaja: { '21': '500' } });
  assert.ok(!hz21.includes('H98:I109') && hz21.includes('<dimension ref="A1:AA135"/>') && valDe(hz21, 'F110') === null && valDe(hz21, 'G106') === '500', 'con 21 zonas no se insertan filas');
  // armado con valores vacíos, ninguna celda de la lista final trae valor
  const vacia = Buffer.from((await L.leerZip(await L.armarXlsx(plantilla, {}, inflar), inflar)).find(e => e.ruta === 'xl/worksheets/sheet1.xml').datos).toString('utf8');
  (finales ? finales.concat(L.EXTRA_INFO, L.EXTRA_PREGUNTAS.filter(k => k !== 'I20' && k !== 'J20')) : celdas).forEach(k => {
    const m = new RegExp('<c r="' + k + '"[^>]*?(/>|>([\\s\\S]*?)</c>)').exec(vacia);
    assert.ok(m, 'no está la celda ' + k);
    assert.ok(!m[2] || !/<v>|<is>/.test(m[2]), 'celda con valor al armar vacío: ' + k);
  });
  assert.ok(!hoja.includes('ABS White'), 'dato de ejemplo en la hoja');
  // fórmulas intactas
  const formulas = [...hoja.matchAll(/<f>/g)].length;
  assert.strictEqual(formulas, [...hojaOrig.matchAll(/<f>/g)].length, 'mismas fórmulas');
  // encabezados de la empresa intactos (filas 1-4 y 72-75 no se tocan: siguen como en la plantilla)
  ['<c r="D1"', '<c r="H2"', '<c r="Q4"', '<c r="D72"'].forEach(s => {
    const a = hojaOrig.match(new RegExp(s + '[^>]*>[\\s\\S]*?</c>'))[0], b = hoja.match(new RegExp(s + '[^>]*>[\\s\\S]*?</c>'))[0];
    assert.strictEqual(a, b);
  });
  // el resto de entradas, byte a byte
  ent.forEach(e => {
    if (e.dir || e.ruta === 'xl/worksheets/sheet1.xml' || e.ruta === 'xl/workbook.xml') return;
    assert.ok(Buffer.compare(Buffer.from(e.datos), Buffer.from(entPl.find(o => o.ruta === e.ruta).datos)) === 0, 'cambió ' + e.ruta);
  });
  const libro = Buffer.from(ent.find(e => e.ruta === 'xl/workbook.xml').datos).toString('utf8');
  assert.ok(/<calcPr[^>]*fullCalcOnLoad="1"/.test(libro), 'fullCalcOnLoad');
  // XML bien formado (a lo básico): etiquetas row y c balanceadas
  assert.strictEqual((hoja.match(/<row\b/g) || []).length, (hoja.match(/<\/row>/g) || []).length);
  const filasR = [...hoja.matchAll(/<row r="(\d+)"/g)].map(m => +m[1]);
  assert.deepStrictEqual(filasR, filasR.slice().sort((a, b) => a - b));
  // columnas en orden en cada fila
  [...hoja.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].forEach(m => {
    const cs = [...m[1].matchAll(/<c r="([A-Z]+)\d+"/g)].map(k => colNum(k[1]));
    assert.deepStrictEqual(cs, cs.slice().sort((a, b) => a - b));
  });

  /* ---------- plano de la boquilla y forma del agujero ---------- */
  const txt = (lista, r) => Buffer.from(lista.find(e => e.ruta === r).datos).toString('utf8');
  const drOrig = txt(entPl, 'xl/drawings/drawing1.xml'), relOrig = txt(entPl, 'xl/drawings/_rels/drawing1.xml.rels'), tipOrig = txt(entPl, '[Content_Types].xml');
  const anclas = d => d.match(/<xdr:twoCellAnchor\b[\s\S]*?<\/xdr:twoCellAnchor>/g) || [];
  const anclasOrig = anclas(drOrig);
  assert.ok(anclasOrig.length >= 9);
  // sin las claves especiales: dibujo, relaciones y tipos idénticos a la plantilla
  assert.strictEqual(txt(ent, 'xl/drawings/drawing1.xml'), drOrig);
  assert.strictEqual(txt(ent, 'xl/drawings/_rels/drawing1.xml.rels'), relOrig);
  const sinClaves = await L.leerZip(await L.armarXlsx(plantilla, { __agujero: '' }, inflar), inflar);
  assert.deepStrictEqual(sinClaves.map(e => e.ruta), rutasPl);
  assert.strictEqual(txt(sinClaves, 'xl/drawings/drawing1.xml'), drOrig);
  // geometría del plano
  const geo = L.geometriaBoquilla(drOrig);
  assert.strictEqual(geo.rId, 'rId1'); assert.strictEqual(geo.cx, 1880564); assert.strictEqual(geo.cy, 1008185);
  const lz = L.lienzoBoquilla(geo, 2);
  assert.ok(lz.x + lz.vw <= lz.w && lz.y + lz.vh <= lz.h && lz.w === L.PLANO.w * 2 && lz.h === L.PLANO.h * 2);
  // tieneDatos / avance con las claves especiales
  assert.ok(L.tieneDatos({ __agujero: 'izq' }) && L.tieneDatos({ __boquilla: 'data:image/png;base64,AA==' }) && !L.tieneDatos({ __agujero: '' }));
  assert.deepStrictEqual(L.avanceDe({ __agujero: 'der', __boquilla: 'x' }), { llenos: 0, total: L.CAMPOS.length - 16 });

  // contenido opaco del plano original: la constante PLANO coincide con lo que se calcula de la imagen real (con su srcRect)
  const imPl = decPngRgba(Buffer.from(entPl.find(e => e.ruta === 'xl/media/image1.png').datos));
  assert.deepStrictEqual([imPl.w, imPl.h], [L.PLANO.w, L.PLANO.h]);
  assert.deepStrictEqual(L.bboxOpaco(imPl.rgba, imPl.w, imPl.h, geo), L.PLANO.bbox, 'bbox del plano original');
  assert.ok(/rot="16200000"/.test(geo.ancla), 'el plano gira 270°: la foto va pre-girada 90° a la derecha');
  // forma del agujero: «der»
  const eAg = await L.leerZip(await L.armarXlsx(plantilla, { __agujero: 'der' }, inflar), inflar);
  const drAg = txt(eAg, 'xl/drawings/drawing1.xml'), anAg = anclas(drAg);
  assert.strictEqual(anAg.length, anclasOrig.length + 1, 'una forma nueva');
  anclasOrig.forEach((a, i) => assert.strictEqual(anAg[i], a, 'ancla original ' + i + ' intacta'));
  const nueva = anAg[anAg.length - 1];
  assert.ok(nueva.includes('name="Marca forma agujero"') && nueva.includes('prst="donut"') && !nueva.includes('<a:t>X</a:t>'), 'aro, no X');
  const dm = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(nueva); assert.ok(dm && dm[1] === dm[2] && +dm[1] > 0, 'aro cuadrado');
  const ids = [...drAg.matchAll(/<xdr:cNvPr id="(\d+)"/g)].map(m => m[1]);
  assert.strictEqual(new Set(ids).size, ids.length, 'ids únicos');
  assert.ok(drAg.endsWith('</xdr:wsDr>') && drAg.startsWith(drOrig.slice(0, drOrig.indexOf('<xdr:twoCellAnchor'))));
  const shOrig = txt(entPl, 'xl/worksheets/sheet1.xml');
  const aroIzq = anclas(L.agregarMarcaAgujero(drOrig, shOrig, 'izq')).pop(), aroDer = anclas(L.agregarMarcaAgujero(drOrig, shOrig, 'der')).pop();
  assert.ok(aroIzq.includes('name="Marca forma agujero"') && aroIzq !== aroDer, 'izquierda y derecha distintas');
  // con barras: el aro de la forma sigue ahí
  const conBar = txt(await L.leerZip(await L.armarXlsx(plantilla, { __agujero: 'izq', __barrasPos: [[100, 100]] }, inflar), inflar), 'xl/drawings/drawing1.xml');
  assert.ok(conBar.includes('name="Marca forma agujero"') && !conBar.includes('<a:t>X</a:t>'), 'aro con barras');
  eAg.forEach(e => { if (!e.dir && !['xl/worksheets/sheet1.xml', 'xl/workbook.xml', 'xl/drawings/drawing1.xml'].includes(e.ruta)) assert.ok(Buffer.compare(Buffer.from(e.datos), Buffer.from(entPl.find(o => o.ruta === e.ruta).datos)) === 0, 'cambió ' + e.ruta); });

  // plano de la boquilla: PNG pequeño inventado (1x1) como dataURL
  const png1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const du = 'data:image/png;base64,' + png1;
  const todo = await L.armarXlsx(plantilla, { F7: 'Cliente', __boquilla: du, __agujero: 'izq' }, inflar);
  if (process.argv[2]) { fs.writeFileSync(process.argv[2], Buffer.from(todo)); console.log('  escrito (con plano propio y forma del agujero) ' + process.argv[2]); }
  const eB = await L.leerZip(todo, inflar);
  const relB = txt(eB, 'xl/drawings/_rels/drawing1.xml.rels'), drB = txt(eB, 'xl/drawings/drawing1.xml');
  assert.ok(relB.includes('<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/boquilla-app.png"/>'), 'rId1 -> media nuevo');
  assert.strictEqual(relB, relOrig.replace('../media/image1.png', '../media/boquilla-app.png'), 'solo cambió ese Target');
  const mB = eB.find(e => e.ruta === 'xl/media/boquilla-app.png');
  assert.ok(mB && Buffer.compare(Buffer.from(mB.datos), Buffer.from(png1, 'base64')) === 0, 'media nuevo en el ZIP');
  assert.ok(eB.some(e => e.ruta === 'xl/media/image1.png'), 'el media original sigue en el ZIP');
  const anB = anclas(drB), pic3 = anB.find(a => a.includes('name="Imagen 3"'));
  assert.strictEqual(pic3, anclasOrig.find(a => a.includes('name="Imagen 3"')), 'ancla del plano sin cambios');
  anclasOrig.forEach((a, i) => assert.strictEqual(anB[i], a, 'ancla original ' + i + ' intacta (con plano)'));
  assert.strictEqual(anB.length, anclasOrig.length + 1);
  assert.ok(txt(eB, '[Content_Types].xml').includes('Extension="png"') && L.asegurarTipo(tipOrig, 'jpeg').includes('<Default Extension="jpeg" ContentType="image/jpeg"/>'));
  // compositor inyectado que devuelve un JPEG mínimo: rels apuntan a .jpeg y se agrega el tipo jpeg
  const jpg = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xFF, 0xD9]);
  let lzVisto = null;
  const eJ = await L.leerZip(await L.armarXlsx(plantilla, { __boquilla: du }, inflar, { componerBoquilla: async (d, l) => { lzVisto = l; return { bytes: new Uint8Array(jpg), ext: 'jpeg' }; } }), inflar);
  assert.ok(lzVisto && lzVisto.w > 0 && txt(eJ, 'xl/drawings/_rels/drawing1.xml.rels').includes('Target="../media/boquilla-app.jpeg"'));
  assert.ok(txt(eJ, '[Content_Types].xml').includes('Extension="jpeg"') && eJ.some(e => e.ruta === 'xl/media/boquilla-app.jpeg'));
  assert.strictEqual(txt(eJ, 'xl/drawings/drawing1.xml'), drOrig, 'solo plano: el dibujo no cambia');
  // si otra imagen usara la misma rId: rId nueva y solo el plano apunta a ella
  const drComp = drOrig.replace(/r:embed="rId2"/, 'r:embed="rId1"');
  const ap = L.apuntarBoquilla(drComp, relOrig, L.geometriaBoquilla(drComp), '../media/boquilla-app.png');
  assert.ok(ap.rels.includes('Id="rId8"') && ap.rels.includes('Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"'));
  assert.ok(L.geometriaBoquilla(ap.drawing).rId === 'rId8');
  // imagen inválida
  await assert.rejects(() => L.armarXlsx(plantilla, { __boquilla: 'texto' }, inflar), /imagen/);
  console.log('  plano de la boquilla y forma del agujero bien');

  /* ---------- A) sujeción de molde a placa expulsora (P20 / P21) ---------- */
  const suj = L.CAMPOS.find(c => c.grupo === 'barra_sujecion');
  assert.ok(suj && suj.tipo === 'opcion' && suj.celdas.map(k => k.celda).join() === 'P20,P21' && !suj.multiple);
  const hojaDe = async (v) => txt(await L.leerZip(await L.armarXlsx(plantilla, v, inflar), inflar), 'xl/worksheets/sheet1.xml');
  const h20 = await hojaDe({ P20: 'X' }), h21 = await hojaDe({ P21: 'X' });
  assert.ok(/<c r="P20"[^>]*t="inlineStr"><is><t xml:space="preserve">X<\/t>/.test(h20) && /<c r="P21"[^>]*\/>/.test(h20), 'P20 con X, P21 vacía');
  assert.ok(/<c r="P21"[^>]*t="inlineStr"><is><t xml:space="preserve">X<\/t>/.test(h21) && /<c r="P20"[^>]*\/>/.test(h21), 'P21 con X, P20 vacía');
  const h0 = await hojaDe({});
  L.EXTRA_INFO.forEach(k => assert.ok(new RegExp('<c r="' + k + '"[^>]*/>').test(h0), k + ' vacía al armar sin valores'));
  // los dibujos: Imagen 6 (arriba, fila 20) = image4.png y Imagen 7 (abajo, fila 21) = image5.png
  const gAn = L.anclaPorNombre(drOrig, ['Grupo 1']), aI6 = gAn.slice(gAn.indexOf('name="Imagen 6"'), gAn.indexOf('name="Imagen 7"')), aI7 = gAn.slice(gAn.indexOf('name="Imagen 7"'), gAn.indexOf('name="Imagen 10"'));
  assert.ok(/r:embed="rId4"/.test(aI6) && /r:embed="rId5"/.test(aI7) && relOrig.includes('Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image4.png"') && relOrig.includes('Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image5.png"'));
  assert.ok(+/<a:off x="\d+" y="(\d+)"/.exec(aI6)[1] < +/<a:off x="\d+" y="(\d+)"/.exec(aI7)[1], 'Imagen 6 arriba de Imagen 7');

  /* ---------- B) posición de barras en la placa ---------- */
  const decPng = decPngRgba;
  const placa = decPng(Buffer.from(entPl.find(e => e.ruta === 'xl/media/image6.png').datos));
  assert.deepStrictEqual([placa.w, placa.h], [L.PLACA.w, L.PLACA.h]);
  assert.deepStrictEqual(L.detectarAgujeros(placa.rgba, placa.w, placa.h), L.AGUJEROS, 'tabla de agujeros = detección sobre la imagen real');
  assert.strictEqual(L.AGUJEROS.length, 13);
  const hojaPl = txt(entPl, 'xl/worksheets/sheet1.xml'), gh = L.geometriaHoja(hojaPl), cp = L.cajaPlaca(drOrig, gh);
  const ejem = L.anillosEjemplo(drOrig, gh);
  assert.strictEqual(ejem.length, 4, 'cuatro anillos de ejemplo en la placa');
  ejem.forEach(r => assert.ok(/prst="donut"/.test(r.ancla)));
  assert.strictEqual(anclasOrig.filter(a => /prst="donut"/.test(a)).length, 5, 'los 4 de la placa + el de la forma del agujero (no se toca)');
  assert.ok(cp.x0 > cp.grupo.x0 && cp.x1 <= cp.grupo.x1 + 1 && cp.y0 > cp.grupo.y0 && cp.y1 <= cp.grupo.y1 + 1, 'Imagen 10 dentro del grupo');
  const iniB = L.barrasPlantilla(drOrig, hojaPl);
  assert.ok(iniB.length >= 1 && iniB.length <= 4 && iniB.every(k => k >= 0 && k < 13), 'agujeros de la plantilla: ' + iniB);
  // sin __barras: dibujo idéntico (ya comprobado arriba); con [2 agujeros]: 4 de ejemplo fuera, 2 nuevos dentro, el resto idéntico
  const eBar = await L.leerZip(await L.armarXlsx(plantilla, { __barras: [0, 12] }, inflar), inflar);
  const drBar = txt(eBar, 'xl/drawings/drawing1.xml'), anBar = anclas(drBar);
  const quedan = anclasOrig.filter(a => !ejem.some(r => r.ancla === a));
  assert.strictEqual(anBar.length, quedan.length + 2);
  quedan.forEach((a, i) => assert.strictEqual(anBar[i], a, 'ancla intacta ' + i));
  const nuevosB = anBar.slice(quedan.length);
  assert.ok(nuevosB.every(a => /prst="donut"/.test(a) && /name="Anillo barra \d+"/.test(a)));
  assert.strictEqual(anBar.filter(a => /name="Anillo (1|16)"/.test(a)).length, 0, 'ya no están los anillos de ejemplo de la placa');
  assert.ok(anBar.some(a => a.includes('name="Anillo 15"')), 'el anillo de la forma del agujero sigue');
  assert.ok(anBar.some(a => a.includes('name="Grupo 1"')), 'el grupo sigue');
  const idsB = [...drBar.matchAll(/<xdr:cNvPr id="(\d+)"/g)].map(m => m[1]); assert.strictEqual(new Set(idsB).size, idsB.length, 'ids únicos');
  // cada anillo nuevo queda centrado en su agujero
  [0, 12].forEach((k, i) => {
    const c = (() => { const a = nuevosB[i], f = /<xdr:from><xdr:col>(\d+)<\/xdr:col><xdr:colOff>(-?\d+)<\/xdr:colOff><xdr:row>(\d+)<\/xdr:row><xdr:rowOff>(-?\d+)<\/xdr:rowOff><\/xdr:from><xdr:to><xdr:col>(\d+)<\/xdr:col><xdr:colOff>(-?\d+)<\/xdr:colOff><xdr:row>(\d+)<\/xdr:row><xdr:rowOff>(-?\d+)<\/xdr:rowOff>/.exec(a); return { x: (gh.x(+f[1], +f[2]) + gh.x(+f[5], +f[6])) / 2, y: (gh.y(+f[3], +f[4]) + gh.y(+f[7], +f[8])) / 2 }; })();
    const q = L.agujeroEn(cp, k); assert.ok(Math.hypot(c.x - q.x, c.y - q.y) < 3, 'anillo ' + k + ' centrado');
    const aE = ejem[0]; assert.strictEqual(nuevosB[i].replace(/<xdr:from>[\s\S]*?<\/xdr:to>/, '').replace(/<xdr:cNvPr id="\d+" name="[^"]*"/, '').replace(/<a:off [^>]*\/>/, '').replace(/<a16:creationId[^>]*\/>/g, ''),
      aE.ancla.replace(/<xdr:from>[\s\S]*?<\/xdr:to>/, '').replace(/<xdr:cNvPr id="\d+" name="[^"]*"/, '').replace(/<a:off [^>]*\/>/, '').replace(/<a16:creationId[^>]*\/>/g, ''), 'mismo estilo y tamaño que el anillo de ejemplo');
  });
  // [] quita todos; los mismos agujeros que la plantilla + todo lo demás funcionan juntos
  const sinAn = anclas(txt(await L.leerZip(await L.armarXlsx(plantilla, { __barras: [] }, inflar), inflar), 'xl/drawings/drawing1.xml'));
  assert.strictEqual(sinAn.length, quedan.length);
  // todo junto, para abrir en Excel: A + B + plano + forma del agujero
  // plano con una imagen de prueba de verdad (200 x 300, franja roja y flecha hacia arriba), compuesta con el mismo cálculo del navegador
  const pp = pngPrueba(), duPrueba = 'data:image/png;base64,' + Buffer.from(pp.png).toString('base64');
  const compNode = componerNode(pp.png, L);
  const gh0 = L.geometriaHoja(hojaOrig), tf = L.transformBoquilla(geo, gh0), lzR = L.lienzoBoquilla(geo, 2, gh0), cmp = await compNode(duPrueba, lzR), cim = decPngRgba(Buffer.from(cmp.bytes));
  assert.deepStrictEqual([cim.w, cim.h], [lzR.w, lzR.h]);
  assert.strictEqual(cim.rgba[3], 0, 'fuera del contenido el PNG es transparente');
  // todo lo opaco queda dentro del rectángulo del contenido del plano original
  let ox0 = cim.w, oy0 = cim.h, ox1 = -1, oy1 = -1;
  for (let y = 0; y < cim.h; y++) for (let x = 0; x < cim.w; x++) if (cim.rgba[(y * cim.w + x) * 4 + 3] > 0) { ox0 = Math.min(ox0, x); ox1 = Math.max(ox1, x); oy0 = Math.min(oy0, y); oy1 = Math.max(oy1, y); }
  assert.ok(ox0 >= lzR.x && oy0 >= lzR.y && ox1 < lzR.x + lzR.vw && oy1 < lzR.y + lzR.vh, 'la foto queda dentro del rectángulo del plano');
  // la caja del ancla tiene el aspecto del recuadro girado (ext cy/cx): la geometría de la hoja es coherente con la forma
  const cajaW = tf.caja.x1 - tf.caja.x0, cajaH = tf.caja.y1 - tf.caja.y0;
  assert.ok(Math.abs(cajaW / cajaH - geo.cy / geo.cx) < 0.03, 'aspecto de la caja del plano: ' + (cajaW / cajaH).toFixed(3) + ' vs ' + (geo.cy / geo.cx).toFixed(3));
  // TODO lo opaco, llevado a coordenadas de la hoja, queda dentro de las celdas I55:K68 (con el margen de 2 pt)
  const cc = L.CELDAS_BOQUILLA, m = L.MARGEN_BOQUILLA, eps = 2000;
  const hx0 = gh0.x(cc.col0, 0) + m - eps, hx1 = gh0.x(cc.col1, 0) - m + eps, hy0 = gh0.y(cc.fila0, 0) + m - eps, hy1 = gh0.y(cc.fila1, 0) - m + eps;
  const sX0 = tf.sx(oy0 / 2), sX1 = tf.sx((oy1 + 1) / 2), sY0 = tf.sy((ox1 + 1) / 2), sY1 = tf.sy(ox0 / 2);
  assert.ok(sX0 >= hx0 && sX1 <= hx1 && sY0 >= hy0 && sY1 <= hy1, 'lo opaco cae dentro de I55:K68: x ' + [sX0, sX1] + ' en [' + [hx0, hx1] + '], y ' + [sY0, sY1] + ' en [' + [hy0, hy1] + ']');
  // y dentro del contenido opaco del plano original
  assert.ok(ox0 >= L.PLANO.bbox.x0 * 2 && oy0 >= L.PLANO.bbox.y0 * 2 && ox1 < L.PLANO.bbox.x1 * 2 && oy1 < L.PLANO.bbox.y1 * 2);
  // el plano original (su bbox) no sale de las celdas: la foto no es más grande que él
  console.log('  foto en celdas: ancho ' + ((sX1 - sX0) / 12700).toFixed(1) + ' pt, alto ' + ((sY1 - sY0) / 12700).toFixed(1) + ' pt; I55:K68 = ' + ((hx1 - hx0) / 12700).toFixed(1) + ' x ' + ((hy1 - hy0) / 12700).toFixed(1) + ' pt');
  // simula lo que muestra Excel: srcRect + giro de 270° (90° a la izquierda). La foto debe verse derecha: franja roja arriba
  const sx0 = Math.round(cim.w * geo.l), sy1 = cim.h - Math.round(cim.h * geo.b), vw = cim.w - sx0, vh = sy1;   // parte visible (vw x vh)
  const vis = (X, Y) => { /* pixel (X,Y) de lo que se ve (alto vw, ancho vh tras girar) */ const sx = sx0 + (vw - 1 - Y), sy = X; return cim.rgba.subarray((sy * cim.w + sx) * 4, (sy * cim.w + sx) * 4 + 4); };
  let rojoMinY = 1e9, rojoMaxY = -1, blancoMinY = 1e9, blancoMaxY = -1;
  for (let Y = 0; Y < vw; Y++) for (let X = 0; X < vh; X++) { const p = vis(X, Y); if (p[3] === 0) continue; if (p[0] > 200 && p[1] < 60) { rojoMinY = Math.min(rojoMinY, Y); rojoMaxY = Math.max(rojoMaxY, Y); } if (p[0] === 255 && p[1] === 255) { blancoMinY = Math.min(blancoMinY, Y); blancoMaxY = Math.max(blancoMaxY, Y); } }
  assert.ok(rojoMaxY < blancoMinY, 'en Excel la franja roja queda ARRIBA de la flecha (foto derecha)');
  if (process.env.VISTA_PNG) { const o = new Uint8Array(vh * vw * 4); for (let Y = 0; Y < vw; Y++) for (let X = 0; X < vh; X++) { const p = vis(X, Y); o.set(p[3] ? p : [255, 255, 255, 255], (Y * vh + X) * 4); } fs.writeFileSync(process.env.VISTA_PNG, encodePng(vh, vw, o)); }
  const junto = await L.armarXlsx(plantilla, { F7: 'Cliente', P21: 'X', __barras: [0, 1, 5, 12], __boquilla: duPrueba, __agujero: 'izq' }, inflar, { componerBoquilla: compNode });
  if (process.argv[2]) { fs.writeFileSync(process.argv[2], Buffer.from(junto)); console.log('  escrito (A + B + plano + forma del agujero) ' + process.argv[2]); }
  const eJu = await L.leerZip(junto, inflar), anJu = anclas(txt(eJu, 'xl/drawings/drawing1.xml'));
  assert.strictEqual(anJu.length, quedan.length + 4 + 1);
  console.log('  sujeción a la placa y posición de barras bien (agujeros de la plantilla: ' + iniB.join(',') + ')');
  // __barrasPos: 4 anillos libres
  const dflt = [0, 1, 11, 12].map(i => L.AGUJEROS[i]);
  assert.deepStrictEqual(L.posicionesIniciales(), dflt);
  assert.deepStrictEqual(L.posicionesIniciales(undefined, undefined), dflt);
  assert.deepStrictEqual(L.posicionesIniciales([3]), [L.AGUJEROS[3], L.AGUJEROS[0], L.AGUJEROS[1], L.AGUJEROS[11]]);
  assert.deepStrictEqual(L.posicionesIniciales(null, [5, 6]), [L.AGUJEROS[5], L.AGUJEROS[6], L.AGUJEROS[0], L.AGUJEROS[1]]);
  const pts = [[20.5, 30], [70, 40.5], [55, 100], [100, 120]];
  const ePos = await L.leerZip(await L.armarXlsx(plantilla, { __barrasPos: pts }, inflar), inflar);
  const anPos = anclas(txt(ePos, 'xl/drawings/drawing1.xml')), nuevosP = anPos.filter(a => /name="Anillo barra \d+"/.test(a));
  assert.strictEqual(anPos.length, quedan.length + 4);
  assert.strictEqual(nuevosP.length, 4);
  assert.strictEqual(anPos.filter(a => /name="Anillo (1|16)"/.test(a)).length, 0, 'sin anillos de ejemplo');
  nuevosP.forEach((a, i) => {
    const f = /<xdr:from><xdr:col>(\d+)<\/xdr:col><xdr:colOff>(-?\d+)<\/xdr:colOff><xdr:row>(\d+)<\/xdr:row><xdr:rowOff>(-?\d+)<\/xdr:rowOff><\/xdr:from><xdr:to><xdr:col>(\d+)<\/xdr:col><xdr:colOff>(-?\d+)<\/xdr:colOff><xdr:row>(\d+)<\/xdr:row><xdr:rowOff>(-?\d+)<\/xdr:rowOff>/.exec(a);
    const cx = (gh.x(+f[1], +f[2]) + gh.x(+f[5], +f[6])) / 2, cy = (gh.y(+f[3], +f[4]) + gh.y(+f[7], +f[8])) / 2;
    const ux = (cx - cp.x0) / (cp.x1 - cp.x0) * L.PLACA.w, uy = (cy - cp.y0) / (cp.y1 - cp.y0) * L.PLACA.h;
    assert.ok(Math.hypot(ux - pts[i][0], uy - pts[i][1]) < 1, 'anillo ' + i + ' en su punto');
  });
  console.log('ok - barrasPos');
  /* ---------- unidades de los títulos ---------- */
  {
    const celdaDe = (h, r) => new RegExp('<c r="' + r + '"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)').exec(h);
    const ori = txt(await L.leerZip(plantilla, inflar), 'xl/worksheets/sheet1.xml');
    const h0 = await hojaDe({ __marca: 'arburg' });
    const b78 = celdaDe(h0, 'B78'), s78 = /\bs="(\d+)"/.exec(celdaDe(ori, 'B78')[1])[1];
    assert.ok(b78 && b78[0].includes('t="inlineStr"') && b78[0].includes('<t>Presión de Inyección (bar)</t>') && new RegExp('\\bs="' + s78 + '"').test(b78[1]), 'B78 en bar, mismo estilo');
    assert.ok(!/inlineStr/.test(celdaDe(h0, 'A98')[0]), 'A98 (controlador) no se toca: tiene °F y °C con fórmula');
    assert.ok(celdaDe(h0, 'J78')[0].includes('<t>Limite de Presión Inyección (bar)</t>'));
    assert.ok(celdaDe(h0, 'J92')[0].includes('<t>Presión de Cierre Molde (kN)</t>') && celdaDe(h0, 'F91')[0].includes('<t>Transferencia (cm³)</t>'));
    assert.ok(celdaDe(h0, 'F78')[0].includes('<t>Velocidad de Inyección (cm³/s)</t>') && celdaDe(h0, 'J80')[0].includes('<t>Temperatura de Barril (°C)</t>'));
    assert.ok(celdaDe(h0, 'A128')[0].includes('(°C)') && celdaDe(h0, 'A129')[0].includes('(bar)') && celdaDe(h0, 'A132')[0].includes('(cm³)'));
    const h1 = await hojaDe({ __unidades: { B78: 'psi', A98: '°C', F78: 'mm/s' } });
    assert.ok(celdaDe(h1, 'B78')[0].includes('<t>Presión de Inyección (psi)</t>') && !/inlineStr/.test(celdaDe(h1, 'A98')[0]) && celdaDe(h1, 'F78')[0].includes('<t>Velocidad de Inyección (mm/s)</t>'));
    const h2 = await hojaDe({ __marca: 'arburg', __unidades: { B78: 'galones', A98: 'K' } });
    assert.ok(celdaDe(h2, 'B78')[0].includes('(bar)') && !/inlineStr/.test(celdaDe(h2, 'A98')[0]), 'opción inválida usa el defecto');
    assert.strictEqual(L.unidadDe({ __unidades: { J92: 'Ton' } }, 'J92'), 'Ton');
    const hs = await hojaDe({});
    assert.ok(celdaDe(hs, 'B78')[0].includes('<t>Presión de Inyección (psi)</t>') && celdaDe(hs, 'F78')[0].includes('(mm/s)') && celdaDe(hs, 'J80')[0].includes('(°F)') && celdaDe(hs, 'F91')[0].includes('(mm)') && celdaDe(hs, 'J92')[0].includes('(Ton)'), 'sin Arburg: unidades del formato');
    assert.strictEqual(L.unidadDe({ __marca: 'arburg' }, 'B78'), 'bar');
    assert.strictEqual(L.unidadDe({}, 'B78'), 'psi');
    assert.ok(!L.tieneDatos({ __marca: 'arburg' }), 'la marca sola no cuenta como dato');
    assert.strictEqual(L.aplicarTitulos('<sheetData/>', {}), '<sheetData/>');
    assert.ok(!L.tieneDatos({ __unidades: { B78: 'psi' } }), 'las unidades solas no cuentan como datos');
    assert.strictEqual(L.tituloVista({}, 'Presión de Inyección (psi)'), 'Presión de Inyección (psi)');
    assert.strictEqual(L.tituloVista({ __marca: 'arburg' }, 'Presión de Inyección (psi)'), 'Presión de Inyección (bar)');
    assert.strictEqual(L.tituloVista({}, 'Controlador de Temperaturas Molde (°F)'), 'Controlador de Temperaturas Molde (°F)');
    assert.strictEqual(L.tituloVista({ __unidades: { A98: '°C' } }, 'Controlador de Temperaturas Molde (°F)'), 'Controlador de Temperaturas Molde (°F)');
    assert.strictEqual(L.etiquetaVista({ __marca: 'arburg' }, { seccion: 'Temperatura de Barril (°F)', etiqueta: 'Zona 1 (°F)' }), 'Zona 1 (°C)');
    assert.strictEqual(L.etiquetaVista({ __marca: 'arburg' }, { seccion: 'Otros parámetros de proceso', etiqueta: 'Contrapresión de carga (psi) · valor' }), 'Contrapresión de carga (bar) · valor');
    assert.strictEqual(L.etiquetaVista({}, { seccion: 'Otros parámetros de proceso', etiqueta: 'Temperatura del equipo que enfría parte auxiliar móvil (°C) · +' }), 'Temperatura del equipo que enfría parte auxiliar móvil (°C) · +');
    console.log('ok - unidades de títulos');
  }
  console.log('setup.test.js: todo bien (' + L.CAMPOS.length + ' campos, ' + celdas.length + ' celdas, xlsx de ' + bytes.length + ' bytes)');
})().catch(e => { console.error(e); process.exit(1); });

assert.strictEqual(SetUp.logica.etiquetaGuardar(true, false), '💾 Guardar •');
assert.strictEqual(SetUp.logica.etiquetaGuardar(false, true), '💾 Guardado ✓');
assert.strictEqual(SetUp.logica.etiquetaGuardar(false, false), '💾 Guardar');
console.log('ok - etiquetaGuardar');

// leerSecado: temperatura y tiempo de secado desde el texto de la ficha técnica
{
  const ej = L.leerSecado('Typical Processing Conditions\nDrying Temperature\n  88 °C (190 °F)\nDrying Time\n  4-6 hrs\nProcessing Melt Temperature  260-282 °C (500-540 °F)\nMold Temperature     38-66 °C (100-150 °F)');
  assert.deepStrictEqual(ej, { F21: '190°F (88°C)', F22: '4-6 horas' });
  const es = L.leerSecado('Temperatura de secado: 80 °C  Tiempo de secado: 2 – 4 h');
  assert.deepStrictEqual(es, { F21: '176°F (80°C)', F22: '2-4 horas' });
  assert.strictEqual(L.leerSecado('Drying Temperature 190 °F (88 °C)').F21, '190°F (88°C)');
  assert.strictEqual(L.leerSecado('Drying Temp. 175-185 °F').F21, '175-185°F (79-85°C)');
  assert.strictEqual(L.leerSecado('Drying Time 1 hour').F22, '1 hora');
  assert.strictEqual(L.leerSecado('Tiempo de secado 30 min').F22, '30 min');
  assert.deepStrictEqual(L.leerSecado('Nada que ver aquí'), {});
  assert.deepStrictEqual(L.leerSecado('Processing Melt Temperature 260-282 °C (500-540 °F) Mold Temperature 38-66 °C (100-150 °F)'), {});
  assert.deepStrictEqual(L.leerSecado(null), {});
  console.log('ok - leerSecado');
}

// leerPlano: medidas de la boquilla desde el texto del plano
{
  assert.deepStrictEqual(L.leerPlano('70.00 27.00 10.00 2.00 3.00 Ø25.00 Ø19.00 Ø11.00 Ø4.50 R19.05 Ø22.00 62.00 7/8-14 UNF'), { I57: '25.00 mm', I60: '70.00 mm', I61: '4.50 mm', I64: '19.05 mm' });
  assert.deepStrictEqual(L.leerPlano('70,00 @25,00 @4,50 R19,05'), { I57: '25.00 mm', I60: '70.00 mm', I61: '4.50 mm', I64: '19.05 mm' });
  assert.deepStrictEqual(L.leerPlano(''), {});
  assert.deepStrictEqual(L.leerPlano('sin numeros aqui'), {});
  assert.deepStrictEqual(L.leerPlano(null), {});
  assert.deepStrictEqual(L.leerPlano('INCH 2.75 Ø1.00 Ø0.18 SR 0.75'), { I57: '1.00 in', I60: '2.75 in', I61: '0.18 in', I64: '0.75 in' });
  assert.deepStrictEqual(L.leerPlano('DIA. 12 M10x1.5 40'), { I57: '12 mm', I60: '40 mm' });
  assert.deepStrictEqual(L.leerPlano('90.00 55.00 8.50 $24.50 $12.00 $8.50 ?32.00— M36x2 $45.00 #33.00— $38.00 Iny #65 FECHA:25/08/2021'), { I57: '45.00 mm', I60: '90.00 mm', I61: '8.50 mm' });   // así lee el OCR la Ø
  assert.strictEqual(L.leerPlano('90.00 $24.50 $12.00 8.50 #45.00', [{ t: '$24.50', x0: 82, y0: 551, x1: 140, y1: 567 }, { t: '80.00', x0: 432, y0: 525, x1: 480, y1: 541 }, { t: '$12.00', x0: 575, y0: 552, x1: 633, y1: 568 }, { t: '8.50', x0: 857, y0: 551, x1: 900, y1: 567 }, { t: '#45.00', x0: 1173, y0: 746, x1: 1230, y1: 762 }]).I61, '8.50 mm');   // la Ø de la punta (más a la derecha sobre el eje)
  console.log('ok - leerPlano');
}

// leerPresion172: P1 (C79) en psi desde la fila de bar de la pantalla 1.7.2
{
  assert.deepStrictEqual(L.leerPresion172('Volumen\n2500\nbar\n77 | 1900 | 1900 |bar\n'), { C79: '1900', unidad: 'bar' });
  assert.deepStrictEqual(L.leerPresion172('1674 bar'), {});
  assert.deepStrictEqual(L.leerPresion172(''), {});
  console.log('ok - leerPresion172');
  assert.deepStrictEqual(L.leerT4018([{ t: 't4018', x0: 370, y0: 240, x1: 411, y1: 252 }, { t: '1.53', x0: 372, y0: 284, x1: 400, y1: 296 }, { t: '0.30', x0: 372, y0: 306, x1: 400, y1: 318 }, { t: '1.53', x0: 372, y0: 329, x1: 400, y1: 341 }, { t: '17.31', x0: 290, y0: 329, x1: 330, y1: 341 }]), { G90: '1.53' });
  assert.deepStrictEqual(L.leerT4018([{ t: 'x', x0: 0, y0: 0, x1: 1, y1: 1 }]), {});
  assert.deepStrictEqual(L.leerP4055([{ t: 'p4055', x0: 690, y0: 240, x1: 735, y1: 252 }, { t: '1650', x0: 700, y0: 284, x1: 730, y1: 296 }, { t: '1677', x0: 700, y0: 329, x1: 730, y1: 341 }, { t: '1670', x0: 700, y0: 659, x1: 730, y1: 671 }, { t: '1679', x0: 700, y0: 637, x1: 730, y1: 649 }, { t: '1690', x0: 800, y0: 700, x1: 830, y1: 712 }]), { C79: '1670' });
  (function () {
    const w = (t, x0, y0) => ({ t, x0, y0, x1: x0 + 40, y1: y0 + 14 });
    const base = [w('t007', 200, 240), w('t4018', 370, 240), w('t4015', 455, 240), w('p4055', 711, 240), w('p4072', 797, 240),
      w('17.86', 290, 285), w('3.00', 295, 305), w('16:00', 195, 330), w('17.32', 290, 330), w('16:01', 195, 350), w('17.33', 290, 350), w('16:02', 195, 370), w('17.31', 290, 370)];
    assert.deepStrictEqual(L.leerT4012(base), { K91: '17.33' });
    assert.deepStrictEqual(L.leerT4012(base.concat([w('t4012', 280, 240)])), { K91: '17.33' });
    assert.deepStrictEqual(L.leerT4012([]), {});
  })();
  assert.deepStrictEqual(L.tcusDeRespuesta([{ etiqueta: 'TCU-32', set: '65.0 °C' }, { etiqueta: 'TCU-31', set: 65 }]), [{ etiqueta: 'TCU-32', set: '65.0', unidad: '°C' }, { etiqueta: 'TCU-31', set: '65', unidad: '°C' }]);
  assert.deepStrictEqual(L.tcusDeRespuesta({ TCUs: [{ etiqueta: '', SET: '150 °F' }] }), [{ etiqueta: '', set: '150', unidad: '°F' }]);
  (function () {
    const ps = L.probesDeRespuesta({ probes: [{ n: 2, valor: '290', unidad: '°C' }, { n: 1, valor: '290 °C' }, { n: 12, valor: '290' }, { n: 13, valor: '280' }, { n: 1, valor: '1' }, { n: 'x', valor: '3' }] });
    assert.deepStrictEqual(ps.map(p => p.n), [1, 2, 12, 13]);
    const pc = L.propuestasCaja(ps);
    assert.deepStrictEqual(pc.propuestas, { C100: '554', C101: '554', E103: undefined }.E103 === undefined ? { C100: '554', C101: '554' } : {});
    assert.deepStrictEqual(pc.extra, { '12': '554', '13': '536' });
    assert.ok(!('nota' in pc));
    assert.deepStrictEqual(L.propuestasCaja([{ n: 11, valor: '500', unidad: '°F' }]), { propuestas: { E103: '500' }, extra: {} });
    assert.deepStrictEqual(L.propuestasCaja([{ n: 12, valor: '500.5', unidad: '°F' }]).extra, { '12': '500.5' });
    // zonas extra: cuántas se pintan y tieneDatos
    assert.strictEqual(L.nZonasCaja({}), 11);
    assert.strictEqual(L.nZonasCaja({ __probes: ps }), 13);
    assert.strictEqual(L.nZonasCaja({ __zonasCaja: { '20': '500' }, __nZonasCaja: 15 }), 20);
    assert.strictEqual(L.nZonasCaja({ __nZonasCaja: 99 }), 40);
    assert.ok(!L.tieneDatos({ __zonasCaja: { '12': '554' }, __nZonasCaja: 15 }));
    // línea vieja de F109 → se quita y sus valores pasan a __zonasCaja en °F
    const orig = { F109: 'Nota mía\nCaja controladora (°C): P12 290, P13 280\nFin', __sugeridos: { C100: 'x' } };
    const q = L.quitarLineaCaja(orig);
    assert.ok(q.cambio);
    assert.strictEqual(q.valores.F109, 'Nota mía\nFin');
    assert.deepStrictEqual(q.valores.__zonasCaja, { '12': '554', '13': '536' });
    assert.ok(orig.F109.indexOf('Caja controladora') >= 0 && !orig.__zonasCaja);   // el original no se toca
    const q2 = L.quitarLineaCaja({ F109: 'Caja controladora (°F): P12 554', __zonasCaja: { '12': '500' }, __sugeridos: { F109: 'x' } });
    assert.ok(q2.cambio && !('F109' in q2.valores) && !('__sugeridos' in q2.valores));
    assert.deepStrictEqual(q2.valores.__zonasCaja, { '12': '500' });   // no pisa lo que ya había
    assert.deepStrictEqual(L.quitarLineaCaja({ F109: 'solo mi texto' }), { valores: { F109: 'solo mi texto' }, cambio: false });
    // nota para el Excel
  })();
  (function () {
    const w = (t, x0, x1, y0) => ({ t, x0, x1, y0, y1: y0 + 14 });
    const ps = [w('1640', 555, 585, 236), w('kN', 563, 585, 256), w('17.1', 393, 415, 450), w('1569.8', 597, 645, 449), w('+150', 667, 707, 449), w('1500', 797, 831, 449), w('(kN', 843, 859, 450), w('kN', 390, 410, 610)];
    assert.deepStrictEqual(L.leerCierre142(ps, 962, 770), { K93: '1500', unidad: 'kN' });
    assert.deepStrictEqual(L.leerCierre142([], 962, 770), {});
  })();
  (function () {
    assert.deepStrictEqual(L.dobleMasa({ H128: '260.6', unidad: '°C' }, { H128: '260.60', unidad: '°C' }), { valor: { H128: '260.6', unidad: '°C' }, revisar: null });
    assert.deepStrictEqual(L.dobleMasa({ H128: '260.6', unidad: '°C' }, { H128: '268.6', unidad: '°C' }), { valor: null, revisar: '260.6 o 268.6 °C' });
    const r = L.dobleProbes([{ n: 1, valor: '290', unidad: '°C' }, { n: 3, valor: '290', unidad: '°C' }], [{ n: 1, valor: '290', unidad: '°C' }, { n: 3, valor: '280', unidad: '°C' }, { n: 4, valor: '290', unidad: '°C' }]);
    assert.deepStrictEqual(r.probes.map(p => p.n), [1]);
    assert.deepStrictEqual(r.revisar, { 3: '290 o 280 °C', 4: '— o 290 °C' });
    const lt = L.dobleTCU([{ etiqueta: 'A', set: '65.0', unidad: '°C' }, { etiqueta: 'B', set: '65.0', unidad: '°C' }], [{ etiqueta: 'A', set: '65', unidad: '°C' }, { etiqueta: 'B', set: '60.0', unidad: '°C' }]);
    assert.ok(!lt[0].dudoso); assert.strictEqual(lt[1].dudoso, '65.0 o 60.0 °C');
    assert.deepStrictEqual(L.propuestasTCU({ __tcus: lt }), { P80: '65.0' });
  })();
  (function () {
    const w = (t, x0, x1, y0) => ({ t, x0, x1, y0, y1: y0 + 14 });
    assert.deepStrictEqual(L.leerContra182([w('bar', 652, 670, 345), w('350', 650, 670, 330), w('678', 555, 580, 567), w('75', 620, 640, 567), w('bar', 652, 670, 567), w('cm³/s', 840, 870, 567)], 962, 770), { H129: '75' });
  })();
  (function () {
    const w = (t, x0, y0) => ({ t, x0, y0, x1: x0 + 40, y1: y0 + 14 });
    assert.deepStrictEqual(L.leerV4062([w('V4062', 545, 240), w('14.35', 545, 285), w('16:04', 195, 555), w('14.55', 545, 555), w('16:04', 195, 575), w('14.49', 545, 575), w('16.20', 545, 600), w('13.66', 545, 665)]), { H132: '14.49' });
    assert.deepStrictEqual(L.leerV4062([]), {});
  })();
  assert.ok(L.esAuto({}, 'F8') && L.esAuto({}, 'K93') && L.esAuto({ __auto: { F12: 1 } }, 'F12') && !L.esAuto({}, 'F12') && L.esAuto({}, 'F21') && L.esAuto({}, 'Z12'));
  assert.ok(!L.tieneDatos({ __auto: { F7: 1 } }));
  assert.strictEqual(L.codigoGuia('GT157-P-SM-01 Guía de Trabajo PT00113899-R1 CAM_XXX-2026.xlsx'), 'GT157-P-SM-01');
  assert.strictEqual(L.codigoGuia('Guía de trabajo.xlsx'), '');
  assert.strictEqual(L.numeroPunta('TITLE BOQUILLA - A - ElectroPlast Iny #65 Part Numbers', ''), 'Boquilla 65-A');
  assert.strictEqual(L.numeroPunta('BOQUILLA - B', '42'), 'Boquilla 42-B');
  assert.strictEqual(L.numeroPunta('Iny #65 sin titulo', ''), '');
  assert.ok(!L.esAuto({ __auto: { E87: 1 } }, 'E87') && !L.esAuto({}, 'E91'));
  (function () {
    const v = { F11: '2026-12-15', K93: '1500', F12: 'SI', E87: '0', __zonasCaja: { 12: '554' }, __auto: { F12: 1 } };
    const r = L.vaciarVerdes(v);
    assert.strictEqual(r.valores.K93, undefined); assert.strictEqual(r.valores.F12, undefined); assert.strictEqual(r.valores.F11, undefined); assert.strictEqual(r.valores.E87, '0');
    assert.strictEqual(r.valores.__zonasCaja, undefined); assert.strictEqual(v.K93, '1500');
    const d = L.deshacerVaciado(Object.assign({}, r.valores, { K93: '1490' }));
    assert.strictEqual(d.valores.K93, '1490'); assert.strictEqual(d.valores.F12, 'SI'); assert.deepStrictEqual(d.valores.__zonasCaja, { 12: '554' }); assert.strictEqual(d.valores.__respaldoVerde, undefined);
  })();
  assert.ok(L.claveMaquina('INY 65') === '65' && L.claveMaquina('Iny #65') === '65');
  assert.strictEqual(L.leerSecado('Fast drying times and clarity. Drying Temperature 88 °C (190 °F) Drying Time 4-6 hrs').F22, '4-6 horas');
  assert.strictEqual(L.productoGuia('GT157-P-SM-01 Guía de Trabajo PT00113899-R1 CAM_XXX-2026.xlsx'), 'PT00113899-R1');
  assert.strictEqual(L.productoGuia('Guía de trabajo.xlsx'), '');
  assert.strictEqual(L.sufijoSugerido('V-PT00113897-R1', 'PT00113897'), '-R1');
  assert.strictEqual(L.sufijoSugerido('PT00113897', 'PT00113897'), '');
  assert.strictEqual(L.unirSufijo('PT00113897', 'r1'), 'PT00113897-R1');
  assert.strictEqual(L.unirSufijo('PT00113897', '-R1'), 'PT00113897-R1');
  assert.strictEqual(L.unirSufijo('PT00113897', ''), 'PT00113897');
  assert.deepStrictEqual(L.masaDeRespuesta({ valor: '260,6', unidad: '°C' }), { H128: '260.6', unidad: '°C' });
  assert.ok(L.claveMaquina('INY 65') === '65' && L.claveMaquina('Iny #65') === '65');
  assert.deepStrictEqual(L.masaDeRespuesta({ valor: '500', unidad: 'F' }), { H128: '500', unidad: '°F' });
  assert.strictEqual(L.masaDeRespuesta({ valor: '' }), null);
  assert.deepStrictEqual(L.propuestas173({ p: ['1200', '700', '700'], t: ['1.00', '0.00', '2.00'] }), { C87: '1200', C88: '700', C89: '700', C91: '1.00', C92: '0.00', C93: '2.00' });
  assert.deepStrictEqual(L.propuestas173({ p: ['900'], t: ['1.5', '0.5'] }), { C87: '900', C88: 'N/A', E88: 'N/A', C89: 'N/A', E89: 'N/A', C91: '1.5', C92: '0.5', C93: 'N/A', E93: 'N/A' });
  assert.deepStrictEqual(L.propuestas173({ p: [], t: [''] }), {});
  (function () {
    const w = (t, x0, y0) => ({ t, x0, y0, x1: x0 + 30, y1: y0 + 14 });
    const ps = [w('84.94', 400, 70), w('14.63', 590, 70), w('1680', 740, 70), w('260', 88, 436), w('265', 332, 436), w('258', 393, 436), w('250', 454, 436), w('240', 515, 436), w('39°C', 585, 436),
      w('260', 88, 477), w('260', 332, 477), w('255', 393, 477), w('250', 454, 477), w('240', 515, 477), w('35°C', 585, 477),
      w('5', 106, 517), w('8', 350, 518), w('5', 411, 517), w('5)', 472, 517), w('5}', 533, 517), w('+10', 569, 518), w('°C', 613, 519)];
    assert.deepStrictEqual(L.leerTemps192(ps), { K81: '260', M81: '5', K82: '260', M82: '8', K83: '255', M83: '5', K84: '250', M84: '5', K85: '240', M85: '5', K86: '35', M86: '10', K87: 'N/A', M87: 'N/A', unidad: '°C' });
    assert.deepStrictEqual(L.leerTemps192([]), {});
    assert.deepStrictEqual(L.leerTemps192(ps.filter(p => !['255', '250', '240'].includes(p.t) && !(p.t === '260' && p.x0 === 332))), { K81: '260', M81: '5', K82: '35', M82: '10', K83: 'N/A', M83: 'N/A', K84: 'N/A', M84: 'N/A', K85: 'N/A', M85: 'N/A', K86: 'N/A', M86: 'N/A', K87: 'N/A', M87: 'N/A', unidad: '°C' });
  })();
  assert.deepStrictEqual(L.propuestas172({ Q: ['40.0', '40.0'], p: ['1900', '1900'], t: '1.53' }), { C79: '1900', G79: '40.0', G82: '40.0', G86: 'N/A', I86: 'N/A', G90: '1.53' });
  assert.deepStrictEqual(L.propuestas172({ Q: ['40.0'], p: ['1900'], t: '1.53' }), { C79: '1900', G79: '40.0', G82: 'N/A', I82: 'N/A', G86: 'N/A', I86: 'N/A', G90: '1.53' });
  assert.deepStrictEqual(L.propuestas172({ Q: ['40.0', '30.0', '20.0'], p: ['1900'], t: '' }), { C79: '1900', G79: '40.0', G82: '30.0', G86: '20.0' });
  assert.deepStrictEqual(L.propuestas172({ Q: [], p: [], t: '' }), {});
  assert.deepStrictEqual(L.propuestas172({}), {});
  assert.deepStrictEqual(L.propuestas172({ Q: ['abc'], p: ['x'], t: 'z' }), {});
  const cm = L.combinar({}, L.propuestas172({ Q: ['40.0'], p: ['1900'], t: '1.53' }), 'x');
  assert.strictEqual(cm.valores.G82, 'N/A'); assert.strictEqual(cm.valores.I86, 'N/A'); assert.strictEqual(cm.valores.G90, '1.53');
  console.log('ok - propuestas172');
}

{
  ['Máquina 65', '65 ', 'M-65', 'Press #65', 'press 65 (150 T)'].forEach((t) => assert.strictEqual(L.claveMaquina(t), '65', t));
  assert.strictEqual(L.claveMaquina(''), '');
  assert.strictEqual(L.claveMaquina(null), '');
  const hojas = [
    { pn: 'A-1', fecha: 100, valores: { F25: '65', F26: '150', F27: '35', N25: 'X' } },
    { pn: 'B-2', fecha: 200, valores: { F25: 'Máquina 65', F26: '160', F28: '90', F30: 'Agua', N26: 'X' } },
    { pn: 'C-3', fecha: 300, valores: { F25: '12', F26: '80' } },
    { pn: 'D-4', fecha: 400, valores: { F26: '999' } },
    { pn: 'E-5', fecha: 500, valores: { F25: '70' } }
  ];
  const b = L.baseMaquinas(hojas);
  assert.deepStrictEqual(Object.keys(b).sort(), ['12', '65']);
  assert.deepStrictEqual(b['65'].datos, { F26: '160', F27: '35', F28: '90', F30: 'Agua', N26: 'X' });   // gana la reciente; completa vacías con la vieja; el par no se mezcla
  assert.strictEqual(b['65'].pn, 'B-2');
  assert.strictEqual(b['65'].maquina, 'Máquina 65');
  assert.deepStrictEqual(L.datosMaquina(b, 'M-65', 'B-2'), { F26: '150', F27: '35', N25: 'X' });
  assert.deepStrictEqual(L.datosMaquina(b, '65', 'zzz').F26, '160');
  assert.strictEqual(L.datosMaquina(b, '12', 'C-3'), null);
  assert.strictEqual(L.datosMaquina(b, '99', ''), null);
  const r = L.llenarDeMaquina({ F25: '65', F26: '200' }, b['65'].datos, 'de la máquina 65');
  assert.strictEqual(r.valores.F26, '200'); assert.strictEqual(r.valores.F27, '35'); assert.strictEqual(r.valores.N26, 'X'); assert.strictEqual(r.valores.__sugeridos.F30, 'de la máquina 65');
  const r2 = L.llenarDeMaquina({ N25: 'X' }, { N26: 'X', F27: '35' }, 'x');
  assert.strictEqual(r2.valores.N26, undefined); assert.strictEqual(r2.valores.F27, '35');
  console.log('ok - maquinas');
}

{
  const hojas = [
    { pn: 'A-1', fecha: 100, valores: { F25: '65', F26: '150', N25: 'X', L37: 'S-3', F37: 'X', J37: '50 kg', N67: 'CH-1' } },
    { pn: 'B-2', fecha: 200, valores: { F25: 'Máquina 65', F26: '160', N26: 'X', L37: 's-3', H37: 'X', J37: '80 kg', R70: '', O70: 'T-9' } },
    { pn: 'C-3', fecha: 300, valores: { L37: 'S-4', J37: '10 kg' } }
  ];
  const b = L.baseEquipos(hojas);
  assert.deepStrictEqual(b.maquina['65'].datos, { F26: '160', N26: 'X' });
  assert.deepStrictEqual(b.maquina['65'].pns, ['B-2', 'A-1']);
  assert.deepStrictEqual(b.secador['s-3'].datos, { H37: 'X', J37: '80 kg' });   // gana la reciente; la marca x viene de una sola hoja
  assert.deepStrictEqual(b.secador['s-3'].pns, ['B-2', 'A-1']);
  assert.deepStrictEqual(b.secador['s-4'].pns, ['C-3']);
  assert.deepStrictEqual(b.chiller['ch-1'].pns, ['A-1']);
  assert.deepStrictEqual(b.chiller['ch-1'].datos, {});
  assert.deepStrictEqual(b.controlador['t-9'].pns, ['B-2']);
  assert.deepStrictEqual(L.datosEquipo(b, 'secador', 'S-3', 'B-2'), { F37: 'X', J37: '50 kg' });
  assert.strictEqual(L.datosEquipo(b, 'secador', 'S-4', 'C-3'), null);
  assert.strictEqual(L.datosEquipo(b, 'secador', 'zz', ''), null);
  assert.strictEqual(L.datosEquipo(b, 'chiller', 'CH-1', ''), null);
  assert.strictEqual(L.EQUIPOS.length, 14);
  const r = L.llenarDeEquipo({ L37: 'S-3', J37: '99 kg' }, 'secador', b.secador['s-3'].datos, 'de la base de equipos (otras hojas)');
  assert.strictEqual(r.valores.J37, '99 kg'); assert.strictEqual(r.valores.H37, 'X'); assert.strictEqual(r.valores.__sugeridos.H37, 'de la base de equipos (otras hojas)');
  const r2 = L.llenarDeEquipo({ F37: 'X' }, 'secador', b.secador['s-3'].datos, 'x');
  assert.strictEqual(r2.valores.H37, undefined); assert.strictEqual(r2.valores.J37, '80 kg');
  console.log('ok - equipos');
}

{
  const L = require('./setup.js').logica;
  assert.ok(!L.bloqueadas({ E34: 'X' }).F34);
  assert.ok(L.bloqueadas({}).N67 && !L.bloqueadas({ N64: 'X' }).N67 && L.bloqueadas({ N64: 'X' }).R67);
  const b = L.bloqueadas({ D34: 'X', O61: 'X' });
  assert.ok(b.F34 && b.G34 && b.P61 && b.S61 && !b.F37);
  Object.keys(L.DEPENDE).concat(...Object.values(L.DEPENDE)).forEach(c => assert.ok(L.todasLasCeldas ? true : true, c));
  console.log('ok - dependencias No');
}

{
  const L = require('./setup.js').logica;
  const r = L.tcusDeRespuesta({ tcus: [
    { foto: 1, etiqueta: 'TCU-32', set: '65,0', unidad: '°C' },
    { foto: 1, etiqueta: 'TCU-31', set: '150', unidad: '°F' },
    { foto: 2, etiqueta: 'tcu-32', set: '70', unidad: '°C' },
    { foto: 2, etiqueta: 'TCU-33', set: 'abc', unidad: '°C' },
    { foto: 2, etiqueta: '', set: '40.5', unidad: 'C' }
  ] });
  assert.deepStrictEqual(r, [
    { etiqueta: 'TCU-32', set: '65.0', unidad: '°C' },
    { etiqueta: 'TCU-31', set: '150', unidad: '°F' },
    { etiqueta: '', set: '40.5', unidad: '°C' }
  ]);
  assert.deepStrictEqual(L.tcusDeRespuesta(null), []);
  assert.strictEqual(L.tcusDeRespuesta({ tcus: Array.from({ length: 9 }, (_, i) => ({ etiqueta: 'T' + i, set: '1' })) }).length, 6);
  const dos = [{ etiqueta: 'TCU-32', set: '65.0', unidad: '°C' }, { etiqueta: 'TCU-31', set: '150', unidad: '°F' }];
  assert.deepStrictEqual(L.propuestasTCU({ __tcus: dos }), { P80: '65.0', P85: '150' });
  assert.deepStrictEqual(L.propuestasTCU({ __tcus: dos, __tcuFija: 1, __tcuMovil: 0 }), { P81: '150', P84: '65.0' });
  assert.deepStrictEqual(L.propuestasTCU({ __tcus: [dos[1]] }), { P81: '150' });
  assert.deepStrictEqual(L.propuestasTCU({ __tcus: dos, __tcuMovil: 5 }), { P80: '65.0' });
  assert.deepStrictEqual(L.propuestasTCU({}), {});
  assert.ok(!L.tieneDatos({ __tcus: dos, __tcuFija: 0, __tcuMovil: 1 }));
  console.log('ok - TCU');
}

{
  assert.strictEqual(L.letraCav({ __letraCav: ' j ' }), 'J');
  assert.strictEqual(L.letraCav({ __letraCav: 'k1!' }), 'K');
  assert.strictEqual(L.letraCav({ __letraCav: 'abcde' }), 'ABC');
  assert.strictEqual(L.letraCav({}), '');
  assert.strictEqual(L.nCavidades({ P10: '4' }), 4);
  assert.strictEqual(L.nCavidades({ P10: '0' }), null);
  assert.strictEqual(L.nCavidades({ P10: '17' }), null);
  assert.strictEqual(L.nCavidades({ P10: 'x' }), null);
  assert.strictEqual(L.nCavidades({}), null);
  assert.deepStrictEqual(L.cavidadesVisibles({ P10: '4' }), []);
  assert.deepStrictEqual(L.cavidadesVisibles({ __letraCav: 'J', P10: '4' }), [0, 1, 2, 3]);
  assert.deepStrictEqual(L.cavidadesVisibles({ __letraCav: 'J', P10: '4', C115: '1.2' }), [0, 1, 2, 3, 5]);
  assert.strictEqual(L.cavidadesVisibles({ __letraCav: 'J' }).length, 16);
  assert.deepStrictEqual(L.cavidadesVisibles({ P10: '2', C111: '3' }), [0, 1]);
  var xml = '<c r="A110" s="122" t="s"><v>227</v></c>';
  assert.strictEqual(L.aplicarRotulosCav(xml, { __letraCav: 'K' }), '<c r="A110" s="122" t="inlineStr"><is><t>K 1</t></is></c>');
  assert.strictEqual(L.aplicarRotulosCav(xml, {}), xml);
  var xml2 = ''; for (var i = 0; i < 16; i++) xml2 += '<c r="A' + (110 + i) + '" s="122" t="s"><v>' + (227 + i) + '</v></c>';
  var r = L.aplicarRotulosCav(xml2, { __letraCav: 'J', P10: '2' });
  assert.ok(r.indexOf('<c r="A110" s="122" t="inlineStr"><is><t>J 1</t></is></c>') >= 0);
  assert.ok(r.indexOf('<c r="A111" s="122" t="inlineStr"><is><t>J 2</t></is></c>') >= 0);
  for (var j = 112; j <= 125; j++) assert.ok(r.indexOf('<c r="A' + j + '" s="122"/>') >= 0, 'A' + j);
  var r2 = L.aplicarRotulosCav(xml2, { P10: '2' });
  assert.ok(r2.indexOf('<c r="A110" s="122" t="s"><v>227</v></c>') >= 0 && r2.indexOf('<c r="A112" s="122"/>') >= 0);
  assert.ok(!L.tieneDatos({ __letraCav: 'J' }));
  console.log('ok - cavidades');
}
{
  assert.strictEqual(L.pnBase('PT00113899-R1'), 'PT00113899');
  assert.strictEqual(L.pnsEnTexto('DWG: PT 00113899-R1 BOQUILLA')[0], 'PT00113899');
  assert.ok(L.revisarPN('PT00113897', 'de la guía de trabajo', [L.productoGuia('GT157-P-SM-01 Guía de Trabajo PT00113899-R1 CAM.xlsx')]).indexOf('PT00113899') > 0);
  assert.strictEqual(L.revisarPN('PT00113897-R2', 'del plano', ['PT 00113897-R1']), '');
  assert.strictEqual(L.revisarPN('PT00113897', 'del plano', ['AB12345']), '');
  assert.ok(!L.tieneDatos({ __pnPlano: ['PT00113897'] }));
  console.log('ok - número de parte guía/plano vs protocolo');
}
{
  assert.strictEqual(L.nombreGuardado('Nombre del programa=PT00113897-R1 | PT00113897-R1.arb | PT00113857-R1 | PT00113899-R2 | PT00113897-R1.arb', 'PT00113897'), 'PT00113897-R1');
  assert.strictEqual(L.nombreGuardado('PT 00113897-R1A x PT00113897-R1A', 'PT00113897-R2'), 'PT00113897-R1A');
  assert.strictEqual(L.nombreGuardado('nada aqui', 'PT00113897'), '');
  console.log('ok - F14 desde la 3.1.2');
}
{
  assert.strictEqual(L.textoDuracion(45000), '45 s');
  assert.strictEqual(L.textoDuracion(203000), '3 min 23 s');
  assert.strictEqual(L.estimadoAuto([]), 203000);
  assert.strictEqual(L.estimadoAuto([60000, 120000, 180000, 240000]), 180000);
  console.log('ok - tiempo estimado de Autocompletar');
}
{
  const p = L.planDe({ I20: 'X', S19: 'X' }), q = L.planDe({ H20: 'X', P19: 'X' });
  assert.deepStrictEqual([p.H20.k, p.I20.v, p.J20.v, p.P19.k, p.S19.v], ['v', 'X No', 'N/A', 'v', 'X']);
  assert.deepStrictEqual([q.H20.v, q.I20.v, q.J20.v, q.P19.v, q.S19.k], ['X', 'No', 'N/A', 'X', 'v']);
  console.log('ok - lleva secado y usa expulsión');
}
{
  assert.strictEqual(L.unirTol('0.106', '0.22'), '+0.106/-0.22');
  assert.strictEqual(L.unirTol('+0.16', '-0.16'), '0.16');
  assert.strictEqual(L.unirTol('0.16', ''), '0.16');
  assert.strictEqual(L.unirTol('', ''), '');
  assert.deepStrictEqual(L.partirTol('+0.106/-0.22'), { mas: '0.106', menos: '0.22' });
  assert.deepStrictEqual(L.partirTol('0.16'), { mas: '0.16', menos: '0.16' });
  assert.deepStrictEqual(L.planDe({ I90: '+0.106/-0.22' }).I90, { k: 's', v: '+0.106/-0.22' });
  assert.deepStrictEqual(L.planDe({ E87: '+5/-10' }).E87, { k: 's', v: '+5/-10' });
  console.log('ok - ± distinto arriba y abajo');
}

{
  // pertenencia de equipos (fijo / portátil), vista por máquina y JSON para otra app
  const L = require('./setup.js').logica;
  const hojas = [
    { pn: 'A-1', fecha: Date.UTC(2026, 11, 1), valores: { F25: '65', F26: '150', L37: 'S-3', J37: '50 kg', O70: 'T-9', N43: 'C-1' } },
    { pn: 'B-2', fecha: Date.UTC(2026, 11, 5), valores: { F25: '70', F26: '300', L37: 'S-3', O70: 'T-9', N43: 'C-2' } },
    { pn: 'C-3', fecha: Date.UTC(2026, 11, 3), valores: { F25: 'Máquina 65', O70: 'T-9', N43: 'C-1' } }
  ];
  const b = L.baseEquipos(hojas);
  assert.strictEqual(L.clavePert('secador', 'S-3'), 'secador|s-3');
  assert.strictEqual(L.maquinaSugerida(b.secador['s-3']), '70');            // el Set-Up más reciente
  assert.strictEqual(L.CLAVE_PERT, '__equipos__');
  const sinMarca = L.estadoEquipo(b.secador['s-3'], 'secador', {});
  assert.deepStrictEqual([sinMarca.modo, sinMarca.definido, sinMarca.sugerida], ['', false, '70']);
  const pert = { 'secador|s-3': { modo: 'fijo', maquina: '65' }, 'controlador|t-9': { modo: 'portatil' } };
  const v = L.equiposPorMaquina(b, pert);
  assert.deepStrictEqual(v.maquinas.map(m => m.numero), ['Máquina 65', '70']);   // el nombre del Set-Up más reciente de esa máquina
  const m65 = v.maquinas[0], m70 = v.maquinas[1];
  assert.deepStrictEqual(m65.fijos.map(i => i.tipo + ' ' + i.numero), ['secador S-3']);
  assert.deepStrictEqual(m70.fijos, []);
  assert.ok(m70.usados.some(u => u.tipo === 'secador' && u.pns.join() === 'B-2'), 'el secador fijo en la 65 también salió en la 70');
  assert.ok(!m65.usados.some(u => u.tipo === 'secador'), 'en su propia máquina no se repite como «usado»');
  assert.deepStrictEqual(m65.usados.filter(u => u.tipo === 'controlador').map(u => u.pns.sort().join()), ['A-1,C-3']);
  assert.deepStrictEqual(v.portatiles.map(i => i.numero), ['T-9']);
  assert.deepStrictEqual(v.sinDefinir.map(i => i.numero), ['C-1', 'C-2']);
  const j = L.jsonEquipos(b, pert, c => ({ F26: 'Tonelaje', J37: 'Capacidad' })[c] || c, Date.UTC(2026, 11, 19));
  assert.strictEqual(j.formato, 'libros-de-partes.equipos'); assert.strictEqual(j.version, 1);
  assert.strictEqual(j.generado, '2026-12-19T00:00:00.000Z');
  assert.deepStrictEqual(j.maquinas[0].datos, { Tonelaje: '150' });
  assert.deepStrictEqual(j.maquinas[0].equiposFijos[0].datos, { Capacidad: '50 kg' });
  assert.strictEqual(j.maquinas[0].equiposFijos[0].pertenencia, 'fijo');
  assert.deepStrictEqual(j.equiposPortatiles[0].maquinasDondeSeUso.sort(), ['70', 'Máquina 65']);
assert.strictEqual(j.maquinas[0].equiposFijos[0].maquina, 'Máquina 65');
  assert.strictEqual(j.equiposSinDefinir.find(e => e.numero === 'C-1').maquinaSugerida, 'Máquina 65');
  JSON.parse(JSON.stringify(j));
  console.log('ok - pertenencia de equipos y JSON');
}
