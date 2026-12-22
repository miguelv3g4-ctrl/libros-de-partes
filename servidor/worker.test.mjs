// Prueba sin wrangler: D1 falso en memoria. Uso: node servidor/worker.test.mjs
import assert from 'node:assert/strict';
import * as W from './worker.js';
const { SQL } = W;

// ---------- D1 falso: reconoce solo las sentencias que usa el worker ----------
function crearD1() {
  const t = { registros: new Map(), contador: { seq: 0 }, blobs: new Map(), partes: new Map() };
  const ejecutar = (sql, a) => {
    if (sql === SQL.existente) { const r = t.registros.get(a[0]); return r ? { ts: r.ts, aparato: r.aparato } : null; }
    if (sql === SQL.firma) { const r = t.registros.get(a[0]); return r ? { firma: r.firma } : null; }
    if (sql === SQL.subirSeq) { t.contador.seq++; return null; }
    if (sql === SQL.guardar) {
      const [ruta, firma, ts, aparato, borrado, datos] = a;
      const v = t.registros.get(ruta);
      if (!v || ts > v.ts || (ts === v.ts && aparato > v.aparato)) t.registros.set(ruta, { ruta, firma, ts, aparato, borrado, datos, seq: t.contador.seq });
      return null;
    }
    if (sql === SQL.seqActual) return { seq: t.contador.seq };
    if (sql === SQL.desde) {
      return [...t.registros.values()].filter(r => r.seq > a[0]).sort((x, y) => x.seq - y.seq).slice(0, a[1]);
    }
    if (sql === SQL.cuentaRegistros) return { n: t.registros.size };
    if (sql === SQL.cuentaBlobs) { const b = [...t.blobs.values()]; return { n: b.length, bytes: b.reduce((s, x) => s + x.tam, 0) }; }
    if (sql === SQL.blobPorSha) return t.blobs.get(a[0]) || null;
    if (sql.startsWith('SELECT sha FROM blobs WHERE sha IN')) return a.filter(s => t.blobs.has(s)).map(sha => ({ sha }));
    if (sql === SQL.borrarPartes) { for (const k of [...t.partes.keys()]) if (k.startsWith(a[0] + '|')) t.partes.delete(k); return null; }
    if (sql === SQL.guardarParte) { t.partes.set(a[0] + '|' + a[1], { n: a[1], datos: new Uint8Array(a[2]) }); return null; }
    if (sql === SQL.leerPartes) return [...t.partes.entries()].filter(([k]) => k.startsWith(a[0] + '|')).map(([, v]) => v).sort((x, y) => x.n - y.n);
    if (sql === SQL.guardarBlob) { t.blobs.set(a[0], { sha: a[0], tam: a[1], tipo: a[2], partes: a[3], base: a[4], creado: a[5] }); return null; }
    if (sql === SQL.vivos) return [...t.registros.values()].filter(r => !r.borrado && r.ruta > a[0]).sort((x, y) => (x.ruta < y.ruta ? -1 : 1)).slice(0, 200);
    if (sql === SQL.blobsPagina) return [...t.blobs.values()].filter(b => b.sha > a[0]).sort((x, y) => (x.sha < y.sha ? -1 : 1)).slice(0, 200);
    if (sql === SQL.borrarBlobMeta) { t.blobs.delete(a[0]); return null; }
    if (sql === SQL.vaciarViejos) { for (const r of t.registros.values()) if (r.borrado && r.ts < a[0]) r.datos = ''; return null; }
    throw new Error('D1 falso: sentencia desconocida: ' + sql);
  };
  const prepare = (sql) => {
    let args = [];
    const st = {
      bind(...x) { args = x; return st; },
      async run() { ejecutar(sql, args); return { success: true }; },
      async first() { const r = ejecutar(sql, args); return Array.isArray(r) ? r[0] || null : r; },
      async all() { const r = ejecutar(sql, args); return { results: Array.isArray(r) ? r : r ? [r] : [] }; },
      _exec() { return ejecutar(sql, args); },
    };
    return st;
  };
  return { t, prepare, async batch(lista) { return lista.map(s => ({ results: [s._exec()] })); } };
}

