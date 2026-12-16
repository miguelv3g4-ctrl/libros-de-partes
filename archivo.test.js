// Pruebas de la lógica pura de archivo.js:  node archivo.test.js
'use strict';
const assert = require('assert');
const zlib = require('zlib');
const L = require('./archivo.js').logica;
const V = require('./validacion.js').logica;
const SU = require('./setup.js').logica;

// ---- almacén falso en memoria (mismo contrato que el de IndexedDB) ----
function almacenFalso() {
  const dat = {}, sig = {};
  const st = (b, s) => (dat[b + '/' + s] = dat[b + '/' + s] || new Map());
  return {
    dat: dat,
    async escanear(b, s, pista, filtro) { const o = []; for (const [k, v] of st(b, s)) if (filtro(k, v)) o.push({ clave: k, datos: v }); return o; },
    async claves(b, s) { return Array.from(st(b, s).keys()); },
    async leer(b, s, k) { return st(b, s).get(k); },
    async escribir(b, s, k, d) {
      const m = L.metaDe(b, s);
      if (m.kp && m.auto) { sig[b + '/' + s] = (sig[b + '/' + s] || 0) + 1; k = sig[b + '/' + s] + 100; d = Object.assign({}, d); d[m.kp] = k; }
      else if (m.kp) k = d[m.kp];
      st(b, s).set(k, d); return k;
    },
    async borrar(b, s, k) { st(b, s).delete(k); },
    cuenta() { let n = 0; Object.keys(dat).forEach(k => { n += dat[k].size; }); return n; }
  };
}
const bl = (txt, tipo) => new Blob([Buffer.from(txt)], { type: tipo || 'application/octet-stream' });
async function textoDe(b) { return Buffer.from(await b.arrayBuffer()).toString('utf8'); }

// carga de datos de prueba para PN «PT-1 » (con espacios) y otro PN que no debe tocarse
async function poblar(a) {
  const P = 'PT-1';
  await a.escribir('ldp-agenda', 'validaciones', null, { id: 'v1', pn: ' pt-1', nombre: 'V1' });
  await a.escribir('ldp-agenda', 'validaciones', null, { id: 'v2', pn: 'OTRO', nombre: 'V2' });
  await a.escribir('ldp-setup', 'hojas', 'pt-1', { pn: P, valores: { A1: 'x' }, modificada: 5 });
  await a.escribir('ldp-setup', 'hojas', 'otro', { pn: 'OTRO', valores: {}, modificada: 5 });
  await a.escribir('ldp-roadmap', 'mapas', null, { clave: 'pt-1', pn: P, foto: bl('FOTO-ROAD', 'image/png'), cavidades: [1, 2] });
  const f1 = await a.escribir('ldp-protocolo', 'fichas', null, { pn: 'pt-1', pnTexto: P, json: { a: 1 }, pdfNombre: 'p.pdf', fecha: '2026-01-01', uid: 'U-F1' });
  await a.escribir('ldp-protocolo', 'pdfs', f1, bl('%PDF-1', 'application/pdf'));
  await a.escribir('ldp-protocolo', 'fichas', null, { pn: 'otro', json: {}, pdfNombre: 'o.pdf', fecha: '' });
  const a1 = await a.escribir('ldp-validacion', 'archivos', null, { pn: 'pt-1', item: 'su1', nombre: 'a.jpg', tipo: 'image/jpeg', blob: bl('AAAA', 'image/jpeg'), crc: 1, tam: 4, orden: 1, uid: 'U-A1' });
  const a2 = await a.escribir('ldp-validacion', 'archivos', null, { pn: 'pt-1', item: 'su1', nombre: 'b.jpg', tipo: 'image/jpeg', blob: bl('AAAA', 'image/jpeg'), crc: 1, tam: 4, orden: 2 });
  await a.escribir('ldp-validacion', 'archivos', null, { pn: 'otro', item: 'su1', nombre: 'z.jpg', blob: bl('ZZ'), orden: 1 });
  await a.escribir('ldp-validacion', 'estado', 'pt-1', { pn: P, raiz: 'V-PT-1', noAplica: {} });
  await a.escribir('ldp-pantallas', 'lecturas', P + '|su1|' + a1, { arbol: 1 });
  await a.escribir('ldp-pantallas', 'lecturas', 'pt-1|su1|' + a2, { arbol: 2 });
  await a.escribir('ldp-pantallas', 'lecturas', 'otro|su1|' + a1, { arbol: 9 });
  await a.escribir('ldp-pantallas', 'huellas', 'pt-1|su1|' + a1, [1, 2, 3]);
  await a.escribir('libros-de-partes', 'paginas', 'pt-1|1', { pn: P, numero: 1, textos: [], audio: 'nota-voz-20260101-101010.webm', fecha: new Date('2026-02-03T04:05:06Z') });
  await a.escribir('libros-de-partes', 'paginas', 'pt-1|2', { pn: P, numero: 2, textos: [] });
  await a.escribir('libros-de-partes', 'paginas', 'otro|1', { pn: 'OTRO', numero: 1 });
  await a.escribir('libros-de-partes', 'audios', 'nota-voz-20260101-101010.webm', bl('AUDIO1', 'audio/webm'));
  await a.escribir('libros-de-partes', 'audios', 'nota-voz-99999999-000000.webm', bl('AUDIO-AJENO', 'audio/webm'));
  await a.escribir('libros-de-partes', 'reuniones', 'r1', { id: 'r1', pn: 'PT-1', audios: [{ nombre: 'r.webm', blob: bl('REU') }], resumenMd: null });
  await a.escribir('libros-de-partes', 'reuniones', 'r2', { id: 'r2', pn: 'OTRO', audios: [] });
  return { f1, a1, a2 };
}

