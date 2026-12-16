// Pruebas de la lógica de sync.js (Node, sin navegador): rutas, blobs, firmas, cambios/borrados, uid, y dos «aparatos» contra un servidor falso.
const assert = require('assert');
const { logica: L, crearMotor } = require('./sync.js');

let n = 0;
async function t(nombre, f) { try { await f(); n++; } catch (e) { console.error('FALLÓ:', nombre, '\n', e && e.stack || e); process.exitCode = 1; } }

const tam = b => b.size;
const textoDe = async b => Buffer.from(await b.arrayBuffer()).toString();

(async () => {
  /* ---------- rutas ---------- */
  await t('ruta y partesRuta', () => {
    const r = L.ruta('ldp-setup', 'hojas', 'a/b|c d');
    assert.strictEqual(r, 'ldp-setup/hojas/a%2Fb%7Cc%20d');
    const p = L.partesRuta(r);
    assert.deepStrictEqual(p, { db: 'ldp-setup', store: 'hojas', clave: 'a/b|c d', id: 'ldp-setup/hojas' });
    assert.strictEqual(L.partesRuta('prueba'), null);
    assert.strictEqual(L.partesRuta('prueba/x/1').id, 'prueba/x');
  });

  /* ---------- canónico y firma ---------- */
  await t('firma estable con otro orden de claves', async () => {
    const a = { x: 1, y: { b: [1, 2, { z: 1, a: 2 }], a: 'hola' } }, b = { y: { a: 'hola', b: [1, 2, { a: 2, z: 1 }] }, x: 1 };
    assert.strictEqual(L.canonico(a), L.canonico(b));
    assert.strictEqual(await L.firmaDe(a), await L.firmaDe(b));
    assert.notStrictEqual(await L.firmaDe(a), await L.firmaDe({ x: 2 }));
    assert.strictEqual(L.canonico({ a: undefined, b: 1 }), '{"b":1}');
    assert.strictEqual(await L.sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  /* ---------- blobs ---------- */
  await t('extraer y reponer blobs anidados y en arreglos', async () => {
    const f = new File([Buffer.from('FOTO-1')], 'a.jpg', { type: 'image/jpeg' });
    const b2 = new Blob(['PDF'], { type: 'application/pdf' });
    const valor = { pn: 'x', blob: f, lista: [{ pdf: b2 }, 5, 'texto'], vacio: null };
    const cache = new Map();
    const ex = await L.extraer(valor, { ruta: 'r', cacheSha: cache, retener: false });
    assert.strictEqual(ex.datos.blob.tipo, 'image/jpeg');
    assert.strictEqual(ex.datos.blob.tam, 6);
    assert.strictEqual(ex.datos.blob.nombre, 'a.jpg');
    assert.strictEqual(ex.datos.lista[0].pdf.tipo, 'application/pdf');
    assert.strictEqual(ex.blobs.size, 2);
    assert.strictEqual(L.recolectar(ex.datos).length, 2);
    const mapa = new Map(); ex.blobs.forEach((b, sha) => mapa.set(sha, b));
    const v2 = await L.reponer(ex.datos, async d => mapa.get(d.$blob));
    assert.strictEqual(await textoDe(v2.blob), 'FOTO-1');
    assert.strictEqual(v2.blob.name, 'a.jpg');
    assert.strictEqual(await textoDe(v2.lista[0].pdf), 'PDF');
    assert.strictEqual(v2.lista[1], 5);
    // ida y vuelta: misma firma (si no, dos aparatos se pasarían la hoja para siempre)
    const ex2 = await L.extraer(v2, { ruta: 'r', cacheSha: new Map(), retener: false });
    assert.strictEqual(await L.firmaDe(ex2.datos), await L.firmaDe(ex.datos));
  });
  await t('«data:» largo se manda como archivo y vuelve igual', async () => {
    const bytes = Buffer.alloc(5000, 7);
    const url = 'data:image/jpeg;base64,' + bytes.toString('base64');
    const corto = 'data:image/png;base64,AAAA';
    const valor = { imagenes: [{ id: 1, src: url }], pie: corto };
    const ex = await L.extraer(valor, { ruta: 'h', cacheSha: new Map(), retener: false });
    assert.strictEqual(ex.datos.imagenes[0].src.url, 1);
    assert.strictEqual(ex.datos.imagenes[0].src.tam, 5000);
    assert.strictEqual(ex.datos.pie, corto);                                   // los cortos se quedan dentro
    assert.strictEqual(ex.blobs.size, 1);
    assert.strictEqual(Array.from(ex.blobs.values())[0], null);              // sin retener no se guardan los bytes
    const conBytes = await L.extraer(valor, { ruta: 'h', cacheSha: new Map(), retener: true });
    const b = Array.from(conBytes.blobs.values())[0];
    assert.strictEqual(b.size, 5000);
    const v2 = await L.reponer(ex.datos, async () => b);
    assert.strictEqual(v2.imagenes[0].src, url);
    // la caché evita recalcular
    const cache = new Map();
    await L.extraer(valor, { ruta: 'h', cacheSha: cache, retener: false });
    assert.ok(cache.size >= 1);
    const ex3 = await L.extraer(valor, { ruta: 'h', cacheSha: cache, retener: false });
    assert.strictEqual(await L.firmaDe(ex3.datos), await L.firmaDe(ex.datos));
  });
  await t('archivo demasiado grande se avisa', async () => {
    const grande = { size: 0 };
    const b = new Blob(['x']); Object.defineProperty(b, 'size', { value: 30 * 1024 * 1024 });
    await assert.rejects(() => L.extraer({ b }, { ruta: 'g', cacheSha: new Map() }), e => e.grande === true);
  });

  /* ---------- cambios y borrados ---------- */
  await t('planBorrados solo en almacenes leídos y solo vivos', () => {
    const man = { 'a/b/1': { firma: 'x' }, 'a/b/2': { firma: 'y' }, 'c/d/1': { firma: 'z' }, 'a/b/3': { borrado: true } };
    const loc = new Set(['a/b/1']);
    assert.deepStrictEqual(L.planBorrados(man, loc, ['a/b/']), ['a/b/2']);
    assert.deepStrictEqual(L.planBorrados(man, loc, ['a/b/', 'c/d/']).sort(), ['a/b/2', 'c/d/1']);
    assert.strictEqual(L.contarVivos(man, ['a/b/']), 2);
    assert.strictEqual(L.demasiadosBorrados(30, 40), true);
    assert.strictEqual(L.demasiadosBorrados(3, 4), false);
    assert.strictEqual(L.demasiadosBorrados(30, 100), false);
  });
  await t('lotes por cantidad y por tamaño', () => {
    const cs = Array.from({ length: 120 }, (_, i) => ({ ruta: 'r' + i, datos: {} }));
    const ls = L.lotes(cs);
    assert.deepStrictEqual(ls.map(x => x.length), [50, 50, 20]);
    const grandes = [{ datos: 'a'.repeat(2000000) }, { datos: 'b'.repeat(2000000) }];
    assert.strictEqual(L.lotes(grandes).length, 2);
  });
  await t('ordenar deja las lecturas al final', () => {
    const o = L.ordenar([{ ruta: 'ldp-pantallas/lecturas/a' }, { ruta: 'ldp-validacion/archivos/u1' }, { ruta: 'ldp-agenda/validaciones/z' }]);
    assert.deepStrictEqual(o.map(x => x.ruta), ['ldp-validacion/archivos/u1', 'ldp-agenda/validaciones/z', 'ldp-pantallas/lecturas/a']);
  });
  await t('extraerLlave', () => {
    assert.strictEqual(L.extraerLlave('  abc123  '), 'abc123');
    assert.strictEqual(L.extraerLlave('https://x.github.io/libros-de-partes/#sync=ABC_def-9'), 'ABC_def-9');
    assert.strictEqual(L.extraerLlave('#sync=k1&otro=2'), 'k1');
  });

  /* ---------- uid ↔ id local y claves de Pantallas ---------- */
  await t('mapa uid e id y conversión de claves de lecturas', () => {
    const m = L.mapaUid([{ id: 5, uid: 'u-5' }, { id: 6, uid: 'u-6' }, { id: 7 }]);
    assert.strictEqual(m.porUid.get('u-5'), 5);
    assert.strictEqual(m.porId.get('6'), 'u-6');
    assert.strictEqual(m.porUid.has('u-7'), false);
    assert.strictEqual(L.claveASync('pn1|su3|5', m.porId), 'pn1|su3|u-5');
    assert.strictEqual(L.claveASync('pn1|su3|7', m.porId), null);           // foto sin uid: no se manda
    assert.strictEqual(L.claveALocal('pn1|su3|u-6', m.porUid), 'pn1|su3|6');
    assert.strictEqual(L.claveALocal('pn1|su3|u-9', m.porUid), null);
    // una tablet y una PC con el mismo uid y ids distintos
    const pc = L.mapaUid([{ id: 1, uid: 'u-5' }]);
    assert.strictEqual(L.claveALocal(L.claveASync('pn1|su3|5', m.porId), pc.porUid), 'pn1|su3|1');
  });

  /* ---------- dos aparatos contra un servidor falso ---------- */
  function servidorFalso(pagina) {
    const reg = new Map(), blobs = new Map(); let seq = 0;
    return {
      reg, blobs,
      http(aparatoDe) {
        return {
          faltan: async shas => ({ faltan: shas.filter(s => !blobs.has(s)) }),
          subirBlob: async (sha, b) => { assert.strictEqual(await L.sha256Hex(b), sha, 'sha del cuerpo'); blobs.set(sha, b); },
          cambios: async lote => {
            const aceptados = [], rechazados = [];
            for (const c of lote) {
              const e = reg.get(c.ruta);
              const gana = !e || c.ts > e.ts || (c.ts === e.ts && aparatoDe > e.aparato);
              if (gana) { reg.set(c.ruta, Object.assign({}, c, { aparato: aparatoDe, seq: ++seq })); aceptados.push(c.ruta); }
              else rechazados.push({ ruta: c.ruta, ts: e.ts, firma: e.firma });
            }
            return { aceptados, rechazados, seq };
          },
          bajar: async desde => {
            const todos = Array.from(reg.values()).filter(r => r.seq > desde).sort((a, b) => a.seq - b.seq);
            const cs = todos.slice(0, pagina || 500);
            return { cambios: cs, ultimo: cs.length ? cs[cs.length - 1].seq : desde, mas: todos.length > cs.length };
          },
          bajarBlob: async sha => { assert.ok(blobs.has(sha), 'blob en el servidor'); return blobs.get(sha); }
        };
      }
    };
  }
  function almacenFalso(id, opc) {
    opc = opc || {};
    const d = new Map();
    return {
      id, base: id.split('/')[0], datos: d,
      claves: async () => Array.from(d.keys()),
      leer: async c => d.get(c),
      escribir: async (c, v) => { if (opc.requiere && !opc.requiere(c)) { const e = new Error('huérfano'); e.huerfano = true; throw e; } d.set(c, v); },
      borrar: async c => { d.delete(c); }
    };
  }
  let reloj = 1000;
  function aparato(nombre, srv, pagina) {
    const alm = {
      agenda: almacenFalso('ldp-agenda/validaciones'),
      arch: almacenFalso('ldp-validacion/archivos'),
      lect: null
    };
    alm.lect = almacenFalso('ldp-pantallas/lecturas', { requiere: c => alm.arch.datos.has(c.split('|').pop()) });
    const man = {}, meta = {}; const eventos = [];
    const depsBase = {
      almacenes: [alm.agenda, alm.arch, alm.lect], aparato: nombre, cacheSha: new Map(), ahora: () => ++reloj, progreso() {},
      http: srv.http(nombre),
      manifiesto: { todo: async () => Object.assign({}, man), guardar: async c => { Object.keys(c).forEach(r => { if (c[r] === null) delete man[r]; else man[r] = c[r]; }); } },
      meta: { leer: async () => JSON.parse(JSON.stringify(meta)), guardar: async m => { Object.keys(meta).forEach(k => delete meta[k]); Object.assign(meta, JSON.parse(JSON.stringify(m))); } },
      notificar: d => eventos.push(d)
    };
    return { alm, man, meta, eventos, sync: () => crearMotor(depsBase).ciclo({}) };
  }

  await t('crear en A aparece en B; editar en B vuelve a A; borrar; fotos', async () => {
    const srv = servidorFalso(2), A = aparato('tablet', srv), B = aparato('compu', srv);
    A.alm.agenda.datos.set('v1', { id: 'v1', pn: '123', nombre: 'Validación 1' });
    A.alm.arch.datos.set('u-1', { uid: 'u-1', pn: '123', blob: new File([Buffer.from('FOTOA')], 'f.jpg', { type: 'image/jpeg' }), crc: 7 });
    A.alm.lect.datos.set('123|su1|u-1', { filas: [1, 2] });
    let r = await A.sync();
    assert.strictEqual(r.enviados, 3);
    assert.strictEqual(srv.blobs.size, 1);
    r = await B.sync();
    assert.strictEqual(r.aplicados, 3);
    assert.deepStrictEqual(B.alm.agenda.datos.get('v1'), { id: 'v1', pn: '123', nombre: 'Validación 1' });
    assert.strictEqual(await textoDe(B.alm.arch.datos.get('u-1').blob), 'FOTOA');
    assert.deepStrictEqual(B.alm.lect.datos.get('123|su1|u-1'), { filas: [1, 2] });
    assert.ok(B.eventos.length >= 1 && B.eventos[0].bases.includes('ldp-agenda'));
    // B no reenvía lo que acaba de recibir
    r = await B.sync(); assert.strictEqual(r.enviados, 0); assert.strictEqual(r.aplicados, 0);
    // editar en B
    B.alm.agenda.datos.set('v1', { id: 'v1', pn: '123', nombre: 'Cambiada en la compu' });
    r = await B.sync(); assert.strictEqual(r.enviados, 1);
    r = await A.sync(); assert.strictEqual(r.aplicados, 1);
    assert.strictEqual(A.alm.agenda.datos.get('v1').nombre, 'Cambiada en la compu');
    r = await A.sync(); assert.strictEqual(r.enviados, 0);
    // borrar en A
    A.alm.agenda.datos.delete('v1');
    r = await A.sync(); assert.strictEqual(r.borrados, 1);
    r = await B.sync(); assert.strictEqual(B.alm.agenda.datos.has('v1'), false);
    r = await B.sync(); assert.strictEqual(r.borrados, 0);
  });

  await t('conflicto: gana el ts más nuevo y el perdedor se pisa', async () => {
    const srv = servidorFalso(), A = aparato('tablet', srv), B = aparato('compu', srv);
    A.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'inicial' });
    await A.sync(); await B.sync();
    A.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'de A' });
    B.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'de B' });
    await A.sync();                       // A manda primero (ts menor)
    await B.sync();                       // B manda después (ts mayor): gana
    await A.sync();
    assert.strictEqual(A.alm.agenda.datos.get('v1').nombre, 'de B');
    assert.strictEqual(B.alm.agenda.datos.get('v1').nombre, 'de B');
    // al revés: B manda con ts menor y A con mayor → B recibe lo de A
    A.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'A2' });
    B.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'B2' });
    const rB = aparato('x', srv); // no se usa; solo comprueba que el servidor rechaza un ts viejo
    const rechazo = await srv.http('compu').cambios([{ ruta: 'ldp-agenda/validaciones/v1', firma: 'zz', ts: 1, borrado: false, datos: {} }]);
    assert.strictEqual(rechazo.rechazados.length, 1);
    await B.sync();                       // B manda B2 (ts nuevo)
    await A.sync();                       // A manda A2 (ts más nuevo) y gana
    await B.sync();
    assert.strictEqual(B.alm.agenda.datos.get('v1').nombre, 'A2');
  });

  await t('rechazado: el servidor ya tenía algo más nuevo y se baja', async () => {
    const srv = servidorFalso(), A = aparato('tablet', srv), B = aparato('compu', srv);
    A.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'inicial' });
    await A.sync(); await B.sync();
    B.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'B' });
    A.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'A' });
    // A detecta su cambio con un reloj ya viejo (ts menor que el de B)
    const reloj0 = reloj; reloj += 1000;
    await B.sync();                       // B sube con ts alto
    reloj = reloj0 - 500;                 // el reloj de A va atrasado
    const r = await A.sync();             // el servidor rechaza a A y A baja lo de B
    assert.strictEqual(A.alm.agenda.datos.get('v1').nombre, 'B');
    reloj = reloj0 + 2000;
  });

  await t('primera vez en aparato vacío baja todo, con varias páginas', async () => {
    const srv = servidorFalso(2), A = aparato('tablet', srv), B = aparato('compu', srv);
    for (let i = 0; i < 5; i++) A.alm.agenda.datos.set('v' + i, { id: 'v' + i, nombre: 'n' + i });
    await A.sync();
    const r = await B.sync();
    assert.strictEqual(B.alm.agenda.datos.size, 5);
    assert.strictEqual(r.primera, true);
    assert.strictEqual(r.enviados, 0);
  });

  await t('rutas desconocidas del servidor se ignoran sin error', async () => {
    const srv = servidorFalso(), B = aparato('compu', srv);
    srv.reg.set('prueba/x/1', { ruta: 'prueba/x/1', firma: '', ts: 5, aparato: 'otro', borrado: true, datos: null, seq: 1 });
    srv.reg.set('ruta-rara', { ruta: 'ruta-rara', firma: 'a', ts: 5, aparato: 'otro', borrado: false, datos: {}, seq: 2 });
    const r = await B.sync();
    assert.strictEqual(r.aplicados, 0);
  });

  await t('lectura que llega antes que su foto espera y se aplica después', async () => {
    const srv = servidorFalso(), A = aparato('tablet', srv), B = aparato('compu', srv);
    A.alm.arch.datos.set('u-9', { uid: 'u-9', blob: new Blob(['ZZ'], { type: 'image/jpeg' }) });
    A.alm.lect.datos.set('p|su1|u-9', { filas: [] });
    await A.sync();
    // en B la lectura se intenta primero (simulamos quitando temporalmente la foto del almacén de B)
    B.alm.lect.escribir = (function (orig) { return async (c, v) => { if (!B.alm.arch.datos.has('u-9')) { const e = new Error('h'); e.huerfano = true; throw e; } return orig(c, v); }; })(B.alm.lect.escribir);
    const r = await B.sync();
    assert.ok(B.alm.arch.datos.has('u-9'));
    assert.ok(B.alm.lect.datos.has('p|su1|u-9'));       // las fotos van antes que las lecturas
    assert.ok(r.aplicados >= 2);
  });

  await t('muchos borrados de golpe no se mandan', async () => {
    const srv = servidorFalso(), A = aparato('tablet', srv);
    for (let i = 0; i < 40; i++) A.alm.agenda.datos.set('v' + i, { id: 'v' + i });
    await A.sync();
    A.alm.agenda.datos.clear();                         // p. ej. se limpiaron los datos del navegador
    const r = await A.sync();
    assert.strictEqual(r.borrados, 0);
    assert.ok(r.avisos.length >= 1);
    assert.strictEqual(Array.from(srv.reg.values()).filter(x => !x.borrado).length, 40);
  });

  await t('lo que cambia acá mientras se baja no se pisa', async () => {
    const srv = servidorFalso(), A = aparato('tablet', srv), B = aparato('compu', srv);
    A.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'inicial' });
    await A.sync(); await B.sync();
    A.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'A nuevo' });
    await A.sync();
    // B edita justo antes de bajar (sin pasar por su push): empujar:false simula que el cambio llegó después del escaneo
    B.alm.agenda.datos.set('v1', { id: 'v1', nombre: 'B editando' });
    const dep = { empujar: false };
    const motor = crearMotor({
      almacenes: [B.alm.agenda], aparato: 'compu', cacheSha: new Map(), ahora: () => ++reloj, progreso() {}, http: srv.http('compu'),
      manifiesto: { todo: async () => Object.assign({}, B.man), guardar: async c => { Object.keys(c).forEach(r => { B.man[r] = c[r]; }); } },
      meta: { leer: async () => JSON.parse(JSON.stringify(B.meta)), guardar: async m => { Object.assign(B.meta, JSON.parse(JSON.stringify(m))); } }, notificar() {}
    });
    await motor.ciclo(dep);
    assert.strictEqual(B.alm.agenda.datos.get('v1').nombre, 'B editando');
  });

  console.log('sync.test.js: ' + n + ' pruebas pasaron' + (process.exitCode ? ' (con fallos)' : ''));
})();
