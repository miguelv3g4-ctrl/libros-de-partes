/* Pruebas de flujo.js:  node flujo.test.js */
const F = require('./flujo.js');
let fallos = 0;
function ok(c, m) { if (!c) { fallos++; console.log('FALLA: ' + m); } else console.log('ok: ' + m); }
const medir = (t, tam) => t.length * tam * 0.5;          // cada letra mide media letra de alto
const W = 1240, mg = { der: 48, pie: 48, alto: 1754 };
const palabras = n => Array.from({ length: n }, (_, i) => 'palabra' + i).join(' ');

// 1. foto a la derecha: las líneas se acortan junto a la foto y vuelven al ancho completo debajo
{
  const b = { texto: palabras(80), x: 48, y: 200, w: 1144, tam: 26 };
  const foto = { x: 800, y: 200, w: 392, h: 200 };
  const r = F.fluirBloque(b, [foto], W, mg, medir);
  const junto = r.lineas.filter(l => l.y < 200 + 200 - 32);
  const debajo = r.lineas.filter(l => l.y >= 200 + 200 + 20);
  ok(junto.length > 0 && junto.every(l => l.x + l.w <= 800 - 14 + 0.5), 'foto a la derecha: líneas junto a la foto terminan antes de la foto');
  const maxJunto = Math.max(...junto.map(l => l.w)), maxDebajo = Math.max(...debajo.map(l => l.w));
  ok(debajo.length > 0 && maxDebajo > maxJunto + 100, 'foto a la derecha: debajo vuelve al ancho completo');
}
// 2. foto en medio: el texto sigue del otro lado
{
  const b = { texto: palabras(60), x: 48, y: 200, w: 1144, tam: 26 };
  const foto = { x: 500, y: 200, w: 300, h: 150 };
  const r = F.fluirBloque(b, [foto], W, mg, medir);
  const mismaFranja = r.lineas.filter(l => l.y === 200);
  ok(mismaFranja.length === 2, 'foto en medio: la primera franja tiene dos tramos (izquierda y derecha)');
  ok(mismaFranja[1].x >= 800 + 14 - 0.5, 'foto en medio: continúa del otro lado de la foto');
}
// 3. salto \n
{
  const r = F.fluirBloque({ texto: 'uno dos\ntres', x: 48, y: 200, w: 1144, tam: 26 }, [], W, mg, medir);
  ok(r.lineas.length === 2 && r.lineas[0].texto === 'uno dos' && r.lineas[1].texto === 'tres', 'salto de línea respetado');
  ok(r.lineas[1].y > r.lineas[0].y, 'la segunda línea queda debajo');
}
// 4. palabra más larga que el tramo
{
  const larga = 'x'.repeat(200);
  const r = F.fluirBloque({ texto: 'hola ' + larga, x: 48, y: 200, w: 300, tam: 26 }, [], W, mg, medir);
  ok(r.lineas.length >= 3 && r.lineas.every(l => l.w <= 300 + 0.5), 'palabra larga partida sin pasarse del tramo');
  ok(r.lineas.map(l => l.texto).join('').replace(/hola/, '').length === 200, 'no se pierde ninguna letra');
}
// 5. palabras con posición en el texto
{
  const t = 'uno dos tres';
  const r = F.fluirBloque({ texto: t, x: 48, y: 200, w: 1144, tam: 26 }, [], W, mg, medir);
  const p = r.palabras[1];
  ok(t.slice(p.ini, p.fin) === 'dos', 'cada palabra guarda su posición en el texto');
  ok(F.quitarRangos(t, [{ ini: p.ini, fin: p.fin }]) === 'uno tres', 'quitar una palabra limpia los espacios');
}
// 6. el encabezado y el pie
{
  const enc = { x: 0, y: 0, w: W, h: 120, m: 0 };
  const r = F.fluirBloque({ texto: 'hola', x: 48, y: 50, w: 600, tam: 26 }, [enc], W, mg, medir);
  ok(r.lineas[0].y >= 120, 'el texto no se escribe sobre el encabezado');
  const largo = F.fluirBloque({ texto: palabras(600), x: 48, y: 200, w: 1144, tam: 26 }, [], W, mg, medir);
  ok(largo.desborde && largo.lineas.some(l => l.fuera), 'el texto que pasa del pie se marca como sobrante');
}
// 6b. el límite inferior sigue el largo de la hoja (hoja.alto - 48): en una hoja larga no hay sobrante
{
  const largo = F.fluirBloque({ texto: palabras(600), x: 48, y: 200, w: 1144, tam: 26 }, [], W, { der: 48, pie: 48, alto: 6000 }, medir);
  ok(!largo.desborde && largo.lineas.every(l => !l.fuera), 'hoja de 6000 de alto: el texto no marca sobrante');
  const corta = F.fluirBloque({ texto: palabras(600), x: 48, y: 200, w: 1144, tam: 26 }, [], W, { der: 48, pie: 48, alto: 1754 }, medir);
  ok(corta.lineas.filter(l => l.fuera).every(l => l.y + corta.alto1 > 1754 - 48), 'el límite inferior es alto - 48');
}
// 7. agrupar y anexar
{
  const bl = [{ id: 'a', x: 100, w: 800, refs: [{ x: 100, y: 300, w: 400, alto: 50 }] }];
  const d1 = F.decidirAnexo(bl, 520, 305, 50);
  ok(d1 && d1.modo === 'espacio', 'misma línea, a la derecha: se agrega con espacio');
  const d2 = F.decidirAnexo(bl, 100, 365, 50);
  ok(d2 && d2.modo === 'parrafo', 'renglón nuevo en la misma X: párrafo nuevo');
  const d3 = F.decidirAnexo(bl, 240, 365, 50);
  ok(d3 && d3.modo === 'linea', 'renglón nuevo más a la derecha: salto de línea');
  ok(F.decidirAnexo(bl, 100, 700, 50) === null, 'lejos hacia abajo: bloque nuevo');
  ok(F.decidirAnexo(bl, 1200, 305, 50) === null, 'fuera del ancho del bloque: bloque nuevo');
  ok(F.unirTexto('hola', 'mundo', 'espacio') === 'hola mundo' && F.unirTexto('hola', 'mundo', 'linea') === 'hola\nmundo', 'unirTexto');
  const bb = { x0: 100, y0: 100, x1: 500, y1: 150 };
  ok(F.lejos(bb, 40, [200, 300]) && !F.lejos(bb, 40, [200, 200]) && F.lejos(bb, 40, [1000, 120]), 'regla de grupo lejano (3 altos en Y, 400 en X)');
  ok(F.tamDeEscritura(60) === 27 && F.tamDeEscritura(200) === 34 && F.tamDeEscritura(20) === 22 && F.tamDeEscritura(0) === 26, 'tamaño de letra acotado');
  ok(!F.textoValido('') && !F.textoValido('--') && !F.textoValido('No hay texto visible') && F.textoValido('Hola'), 'filtro de texto vacío');
  const circ = []; for (let a = 0; a <= 360; a += 15) circ.push([300 + 150 * Math.cos(a * Math.PI / 180), 200 + 60 * Math.sin(a * Math.PI / 180)]);
  circ[circ.length - 1] = [circ[0][0] + 3, circ[0][1] + 2];
  ok(F.lazoCerrado(circ), 'círculo cerrado es lazo');
  ok(!F.lazoCerrado(circ.slice(0, 18)), 'medio círculo no es lazo');
  ok(!F.lazoCerrado([[0, 0], [100, 0], [200, 0], [300, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1]]), 'raya no es lazo');
  const dentro = { puntos: [[250, 190], [300, 200], [350, 210]] }, fuera = { puntos: [[700, 190], [750, 200]] }, mitad = { puntos: [[300, 200], [320, 200], [800, 200], [820, 200]] };
  const en = F.encerrados(circ, [dentro, fuera, mitad]);
  ok(en.length === 1 && en[0] === dentro, 'encierra solo lo que está dentro (>=90%)');
  const pal = [{ x: 100, y: 100, w: 60, h: 30, ini: 0, fin: 4 }, { x: 170, y: 100, w: 80, h: 30, ini: 5, fin: 10 }, { x: 260, y: 100, w: 50, h: 30, ini: 11, fin: 15 }];
  const rd = F.palabrasRayadas([[300, 116], [200, 115], [110, 117]], pal);
  ok(rd.length === 3 || rd.length === 2, 'raya de derecha a izquierda cruza palabras: ' + rd.length);
  ok(F.palabrasRayadas([[110, 115], [200, 115], [300, 115]], pal).length === 0, 'de izquierda a derecha no borra texto');
  ok(F.palabrasRayadas([[300, 150], [100, 150]], pal).length === 0, 'raya fuera de la franja no borra');
  ok(F.palabrasRayadas([[200, 115], [175, 115]], pal).length === 0, 'raya corta (<30) no borra');
  const r2 = F.palabrasRayadas([[255, 115], [172, 115]], pal);
  ok(r2.length === 1 && r2[0].ini === 5, 'solo la palabra cubierta');
}
console.log(fallos ? fallos + ' fallas' : 'TODAS LAS PRUEBAS PASARON');
process.exit(fallos ? 1 : 0);
