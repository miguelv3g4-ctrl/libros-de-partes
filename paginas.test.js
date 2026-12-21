// Pruebas del reparto en páginas con un documento de mentira (cada pieza tiene un alto): node paginas.test.js
'use strict';
const assert = require('assert'), P = require('./paginas.js');
class N {
  constructor(tag, cls, alto, hijos, txt) { this.tagName = tag; this.className = cls || ''; this.alto = alto || 0; this.childNodes = []; this.txt = txt || ''; this.parentNode = null; (hijos || []).forEach(h => this.appendChild(h)); }
  get children() { return this.childNodes; } get firstChild() { return this.childNodes[0] || null; }
  get nextSibling() { const l = this.parentNode ? this.parentNode.childNodes : []; return l[l.indexOf(this) + 1] || null; }
  removeChild(k) { const i = this.childNodes.indexOf(k); assert(i >= 0); this.childNodes.splice(i, 1); k.parentNode = null; return k; }
  insertBefore(k, s) { if (k.parentNode) k.parentNode.removeChild(k); const i = s ? this.childNodes.indexOf(s) : this.childNodes.length; this.childNodes.splice(i, 0, k); k.parentNode = this; return k; }
  appendChild(k) { return this.insertBefore(k, null); }
  cloneNode(h) { return new N(this.tagName, this.className, this.alto, h ? this.childNodes.map(c => c.cloneNode(true)) : [], h ? this.txt : ''); }
  get textContent() { return this.txt; } set textContent(t) { this.txt = t; }
  get H() { return this.tagName === 'TR' ? this.alto : this.alto + this.childNodes.reduce((a, c) => a + c.H, 0) + (this.txt ? Math.ceil(this.txt.split(' ').length / 10) * 20 : 0); }
}
const fila = (id, a) => new N('TR', '', a, [new N('TD', '', 0, [], id)]), cab = () => new N('TR', '', 30, [new N('TH', '', 0, [], 'Etapa')]);
const tabla = (n, a) => new N('TABLE', '', 0, [new N('TBODY', '', 0, [cab()].concat(Array.from({ length: n }, (_, i) => fila('f' + i, a))))]);
const li = t => new N('LI', '', 0, [], t);
function correr(grupos, H) {
  const pags = [];
  P.repartir({
    grupos, nueva: g => { const p = new N('SECTION', '', 0); p.g = g; pags.push(p); return p; },
    poner: (p, s, c) => { const cu = new N('DIV', 'tjc', 0, c ? [] : s.piezas()), t = new N('DIV', 'tj', 90, [cu]); t.sec = s; p.appendChild(t); return { tarjeta: t, cuerpo: cu }; },
    mover: (t, p) => p.appendChild(t), cabe: p => p.H <= H, ajustar: p => { if (p.H > H) p.chica = true; }
  });
  return pags;
}
const textos = (n, tag) => (n.tagName === tag ? [n] : []).concat(...n.childNodes.map(c => textos(c, tag)));

// una tabla larga se reparte por filas: nada se pierde, nada se repite, y cada página lleva su encabezado
let pg = correr([{ secs: [{ piezas: () => [tabla(23, 60)] }] }], 500);
assert(pg.length > 3); assert(pg.every(p => p.H <= 500 && !p.chica));
assert.deepStrictEqual([].concat(...pg.map(p => textos(p, 'TD').map(x => x.txt))), Array.from({ length: 23 }, (_, i) => 'f' + i));
assert(pg.every(p => textos(p, 'TH').length === 1));
// lo que cabe se queda en una página; la tarjeta que ya no cabe pasa entera a la siguiente
pg = correr([{ secs: [{ piezas: () => [tabla(2, 60)] }, { piezas: () => [tabla(2, 60)] }] }, { secs: [{ piezas: () => [li('x')] }] }], 500);
assert.deepStrictEqual(pg.map(p => p.g), [0, 1]); assert.strictEqual(pg[0].childNodes.length, 2);
pg = correr([{ secs: [{ piezas: () => [tabla(3, 60)] }, { piezas: () => [tabla(5, 60)] }] }], 500);
assert.deepStrictEqual(pg.map(p => p.childNodes.length), [1, 1]); assert.strictEqual(textos(pg[1], 'TR').length, 6);
// varias piezas en la tarjeta (franja, casillas y tabla) y listas dentro de su recuadro
pg = correr([{ secs: [{ piezas: () => [new N('DIV', 'gen', 0, [1, 2, 3].map(i => new N('DIV', 'p', 50, [], 'g' + i))), tabla(9, 60)] }] }], 500);
assert(pg.length >= 2 && pg.every(p => p.H <= 500)); assert.strictEqual([].concat(...pg.map(p => textos(p, 'TD'))).length, 9);
pg = correr([{ secs: [{ piezas: () => [new N('DIV', 'nt', 10, [new N('UL', '', 0, Array.from({ length: 40 }, (_, i) => li('nota ' + i)))])] }] }], 400);
assert(pg.every(p => p.H <= 400)); assert.deepStrictEqual([].concat(...pg.map(p => textos(p, 'LI').map(x => x.txt))), Array.from({ length: 40 }, (_, i) => 'nota ' + i));
// un texto larguísimo se parte por palabras sin perder ninguna
const largo = Array.from({ length: 700 }, (_, i) => 'p' + i).join(' ');
pg = correr([{ secs: [{ piezas: () => [new N('DIV', 'rs', 10, [], largo)] }] }], 400);
assert(pg.length > 2 && pg.every(p => p.H <= 400)); assert.strictEqual([].concat(...pg.map(p => textos(p, 'DIV').filter(x => x.className === 'rs').map(x => x.txt))).join(' '), largo);
// una fila más alta que la página no se puede partir: se achica la letra de esa página, y las demás filas siguen completas
pg = correr([{ secs: [{ piezas: () => [new N('TABLE', '', 0, [new N('TBODY', '', 0, [cab(), fila('a', 60), fila('gigante', 900), fila('b', 60)])])] }] }], 500);
assert.deepStrictEqual([].concat(...pg.map(p => textos(p, 'TD').map(x => x.txt))), ['a', 'gigante', 'b']); assert(pg.some(p => p.chica)); assert(pg.filter(p => !p.chica).every(p => p.H <= 500));
// la letra solo se achica si con eso salen menos páginas
assert.strictEqual(P.mejorEscala(() => 4), 1); assert.strictEqual(P.mejorEscala(z => z > 0.9 ? 5 : 4), 0.86); assert.strictEqual(P.mejorEscala(z => z === 1 ? 5 : 4), 0.93);
console.log('paginas: ok');
