// Worker libros-sync: sincroniza Libros de partes entre aparatos (D1, sin R2).
// Contrato: ver servidor/LEEME.md. Sin dependencias. La llave NUNCA va aquí:
// el secreto LLAVE_SHA256 (sha256 en hex de la llave) vive en wrangler secret.

export const LIMITE_JSON = 5 * 1024 * 1024;
export const LIMITE_BLOB = 25 * 1024 * 1024;
export const TAM_PARTE = 1024 * 1024;
export const MAX_CAMBIOS = 200;
export const MAX_SHAS = 500;
export const ORIGEN_WEB = 'https://miguelv3g4-ctrl.github.io';

// ---------- utilidades puras (exportadas para probarlas) ----------

export function origenPermitido(origen) {
  if (!origen) return false;
  if (origen === ORIGEN_WEB) return true;
  return /^http:\/\/localhost(:\d+)?$/.test(origen);
}

export function cabecerasCors(origen) {
  const h = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    'Access-Control-Expose-Headers': 'Content-Type, Content-Length',
    'Vary': 'Origin',
  };
  if (origenPermitido(origen)) h['Access-Control-Allow-Origin'] = origen;
  return h;
}

export function shaValido(s) {
  return typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
}

export function elegirBase(sha) {
  return parseInt(sha.slice(0, 2), 16) % 4;
}

export function partirBytes(bytes, tam = TAM_PARTE) {
  const partes = [];
  if (bytes.length === 0) return [new Uint8Array(0)];
  for (let i = 0; i < bytes.length; i += tam) partes.push(bytes.subarray(i, Math.min(i + tam, bytes.length)));
  return partes;
}

export function unirPartes(partes) {
  let total = 0;
  for (const p of partes) total += p.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { out.set(p, pos); pos += p.length; }
  return out;
}

// D1 puede devolver BLOB como ArrayBuffer, Uint8Array o arreglo de números.
export function aBytes(v) {
  if (v instanceof Uint8Array) return v;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (Array.isArray(v)) return Uint8Array.from(v);
  if (v && v.buffer instanceof ArrayBuffer) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  return new Uint8Array(0);
}

export function hex(buf) {
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256hex(datos) {
  const bytes = typeof datos === 'string' ? new TextEncoder().encode(datos) : datos;
  return hex(await crypto.subtle.digest('SHA-256', bytes));
}

// Comparación en tiempo constante de dos textos.
export function igualConstante(a, b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  let dif = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) dif |= (x[i] || 0) ^ (y[i] || 0);
  return dif === 0;
}

export async function autorizado(req, env) {
  const m = /^Bearer (.+)$/.exec(req.headers.get('Authorization') || '');
  const esperado = String((env && env.LLAVE_SHA256) || '').toLowerCase();
  if (!esperado) return false;
  const dado = m ? await sha256hex(m[1]) : '0'.repeat(64);
  const ok = igualConstante(dado, esperado);
  return ok && !!m;
}

// Last-write-wins: gana el (ts, aparato) mayor.
// Devuelve 1 si el nuevo gana, 0 si son idénticos, -1 si el viejo gana.
export function compararLWW(nuevo, viejo) {
  if (!viejo) return 1;
  if (nuevo.ts !== viejo.ts) return nuevo.ts > viejo.ts ? 1 : -1;
  if (nuevo.aparato === viejo.aparato) return 0;
  return nuevo.aparato > viejo.aparato ? 1 : -1;
}

// La hora de cada cambio la pone el servidor (un solo reloj para todos los aparatos):
// así un aparato con el reloj atrasado no pierde sus cambios. Nunca menor que la guardada.
export function horaServidor(viejo, ahora) { return Math.max(ahora, viejo ? viejo.ts + 1 : 0); }

// Valida el cuerpo de POST /cambios. Devuelve {error} o {aparato, cambios}.
export function validarCambios(body) {
  if (!body || typeof body !== 'object') return { error: 'El cuerpo debe ser un objeto JSON.' };
  const { aparato, cambios } = body;
  if (typeof aparato !== 'string' || !aparato || aparato.length > 100) return { error: 'Falta el nombre del aparato.' };
  if (!Array.isArray(cambios)) return { error: 'Falta la lista de cambios.' };
  if (cambios.length > MAX_CAMBIOS) return { error: `Máximo ${MAX_CAMBIOS} cambios por llamada.` };
  const limpios = [];
  for (const c of cambios) {
    if (!c || typeof c !== 'object') return { error: 'Un cambio no es válido.' };
    if (typeof c.ruta !== 'string' || !c.ruta || c.ruta.length > 500) return { error: 'Un cambio no tiene ruta válida.' };
    if (typeof c.ts !== 'number' || !Number.isFinite(c.ts)) return { error: `El cambio ${c.ruta} no tiene ts válido.` };
    const borrado = c.borrado ? 1 : 0;
    let datos = c.datos;
    if (datos !== undefined && datos !== null && typeof datos !== 'string') datos = JSON.stringify(datos);
    limpios.push({
      ruta: c.ruta,
      firma: typeof c.firma === 'string' ? c.firma : '',
      ts: Math.floor(c.ts),
      aparato,
      borrado,
      datos: datos === undefined ? null : datos,
    });
  }
  return { aparato, cambios: limpios };
}

