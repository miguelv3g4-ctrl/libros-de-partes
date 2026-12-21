const assert = require('assert'), fs = require('fs');
const L = require('./oscuro.js').logica;
const sinIslas = s => s.replace(/:not\(:where\([^{]*?\)\)(?=[\s,{:]|$)/g, '');
const lum = s => { const c = L.leer(s); return (c.r + c.g + c.b) / 765; };
// colores: lo blanco se oscurece, la letra se aclara, el amarillo del Set-Up sigue amarillo, los botones azules quedan igual
assert(lum(sinIslas(L.oscurecer('.a{background:#fff}')).match(/rgb\([^)]*\)/)[0]) < 0.2);
assert(lum(sinIslas(L.oscurecer('.a{color:#1f2430}')).match(/rgb\([^)]*\)/)[0]) > 0.8);
const am = L.fondo(L.leer('#FFF7B0')); assert(am.r > 190 && am.g > 180 && am.b < 130);
assert.deepStrictEqual(L.fondo(L.leer('#2F6FED')), L.leer('#2F6FED'));
// casilla amarilla: la letra se queda oscura
assert(/color:#1f2430/.test(L.oscurecer('.su-in{background:#FFF7B0;color:#1f2430}')));
// selectores: comas, pseudo-elementos, :root, reglas anidadas; se saltan animaciones, impresión y lo ya escrito a mano
assert.strictEqual(L.selector(':root'), 'html.oscuro');
assert(/^html\.oscuro \.x:not\(:where\(.*\)\)::after$/.test(L.selector('.x::after')));
const r = L.oscurecer('/* c */@keyframes g{from{color:#000}}@media print{.p{color:#000}}@media (max-width:9px){.m,.n{color:#000}}html.oscuro .q{color:#fff}.k::before{content:"}";background:#fff}.r{margin:0}');
assert(!/keyframes|\.p\b|\.q\b|\.r\b/.test(r)); assert(/@media \(max-width:9px\)\{html\.oscuro \.m/.test(r)); assert(/\.k:not/.test(r));
let d = 0; for (const c of r) { if (c === '{') d++; if (c === '}') d--; } assert.strictEqual(d, 0);
// una regla que no cambia de color también se repite: si no, la de más arriba la taparía
assert(/\.b\.az[^{]*\{background:#2f6fed;?\}|\.b\.az[^{]*\{background:rgb\(47,111,237\)/.test(L.oscurecer('.b{background:#fff}.b.az{background:#2f6fed}')));
// index.html y la ficha del protocolo: letra legible en todas las reglas que la definen
const ix = fs.readFileSync(__dirname + '/index.html', 'utf8');
const css = [...ix.matchAll(/<style>([\s\S]*?)<\/style>/g)][0][1], ficha = eval(ix.match(/const FICHA_CSS = ([\s\S]*?);\n/)[1]);
const carta = L.leer('#1f2228'), islas = L.ISLAS.split(',').filter(x => x.length > 4);
let n = 0;
[css, ficha].forEach(t => {
  for (const m of sinIslas(L.oscurecer(t)).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (islas.some(i => m[1].includes(i))) continue;
    const g = p => { const x = m[2].split(';').filter(y => y.startsWith(p + ':')).pop(); const c = x && x.match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/i); return c ? L.leer(c[0]) : null; };
    const k = g('color'); let b = g('background') || carta; if (!k) continue;
    b = { r: b.r * b.a + carta.r * (1 - b.a), g: b.g * b.a + carta.g * (1 - b.a), b: b.b * b.a + carta.b * (1 - b.a) };
    n++; assert(L.contraste(k, b) >= 4, 'poco contraste: ' + m[1].slice(0, 80) + ' ' + m[2]);
  }
});
assert(n > 40);
assert(ix.indexOf('oscuro.js') < ix.indexOf('gestos.js')); assert(/'oscuro\.js'/.test(fs.readFileSync(__dirname + '/sw.js', 'utf8')));
console.log('oscuro.test.js: todo bien (' + n + ' reglas con letra)');
