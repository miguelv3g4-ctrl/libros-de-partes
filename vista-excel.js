// Vista en imagen del Excel de la Hoja de Set-Up (para la Bitácora). JS puro, sin dependencias.
// VistaExcel.modelo(entradasZip)  PURO (Node y navegador): arma el modelo de la hoja 1 del xlsx.
// VistaExcel.dibujar(modelo, opc) navegador: dibuja en un canvas. VistaExcel.jpeg(bytesXlsx, inflar, opc) -> Promise<dataURL jpeg>.
(function (global) {
  'use strict';
  var EMU_PX = 9525, MAX_ALTO = 16000, MAX_AREA = 16000000;
  var PALETA_IDX = { 0: '000000', 1: 'FFFFFF', 2: 'FF0000', 3: '00FF00', 4: '0000FF', 5: 'FFFF00', 6: 'FF00FF', 7: '00FFFF', 8: '000000', 9: 'FFFFFF', 10: 'FF0000', 11: '00FF00', 12: '0000FF', 13: 'FFFF00', 14: 'FF00FF', 15: '00FFFF', 16: '800000', 17: '008000', 18: '000080', 19: '808000', 20: '800080', 21: '008080', 22: 'C0C0C0', 23: '808080', 43: 'FFFFCC', 44: 'CCFFFF', 45: 'FFCCCC', 46: 'FFFF99', 47: 'CCCCFF', 48: 'CC99FF', 49: 'FFCC99', 50: '3366FF', 51: '33CCCC', 52: '99CC00', 53: 'FFCC00', 54: 'FF9900', 55: 'FF6600', 56: '666699', 57: '969696', 58: '003366', 59: '339966', 60: '003300', 61: '333300', 62: '993300', 63: '993366', 64: '000000' };

  function txt(d) { return typeof d === 'string' ? d : new TextDecoder('utf-8').decode(d); }
  function desesc(s) { return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); }).replace(/&#x([0-9a-f]+);/gi, function (m, n) { return String.fromCharCode(parseInt(n, 16)); }).replace(/&amp;/g, '&'); }
  function attr(tag, nombre) { var m = new RegExp('(?:^|[\\s<])' + nombre + '="([^"]*)"').exec(tag); return m ? desesc(m[1]) : null; }
  function colNum(c) { var v = 0; for (var i = 0; i < c.length; i++) v = v * 26 + c.charCodeAt(i) - 64; return v; }
  function refDe(ref) { var m = /^([A-Z]+)(\d+)$/.exec(ref); return m ? { c: colNum(m[1]), r: +m[2] } : null; }
  function textoSi(x) { var out = '', re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, m; while ((m = re.exec(x))) out += desesc(m[1]); return out; }

  /* ---- colores ---- */
  function aHex(rgb) { return rgb ? '#' + rgb.slice(-6) : null; }
  function aplicarTinte(hex, tint) {
    if (!tint) return hex;
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    var mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      var rr = r / 255, gg = g / 255, bb = b / 255;
      if (mx === rr) h = (gg - bb) / d + (gg < bb ? 6 : 0); else if (mx === gg) h = (bb - rr) / d + 2; else h = (rr - gg) / d + 4;
      h /= 6;
    }
    l = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint;
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }
    var R, G, B;
    if (!s) R = G = B = l; else { var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; R = f(p, q, h + 1 / 3); G = f(p, q, h); B = f(p, q, h - 1 / 3); }
    function x(v) { var n = Math.max(0, Math.min(255, Math.round(v * 255))).toString(16); return n.length < 2 ? '0' + n : n; }
    return '#' + x(R) + x(G) + x(B);
  }
  function colorDe(tag, tema) {
    if (!tag) return null;
    var rgb = attr(tag, 'rgb'), th = attr(tag, 'theme'), ix = attr(tag, 'indexed'), tint = parseFloat(attr(tag, 'tint') || '0') || 0;
    if (rgb) return aHex(rgb);
    if (th != null && tema && tema[+th]) return aplicarTinte('#' + tema[+th], tint);
    if (ix != null && PALETA_IDX[+ix]) return '#' + PALETA_IDX[+ix];
    return null;
  }
  function leerTema(xml) {
    if (!xml) return null;
    var cs = /<a:clrScheme[\s\S]*?<\/a:clrScheme>/.exec(xml); if (!cs) return null;
    var orden = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'], out = [];
    orden.forEach(function (n) {
      var m = new RegExp('<a:' + n + '>([\\s\\S]*?)</a:' + n + '>').exec(cs[0]), v = null;
      if (m) { var a = /(?:lastClr|val)="([0-9A-Fa-f]{6})"/.exec(m[1]); v = a ? a[1] : null; }
      out.push(v);
    });
    return out;
  }

  /* ---- estilos ---- */
  function bloques(xml, etiqueta, hijo) {
    var m = new RegExp('<' + etiqueta + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + etiqueta + '>').exec(xml); if (!m) return [];
    var out = [], re = new RegExp('<' + hijo + '(?:\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</' + hijo + '>)', 'g'), x;
    while ((x = re.exec(m[1]))) out.push({ tag: x[0], cuerpo: x[1] || '' });
    return out;
  }
  var FMT_FECHA = { 14: 1, 15: 1, 16: 1, 17: 1, 22: 1 };
  function esFechaFmt(id, codigo) {
    if (FMT_FECHA[id]) return true;
    if (!codigo) return false;
    var c = codigo.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '');
    return /[dmyh]/i.test(c) && /[dy]/i.test(c);
  }
  function leerEstilos(xml, tema) {
    var fuentes = bloques(xml, 'fonts', 'font').map(function (f) {
      var sz = /<sz val="([\d.]+)"/.exec(f.cuerpo), nm = /<name val="([^"]*)"/.exec(f.cuerpo), col = /<color\b[^>]*>/.exec(f.cuerpo);
      return { b: /<b(?:\s[^>]*)?\/?>/.test(f.cuerpo) && !/<b val="0"/.test(f.cuerpo), i: /<i(?:\s[^>]*)?\/?>/.test(f.cuerpo) && !/<i val="0"/.test(f.cuerpo), sz: sz ? +sz[1] : 10, name: nm ? desesc(nm[1]) : 'Arial', color: colorDe(col && col[0], tema) || '#000000' };
    });
    var rellenos = bloques(xml, 'fills', 'fill').map(function (f) {
      if (/patternType="none"/.test(f.cuerpo) || /patternType="gray125"/.test(f.cuerpo)) return null;
      var fg = /<fgColor\b[^>]*>/.exec(f.cuerpo); return fg ? colorDe(fg[0], tema) : null;
    });
    var bordes = bloques(xml, 'borders', 'border').map(function (b) {
      var o = {};
      ['left', 'right', 'top', 'bottom'].forEach(function (lado) {
        var m = new RegExp('<' + lado + '(?:\\s([^>]*?))?(?:/>|>([\\s\\S]*?)</' + lado + '>)').exec(b.cuerpo);
        var st = m && m[1] ? attr(' ' + m[1], 'style') : null;
        if (!st || st === 'none') { o[lado] = null; return; }
        var col = m[2] ? /<color\b[^>]*>/.exec(m[2]) : null;
        o[lado] = { w: (st === 'medium' || st === 'mediumDashed' || st === 'mediumDashDot') ? 2 : (st === 'thick' || st === 'double') ? 3 : 1, color: colorDe(col && col[0], tema) || '#000000' };
      });
      return o;
    });
    var fmts = {}; bloques(xml, 'numFmts', 'numFmt').forEach(function (n) { fmts[attr(n.tag, 'numFmtId')] = attr(n.tag, 'formatCode'); });
    var xfs = bloques(xml, 'cellXfs', 'xf').map(function (x) {
      var al = /<alignment\b[^>]*>/.exec(x.cuerpo), idf = +(attr(x.tag, 'numFmtId') || 0);
      return {
        fill: rellenos[+(attr(x.tag, 'fillId') || 0)] || null, font: fuentes[+(attr(x.tag, 'fontId') || 0)] || { b: false, i: false, sz: 10, name: 'Arial', color: '#000000' },
        border: bordes[+(attr(x.tag, 'borderId') || 0)] || null, h: al ? attr(al[0], 'horizontal') : null, v: al ? attr(al[0], 'vertical') : null,
        wrap: !!(al && attr(al[0], 'wrapText') === '1') || !!(al && attr(al[0], 'wrapText') === 'true'), fecha: esFechaFmt(idf, fmts[idf])
      };
    });
    return xfs;
  }

  /* ---- dibujo ---- */
  function leerImagenes(entr, sheetXml) {
    var dib = entr['xl/drawings/drawing1.xml'], rels = entr['xl/drawings/_rels/drawing1.xml.rels'], out = [];
    if (!dib || !rels) return out;
    var xml = txt(dib), rx = txt(rels), mapa = {};
    var re = /<Relationship\b[^>]*>/g, m;
    while ((m = re.exec(rx))) { var id = attr(m[0], 'Id'), t = attr(m[0], 'Target'); if (id && t) mapa[id] = t.indexOf('/xl/') === 0 ? t.slice(1) : 'xl/' + t.replace(/^\.\.\//, ''); }
    var ra = /<xdr:(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:\1>/g, a;
    function num(s, e) { var x = new RegExp('<xdr:' + e + '>(-?\\d+)</xdr:' + e + '>').exec(s); return x ? +x[1] : 0; }
    while ((a = ra.exec(xml))) {
      var s = a[0]; if (s.indexOf('<xdr:pic') < 0) continue;
      var emb = /r:embed="([^"]+)"/.exec(s); if (!emb || !mapa[emb[1]]) continue;
      var ruta = mapa[emb[1]]; if (!entr[ruta]) continue;
      var f = /<xdr:from>([\s\S]*?)<\/xdr:from>/.exec(s), t2 = /<xdr:to>([\s\S]*?)<\/xdr:to>/.exec(s);
      if (!f) continue;
      var xf = /<a:xfrm\b([^>]*)>[\s\S]*?<a:ext cx="(\d+)" cy="(\d+)"/.exec(s), sr = /<a:srcRect\b[^>]*>/.exec(s), ext = /<xdr:ext cx="(\d+)" cy="(\d+)"/.exec(s);
      var img = {
        ruta: ruta, datos: entr[ruta],
        c: num(f[1], 'col'), cOff: num(f[1], 'colOff') / EMU_PX, r: num(f[1], 'row'), rOff: num(f[1], 'rowOff') / EMU_PX,
        rot: xf ? (+(attr(' ' + xf[1], 'rot') || 0)) / 60000 : 0,
        crop: sr ? { l: +(attr(sr[0], 'l') || 0) / 100000, t: +(attr(sr[0], 't') || 0) / 100000, r: +(attr(sr[0], 'r') || 0) / 100000, b: +(attr(sr[0], 'b') || 0) / 100000 } : null
      };
      if (a[1] === 'twoCellAnchor' && t2) img.to = { c: num(t2[1], 'col'), cOff: num(t2[1], 'colOff') / EMU_PX, r: num(t2[1], 'row'), rOff: num(t2[1], 'rowOff') / EMU_PX };
      if (xf) img.ext = { w: +xf[2] / EMU_PX, h: +xf[3] / EMU_PX };
      else if (ext) img.ext = { w: +ext[1] / EMU_PX, h: +ext[2] / EMU_PX };
      if (!img.to && !img.ext) continue;
      out.push(img);
    }
    return out;
  }

  // entradasZip: [{ruta, datos}] -> modelo de la hoja 1
  function modelo(entradasZip) {
    var entr = {}; (entradasZip || []).forEach(function (e) { if (e && e.datos) entr[e.ruta] = e.datos; });
    if (!entr['xl/worksheets/sheet1.xml']) throw new Error('No se encontró la hoja 1 del Excel');
    var hoja = txt(entr['xl/worksheets/sheet1.xml']);
    var tema = leerTema(entr['xl/theme/theme1.xml'] ? txt(entr['xl/theme/theme1.xml']) : null);
    var estilos = entr['xl/styles.xml'] ? leerEstilos(txt(entr['xl/styles.xml']), tema) : [];
    var compartidas = [];
    if (entr['xl/sharedStrings.xml']) { var rs = /<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g, ms, sx = txt(entr['xl/sharedStrings.xml']); while ((ms = rs.exec(sx))) compartidas.push(ms[1] ? textoSi(ms[1]) : ''); }

    var fmt = /<sheetFormatPr\b[^>]*>/.exec(hoja), dcw = fmt && attr(fmt[0], 'defaultColWidth'), drh = fmt && attr(fmt[0], 'defaultRowHeight');
    var anchoDef = (dcw ? +dcw : 8.43) * 7 + 5, altoDef = (drh ? +drh : 15) * 4 / 3;
    var anchos = {}, altos = {}, ocultasC = {}, ocultasF = {}, m;
    var rc = /<col\b[^>]*>/g;
    while ((m = rc.exec(hoja))) {
      var mi = +attr(m[0], 'min'), ma = Math.min(+attr(m[0], 'max'), 300), w = attr(m[0], 'width'), oc = attr(m[0], 'hidden') === '1';
      for (var ci = mi; ci <= ma; ci++) { if (w != null) anchos[ci] = +w * 7 + 5; if (oc) ocultasC[ci] = 1; }
    }
    var celdas = {}, maxR = 0, maxC = 0;
    var rr = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
    while ((m = rr.exec(hoja))) {
      var rn = +attr(m[1], 'r'), ht = attr(m[1], 'ht');
      if (ht != null) altos[rn] = +ht * 4 / 3;
      if (attr(m[1], 'hidden') === '1') ocultasF[rn] = 1;
      if (!m[2]) continue;
      var rcel = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, cm;
      while ((cm = rcel.exec(m[2]))) {
        var ref = refDe(attr(cm[1], 'r') || ''); if (!ref) continue;
        var t = attr(cm[1], 't'), s = +(attr(cm[1], 's') || 0), cuerpo = cm[2] || '', v = '', num = false;
        if (t === 'inlineStr') { var is = /<is>([\s\S]*?)<\/is>/.exec(cuerpo); v = is ? textoSi(is[1]) : ''; }
        else {
          var vv = /<v>([\s\S]*?)<\/v>/.exec(cuerpo);
          if (vv) {
            if (t === 's') v = compartidas[+vv[1]] || '';
            else if (t === 'str' || t === 'e') v = desesc(vv[1]);
            else if (t === 'b') v = vv[1] === '1' ? 'VERDADERO' : 'FALSO';
            else { v = vv[1]; num = true; }
          }
        }
        var est = estilos[s] || null;
        var tieneBorde = est && est.border && (est.border.left || est.border.right || est.border.top || est.border.bottom);
        if (v === '' && !tieneBorde && !(est && est.fill)) continue;
        celdas[ref.r + ',' + ref.c] = { r: ref.r, c: ref.c, v: v, s: s, num: num };
        if (v !== '' || tieneBorde) { if (ref.r > maxR) maxR = ref.r; if (ref.c > maxC) maxC = ref.c; }
      }
    }
    var dim = /<dimension ref="([A-Z]+\d+)(?::([A-Z]+\d+))?"/.exec(hoja);
    if (!maxR && dim) { var d2 = refDe(dim[2] || dim[1]); if (d2) { maxR = d2.r; maxC = d2.c; } }
    var merges = [], rm = /<mergeCell\b[^>]*>/g;
    while ((m = rm.exec(hoja))) {
      var pr = (attr(m[0], 'ref') || '').split(':'), a1 = refDe(pr[0]), a2 = refDe(pr[1] || pr[0]);
      if (a1 && a2) merges.push({ r1: a1.r, c1: a1.c, r2: a2.r, c2: a2.c });
    }
    var imagenes = leerImagenes(entr, hoja);
    imagenes.forEach(function (im) { var c2 = im.to ? im.to.c + 1 : im.c + 1, r2 = im.to ? im.to.r + 1 : im.r + 1; if (c2 > maxC) maxC = c2; if (r2 > maxR) maxR = r2; });
    if (dim) { var d3 = refDe(dim[2] || dim[1]); if (d3) { if (d3.r > maxR) maxR = d3.r; if (d3.c > maxC) maxC = d3.c; } }
    merges.forEach(function (g) { if (g.r1 <= maxR && g.c1 <= maxC) { if (g.r2 > maxR) maxR = g.r2; if (g.c2 > maxC) maxC = g.c2; } });

    var colX = [0], rowY = [0], i;
    for (i = 1; i <= maxC; i++) colX.push(colX[i - 1] + (ocultasC[i] ? 0 : (anchos[i] != null ? anchos[i] : anchoDef)));
    for (i = 1; i <= maxR; i++) rowY.push(rowY[i - 1] + (ocultasF[i] ? 0 : (altos[i] != null ? altos[i] : altoDef)));
    // colX[k] = inicio (px) de la columna k+1 (k desde 0); colX[maxC] = ancho total
    return { ncols: maxC, nfilas: maxR, colX: colX, rowY: rowY, ancho: colX[maxC], alto: rowY[maxR], celdas: celdas, merges: merges, estilos: estilos, imagenes: imagenes };
  }

  /* ---- navegador: canvas ---- */
  function aFecha(serial) {
    var d = new Date(Math.round((serial - 25569) * 86400000)), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getUTCDate()) + '/' + p(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
  }
  function textoCelda(c, est) {
    if (!c.num) return c.v;
    var n = parseFloat(c.v); if (!isFinite(n)) return c.v;
    if (est && est.fecha) return aFecha(n);
    return String(+n.toPrecision(10));
  }
  function mimeDe(ruta) { var e = (ruta.split('.').pop() || '').toLowerCase(); return e === 'jpg' || e === 'jpeg' ? 'image/jpeg' : e === 'gif' ? 'image/gif' : e === 'svg' ? 'image/svg+xml' : 'image/png'; }
  function cargarImagen(im) {
    return new Promise(function (ok) {
      try {
        var url = URL.createObjectURL(new Blob([im.datos], { type: mimeDe(im.ruta) })), el = new Image();
        el.onload = function () { URL.revokeObjectURL(url); ok(el); };
        el.onerror = function () { URL.revokeObjectURL(url); ok(null); };
        el.src = url;
      } catch (e) { ok(null); }
    });
  }
  function partirLineas(ctx, texto, maxW, envolver) {
    var out = [];
    String(texto).split(/\r?\n/).forEach(function (par) {
      if (!envolver) { out.push(par); return; }
      var pal = par.split(' '), lin = '';
      pal.forEach(function (p) {
        var prueba = lin ? lin + ' ' + p : p;
        if (!lin || ctx.measureText(prueba).width <= maxW) lin = prueba; else { out.push(lin); lin = p; }
      });
      out.push(lin);
    });
    return out;
  }

  function dibujar(mod, opc) {
    opc = opc || {};
    var anchoObj = opc.ancho || 1600, esc = anchoObj / (mod.ancho || 1);
    if (mod.alto * esc > MAX_ALTO) esc = MAX_ALTO / mod.alto;
    if (mod.ancho * esc * mod.alto * esc > MAX_AREA) esc = Math.sqrt(MAX_AREA / (mod.ancho * mod.alto));
    var W = Math.max(1, Math.round(mod.ancho * esc)), H = Math.max(1, Math.round(mod.alto * esc));
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
    function X(c) { return mod.colX[Math.max(0, Math.min(c - 1, mod.ncols))] * esc; }   // borde izquierdo de la columna c (1-based)
    function Y(r) { return mod.rowY[Math.max(0, Math.min(r - 1, mod.nfilas))] * esc; }
    var mergeDe = {}, cubiertas = {};
    mod.merges.forEach(function (g, i) {
      mergeDe[g.r1 + ',' + g.c1] = g;
      for (var r = g.r1; r <= g.r2; r++) for (var c = g.c1; c <= g.c2; c++) if (r !== g.r1 || c !== g.c1) cubiertas[r + ',' + c] = g;
    });
    var celdas = Object.keys(mod.celdas).map(function (k) { return mod.celdas[k]; });
    // 1. rellenos
    celdas.forEach(function (c) {
      var est = mod.estilos[c.s]; if (!est || !est.fill) return;
      var g = mergeDe[c.r + ',' + c.c], r2 = g ? g.r2 : c.r, c2 = g ? g.c2 : c.c;
      ctx.globalAlpha = 0.5; ctx.fillStyle = est.fill; ctx.fillRect(X(c.c), Y(c.r), X(c2 + 1) - X(c.c), Y(r2 + 1) - Y(c.r)); ctx.globalAlpha = 1;   // color de celda al 50 %: se lee mejor el texto
    });
    // 2. bordes
    function linea(x1, y1, x2, y2, b) { ctx.strokeStyle = b.color; ctx.lineWidth = Math.max(1, b.w * Math.min(1, esc) * (esc < 0.8 ? 1.2 : 1)); ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.globalAlpha = 1; }   // líneas de celda al 25 %
    celdas.forEach(function (c) {
      var est = mod.estilos[c.s]; if (!est || !est.border) return;
      var x1 = X(c.c), x2 = X(c.c + 1), y1 = Y(c.r), y2 = Y(c.r + 1), b = est.border;
      if (b.left) linea(x1, y1, x1, y2, b.left); if (b.right) linea(x2, y1, x2, y2, b.right);
      if (b.top) linea(x1, y1, x2, y1, b.top); if (b.bottom) linea(x1, y2, x2, y2, b.bottom);
    });
    // 3. imágenes
    var pend = mod.imagenes.map(function (im) { return cargarImagen(im).then(function (el) { return { im: im, el: el }; }); });
    return Promise.all(pend).then(function (lista) {
      lista.forEach(function (it) {
        if (!it.el) return;
        var im = it.im, x1 = X(im.c + 1) + im.cOff * esc, y1 = Y(im.r + 1) + im.rOff * esc, bw, bh;
        if (im.to) { bw = X(im.to.c + 1) + im.to.cOff * esc - x1; bh = Y(im.to.r + 1) + im.to.rOff * esc - y1; }
        else { bw = im.ext.w * esc; bh = im.ext.h * esc; }
        var w = bw, h = bh, cr = im.crop, sw = it.el.naturalWidth, sh = it.el.naturalHeight;
        var sx = cr ? cr.l * sw : 0, sy = cr ? cr.t * sh : 0, sW = cr ? sw * (1 - cr.l - cr.r) : sw, sH = cr ? sh * (1 - cr.t - cr.b) : sh;
        ctx.save();
        if (im.rot) { if (im.ext) { w = im.ext.w * esc; h = im.ext.h * esc; } ctx.translate(x1 + bw / 2, y1 + bh / 2); ctx.rotate(im.rot * Math.PI / 180); ctx.drawImage(it.el, sx, sy, sW, sH, -w / 2, -h / 2, w, h); }
        else ctx.drawImage(it.el, sx, sy, sW, sH, x1, y1, w, h);
        ctx.restore();
      });
      // 4. texto
      ctx.textBaseline = 'alphabetic';
      celdas.forEach(function (c) {
        if (c.v === '' || cubiertas[c.r + ',' + c.c]) return;
        var est = mod.estilos[c.s] || { font: { b: false, i: false, sz: 10, name: 'Arial', color: '#000000' } };
        var g = mergeDe[c.r + ',' + c.c], r2 = g ? g.r2 : c.r, c2 = g ? g.c2 : c.c;
        var cx = X(c.c), cy = Y(c.r), cw = X(c2 + 1) - cx, ch = Y(r2 + 1) - cy;
        if (cw <= 1 || ch <= 1) return;
        var f = est.font, px = Math.max(5, f.sz * 4 / 3 * esc), pad = Math.max(1, 2 * esc);
        ctx.font = (f.i ? 'italic ' : '') + (f.b ? 'bold ' : '') + px.toFixed(1) + 'px ' + (/calibri|arial/i.test(f.name) ? f.name : f.name + ', Arial') + ', Arial, sans-serif';
        ctx.fillStyle = f.color || '#000000';
        var texto = textoCelda(c, est), maxW = Math.max(1, cw - 2 * pad);
        var lineas = partirLineas(ctx, texto, maxW, est.wrap || /\n/.test(texto) ? est.wrap : false);
        var h = est.h || (c.num ? 'right' : 'left'), lh = px * 1.15, total = lineas.length * lh, v = est.v || 'bottom';
        var y0 = v === 'top' ? cy + pad : v === 'center' ? cy + (ch - total) / 2 : cy + ch - total - pad * 0.5;
        ctx.save(); ctx.beginPath(); ctx.rect(cx, cy, cw, ch); ctx.clip();
        lineas.forEach(function (ln, i) {
          var w = ctx.measureText(ln).width, x = h === 'center' || h === 'centerContinuous' ? cx + (cw - w) / 2 : h === 'right' ? cx + cw - pad - w : cx + pad;
          ctx.fillText(ln, x, y0 + i * lh + px * 0.9);
        });
        ctx.restore();
      });
      return cv;
    });
  }

  function jpeg(bytesXlsx, inflar, opc) {
    var bytes = bytesXlsx instanceof Uint8Array ? bytesXlsx : new Uint8Array(bytesXlsx);
    var SU = global.SetUp && global.SetUp.logica;
    if (!SU || !SU.leerZip) return Promise.reject(new Error('Falta setup.js para leer el Excel'));
    return SU.leerZip(bytes, inflar).then(function (ent) { return dibujar(modelo(ent), opc); })
      .then(function (cv) { return cv.toDataURL('image/jpeg', 0.82); });
  }

  var VistaExcel = { modelo: modelo, dibujar: dibujar, jpeg: jpeg };
  if (global) global.VistaExcel = VistaExcel;
  if (typeof module !== 'undefined' && module.exports) module.exports = VistaExcel;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