async function pruebas() {
  // ---- claves y filtros ----
  assert.strictEqual(L.claveDe('  PT-1 '), 'pt-1');
  assert.ok(L.mismoPN('PT-1', ' pt-1 '));
  assert.ok(L.mismoPN('PT  1', 'pt 1'));
  assert.ok(!L.mismoPN('PT-1', 'PT-2'));
  assert.ok(!L.mismoPN('', ''));
  assert.deepStrictEqual(L.partesClaveLectura('a|b|su1|12'), { pn: 'a|b', item: 'su1', id: '12' });
  assert.strictEqual(L.partesClaveLectura('sinbarras'), null);
  assert.strictEqual(L.remapearClaveLectura('pt-1|su1|5', { 5: 77 }), 'pt-1|su1|77');
  assert.strictEqual(L.remapearClaveLectura('pt-1|su1|5', { 6: 77 }), 'pt-1|su1|5');
  assert.strictEqual(L.remapearClaveLectura('pt-1|su1|5', null), 'pt-1|su1|5');
  assert.ok(L.pertenece('ldp-pantallas', 'lecturas', 'PT-1|su1|3', {}, 'pt-1'));
  assert.ok(!L.pertenece('ldp-pantallas', 'lecturas', 'otro|su1|3', {}, 'pt-1'));
  assert.ok(L.pertenece('libros-de-partes', 'paginas', 'pt-1|4', {}, 'PT-1'));
  assert.ok(!L.pertenece('libros-de-partes', 'paginas', 'pt-10|4', {}, 'PT-1'));
  assert.ok(L.pertenece('ldp-validacion', 'estado', 'pt-1', {}, 'PT-1'));
  assert.ok(L.pertenece('ldp-protocolo', 'fichas', 5, { pn: 'x', pnTexto: 'PT-1' }, 'pt-1'));
  assert.ok(!L.pertenece('ldp-agenda', 'validaciones', 'v', { pn: 'otro' }, 'pt-1'));
  assert.ok(!L.pertenece('desconocida', 'x', 'k', { pn: 'pt-1' }, 'pt-1'));
  assert.strictEqual(L.nombreZip('PT-1', new Date(2026, 10, 5)), 'Libro PT-1 2026-11-05.zip');
  assert.strictEqual(L.nombreZip('A/B:1', new Date(2026, 0, 9)), 'Libro A-B-1 2026-01-09.zip');
  assert.ok(L.leame('PT-1', '2026-11-05').includes('Cargar libro archivado'));

  // ---- blobs en JSON anidado: reemplazo y reposición ----
  const ctx = { blobs: new Map() };
  const original = { a: 1, f: new Date('2026-05-05T05:05:05Z'), lista: [bl('uno', 'text/plain'), { dentro: { x: bl('uno', 'text/plain'), y: new Uint8Array([1, 2, 3]) } }], buf: new Uint8Array([9, 8]).buffer, nulo: null };
  const cod = await L.codificar(original, ctx);
  assert.strictEqual(ctx.blobs.size, 3);                            // «uno» repetido = una sola pieza
  assert.strictEqual(typeof cod.lista[0].$blob, 'string');
  assert.strictEqual(cod.lista[0].$blob, cod.lista[1].dentro.x.$blob);
  assert.strictEqual(cod.lista[0].tipo, 'text/plain');
  assert.strictEqual(cod.lista[0].tam, 3);
  assert.strictEqual(cod.f.$fecha, '2026-05-05T05:05:05.000Z');
  JSON.stringify(cod);                                              // se puede serializar
  assert.strictEqual(Object.keys(L.shasDe(cod)).length, 3);
  const piezas = new Map(); ctx.blobs.forEach((i, sha) => piezas.set(sha, i));
  const leerBlob = async (sha) => { const i = piezas.get(sha); return i.datos instanceof Blob ? new Uint8Array(await i.datos.arrayBuffer()) : i.datos; };
  const rep = await L.decodificar(JSON.parse(JSON.stringify(cod)), leerBlob);
  assert.strictEqual(await textoDe(rep.lista[0]), 'uno');
  assert.strictEqual(rep.lista[0].type, 'text/plain');
  assert.deepStrictEqual(Array.from(rep.lista[1].dentro.y), [1, 2, 3]);
  assert.ok(rep.buf instanceof ArrayBuffer && new Uint8Array(rep.buf)[0] === 9);
  assert.strictEqual(rep.f.getTime(), original.f.getTime());
  assert.strictEqual(rep.nulo, null);
  assert.strictEqual(rep.a, 1);

  // ---- recolectar: filtro por PN de cada store ----
  const alm = almacenFalso(), ids = await poblar(alm);
  const regs = await L.recolectar(alm, 'PT-1', null);
  const porStore = {}; regs.forEach(r => { (porStore[r.store] = porStore[r.store] || []).push(r); });
  assert.strictEqual(porStore.validaciones.length, 1);
  assert.strictEqual(porStore.hojas.length, 1);
  assert.strictEqual(porStore.mapas.length, 1);
  assert.strictEqual(porStore.fichas.length, 1);
  assert.strictEqual(porStore.pdfs.length, 1);
  assert.strictEqual(porStore.archivos.length, 2);
  assert.strictEqual(porStore.estado.length, 1);
  assert.strictEqual(porStore.lecturas.length, 2);
  assert.strictEqual(porStore.paginas.length, 2);
  assert.strictEqual(porStore.audios.length, 1);                    // solo el que nombra la hoja
  assert.strictEqual(porStore.audios[0].clave, 'nota-voz-20260101-101010.webm');
  assert.strictEqual(porStore.reuniones.length, 1);
  assert.ok(!porStore.huellas);
  assert.strictEqual((await L.recolectar(alm, 'NO-EXISTE', null)).length, 0);

  // ---- hojas por adaptador (carpeta del disco) ----
  const disco = { activo: true, hojas: { 7: { pn: 'PT-9', numero: 7 }, 8: { pn: 'PT-9', numero: 8 } }, escritas: [], borradas: [],
    async listar() { return [7, 8]; }, async leer(pn, n) { return this.hojas[n]; }, async escribir(pn, n, h) { this.escritas.push([pn, n, h]); }, async borrar(pn, n) { this.borradas.push([pn, n]); } };
  const rd = await L.recolectar(almacenFalso(), 'PT-9', disco);
  assert.deepStrictEqual(rd.map(r => r.clave), ['pt-9|7', 'pt-9|8']);
  const rd2 = await L.recolectar(almacenFalso(), 'PT-9', Object.assign({}, disco, { activo: () => false }));
  assert.strictEqual(rd2.length, 0);

  // ---- manifiesto y ZIP: ida y vuelta ----
  const emp = await L.empaquetar(regs);
  const man = L.armarManifiesto('PT-1', emp.registros, Date.UTC(2026, 10, 5));
  assert.strictEqual(man.formato, 'ldp-libro'); assert.strictEqual(man.version, 1); assert.strictEqual(man.pn, 'PT-1');
  assert.strictEqual(man.registros.length, regs.length);
  assert.strictEqual(man.registros[0].base !== undefined, true);
  assert.strictEqual(emp.blobs.size, 5);   // foto road map, pdf, AAAA (repetida = una), audio, reunión
  const mb = Buffer.from(JSON.stringify(man));
  const entradas = [{ ruta: L.RUTA_MANIFIESTO, datos: mb, crc: V.crc32(mb), tam: mb.length, fecha: Date.now() }];
  for (const [sha, info] of emp.blobs) {
    const bytes = info.datos instanceof Blob ? new Uint8Array(await info.datos.arrayBuffer()) : info.datos;
    entradas.push({ ruta: L.PREF_BLOBS + sha, datos: bytes, crc: V.crc32(bytes), tam: bytes.length, fecha: Date.now() });
  }
  const lm = Buffer.from(L.leame('PT-1', '2026-11-05'));
  entradas.push({ ruta: 'LEAME.txt', datos: lm, crc: V.crc32(lm), tam: lm.length, fecha: Date.now() });
  entradas.push({ ruta: 'V-PT-1/', dir: true });
  const zip = Buffer.concat(V.armarZip(entradas).map(p => Buffer.from(p)));
  const inflar = (b) => zlib.inflateRawSync(Buffer.from(b));

  // el lector perezoso y el de setup.js ven lo mismo
  const la = await L.listarZip(L.fuenteDe(new Uint8Array(zip)), inflar);
  const lb = await SU.leerZip(new Uint8Array(zip), async (b) => new Uint8Array(inflar(b)));
  assert.deepStrictEqual(la.map(e => e.ruta), lb.map(e => e.ruta));
  const libro = await L.abrirLibro(L.fuenteDe(new Uint8Array(zip)), inflar);
  assert.deepStrictEqual(libro.manifiesto, JSON.parse(JSON.stringify(man)));
  // y también desde un Blob (como un File)
  const libro2 = await L.abrirLibro(L.fuenteDe(new Blob([zip])), inflar);
  assert.strictEqual(libro2.manifiesto.registros.length, man.registros.length);

  // ---- restaurar en un almacén limpio: registros idénticos, ids nuevos remapeados ----
  const destino = almacenFalso();
  // ocupar ids en destino para que los nuevos sean distintos a los viejos
  await destino.escribir('ldp-validacion', 'archivos', null, { pn: 'otro', item: 'su1', nombre: 'previo.jpg' });
  await destino.escribir('ldp-protocolo', 'fichas', null, { pn: 'otro', json: {} });
  const r = await L.restaurar(destino, libro.manifiesto, libro.leerBlob, null);
  assert.strictEqual(r.escritos, regs.length);
  assert.ok(r.bases.includes('ldp-agenda') && r.bases.includes('libros-de-partes'));
  const rr = await L.recolectar(destino, 'PT-1', null);
  assert.strictEqual(rr.length, regs.length);
  const de = (arr, s) => arr.filter(x => x.store === s);
  // hojas, mapas, estado, agenda: iguales
  assert.deepStrictEqual(de(rr, 'hojas')[0].datos, de(regs, 'hojas')[0].datos);
  assert.deepStrictEqual(de(rr, 'estado')[0].datos, de(regs, 'estado')[0].datos);
  assert.deepStrictEqual(de(rr, 'validaciones')[0].datos, de(regs, 'validaciones')[0].datos);
  assert.strictEqual(await textoDe(de(rr, 'mapas')[0].datos.foto), 'FOTO-ROAD');
  assert.strictEqual(de(rr, 'mapas')[0].datos.foto.type, 'image/png');
  // fecha repuesta como Date
  const pg1 = de(rr, 'paginas').filter(x => x.clave === 'pt-1|1')[0].datos;
  assert.ok(pg1.fecha instanceof Date && pg1.fecha.toISOString() === '2026-02-03T04:05:06.000Z');
  // audio y reunión
  assert.strictEqual(await textoDe(de(rr, 'audios')[0].datos), 'AUDIO1');
  assert.strictEqual(await textoDe(de(rr, 'reuniones')[0].datos.audios[0].blob), 'REU');
  // ids autoIncrement: nuevos, con uid conservado, y el PDF y las lecturas siguen a su registro
  const fnueva = de(rr, 'fichas')[0];
  assert.notStrictEqual(fnueva.clave, ids.f1);
  assert.strictEqual(fnueva.datos.id, fnueva.clave);
  assert.strictEqual(fnueva.datos.uid, 'U-F1');
  const pdf = de(rr, 'pdfs')[0];
  assert.strictEqual(pdf.clave, fnueva.clave);
  assert.strictEqual(await textoDe(pdf.datos), '%PDF-1');
  const arch = de(rr, 'archivos').sort((x, y) => x.datos.orden - y.datos.orden);
  assert.strictEqual(arch.length, 2);
  assert.ok(arch[0].clave !== ids.a1 && arch[1].clave !== ids.a2);
  assert.strictEqual(arch[0].datos.uid, 'U-A1');
  assert.strictEqual(await textoDe(arch[0].datos.blob), 'AAAA');
  assert.strictEqual(await textoDe(arch[1].datos.blob), 'AAAA');
  const lects = de(rr, 'lecturas').sort((x, y) => x.datos.arbol - y.datos.arbol);
  assert.strictEqual(lects[0].clave, 'PT-1|su1|' + arch[0].clave);   // conserva el pn tal cual y remapea el id
  assert.strictEqual(lects[1].clave, 'pt-1|su1|' + arch[1].clave);
  // lo del otro PN no se coló
  assert.strictEqual(destino.dat['ldp-agenda/validaciones'].size, 1);
  assert.ok(!(await destino.leer('ldp-setup', 'hojas', 'otro')));

  // ---- restaurar con adaptador de hojas ----
  const alm3 = almacenFalso(), disco2 = Object.assign({}, disco, { escritas: [], borradas: [] });
  await L.restaurar(alm3, libro.manifiesto, libro.leerBlob, disco2);
  assert.deepStrictEqual(disco2.escritas.map(e => e[1]).sort(), [1, 2]);
  assert.strictEqual(alm3.dat['libros-de-partes/paginas'], undefined);

  // ---- fallo a medias: se deshace lo escrito ----
  const frágil = almacenFalso(), orig = frágil.escribir;
  let n = 0;
  frágil.escribir = async function () { if (++n === 5) throw new Error('disco lleno'); return orig.apply(this, arguments); };
  await assert.rejects(() => L.restaurar(frágil, libro.manifiesto, libro.leerBlob, null), /disco lleno/);
  assert.strictEqual(frágil.cuenta(), 0);

  // ---- borrar ----
  const borr = await L.recolectar(alm, 'PT-1', null);
  await L.borrarRegistros(alm, borr, 'PT-1', null);
  assert.strictEqual((await L.recolectar(alm, 'PT-1', null)).length, 0);
  assert.strictEqual(alm.dat['ldp-pantallas/huellas'].size, 0);     // también las huellas
  assert.strictEqual((await L.recolectar(alm, 'OTRO', null)).length > 0, true);   // el otro PN sigue
  assert.ok(await alm.leer('libros-de-partes', 'audios', 'nota-voz-99999999-000000.webm'));
  // y se puede volver a cargar sobre lo borrado
  const vuelta = await L.restaurar(alm, libro.manifiesto, libro.leerBlob, null);
  assert.strictEqual(vuelta.escritos, regs.length);

  // ---- rechazos ----
  const sinMan = Buffer.concat(V.armarZip([{ ruta: 'otro.txt', datos: lm, crc: V.crc32(lm), tam: lm.length }]).map(p => Buffer.from(p)));
  await assert.rejects(() => L.abrirLibro(L.fuenteDe(new Uint8Array(sinMan)), inflar), /manifiesto/);
  const raro = Buffer.from(JSON.stringify({ formato: 'otra-cosa', version: 1, pn: 'x', registros: [] }));
  const zRaro = Buffer.concat(V.armarZip([{ ruta: L.RUTA_MANIFIESTO, datos: raro, crc: V.crc32(raro), tam: raro.length }]).map(p => Buffer.from(p)));
  await assert.rejects(() => L.abrirLibro(L.fuenteDe(new Uint8Array(zRaro)), inflar), /no es un libro archivado/);
  await assert.rejects(() => L.abrirLibro(L.fuenteDe(new Uint8Array(Buffer.from('esto no es un zip, ni parecido a uno de verdad'))), inflar), /ZIP/);
  assert.throws(() => L.validarManifiesto({ formato: 'ldp-libro', version: 99, pn: 'x', registros: [] }), /más nueva/);
  assert.throws(() => L.validarManifiesto({ formato: 'ldp-libro', version: 1, pn: 'x', registros: [{ base: 1 }] }), /dañado/);
  // pieza faltante
  const sinPieza = entradas.filter(e => e.ruta.indexOf(L.PREF_BLOBS) !== 0);
  const zSin = Buffer.concat(V.armarZip(sinPieza).map(p => Buffer.from(p)));
  await assert.rejects(() => L.abrirLibro(L.fuenteDe(new Uint8Array(zSin)), inflar), /faltan/);
  // pieza alterada (misma ruta, otro contenido): el sha lo delata
  const malas = entradas.map(e => e.ruta.indexOf(L.PREF_BLOBS) === 0 ? Object.assign({}, e, { datos: Buffer.from('x'.repeat(e.tam)), crc: V.crc32(Buffer.from('x'.repeat(e.tam))) }) : e);
  const zMal = Buffer.concat(V.armarZip(malas).map(p => Buffer.from(p)));
  const lm2 = await L.abrirLibro(L.fuenteDe(new Uint8Array(zMal)), inflar);
  await assert.rejects(() => L.restaurar(almacenFalso(), lm2.manifiesto, lm2.leerBlob, null), /dañada/);
  // manifiesto alterado: la suma de control lo delata
  const copia = Buffer.from(zip); const pos = copia.indexOf(Buffer.from('"pn":"PT-1"')); copia[pos + 7] = 'X'.charCodeAt(0);
  await assert.rejects(() => L.abrirLibro(L.fuenteDe(new Uint8Array(copia)), inflar), /suma de control/);

  // ---- tamaño ----
  assert.strictEqual(L.medir(null), 0);
  assert.strictEqual(L.medir(bl('12345')), 5);
  assert.strictEqual(L.medir({ a: bl('123'), b: [new Uint8Array(10)] }) >= 13, true);
  let tot = 0; regs.forEach(x => { tot += L.medir(x.datos); });
  assert.ok(tot > 20);
}

pruebas().then(() => console.log('archivo.test.js: todo bien'), (e) => { console.error(e); process.exit(1); });
