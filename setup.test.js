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
    assert.deepStrictEqual(celdas.slice().sort(), finales.slice().sort(), 'CAMPOS debe ser exactamente campos-finales.txt');
    console.log('  CAMPOS = campos-finales.txt (' + finales.length + ' celdas)');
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
  assert.deepStrictEqual(L.avanceDe({ F7: 'a', D34: 'X', E34: 'X' }), { llenos: 2, total: L.CAMPOS.length });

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
  // armado con valores vacíos, ninguna celda de la lista final trae valor
  const vacia = Buffer.from((await L.leerZip(await L.armarXlsx(plantilla, {}, inflar), inflar)).find(e => e.ruta === 'xl/worksheets/sheet1.xml').datos).toString('utf8');
  (finales || celdas).forEach(k => {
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
  console.log('setup.test.js: todo bien (' + L.CAMPOS.length + ' campos, ' + celdas.length + ' celdas, xlsx de ' + bytes.length + ' bytes)');
})().catch(e => { console.error(e); process.exit(1); });
