// Pruebas de pptx-roadmap.js (lógica pura). Uso: node pptx-roadmap.test.js [ruta_salida.pptx]
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const RoadmapPPT = require('./pptx-roadmap.js');
const L = RoadmapPPT.logica;
const SU = require('./setup.js').logica;
const inflar = (b) => new Uint8Array(zlib.inflateRawSync(Buffer.from(b)));
const dec = new TextDecoder('utf-8');

const RUTA_PLANTILLA = path.join(__dirname, 'plantillas', 'roadmap.pptx');
const EJEMPLOS = 'C:\\Users\\Miguel Vega\\AppData\\Local\\Temp\\claude\\s\\870467495984\\scratchpad\\rm\\';
const dataUrl = (f) => 'data:image/png;base64,' + fs.readFileSync(EJEMPLOS + f).toString('base64');
const cuenta = (s, re) => (s.match(re) || []).length;

(async () => {
  /* ---------- puro ---------- */
  assert.strictEqual(L.fechaCorta('2026-12-16'), '16/12/26');
  assert.strictEqual(L.fechaCorta('2027-01-05'), '05/01/27');
  assert.strictEqual(L.fechaCorta(''), '');
  assert.strictEqual(L.escapar('a & <b> "c" \'d\''), 'a &amp; &lt;b&gt; &quot;c&quot; &apos;d&apos;');
  assert.deepStrictEqual(L.aEMU(0.5, 0.5), { x: 6096000, y: 3429000 });
  assert.deepStrictEqual(L.aEMU(0, 1), { x: 0, y: 6858000 });
  assert.strictEqual(L.numeroDe('H12'), '12');
  assert.strictEqual(L.nombreArchivo({ titulo: 'Road Map 75-0041' }), 'Road Map 75-0041.pptx');
  assert.ok(RoadmapPPT.ESTILO.fuente && RoadmapPPT.ESTILO.titulo.tam === 31 && RoadmapPPT.ESTILO.zona.tam === 10);
  ['titulo', 'vista', 'leyenda', 'actualizado'].forEach(k => {
    const p = RoadmapPPT.POS_DEFECTO[k];
    assert.ok(p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 && p.tam > 0, 'POS_DEFECTO.' + k);
  });
  assert.throws(() => L.bytesDeDataUrl('data:image/webp;base64,AAAA'), /no compatible/);
  const ct = L.contentTypes('<?xml version="1.0"?><Types xmlns="x"><Default Extension="xml" ContentType="a"/></Types>', ['png', 'jpeg', 'png']);
  assert.strictEqual(cuenta(ct, /Extension="png"/g), 1);
  assert.ok(/Extension="jpeg"/.test(ct));

  /* ---------- mapa de prueba: 16 cavidades en 2 columnas ---------- */
  const cavidades = [];
  for (let i = 0; i < 16; i++) {
    const col = i < 8 ? 0.2 : 0.65, fila = i % 8;
    cavidades.push({ id: 'c' + (i + 1), etiqueta: 'H' + (i + 1), x: col, y: 0.12 + fila * 0.105, rot: 0, escala: 1 });
  }
  cavidades[2].rot = 90;
  cavidades[5].etiqueta = 'H45';
  const mapa = {
    pn: 'PT00113897-R1', titulo: 'Road Map PT00113897-R1 & <prueba>', vista: 'Vista del molde\nLado fijo', actualizado: '2026-12-16',
    leyenda: 'Zonas 1-16 Cavidades\nZonas 18-29 Manifold\nZona 17 Sprue\n16 cavidades',
    fondo: { src: dataUrl('ejemplo-1.png'), opacidad: 0.35 },
    pieza: { src: dataUrl('ejemplo-2.png'), ancho: 0.08, aspecto: 0.8 },
    estiloCavidad: 'pieza', ladoEtiqueta: 'derecha', cavidades,
    textos: [
      { id: 't1', texto: 'Zona 1\nC1', x: 0.32, y: 0.12, tam: 10 },
      { id: 't2', texto: 'Zona 17\nSprue', x: 0.43, y: 0.5, tam: 10 },
      { id: 't3', texto: 'Zona 18 Manifold', x: 0.55, y: 0.3, tam: 12 },
      { id: 't4', texto: 'Zona 22\nManifold', x: 0.4, y: 0.2, tam: 10 }
    ],
    pos: { titulo: { x: 0.45, y: 0.06, tam: 28 } }, aprobado: null
  };

  const plantilla = new Uint8Array(fs.readFileSync(RUTA_PLANTILLA));
  // la plantilla en blanco no debe traer datos del original
  const ent0 = await SU.leerZip(plantilla, inflar);
  ent0.forEach(e => {
    if (e.dir) return;
    assert.ok(!/75-0041|PT00113897|Road <\/a:t>/.test(dec.decode(e.datos)) || !/\.xml|\.rels/.test(e.ruta), 'dato del original en ' + e.ruta);
    assert.ok(!/^ppt\/media\//.test(e.ruta) && e.ruta !== 'docProps/thumbnail.jpeg', 'media sobrante ' + e.ruta);
  });

  const bytes = await L.armarPptx(plantilla, mapa, inflar);
  const ent = await SU.leerZip(bytes, inflar);
  const por = {}; ent.forEach(e => { if (!e.dir) por[e.ruta] = e.datos; });
  const slide = dec.decode(por['ppt/slides/slide1.xml']);
  const rels = dec.decode(por['ppt/slides/_rels/slide1.xml.rels']);
  const tipos = dec.decode(por['[Content_Types].xml']);

  assert.ok(por['ppt/slideMasters/slideMaster1.xml'] && por['ppt/theme/theme1.xml'] && por['ppt/presentation.xml'], 'faltan partes de la plantilla');
  assert.strictEqual(cuenta(slide, /<p:pic>/g), 17, '16 piezas + 1 fondo');
  assert.strictEqual(cuenta(slide, /<a:alphaModFix amt="35000"\/>/g), 1, 'opacidad del fondo');
  assert.strictEqual(cuenta(slide, /r:embed="rId3"/g), 16, 'todas las piezas usan la misma imagen');
  assert.strictEqual(cuenta(slide, /r:embed="rId2"/g), 1);
  assert.ok(por['ppt/media/image1.png'] && por['ppt/media/image2.png'], 'media');
  assert.ok(!por['ppt/media/image3.png'], 'una sola imagen de pieza en media');
  assert.ok(/<a:t>H45<\/a:t>/.test(slide), 'etiqueta H45');
  assert.ok(/<a:t>H1<\/a:t>/.test(slide) && /<a:t>H16<\/a:t>/.test(slide));
  assert.ok(/rot="5400000"/.test(slide), 'rotación 90');
  assert.strictEqual(cuenta(slide, /rot="/g), 1, 'solo una cavidad girada');
  assert.ok(/<a:t>16\/12\/26<\/a:t>/.test(slide) && /<a:t>Actualizado<\/a:t>/.test(slide), 'fecha corta');
  assert.ok(/Road Map PT00113897-R1 &amp; &lt;prueba&gt;/.test(slide), 'título escapado');
  assert.ok(/<a:t>Zonas 18-29 Manifold<\/a:t>/.test(slide) && /<a:t>Zona 22<\/a:t>/.test(slide));
  assert.ok(/sz="2800"/.test(slide), 'tam del título movido');
  // orden: fondo primero, leyenda y actualizado al final
  assert.ok(slide.indexOf('name="Fondo') < slide.indexOf('name="Título') && slide.indexOf('name="Leyenda') > slide.indexOf('name="Zona') && slide.lastIndexOf('name="Actualizado') > slide.lastIndexOf('name="Leyenda'));
  // ids únicos
  const ids = (slide.match(/<p:cNvPr id="(\d+)"/g) || []).map(s => s.replace(/\D/g, ''));
  assert.strictEqual(new Set(ids).size, ids.length, 'ids repetidos');
  assert.ok(/Extension="png"/.test(tipos), 'Content_Types declara png');
  assert.ok(/Id="rId2"[^>]*media\/image1\.png/.test(rels) && /Id="rId3"[^>]*media\/image2\.png/.test(rels));
  assert.ok(!/75-0041/.test(slide));

  // estilo círculo: sin imagen de pieza, elipses con el número
  const mc = Object.assign({}, mapa, { estiloCavidad: 'circulo', fondo: { src: null, opacidad: 0.3 } });
  const b2 = await L.armarPptx(plantilla, mc, inflar);
  const e2 = await SU.leerZip(b2, inflar), s2 = dec.decode(e2.find(e => e.ruta === 'ppt/slides/slide1.xml').datos);
  assert.strictEqual(cuenta(s2, /<p:pic>/g), 0);
  assert.strictEqual(cuenta(s2, /prst="ellipse"/g), 16);
  assert.ok(!e2.some(e => /^ppt\/media\//.test(e.ruta)), 'sin media en modo círculo sin fondo');

  if (process.argv[2]) { fs.writeFileSync(process.argv[2], Buffer.from(bytes)); console.log('escrito', process.argv[2], bytes.length, 'bytes'); }
  console.log('pptx-roadmap: todas las pruebas pasaron');
})().catch(e => { console.error(e); process.exit(1); });
