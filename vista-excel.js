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
        wrap: !!(al && attr(al[0], 'wrapText') === '1') || !!(al && attr(al[0], 'wrapText') === 'true'), fecha: esFechaFmt(idf, fmts[idf]), fmt: idf, codigo: fmts[idf] || null
      };
    });
    return xfs;
  }

  /* ---- dibujo ---- */
  // Lee TODO lo dibujado de la hoja, en su orden (lo de abajo primero): fotos, figuras (aros, flechas, rectángulos) y grupos.
  // Cada elemento lleva su ancla (celdas) y su caja como fracción de esa ancla, para dibujarlo igual que Excel.
  function leerDibujos(entr) {
    var dib = entr['xl/drawings/drawing1.xml'], rels = entr['xl/drawings/_rels/drawing1.xml.rels'], out = [];
    if (!dib) return out;
    var xml = txt(dib), rx = rels ? txt(rels) : '', mapa = {};
    var re = /<Relationship\b[^>]*>/g, m;
    while ((m = re.exec(rx))) { var id = attr(m[0], 'Id'), t = attr(m[0], 'Target'); if (id && t) mapa[id] = t.indexOf('/xl/') === 0 ? t.slice(1) : 'xl/' + t.replace(/^\.\.\//, ''); }
    function num(s, e) { var x = new RegExp('<xdr:' + e + '>(-?\\d+)</xdr:' + e + '>').exec(s); return x ? +x[1] : 0; }
    function xfrmDe(s) {   // primer <a:xfrm> del fragmento: posición, tamaño, giro y espejo
      var x = /<a:xfrm\b([^>]*)>([\s\S]*?)<\/a:xfrm>/.exec(s); if (!x) return null;
      var o = /<a:off x="(-?\d+)" y="(-?\d+)"/.exec(x[2]), e = /<a:ext cx="(\d+)" cy="(\d+)"/.exec(x[2]);
      var co = /<a:chOff x="(-?\d+)" y="(-?\d+)"/.exec(x[2]), ce = /<a:chExt cx="(\d+)" cy="(\d+)"/.exec(x[2]);
      var a = ' ' + x[1];
      return { x: o ? +o[1] : 0, y: o ? +o[2] : 0, w: e ? +e[1] : 0, h: e ? +e[2] : 0, rot: (+(attr(a, 'rot') || 0)) / 60000, fh: attr(a, 'flipH') === '1', fv: attr(a, 'flipV') === '1',
        ch: co && ce ? { x: +co[1], y: +co[2], w: +ce[1] || 1, h: +ce[2] || 1 } : null };
    }
    function color(s) {   // relleno o línea: null si no lleva
      if (!s || /<a:noFill\/>/.test(s) && !/<a:solidFill>/.test(s)) return null;
      var c = /<a:srgbClr val="([0-9A-Fa-f]{6})"/.exec(s); if (c) return '#' + c[1];
      var k = /<a:schemeClr val="(\w+)"/.exec(s); if (k) return /^(bg1|lt1)$/.test(k[1]) ? '#FFFFFF' : /^(tx1|dk1)$/.test(k[1]) ? '#000000' : '#404040';
      var p = /<a:prstClr val="(\w+)"/.exec(s); if (p) return p[1] === 'white' ? '#FFFFFF' : '#000000';
      return null;
    }
    // hijos directos de un grupo (o del ancla): pic, sp, cxnSp y grpSp, respetando grupos dentro de grupos
    function hijos(s) {
      var lista = [], rt = /<xdr:(pic|sp|cxnSp|grpSp)[\s>]/g, h;
      while ((h = rt.exec(s))) {
        var tag = h[1], ini = h.index, fin;
        if (tag === 'grpSp') {
          var prof = 0, rr = /<(\/?)xdr:grpSp[\s>]/g; rr.lastIndex = ini; var q;
          while ((q = rr.exec(s))) { prof += q[1] ? -1 : 1; if (!prof) { fin = s.indexOf('>', q.index) + 1; break; } }
        } else { var ci = s.indexOf('</xdr:' + tag + '>', ini); fin = ci < 0 ? -1 : ci + tag.length + 7; }
        if (!fin || fin < 0) break;
        lista.push({ tag: tag, s: s.slice(ini, fin) }); rt.lastIndex = fin;
      }
      return lista;
    }
    // caja del hijo como fracción del ancla; mapa = cómo pasar coordenadas del grupo a fracción
    function recorrer(nodos, mapaF, anc, nivel) {
      nodos.forEach(function (n) {
        if (n.tag === 'grpSp') {
          var gp = /<xdr:grpSpPr\b[\s\S]*?<\/xdr:grpSpPr>/.exec(n.s), g = gp ? xfrmDe(gp[0]) : null;
          var cajaG = g && mapaF ? mapaF(g) : { x: 0, y: 0, w: 1, h: 1 };
          var ch = g && g.ch ? g.ch : (g ? { x: g.x, y: g.y, w: g.w || 1, h: g.h || 1 } : null);
          var m2 = ch ? function (c) { return { x: cajaG.x + (c.x - ch.x) / ch.w * cajaG.w, y: cajaG.y + (c.y - ch.y) / ch.h * cajaG.h, w: c.w / ch.w * cajaG.w, h: c.h / ch.h * cajaG.h }; } : null;
          var cuerpo = n.s.slice(n.s.indexOf('>') + 1);
          recorrer(hijos(cuerpo.replace(/<xdr:grpSpPr\b[\s\S]*?<\/xdr:grpSpPr>/, '')), m2, anc, nivel + 1);
          return;
        }
        var xf = xfrmDe(n.s), f = nivel && xf && mapaF ? mapaF(xf) : { x: 0, y: 0, w: 1, h: 1 };
        var el = { anc: anc, f: f, rot: xf ? xf.rot : 0, fh: xf ? xf.fh : false, fv: xf ? xf.fv : false, ext: !nivel && xf && xf.w ? { w: xf.w / EMU_PX, h: xf.h / EMU_PX } : null };
        if (n.tag === 'pic') {
          var emb = /r:embed="([^"]+)"/.exec(n.s); if (!emb || !mapa[emb[1]] || !entr[mapa[emb[1]]]) return;
          var sr = /<a:srcRect\b[^>]*>/.exec(n.s);
          el.tipo = 'pic'; el.ruta = mapa[emb[1]]; el.datos = entr[el.ruta];
          el.crop = sr ? { l: +(attr(sr[0], 'l') || 0) / 100000, t: +(attr(sr[0], 't') || 0) / 100000, r: +(attr(sr[0], 'r') || 0) / 100000, b: +(attr(sr[0], 'b') || 0) / 100000 } : null;
        } else {
          var sp = /<xdr:spPr\b[\s\S]*?<\/xdr:spPr>/.exec(n.s); if (!sp) return;
          var pr = /<a:prstGeom prst="(\w+)"/.exec(sp[0]); if (!pr) return;
          var sinLn = sp[0].replace(/<a:ln\b[\s\S]*?<\/a:ln>/, ''), ln = /<a:ln\b([^>]*)>([\s\S]*?)<\/a:ln>/.exec(sp[0]);
          var adj = {}; sp[0].replace(/<a:gd name="(adj\d*)" fmla="val (-?\d+)"/g, function (_, k, v) { adj[k] = +v; return _; });
          el.tipo = 'sp'; el.prst = pr[1]; el.adj = adj;
          el.fill = /<a:solidFill>/.test(sinLn) ? color(/<a:solidFill>[\s\S]*?<\/a:solidFill>/.exec(sinLn)[0]) : null;
          el.line = ln && !/^\s*<a:noFill\/>/.test(ln[2]) ? { color: color(ln[2]) || '#000000', w: Math.max(1, (+(attr(' ' + ln[1], 'w') || 9525)) / EMU_PX) } : null;
          if (n.tag === 'cxnSp' && !el.line) el.line = { color: '#000000', w: 1 };
        }
        out.push(el);
      });
    }
    var ra = /<xdr:(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:\1>/g, a;
    while ((a = ra.exec(xml))) {
      var s = a[0], fr = /<xdr:from>([\s\S]*?)<\/xdr:from>/.exec(s), t2 = /<xdr:to>([\s\S]*?)<\/xdr:to>/.exec(s);
      if (!fr) continue;
      var anc = { c: num(fr[1], 'col'), cOff: num(fr[1], 'colOff') / EMU_PX, r: num(fr[1], 'row'), rOff: num(fr[1], 'rowOff') / EMU_PX };
      if (a[1] === 'twoCellAnchor' && t2) anc.to = { c: num(t2[1], 'col'), cOff: num(t2[1], 'colOff') / EMU_PX, r: num(t2[1], 'row'), rOff: num(t2[1], 'rowOff') / EMU_PX };
      else { var ex = /<xdr:ext cx="(\d+)" cy="(\d+)"/.exec(s); if (ex) anc.ext = { w: +ex[1] / EMU_PX, h: +ex[2] / EMU_PX }; }
      var cuerpo = s.replace(/<xdr:from>[\s\S]*?<\/xdr:to>|<xdr:from>[\s\S]*?<\/xdr:from>/, '');
      var antes = out.length;
      recorrer(hijos(cuerpo), null, anc, 0);
      for (var i = antes; i < out.length; i++) { if (!anc.to && !anc.ext && out[i].ext) anc.ext = out[i].ext; }
      if (!anc.to && !anc.ext) out.length = antes;
    }
    // compatibilidad: c/r/to para medir el tamaño de la hoja
    out.forEach(function (d) { d.c = d.anc.c; d.r = d.anc.r; d.to = d.anc.to; });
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
    // ancho en píxeles como Excel: el ancho guardado ya trae el margen; letra base Arial 10 = 7 px por dígito
    function pxCol(w) { return Math.floor((256 * w + Math.floor(128 / 7)) / 256 * 7); }
    var anchoDef = pxCol(dcw ? +dcw : 8.43), altoDef = (drh ? +drh : 15) * 4 / 3;
    var anchos = {}, altos = {}, ocultasC = {}, ocultasF = {}, m;
    var rc = /<col\b[^>]*>/g;
    while ((m = rc.exec(hoja))) {
      var mi = +attr(m[0], 'min'), ma = Math.min(+attr(m[0], 'max'), 300), w = attr(m[0], 'width'), oc = attr(m[0], 'hidden') === '1';
      for (var ci = mi; ci <= ma; ci++) { if (w != null) anchos[ci] = pxCol(+w); if (oc) ocultasC[ci] = 1; }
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
        var fx = /<f>([^<]*)<\/f>/.exec(cuerpo); if (fx) celdas[ref.r + ',' + ref.c].f = desesc(fx[1]);
        if (tieneBorde || (est && est.fill)) { if (ref.r > maxR) maxR = ref.r; if (ref.c > maxC) maxC = ref.c; }   // el formato llega hasta donde hay bordes o color (no un dato suelto fuera del formato, como el «1» de Z86)
      }
    }
    // Excel recalcula al abrir (fullCalcOnLoad): las fórmulas sencillas (celdas, números y + - * /) se calculan igual aquí
    Object.keys(celdas).forEach(function (k) {
      var c = celdas[k]; if (!c.f) return;
      var malo = false, ex = c.f.replace(/\0([A-Z]{1,3})\0(\d+)/g, function (_, L, N) {
        var q = refDe(L + N), o = q && celdas[q.r + ',' + q.c], x = !o || o.v === '' ? 0 : Number(o.v);
        if (!isFinite(x)) malo = true; return '(' + x + ')';
      });
      if (malo || !/^[\d.+\-*\/()\s]*$/.test(ex)) return;
      try { var res = Function('return (' + ex + ');')(); if (typeof res === 'number' && isFinite(res)) { c.v = String(res); c.num = true; } } catch (e) { /* queda el valor guardado */ }
    });
    var dim = /<dimension ref="([A-Z]+\d+)(?::([A-Z]+\d+))?"/.exec(hoja);
    if (!maxR && dim) { var d2 = refDe(dim[2] || dim[1]); if (d2) { maxR = d2.r; maxC = d2.c; } }
    var merges = [], rm = /<mergeCell\b[^>]*>/g;
    while ((m = rm.exec(hoja))) {
      var pr = (attr(m[0], 'ref') || '').split(':'), a1 = refDe(pr[0]), a2 = refDe(pr[1] || pr[0]);
      if (a1 && a2) merges.push({ r1: a1.r, c1: a1.c, r2: a2.r, c2: a2.c });
    }
    var dibujos = leerDibujos(entr), imagenes = dibujos.filter(function (d) { return d.tipo === 'pic'; });
    dibujos.forEach(function (im) { var c2 = im.to ? im.to.c + 1 : im.c + 1, r2 = im.to ? im.to.r + 1 : im.r + 1; if (c2 > maxC) maxC = c2; if (r2 > maxR) maxR = r2; });
        merges.forEach(function (g) { if (g.r1 <= maxR && g.c1 <= maxC) { if (g.r2 > maxR) maxR = g.r2; if (g.c2 > maxC) maxC = g.c2; } });

    var colX = [0], rowY = [0], i;
    for (i = 1; i <= maxC; i++) colX.push(colX[i - 1] + (ocultasC[i] ? 0 : (anchos[i] != null ? anchos[i] : anchoDef)));
    for (i = 1; i <= maxR; i++) rowY.push(rowY[i - 1] + (ocultasF[i] ? 0 : (altos[i] != null ? altos[i] : altoDef)));
    // colX[k] = inicio (px) de la columna k+1 (k desde 0); colX[maxC] = ancho total
    return { ncols: maxC, nfilas: maxR, colX: colX, rowY: rowY, ancho: colX[maxC], alto: rowY[maxR], celdas: celdas, merges: merges, estilos: estilos, imagenes: imagenes, dibujos: dibujos };
  }

  /* ---- navegador: canvas ---- */
  function aFecha(serial) {
    var d = new Date(Math.round((serial - 25569) * 86400000)), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getUTCDate() + '/' + (d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();   // fecha corta como la muestra Excel: 17/8/2023
  }
  function textoCelda(c, est) {
    if (!c.num) return c.v;
    var n = parseFloat(c.v); if (!isFinite(n)) return c.v;
    if (est && est.fecha) return aFecha(n);
    var cod = est && est.codigo, id = est ? est.fmt : 0;
    if (id === 49 || cod === '@') return c.v;
    var dec = id === 1 || id === 3 ? 0 : id === 2 || id === 4 ? 2 : null, miles = id === 3 || id === 4;
    if (dec === null && cod) { var mc = /^(#,##)?0(?:\.(0+))?$/.exec(cod); if (mc) { dec = mc[2] ? mc[2].length : 0; miles = !!mc[1]; } }
    if (dec !== null) {   // redondeo de Excel: la mitad se aleja del cero
      var p10 = Math.pow(10, dec), t = (Math.sign(n) * Math.round(Math.abs(n) * p10 + 1e-9) / p10).toFixed(dec);
      if (t === '-0' || /^-0\.0*$/.test(t)) t = t.slice(1);
      if (miles) { var pz = t.split('.'); pz[0] = pz[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); t = pz.join('.'); }
      return t;
    }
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
  /* ---- letras: las mismas en la tablet y en la PC ----
   Arial -> Arimo (mismo ancho letra por letra). Verdana -> DejaVu Sans estirada al ancho exacto de Verdana
   (tabla de anchos de Verdana, en milésimas de la altura). Excel no aplica interletraje en las celdas: aquí tampoco. */
  var VERDANA = { chars: " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~ ¡¢£¤¥¦§¨©ª«¬­®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ–—‘’“”•…€",
    n: [352,394,459,818,636,1076,727,269,454,454,636,818,364,454,364,454,636,636,636,636,636,636,636,636,636,636,454,454,818,818,818,545,1000,684,686,698,771,632,575,775,751,421,455,693,557,843,748,787,603,787,695,684,616,732,684,989,685,615,685,454,454,454,818,636,636,601,623,521,623,596,352,623,633,274,344,592,274,973,633,607,623,623,427,521,394,633,592,818,592,592,525,635,454,635,818,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,352,394,636,636,636,636,454,636,636,1000,545,645,818,0,1000,636,542,818,542,542,636,642,636,364,636,542,545,645,1000,1000,1000,545,684,684,684,684,684,684,984,698,632,632,632,632,421,421,421,421,775,748,787,787,787,787,787,818,787,732,732,732,732,615,605,620,601,601,601,601,601,601,955,521,596,596,596,596,274,274,274,274,612,633,607,607,607,607,607,818,607,633,633,633,633,592,623,592,636,1000,269,269,459,459,545,818,636],
    b: [342,402,587,867,711,1272,862,332,543,543,711,867,361,480,361,689,711,711,711,711,711,711,711,711,711,711,402,402,867,867,867,617,964,776,762,724,830,683,650,811,837,546,555,771,637,948,847,850,733,850,782,710,682,812,764,1128,764,737,692,543,689,543,867,711,711,668,699,588,699,664,422,699,712,342,403,671,342,1058,712,687,699,699,497,593,456,712,650,979,669,651,597,711,543,711,867,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,342,402,711,711,711,711,543,711,711,964,598,850,867,0,964,711,587,867,598,598,711,721,711,361,711,598,598,850,1182,1182,1182,617,776,776,776,776,776,776,1094,724,683,683,683,683,546,546,546,546,830,847,850,850,850,850,850,867,850,812,812,812,812,737,735,713,668,668,668,668,668,668,1018,588,664,664,664,664,342,342,342,342,679,712,687,687,687,687,687,867,687,712,712,712,712,651,699,651,711,1000,332,332,587,587,711,1049,711] };
  var fuentesListas = null;
  function cargarFuentes() {
    if (fuentesListas) return fuentesListas;
    if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return (fuentesListas = Promise.resolve());
    var lista = [['IMMD Arimo', 'fuentes/arimo.woff2', { weight: '400 700', style: 'normal' }], ['IMMD Arimo', 'fuentes/arimo-italic.woff2', { weight: '400 700', style: 'italic' }],
      ['IMMD DejaVu', 'fuentes/dejavu.woff2', { weight: '400' }], ['IMMD DejaVu', 'fuentes/dejavu-bold.woff2', { weight: '700' }]];
    fuentesListas = Promise.all(lista.map(function (l) { var ff = new FontFace(l[0], 'url(' + l[1] + ')', l[2]); return ff.load().then(function (x) { document.fonts.add(x); }).catch(function () { /* sin la letra: la del sistema */ }); }));
    return fuentesListas;
  }
  function esVerdana(f) { return /verdana/i.test(f.name || ''); }
  function cssFuente(f, px) { return (f.i ? 'italic ' : '') + (f.b ? 'bold ' : '') + px.toFixed(2) + 'px ' + (esVerdana(f) ? '"IMMD DejaVu", Verdana, sans-serif' : '"IMMD Arimo", Arial, sans-serif'); }
  function medidor(ctx, f, px) {
    if (!esVerdana(f)) return function (t) { return ctx.measureText(t).width; };
    var tab = f.b ? VERDANA.b : VERDANA.n;
    return function (t) { var w = 0; for (var i = 0; i < t.length; i++) { var k = VERDANA.chars.indexOf(t[i]); w += k >= 0 ? tab[k] * px / 1000 : ctx.measureText(t[i]).width; } return w; };
  }
  function partirLineas(medir, texto, maxW, envolver) {
    var out = [];
    String(texto).split(/\r?\n/).forEach(function (par) {
      if (!envolver) { out.push(par); return; }
      // como Excel: se corta en los espacios y también después de un guion (FEED- / ONLY)
      var pal = [], lin = '';
      par.split(' ').forEach(function (w, i) { var tr = w.split(/(?<=-)(?=.)/); tr.forEach(function (t, j) { pal.push({ t: t, esp: i > 0 && j === 0 }); }); });
      pal.forEach(function (p) {
        var prueba = lin ? lin + (p.esp ? ' ' : '') + p.t : p.t;
        if (!lin || medir(prueba) <= maxW) lin = prueba; else { out.push(lin); lin = p.t; }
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
      if (cubiertas[c.r + ',' + c.c]) return;   // en una celda unida manda la de arriba a la izquierda, como en Excel
      var est = mod.estilos[c.s]; if (!est || !est.fill) return;
      var g = mergeDe[c.r + ',' + c.c], r2 = g ? g.r2 : c.r, c2 = g ? g.c2 : c.c;
      ctx.fillStyle = est.fill; ctx.fillRect(X(c.c), Y(c.r), X(c2 + 1) - X(c.c), Y(r2 + 1) - Y(c.r));
    });
    // 2. bordes
    function linea(x1, y1, x2, y2, b) { ctx.strokeStyle = b.color; ctx.lineWidth = Math.max(1, b.w * Math.min(1, esc) * (esc < 0.8 ? 1.2 : 1)); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    celdas.forEach(function (c) {
      var est = mod.estilos[c.s]; if (!est || !est.border) return;
      var x1 = X(c.c), x2 = X(c.c + 1), y1 = Y(c.r), y2 = Y(c.r + 1), b = est.border;
      var g = cubiertas[c.r + ',' + c.c] || mergeDe[c.r + ',' + c.c];   // dentro de una celda unida solo cuenta su contorno
      if (b.left && (!g || c.c === g.c1)) linea(x1, y1, x1, y2, b.left); if (b.right && (!g || c.c === g.c2)) linea(x2, y1, x2, y2, b.right);
      if (b.top && (!g || c.r === g.r1)) linea(x1, y1, x2, y1, b.top); if (b.bottom && (!g || c.r === g.r2)) linea(x1, y2, x2, y2, b.bottom);
    });
    // 3. dibujos (fotos y figuras) en su orden, cada uno en su caja dentro del ancla
    function caja(d) {
      var A = d.anc, x1 = X(A.c + 1) + A.cOff * esc, y1 = Y(A.r + 1) + A.rOff * esc, bw, bh;
      if (A.to) { bw = X(A.to.c + 1) + A.to.cOff * esc - x1; bh = Y(A.to.r + 1) + A.to.rOff * esc - y1; }
      else { bw = A.ext.w * esc; bh = A.ext.h * esc; }
      var x = x1 + d.f.x * bw, y = y1 + d.f.y * bh, w = d.f.w * bw, h = d.f.h * bh;
      if (d.rot && d.ext && d.f.w === 1 && d.f.h === 1) { var cx = x + w / 2, cy = y + h / 2; w = d.ext.w * esc; h = d.ext.h * esc; x = cx - w / 2; y = cy - h / 2; }
      return { x: x, y: y, w: w, h: h };
    }
    function figura(d, w, h) {   // traza la figura centrada en (0,0)
      var l = -w / 2, t = -h / 2, r = w / 2, b = h / 2, ss = Math.min(w, h), a = d.adj || {}, p = new Path2D();
      function poli(pts) { pts.forEach(function (q, i) { if (i) p.lineTo(q[0], q[1]); else p.moveTo(q[0], q[1]); }); p.closePath(); }
      if (d.prst === 'donut') {
        var dr = ss * Math.min(50000, a.adj != null ? a.adj : 25000) / 100000;
        p.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2); p.moveTo(w / 2 - dr, 0); p.ellipse(0, 0, Math.max(0, w / 2 - dr), Math.max(0, h / 2 - dr), 0, 0, Math.PI * 2, true);
      } else if (d.prst === 'ellipse') p.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      else if (d.prst === 'rightArrow' || d.prst === 'leftArrow') {
        var dy1 = h * (a.adj1 != null ? a.adj1 : 50000) / 200000, dx2 = ss * (a.adj2 != null ? a.adj2 : 50000) / 100000, x1 = r - dx2;
        poli([[l, -dy1], [x1, -dy1], [x1, t], [r, 0], [x1, b], [x1, dy1], [l, dy1]]);
        if (d.prst === 'leftArrow') { p = new Path2D(); poli([[r, -dy1], [l + dx2, -dy1], [l + dx2, t], [l, 0], [l + dx2, b], [l + dx2, dy1], [r, dy1]]); }
      } else if (d.prst === 'downArrow' || d.prst === 'upArrow') {
        var dx1 = w * (a.adj1 != null ? a.adj1 : 50000) / 200000, dy2 = ss * (a.adj2 != null ? a.adj2 : 50000) / 100000;
        if (d.prst === 'downArrow') poli([[-dx1, t], [dx1, t], [dx1, b - dy2], [r, b - dy2], [0, b], [l, b - dy2], [-dx1, b - dy2]]);
        else poli([[-dx1, b], [dx1, b], [dx1, t + dy2], [r, t + dy2], [0, t], [l, t + dy2], [-dx1, t + dy2]]);
      } else if (d.prst === 'line' || d.prst === 'straightConnector1') { p.moveTo(l, t); p.lineTo(r, b); return { p: p, linea: true }; }
      else if (d.prst === 'rect' || d.prst === 'roundRect' || d.prst === 'flowChartProcess') p.rect(l, t, w, h);
      else return null;
      return { p: p, linea: false };
    }
    var dibs = mod.dibujos || mod.imagenes;
    var pend = dibs.map(function (d) { return d.tipo === 'sp' ? Promise.resolve({ d: d, el: null }) : cargarImagen(d).then(function (el) { return { d: d, el: el }; }); });
    return Promise.all(pend).then(function (lista) {
      lista.forEach(function (it) {
        var d = it.d, k = caja(d); if (k.w <= 0 || k.h <= 0) return;
        ctx.save();
        ctx.translate(k.x + k.w / 2, k.y + k.h / 2);
        if (d.rot) ctx.rotate(d.rot * Math.PI / 180);
        if (d.fh || d.fv) ctx.scale(d.fh ? -1 : 1, d.fv ? -1 : 1);
        if (d.tipo === 'sp') {
          var fg = figura(d, k.w, k.h);
          if (fg) {
            if (d.fill && !fg.linea) { ctx.fillStyle = d.fill; ctx.fill(fg.p, 'evenodd'); }
            if (d.line) { ctx.strokeStyle = d.line.color; ctx.lineWidth = Math.max(1, d.line.w * esc); ctx.lineJoin = 'round'; ctx.stroke(fg.p); }
          }
        } else if (it.el) {
          var cr = d.crop, sw = it.el.naturalWidth, sh = it.el.naturalHeight;
          var sx = cr ? cr.l * sw : 0, sy = cr ? cr.t * sh : 0, sW = cr ? sw * (1 - cr.l - cr.r) : sw, sH = cr ? sh * (1 - cr.t - cr.b) : sh;
          ctx.drawImage(it.el, sx, sy, sW, sH, -k.w / 2, -k.h / 2, k.w, k.h);
        }
        ctx.restore();
      });
      // 4. texto
      ctx.textBaseline = 'alphabetic'; try { ctx.fontKerning = 'none'; } catch (e) { /* navegador viejo */ }
      celdas.forEach(function (c) {
        if (c.v === '' || cubiertas[c.r + ',' + c.c]) return;
        var est = mod.estilos[c.s] || { font: { b: false, i: false, sz: 10, name: 'Arial', color: '#000000' } };
        var g = mergeDe[c.r + ',' + c.c], r2 = g ? g.r2 : c.r, c2 = g ? g.c2 : c.c;
        var cx = X(c.c), cy = Y(c.r), cw = X(c2 + 1) - cx, ch = Y(r2 + 1) - cy;
        if (cw <= 1 || ch <= 1) return;
        var f = est.font, px = Math.max(5, f.sz * 4 / 3 * esc), pad = Math.max(1, 2 * esc);
        ctx.font = cssFuente(f, px); var medir = medidor(ctx, f, px);
        ctx.fillStyle = f.color || '#000000';
        var texto = textoCelda(c, est), maxW = Math.max(1, cw - 2 * pad);
        if (c.num && !est.fecha && !est.fmt && !est.codigo && medir(texto) > maxW) {   // General: Excel quita decimales hasta que quepa
          var nn = parseFloat(c.v);
          for (var pr = 9; pr >= 1 && medir(texto) > maxW; pr--) texto = String(+nn.toPrecision(pr));
          if (medir(texto) > maxW) texto = '#'.repeat(Math.max(1, Math.floor(maxW / Math.max(1, medir('#')))));
        }
        var lineas = partirLineas(medir, texto, maxW, est.wrap || /\n/.test(texto) ? est.wrap : false);
        var h = est.h || (c.num ? 'right' : 'left'), lh = px * 1.15, total = lineas.length * lh, v = est.v || 'bottom';
        var y0 = v === 'top' ? cy + pad : v === 'center' ? cy + (ch - total) / 2 : cy + ch - total - pad * 0.5;
        ctx.save(); ctx.beginPath(); ctx.rect(cx, cy, cw, ch); ctx.clip();
        lineas.forEach(function (ln, i) {
          var w = medir(ln), x = h === 'center' || h === 'centerContinuous' ? cx + (cw - w) / 2 : h === 'right' ? cx + cw - pad - w : cx + pad, yb = y0 + i * lh + px * 0.9;
          var real = ctx.measureText(ln).width;
          if (esVerdana(f) && real > 0 && Math.abs(real - w) > 0.01) { ctx.save(); ctx.translate(x, yb); ctx.scale(w / real, 1); ctx.fillText(ln, 0, 0); ctx.restore(); }   // al ancho exacto de Verdana
          else ctx.fillText(ln, x, yb);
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
    return cargarFuentes().then(function () { return SU.leerZip(bytes, inflar); }).then(function (ent) { return dibujar(modelo(ent), opc); })
      .then(function (cv) { return cv.toDataURL('image/jpeg', 0.82); });
  }

  var VistaExcel = { modelo: modelo, dibujar: dibujar, jpeg: jpeg };
  if (global) global.VistaExcel = VistaExcel;
  if (typeof module !== 'undefined' && module.exports) module.exports = VistaExcel;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