const LLAVE = 'llave-de-prueba-123';
const env = {
  LLAVE_SHA256: await W.sha256hex(LLAVE),
  META: crearD1(), B0: crearD1(), B1: crearD1(), B2: crearD1(), B3: crearD1(),
};
const URL_B = 'https://x.workers.dev';
const pedir = (metodo, ruta, { cuerpo, llave = LLAVE, cab = {} } = {}) => {
  const headers = { ...cab };
  if (llave) headers.Authorization = 'Bearer ' + llave;
  let body = cuerpo;
  if (cuerpo && !(cuerpo instanceof Uint8Array) && typeof cuerpo !== 'string') { body = JSON.stringify(cuerpo); headers['Content-Type'] = 'application/json'; }
  return W.default.fetch(new Request(URL_B + ruta, { method: metodo, headers, body }), env);
};

let n = 0;
const ok = (nombre) => { n++; console.log('ok -', nombre); };

// ---------- funciones puras ----------
assert.equal(W.origenPermitido('https://miguelv3g4-ctrl.github.io'), true);
assert.equal(W.origenPermitido('http://localhost:8080'), true);
assert.equal(W.origenPermitido('https://malo.com'), false);
assert.equal(W.cabecerasCors('https://malo.com')['Access-Control-Allow-Origin'], undefined);
ok('CORS: orígenes');

assert.equal(W.compararLWW({ ts: 5, aparato: 'a' }, null), 1);
assert.equal(W.compararLWW({ ts: 5, aparato: 'a' }, { ts: 6, aparato: 'a' }), -1);
assert.equal(W.compararLWW({ ts: 5, aparato: 'b' }, { ts: 5, aparato: 'a' }), 1);
assert.equal(W.compararLWW({ ts: 5, aparato: 'a' }, { ts: 5, aparato: 'b' }), -1);
assert.equal(W.compararLWW({ ts: 5, aparato: 'a' }, { ts: 5, aparato: 'a' }), 0);
ok('LWW: comparación');

assert.equal(W.elegirBase('00' + 'a'.repeat(62)), 0);
assert.equal(W.elegirBase('05' + 'a'.repeat(62)), 1);
assert.equal(W.elegirBase('ff' + 'a'.repeat(62)), 3);
const grande = new Uint8Array(2.5 * 1024 * 1024).map((_, i) => (i * 7) & 255);
const ps = W.partirBytes(grande);
assert.equal(ps.length, 3);
assert.deepEqual(W.unirPartes(ps), grande);
assert.equal(W.partirBytes(new Uint8Array(0)).length, 1);
ok('partir y unir partes; elegir base');

assert.ok(W.validarCambios({ aparato: 'a', cambios: Array(201).fill({ ruta: 'r', ts: 1 }) }).error);
assert.ok(W.validarCambios({ cambios: [] }).error);
assert.ok(W.validarCambios({ aparato: 'a', cambios: [{ ts: 1 }] }).error);
assert.equal(W.validarCambios({ aparato: 'a', cambios: [{ ruta: 'r', ts: 1, datos: { x: 1 } }] }).cambios[0].datos, '{"x":1}');
ok('validar entrada');

const shaA = 'a'.repeat(64), shaB = 'b'.repeat(64);
assert.deepEqual(W.shasEn(`{"f":{"$blob":"${shaA}","tam":1},"g":{"$blob": "${shaB}"}}`), [shaA, shaB]);
ok('shasEn');

assert.equal(W.igualConstante('abc', 'abc'), true);
assert.equal(W.igualConstante('abc', 'abd'), false);
assert.equal(W.igualConstante('abc', 'abcd'), false);
ok('comparación en tiempo constante');

// ---------- flujos completos ----------
let r = await pedir('GET', '/estado', { llave: null });
assert.equal(r.status, 401);
assert.ok((await r.json()).error);
r = await pedir('GET', '/estado', { llave: 'otra' });
assert.equal(r.status, 401);
ok('401 sin llave o con llave mala');