// ---------- SQL ----------

const SQL = {
  existente: 'SELECT ts, aparato FROM registros WHERE ruta = ?',
  subirSeq: 'UPDATE contador SET seq = seq + 1 WHERE id = 1',
  guardar:
    'INSERT INTO registros (ruta, firma, ts, aparato, borrado, datos, seq) ' +
    'VALUES (?, ?, ?, ?, ?, ?, (SELECT seq FROM contador WHERE id = 1)) ' +
    'ON CONFLICT(ruta) DO UPDATE SET firma = excluded.firma, ts = excluded.ts, aparato = excluded.aparato, ' +
    'borrado = excluded.borrado, datos = excluded.datos, seq = excluded.seq ' +
    'WHERE excluded.ts > registros.ts OR (excluded.ts = registros.ts AND excluded.aparato > registros.aparato)',
  firma: 'SELECT firma FROM registros WHERE ruta = ?',
  vivos: 'SELECT ruta, datos FROM registros WHERE borrado = 0 AND ruta > ? ORDER BY ruta ASC LIMIT 200',
  blobsPagina: 'SELECT sha, tam, base, creado FROM blobs WHERE sha > ? ORDER BY sha ASC LIMIT 200',
  borrarBlobMeta: 'DELETE FROM blobs WHERE sha = ?',
  vaciarViejos: "UPDATE registros SET datos = '' WHERE borrado = 1 AND ts < ? AND datos != ''",
  seqActual: 'SELECT seq FROM contador WHERE id = 1',
  desde:
    'SELECT ruta, firma, ts, aparato, borrado, datos, seq FROM registros WHERE seq > ? ORDER BY seq ASC LIMIT ?',
  cuentaRegistros: 'SELECT COUNT(*) AS n FROM registros',
  cuentaBlobs: 'SELECT COUNT(*) AS n, COALESCE(SUM(tam), 0) AS bytes FROM blobs',
  blobPorSha: 'SELECT sha, tam, tipo, partes, base FROM blobs WHERE sha = ?',
  blobsEn: (n) => `SELECT sha FROM blobs WHERE sha IN (${Array(n).fill('?').join(',')})`,
  borrarPartes: 'DELETE FROM partes WHERE sha = ?',
  guardarParte: 'INSERT OR REPLACE INTO partes (sha, n, datos) VALUES (?, ?, ?)',
  leerPartes: 'SELECT n, datos FROM partes WHERE sha = ? ORDER BY n ASC',
  guardarBlob:
    'INSERT OR REPLACE INTO blobs (sha, tam, tipo, partes, base, creado) VALUES (?, ?, ?, ?, ?, ?)',
};
export { SQL };

// ---------- respuestas ----------

function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors },
  });
}
const err = (msg, status, cors) => json({ error: msg }, status, cors);

async function leerCuerpo(req, limite) {
  const cl = parseInt(req.headers.get('Content-Length') || '0', 10);
  if (cl > limite) return null;
  const buf = await req.arrayBuffer();
  if (buf.byteLength > limite) return null;
  return buf;
}

// ---------- endpoints ----------

async function estado(env, cors) {
  const [r, b, s] = await Promise.all([
    env.META.prepare(SQL.cuentaRegistros).first(),
    env.META.prepare(SQL.cuentaBlobs).first(),
    env.META.prepare(SQL.seqActual).first(),
  ]);
  return json({ ok: true, registros: (r && r.n) || 0, blobs: (b && b.n) || 0, bytes: (b && b.bytes) || 0, seq: (s && s.seq) || 0 }, 200, cors);
}