r = await pedir('OPTIONS', '/cambios', { llave: null, cab: { Origin: 'http://localhost:5500' } });
assert.equal(r.status, 204);
assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5500');
ok('preflight OPTIONS sin llave');

r = await pedir('GET', '/estado');
assert.deepEqual(await r.json(), { ok: true, registros: 0, blobs: 0, bytes: 0, seq: 0 });
ok('/estado vacío');

// push / pull con desde
r = await pedir('POST', '/cambios', { cuerpo: { aparato: 'tablet', cambios: [
  { ruta: 'db/s/1', firma: 'f1', ts: 100, borrado: false, datos: '{"a":1}' },
  { ruta: 'db/s/2', firma: 'f2', ts: 100, borrado: false, datos: '{"b":2}' },
] } });
let j = await r.json();
assert.deepEqual(j.aceptados, ['db/s/1', 'db/s/2']);
assert.equal(j.rechazados.length, 0);
assert.equal(j.seq, 2);
r = await pedir('GET', '/cambios?desde=0');
j = await r.json();
assert.equal(j.cambios.length, 2);
assert.equal(j.ultimo, 2);
assert.equal(j.mas, false);
r = await pedir('GET', '/cambios?desde=1&limite=500');
j = await r.json();
assert.equal(j.cambios.length, 1);
assert.equal(j.cambios[0].ruta, 'db/s/2');
r = await pedir('GET', '/cambios?desde=0&limite=1');
j = await r.json();
assert.equal(j.cambios.length, 1);
assert.equal(j.mas, true);
ok('push y pull con desde / limite / mas');

// LWW
// la hora la pone el servidor: un aparato con el reloj atrasado (ts: 50) igual gana si llega después
assert.equal(W.horaServidor(null, 1000), 1000);
assert.equal(W.horaServidor({ ts: 5000 }, 1000), 5001);
const t1 = env.META.t.registros.get('db/s/1').ts;
assert.ok(t1 >= Date.now() - 60000, 'se guarda la hora del servidor, no la del aparato');
r = await pedir('POST', '/cambios', { cuerpo: { aparato: 'pc', cambios: [{ ruta: 'db/s/1', firma: 'atrasado', ts: 50, borrado: false, datos: '{"a":0}' }] } });
j = await r.json();
assert.deepEqual(j.aceptados, ['db/s/1']);
assert.equal(j.rechazados.length, 0);
assert.equal(j.seq, 3);
assert.ok(env.META.t.registros.get('db/s/1').ts > t1);
j = await (await pedir('GET', '/cambios?desde=2')).json();
assert.equal(j.cambios[0].firma, 'atrasado');
ok('hora del servidor: el último en llegar gana aunque su reloj esté atrasado, y sube seq');

r = await pedir('POST', '/cambios', { cuerpo: { aparato: 'x', cambios: Array(201).fill({ ruta: 'r', ts: 1 }) } });
assert.equal(r.status, 400);
r = await pedir('POST', '/cambios', { cuerpo: 'no es json' });
assert.equal(r.status, 400);
ok('cambios: validaciones 400');

// blob de 2.5 MB
const shaG = await W.sha256hex(grande);
r = await pedir('POST', '/blobs/faltan', { cuerpo: { shas: [shaG, shaA] } });
assert.deepEqual((await r.json()).faltan, [shaG, shaA]);
r = await pedir('PUT', '/blob/' + shaG, { cuerpo: grande, cab: { 'Content-Type': 'image/png' } });
assert.equal(r.status, 200);
assert.equal((await r.json()).partes, 3);
const base = W.elegirBase(shaG);
assert.equal(env['B' + base].t.partes.size, 3);
assert.equal(env.META.t.blobs.get(shaG).partes, 3);
r = await pedir('GET', '/blob/' + shaG);
assert.equal(r.status, 200);
assert.equal(r.headers.get('Content-Type'), 'image/png');
const bytes = new Uint8Array(await r.arrayBuffer());
assert.deepEqual(bytes, grande);
assert.equal(await W.sha256hex(bytes), shaG);
r = await pedir('HEAD', '/blob/' + shaG);
assert.equal(r.status, 200);
assert.equal(r.headers.get('Content-Length'), String(grande.length));
r = await pedir('POST', '/blobs/faltan', { cuerpo: { shas: [shaG, shaA] } });
assert.deepEqual((await r.json()).faltan, [shaA]);
r = await pedir('PUT', '/blob/' + shaG, { cuerpo: grande }); // idempotente
assert.equal(r.status, 200);
assert.equal(env['B' + base].t.partes.size, 3);
ok('blob 2.5 MB: 3 partes, GET idéntico con sha verificado, HEAD, faltan, idempotente');

// sha malo
r = await pedir('PUT', '/blob/' + shaA, { cuerpo: new Uint8Array([1, 2, 3]) });
assert.equal(r.status, 400);
r = await pedir('PUT', '/blob/corto', { cuerpo: new Uint8Array([1]) });
assert.equal(r.status, 400);
r = await pedir('GET', '/blob/' + shaA);
assert.equal(r.status, 404);
r = await pedir('POST', '/blobs/faltan', { cuerpo: { shas: ['zz'] } });
assert.equal(r.status, 400);
ok('sha malo -> 400, inexistente -> 404');

// blob demasiado grande (cabecera Content-Length)
r = await pedir('PUT', '/blob/' + shaA, { cuerpo: new Uint8Array(1), cab: { 'Content-Length': String(26 * 1024 * 1024) } }).catch(() => null);
if (r) assert.ok([400, 413].includes(r.status));
ok('blob > 25 MB (si el runtime deja fijar la cabecera)');

// /limpiar
const pequeno = new Uint8Array([9, 8, 7, 6]);
const shaP = await W.sha256hex(pequeno);
await pedir('PUT', '/blob/' + shaP, { cuerpo: pequeno });
// ambos blobs recién subidos: se respetan (gracia de 1 hora)
r = await pedir('POST', '/limpiar');
assert.deepEqual(await r.json(), { blobsBorrados: 0, bytesLiberados: 0 });
// envejecer los dos blobs
for (const b of env.META.t.blobs.values()) b.creado = Date.now() - 2 * 3600 * 1000;
// registro vivo que referencia a shaG; shaP queda huérfano
await pedir('POST', '/cambios', { cuerpo: { aparato: 'tablet', cambios: [
  { ruta: 'db/s/foto', firma: 'x', ts: 300, borrado: false, datos: JSON.stringify({ f: { $blob: shaG, tam: 1 } }) },
  { ruta: 'db/s/muerto', firma: 'y', ts: 5, borrado: true, datos: JSON.stringify({ f: { $blob: shaP } }) },
] } });
env.META.t.registros.get('db/s/muerto').ts = 5;   // borrado de hace mucho
r = await pedir('POST', '/limpiar');
j = await r.json();
assert.deepEqual(j, { blobsBorrados: 1, bytesLiberados: 4 });
assert.equal(env.META.t.blobs.has(shaP), false);
assert.equal(env.META.t.blobs.has(shaG), true);
assert.equal(env['B' + W.elegirBase(shaP)].t.partes.size, W.elegirBase(shaP) === base ? 3 : 0);
assert.equal(env.META.t.registros.get('db/s/muerto').datos, ''); // borrado viejo (ts=5) vaciado
assert.notEqual(env.META.t.registros.get('db/s/foto').datos, '');
assert.equal((await pedir('GET', '/blob/' + shaG)).status, 200);
r = await pedir('POST', '/limpiar', { llave: null });
assert.equal(r.status, 401);
ok('/limpiar: borra blobs huérfanos, respeta los usados y los recientes, vacía borrados viejos, exige llave');

r = await pedir('GET', '/nada');
assert.equal(r.status, 404);
ok('ruta desconocida 404');

console.log(`\n${n} grupos de pruebas pasaron`);