async function postCambios(req, env, cors) {
  const buf = await leerCuerpo(req, LIMITE_JSON);
  if (!buf) return err('El cuerpo es demasiado grande (máximo 5 MB).', 413, cors);
  let body;
  try { body = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { return err('El cuerpo no es JSON válido.', 400, cors); }
  const v = validarCambios(body);
  if (v.error) return err(v.error, 400, cors);

  const aceptados = [];
  const rechazados = [];
  for (const c of v.cambios) {
    const viejo = await env.META.prepare(SQL.existente).bind(c.ruta).first();
    c.ts = horaServidor(viejo, Date.now());
    const r = compararLWW(c, viejo);
    if (r < 0) {
      const act = await env.META.prepare(SQL.firma).bind(c.ruta).first();
      rechazados.push({ ruta: c.ruta, ts: viejo.ts, firma: (act && act.firma) || '' });
      continue;
    }
    if (r > 0) {
      // Transacción: subir contador y guardar con ese seq; la condición LWW también va en el SQL.
      await env.META.batch([
        env.META.prepare(SQL.subirSeq),
        env.META.prepare(SQL.guardar).bind(c.ruta, c.firma, c.ts, c.aparato, c.borrado, c.datos),
      ]);
    }
    aceptados.push(c.ruta);
  }
  const s = await env.META.prepare(SQL.seqActual).first();
  return json({ aceptados, rechazados, seq: (s && s.seq) || 0 }, 200, cors);
}

async function getCambios(url, env, cors) {
  let desde = parseInt(url.searchParams.get('desde') || '0', 10);
  if (!Number.isFinite(desde) || desde < 0) desde = 0;
  let limite = parseInt(url.searchParams.get('limite') || '500', 10);
  if (!Number.isFinite(limite) || limite < 1) limite = 500;
  limite = Math.min(limite, 500);
  const res = await env.META.prepare(SQL.desde).bind(desde, limite + 1).all();
  let filas = (res && res.results) || [];
  const mas = filas.length > limite;
  if (mas) filas = filas.slice(0, limite);
  const cambios = filas.map(f => ({
    ruta: f.ruta, firma: f.firma, ts: f.ts, aparato: f.aparato,
    borrado: !!f.borrado, datos: f.datos, seq: f.seq,
  }));
  const ultimo = cambios.length ? cambios[cambios.length - 1].seq : desde;
  return json({ cambios, ultimo, mas }, 200, cors);
}

async function blobsFaltan(req, env, cors) {
  const buf = await leerCuerpo(req, LIMITE_JSON);
  if (!buf) return err('El cuerpo es demasiado grande (máximo 5 MB).', 413, cors);
  let body;
  try { body = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { return err('El cuerpo no es JSON válido.', 400, cors); }
  const shas = body && body.shas;
  if (!Array.isArray(shas)) return err('Falta la lista de shas.', 400, cors);
  if (shas.length > MAX_SHAS) return err(`Máximo ${MAX_SHAS} shas por llamada.`, 400, cors);
  if (!shas.every(shaValido)) return err('Hay un sha que no es válido (64 caracteres hex).', 400, cors);
  const unicos = [...new Set(shas)];
  if (!unicos.length) return json({ faltan: [] }, 200, cors);
  // D1 acepta como máximo 100 parámetros por consulta: se pregunta en tandas de 90
  const tienen = new Set();
  for (let k = 0; k < unicos.length; k += 90) {
    const t = unicos.slice(k, k + 90);
    const res = await env.META.prepare(SQL.blobsEn(t.length)).bind(...t).all();
    (res.results || []).forEach(r => tienen.add(r.sha));
  }
  return json({ faltan: unicos.filter(s => !tienen.has(s)) }, 200, cors);
}

async function putBlob(req, sha, env, cors) {
  const buf = await leerCuerpo(req, LIMITE_BLOB);
  if (!buf) return err('El archivo es demasiado grande (máximo 25 MB).', 413, cors);
  const bytes = new Uint8Array(buf);
  const real = await sha256hex(bytes);
  if (real !== sha) return err('El contenido no coincide con el sha indicado.', 400, cors);
  const tipo = (req.headers.get('Content-Type') || 'application/octet-stream').slice(0, 200);

  const ya = await env.META.prepare(SQL.blobPorSha).bind(sha).first();
  if (ya) return json({ ok: true, ya: true }, 200, cors);

  const base = elegirBase(sha);
  const DB = env['B' + base];
  const partes = partirBytes(bytes);
  // Primero las partes, al final el registro en META: un blob registrado siempre está completo.
  await DB.batch([
    DB.prepare(SQL.borrarPartes).bind(sha),
    ...partes.map((p, n) => DB.prepare(SQL.guardarParte).bind(sha, n, p.slice().buffer)),
  ]);
  await env.META.prepare(SQL.guardarBlob).bind(sha, bytes.length, tipo, partes.length, base, Date.now()).run();
  return json({ ok: true, partes: partes.length }, 200, cors);
}

async function getBlob(sha, env, cors, soloCabeza) {
  const meta = await env.META.prepare(SQL.blobPorSha).bind(sha).first();
  if (!meta) return err('No existe ese archivo.', 404, cors);
  const cab = {
    'Content-Type': meta.tipo || 'application/octet-stream',
    'Content-Length': String(meta.tam),
    'Cache-Control': 'private, max-age=31536000, immutable',
    ...cors,
  };
  if (soloCabeza) return new Response(null, { status: 200, headers: cab });
  const DB = env['B' + meta.base];
  const res = await DB.prepare(SQL.leerPartes).bind(sha).all();
  const filas = (res && res.results) || [];
  if (filas.length !== meta.partes) return err('El archivo está incompleto en el servidor.', 500, cors);
  const todo = unirPartes(filas.map(f => aBytes(f.datos)));
  return new Response(todo, { status: 200, headers: cab });
}

export const DIAS_BORRADOS = 30;
export const GRACIA_BLOB_MS = 60 * 60 * 1000; // no tocar blobs subidos hace menos de 1 hora

// Saca los sha de los {"$blob":"<sha>"} dentro de un texto JSON.
export function shasEn(texto) {
  const out = [];
  if (typeof texto !== 'string') return out;
  const re = /"\$blob"\s*:\s*"([0-9a-f]{64})"/g;
  let m;
  while ((m = re.exec(texto))) out.push(m[1]);
  return out;
}

export async function limpiar(env, cors, ahora) {
  ahora = ahora || Date.now();
  const refs = new Set();
  let ultimaRuta = '';
  for (;;) {
    const res = await env.META.prepare(SQL.vivos).bind(ultimaRuta).all();
    const filas = (res && res.results) || [];
    for (const f of filas) for (const s of shasEn(f.datos)) refs.add(s);
    if (filas.length < 200) break;
    ultimaRuta = filas[filas.length - 1].ruta;
  }
  let blobsBorrados = 0;
  let bytesLiberados = 0;
  let ultimoSha = '';
  for (;;) {
    const res = await env.META.prepare(SQL.blobsPagina).bind(ultimoSha).all();
    const filas = (res && res.results) || [];
    for (const b of filas) {
      if (refs.has(b.sha)) continue;
      if (b.creado && ahora - b.creado < GRACIA_BLOB_MS) continue;
      // Primero el registro en META (así nunca queda un blob registrado y roto), luego las partes.
      await env.META.prepare(SQL.borrarBlobMeta).bind(b.sha).run();
      const DB = env['B' + b.base];
      if (DB) await DB.prepare(SQL.borrarPartes).bind(b.sha).run();
      blobsBorrados++;
      bytesLiberados += b.tam || 0;
    }
    if (filas.length < 200) break;
    ultimoSha = filas[filas.length - 1].sha;
  }
  await env.META.prepare(SQL.vaciarViejos).bind(ahora - DIAS_BORRADOS * 86400000).run();
  return json({ blobsBorrados, bytesLiberados }, 200, cors);
}

// ---------- entrada ----------

export async function manejar(req, env) {
  const url = new URL(req.url);
  const cors = cabecerasCors(req.headers.get('Origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!(await autorizado(req, env))) return err('Llave incorrecta o ausente.', 401, cors);

  const ruta = url.pathname;
  const m = req.method;
  try {
    if (ruta === '/estado' && m === 'GET') return await estado(env, cors);
    if (ruta === '/cambios' && m === 'POST') return await postCambios(req, env, cors);
    if (ruta === '/cambios' && m === 'GET') return await getCambios(url, env, cors);
    if (ruta === '/blobs/faltan' && m === 'POST') return await blobsFaltan(req, env, cors);
    if (ruta === '/limpiar' && m === 'POST') return await limpiar(env, cors);
    const mb = /^\/blob\/([^/]+)$/.exec(ruta);
    if (mb) {
      const sha = mb[1].toLowerCase();
      if (!shaValido(sha)) return err('El sha no es válido (64 caracteres hex).', 400, cors);
      if (m === 'PUT') return await putBlob(req, sha, env, cors);
      if (m === 'GET') return await getBlob(sha, env, cors, false);
      if (m === 'HEAD') return await getBlob(sha, env, cors, true);
    }
    const conocida = ['/estado', '/cambios', '/blobs/faltan', '/limpiar'].includes(ruta) || !!mb;
    return err(conocida ? 'Método no permitido.' : 'No existe esa dirección.', conocida ? 405 : 404, cors);
  } catch (e) {
    return err('Error en el servidor: ' + (e && e.message ? e.message : e), 500, cors);
  }
}

export default {
  fetch(req, env) { return manejar(req, env); },
};
