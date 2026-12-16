// Road map en PowerPoint: arma el .pptx (una diapositiva 16:9) desde el modelo `mapa` de roadmap.js.
// Parte de plantillas/roadmap.pptx (master, tema y layouts del original, diapositiva vacía) y escribe ppt/slides/slide1.xml + media.
// JS puro, sin dependencias. Exporta window.RoadmapPPT (y module.exports en Node, con .logica para probar).
(function (global) {
  'use strict';

  /* =================== Estilo y posiciones medidos del PowerPoint original =================== */
  var ANCHO = 12192000, ALTO = 6858000; // 13.333 x 7.5 in
  // Letra: la del tema del original (Aptos; el título usa Aptos Display). Tamaños en pt.
  // El título del original es sz=4000 con autoajuste al 77,5 % -> 31 pt efectivos.
  // align: 'ctr' centrado, 'l' izquierda (el bloque se centra en la posición pos).
  // circulo.tam = diámetro como FRACCIÓN del ancho de la diapositiva; borde/relleno RRGGBB; grosor en pt.
  var ESTILO = {
    fuente: 'Aptos',
    fuenteTitulo: 'Aptos Display',
    colorTexto: '000000',
    titulo: { tam: 31, negrita: false, align: 'ctr' },
    vista: { tam: 14, negrita: true, align: 'l' },
    zona: { tam: 10, negrita: false, align: 'ctr' },
    leyenda: { tam: 18, negrita: false, align: 'l' },
    etiqueta: { tam: 12, negrita: true, align: 'ctr' },
    actualizado: { tam: 18, negrita: false, align: 'l' },
    circulo: { borde: '000000', relleno: 'FFFFFF', tam: 0.03, grosor: 1, textoTam: 12 },
    anchoCar: 0.52 // ancho medio de un carácter = anchoCar * tam (para dimensionar las cajas)
  };
  // Centros en fracción de la diapositiva (x, y) y tam en pt, medidos del original.
  var POS_DEFECTO = {
    titulo: { x: 0.4495, y: 0.11, tam: 31 },
    vista: { x: 0.872, y: 0.0586, tam: 14 },
    leyenda: { x: 0.8555, y: 0.738, tam: 18 },
    actualizado: { x: 0.418, y: 0.93, tam: 18 }
  };

  var MIME_PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  var EMU_PT = 12700;
  var NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';

  /* =================== Lógica pura (se prueba en Node) =================== */
  function num(v, def) { v = Number(v); return isFinite(v) ? v : def; }
  function escapar(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  // fracciones del centro (0..1) -> EMU
  function aEMU(fx, fy) { return { x: Math.round(num(fx, 0.5) * ANCHO), y: Math.round(num(fy, 0.5) * ALTO) }; }
  // '2026-12-16' -> '16/12/26'; si no tiene ese formato se devuelve igual
  function fechaCorta(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '').trim());
    return m ? m[3] + '/' + m[2] + '/' + m[1].slice(2) : String(iso || '');
  }
  function hoyIso() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function nombreArchivo(mapa) {
    var t = String((mapa && (mapa.titulo || mapa.pn)) || 'Road Map').replace(/[\\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
    return (t || 'Road Map') + '.pptx';
  }
  // dígitos de una etiqueta para el modo círculo: 'H12' -> '12'; si no hay dígitos, la etiqueta tal cual
  function numeroDe(etiqueta) { var m = /\d+/.exec(String(etiqueta == null ? '' : etiqueta)); return m ? m[0] : String(etiqueta == null ? '' : etiqueta); }

  function lineasDe(texto) { return String(texto == null ? '' : texto).replace(/\r\n?/g, '\n').split('\n'); }
  // tamaño estimado (EMU) de un bloque de texto
  function medirTexto(texto, tam, negrita) {
    var ls = lineasDe(texto), mx = 0;
    ls.forEach(function (l) { if (l.length > mx) mx = l.length; });
    var f = ESTILO.anchoCar * (negrita ? 1.1 : 1);
    return { w: Math.round(mx * f * tam * EMU_PT + tam * EMU_PT * 0.5), h: Math.round(ls.length * tam * 1.2 * EMU_PT + tam * EMU_PT * 0.3) };
  }

  function rPr(tam, o, esTitulo) {
    return '<a:rPr lang="es-CR" sz="' + Math.round(tam * 100) + '"' + (o && o.negrita ? ' b="1"' : '') + ' dirty="0">' +
      '<a:solidFill><a:srgbClr val="' + ESTILO.colorTexto + '"/></a:solidFill>' +
      (esTitulo ? '<a:latin typeface="+mj-lt"/>' : '') + '</a:rPr>';
  }
  function parrafos(texto, tam, o, esTitulo) {
    return lineasDe(texto).map(function (l) {
      var pPr = '<a:pPr algn="' + ((o && o.align) || 'l') + '"/>';
      if (l === '') return '<a:p>' + pPr + '<a:endParaRPr lang="es-CR" sz="' + Math.round(tam * 100) + '" dirty="0"/></a:p>';
      return '<a:p>' + pPr + '<a:r>' + rPr(tam, o, esTitulo) + '<a:t>' + escapar(l) + '</a:t></a:r></a:p>';
    }).join('');
  }

  // generador de formas con ids únicos
  function Constructor() {
    var sigId = 2, partes = [];
    function id() { return sigId++; }
    return {
      partes: partes,
      // caja de texto centrada en (cx, cy) EMU
      texto: function (nombre, cx, cy, texto, tam, o, esTitulo) {
        var m = medirTexto(texto, tam, o && o.negrita), i = id();
        partes.push('<p:sp><p:nvSpPr><p:cNvPr id="' + i + '" name="' + escapar(nombre + ' ' + i) + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>' +
          '<p:spPr><a:xfrm><a:off x="' + Math.round(cx - m.w / 2) + '" y="' + Math.round(cy - m.h / 2) + '"/><a:ext cx="' + m.w + '" cy="' + m.h + '"/></a:xfrm>' +
          '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>' +
          '<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="ctr"><a:noAutofit/></a:bodyPr><a:lstStyle/>' +
          parrafos(texto, tam, o, esTitulo) + '</p:txBody></p:sp>');
      },
      // imagen con centro (cx, cy), tamaño w x h, giro en grados; efectos = XML extra dentro de <a:blip>
      imagen: function (nombre, rid, cx, cy, w, h, rotGrados, efectos) {
        var i = id(), r = ((num(rotGrados, 0) % 360) + 360) % 360;
        partes.push('<p:pic><p:nvPicPr><p:cNvPr id="' + i + '" name="' + escapar(nombre + ' ' + i) + '"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>' +
          '<p:blipFill><a:blip r:embed="' + rid + '">' + (efectos || '') + '</a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill>' +
          '<p:spPr><a:xfrm' + (r ? ' rot="' + Math.round(r * 60000) + '"' : '') + '><a:off x="' + Math.round(cx - w / 2) + '" y="' + Math.round(cy - h / 2) + '"/><a:ext cx="' + Math.round(w) + '" cy="' + Math.round(h) + '"/></a:xfrm>' +
          '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>');
      },
      circulo: function (cx, cy, d, texto) {
        var c = ESTILO.circulo, i = id();
        partes.push('<p:sp><p:nvSpPr><p:cNvPr id="' + i + '" name="' + escapar('Cavidad ' + i) + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>' +
          '<p:spPr><a:xfrm><a:off x="' + Math.round(cx - d / 2) + '" y="' + Math.round(cy - d / 2) + '"/><a:ext cx="' + Math.round(d) + '" cy="' + Math.round(d) + '"/></a:xfrm>' +
          '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="' + c.relleno + '"/></a:solidFill>' +
          '<a:ln w="' + Math.round(c.grosor * EMU_PT) + '"><a:solidFill><a:srgbClr val="' + c.borde + '"/></a:solidFill></a:ln></p:spPr>' +
          '<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="ctr"><a:noAutofit/></a:bodyPr><a:lstStyle/>' +
          parrafos(texto, c.textoTam, { negrita: true, align: 'ctr' }) + '</p:txBody></p:sp>');
      }
    };
  }

  // relsImg = { fondo: 'rId2' | null, pieza: 'rId3' | null }
  function slideXml(mapa, relsImg) {
    mapa = mapa || {}; relsImg = relsImg || {};
    var B = Constructor(), pos = mapa.pos || {};
    function posDe(k) { var d = POS_DEFECTO[k], p = pos[k] || {}; return { x: num(p.x, d.x), y: num(p.y, d.y), tam: num(p.tam, d.tam) }; }
    function bloque(k, nombre, texto, estilo, esTitulo) {
      var p = posDe(k), c = aEMU(p.x, p.y);
      B.texto(nombre, c.x, c.y, texto, p.tam, estilo, esTitulo);
    }

    // 1) foto de fondo a toda la diapositiva, con la opacidad del mapa
    if (relsImg.fondo) {
      var op = Math.max(0, Math.min(1, num(mapa.fondo && mapa.fondo.opacidad, 1)));
      B.imagen('Fondo', relsImg.fondo, ANCHO / 2, ALTO / 2, ANCHO, ALTO, 0, '<a:alphaModFix amt="' + Math.round(op * 100000) + '"/>');
    }
    // 2) título y vista
    bloque('titulo', 'Título', mapa.titulo || '', ESTILO.titulo, true);
    bloque('vista', 'Vista', mapa.vista || '', ESTILO.vista);
    // 3) cavidades
    var pz = mapa.pieza || {}, lado = mapa.ladoEtiqueta || 'derecha';
    var comoPieza = mapa.estiloCavidad !== 'circulo' && !!relsImg.pieza;
    (mapa.cavidades || []).forEach(function (cv) {
      var c = aEMU(cv.x, cv.y), esc = num(cv.escala, 1) > 0 ? num(cv.escala, 1) : 1, et = cv.etiqueta == null ? '' : String(cv.etiqueta);
      if (comoPieza) {
        var w = num(pz.ancho, 0.07) * ANCHO * esc, h = w * num(pz.aspecto, 0.62);
        B.imagen('Pieza', relsImg.pieza, c.x, c.y, w, h, cv.rot,
          '<a:clrChange><a:clrFrom><a:srgbClr val="FFFFFF"/></a:clrFrom><a:clrTo><a:srgbClr val="FFFFFF"><a:alpha val="0"/></a:srgbClr></a:clrTo></a:clrChange>');
        if (et) {
          var t = ESTILO.etiqueta, m = medirTexto(et, t.tam, t.negrita), a = (num(cv.rot, 0) % 360) * Math.PI / 180;
          var hx = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2, gap = 25400, ex = c.x;
          if (lado === 'derecha') ex = c.x + hx + gap + m.w / 2;
          else if (lado === 'izquierda') ex = c.x - hx - gap - m.w / 2;
          B.texto('Etiqueta', ex, c.y, et, t.tam, t);
        }
      } else {
        B.circulo(c.x, c.y, ESTILO.circulo.tam * ANCHO * esc, numeroDe(et));
      }
    });
    // 4) textos de zonas
    (mapa.textos || []).forEach(function (tx) {
      var c = aEMU(tx.x, tx.y);
      B.texto('Zona', c.x, c.y, tx.texto, num(tx.tam, ESTILO.zona.tam), ESTILO.zona);
    });
    // 5) leyenda y actualizado
    bloque('leyenda', 'Leyenda', mapa.leyenda || '', ESTILO.leyenda);
    bloque('actualizado', 'Actualizado', 'Actualizado\n' + fechaCorta(mapa.actualizado || hoyIso()), ESTILO.actualizado);

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld ' + NS + '><p:cSld><p:spTree>' +
      '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
      '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
      B.partes.join('') + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
  }

  // imagenes = [{ id: 'rId2', archivo: 'image1.png' }]
  function slideRels(imagenes) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout2.xml"/>' +
      (imagenes || []).map(function (im) {
        return '<Relationship Id="' + im.id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' + im.archivo + '"/>';
      }).join('') + '</Relationships>';
  }

  var MIMES = { png: 'image/png', jpeg: 'image/jpeg', gif: 'image/gif' };
  // asegura un <Default> por cada extensión de imagen usada (exts = ['png','jpeg'])
  function contentTypes(xml, exts) {
    (exts || []).forEach(function (e) {
      if (!MIMES[e]) return;
      if (new RegExp('<Default [^>]*Extension="' + e + '"', 'i').test(xml)) return;
      xml = xml.replace(/(<Types[^>]*>)/, '$1<Default Extension="' + e + '" ContentType="' + MIMES[e] + '"/>');
    });
    return xml;
  }

  // 'data:image/png;base64,....' -> { bytes, ext }
  function bytesDeDataUrl(src) {
    var m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/.exec(String(src || ''));
    if (!m) throw new Error('La imagen no es válida');
    var tipo = m[1].toLowerCase(), ext = tipo === 'image/png' ? 'png' : (tipo === 'image/jpeg' || tipo === 'image/jpg') ? 'jpeg' : tipo === 'image/gif' ? 'gif' : null;
    if (!ext) throw new Error('Formato de imagen no compatible con PowerPoint (' + (tipo || 'desconocido') + '). Usa PNG o JPG.');
    var bytes;
    if (m[2]) {
      if (typeof Buffer !== 'undefined') bytes = new Uint8Array(Buffer.from(m[3], 'base64'));
      else { var bin = atob(m[3]); bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); }
    } else bytes = new TextEncoder().encode(decodeURIComponent(m[3]));
    return { bytes: bytes, ext: ext };
  }

  function dep(nombre, ruta, glob) {
    if (global && global[glob] && global[glob].logica) return global[glob].logica;
    if (typeof require === 'function') return require(ruta).logica;
    throw new Error('Falta ' + nombre);
  }

  // bytesPlantilla (Uint8Array del .pptx en blanco) + mapa -> Uint8Array del .pptx final
  async function armarPptx(bytesPlantilla, mapa, inflar) {
    var VL = dep('validacion.js', './validacion.js', 'Validacion'), SU = dep('setup.js', './setup.js', 'SetUp');
    var enc = new TextEncoder(), dec = new TextDecoder('utf-8');
    var entradas = await SU.leerZip(bytesPlantilla, inflar), ahora = Date.now();
    var imagenes = [], medias = [], exts = {}, rels = {};
    var f = mapa.fondo && mapa.fondo.src, p = mapa.pieza && mapa.pieza.src;
    function agrega(src, clave) {
      var d = bytesDeDataUrl(src), n = medias.length + 1, archivo = 'image' + n + '.' + d.ext, rid = 'rId' + (n + 1);
      medias.push({ ruta: 'ppt/media/' + archivo, datos: d.bytes }); imagenes.push({ id: rid, archivo: archivo }); exts[d.ext] = true; rels[clave] = rid;
    }
    if (f) agrega(f, 'fondo');
    if (p && mapa.estiloCavidad !== 'circulo') agrega(p, 'pieza');
    var salida = [], vioSlide = false;
    function nueva(ruta, datos) { return { ruta: ruta, datos: datos, crc: VL.crc32(datos), tam: datos.length, fecha: ahora }; }
    entradas.forEach(function (e) {
      if (e.dir) { salida.push({ ruta: e.ruta, dir: true }); return; }
      if (e.ruta === 'ppt/slides/slide1.xml') { salida.push(nueva(e.ruta, enc.encode(slideXml(mapa, rels)))); vioSlide = true; }
      else if (e.ruta === 'ppt/slides/_rels/slide1.xml.rels') salida.push(nueva(e.ruta, enc.encode(slideRels(imagenes))));
      else if (e.ruta === '[Content_Types].xml') salida.push(nueva(e.ruta, enc.encode(contentTypes(dec.decode(e.datos), Object.keys(exts)))));
      else salida.push(nueva(e.ruta, e.datos));
    });
    if (!vioSlide) throw new Error('La plantilla no trae ppt/slides/slide1.xml');
    medias.forEach(function (m) { salida.push(nueva(m.ruta, m.datos)); });
    var partes = VL.armarZip(salida), total = 0, i;
    for (i = 0; i < partes.length; i++) total += partes[i].length != null ? partes[i].length : partes[i].size;
    var out = new Uint8Array(total), pos = 0;
    for (i = 0; i < partes.length; i++) { out.set(partes[i], pos); pos += partes[i].length; }
    return out;
  }

  var logica = {
    ANCHO: ANCHO, ALTO: ALTO, MIME_PPTX: MIME_PPTX, escapar: escapar, aEMU: aEMU, fechaCorta: fechaCorta, nombreArchivo: nombreArchivo, numeroDe: numeroDe,
    medirTexto: medirTexto, slideXml: slideXml, slideRels: slideRels, contentTypes: contentTypes, bytesDeDataUrl: bytesDeDataUrl, armarPptx: armarPptx
  };

  /* =================== Navegador =================== */
  var RUTA_PLANTILLA = 'plantillas/roadmap.pptx', plantilla = null;
  function inflarNavegador(bytes) {
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  async function cargarPlantilla() {
    if (plantilla) return plantilla;
    var r = await fetch(RUTA_PLANTILLA);
    if (!r.ok) throw new Error('No se pudo cargar la plantilla del Road map (' + r.status + ')');
    plantilla = new Uint8Array(await r.arrayBuffer());
    return plantilla;
  }
  // mapa -> Promise<Blob> (.pptx)
  async function generar(mapa) {
    var bytes = await armarPptx(await cargarPlantilla(), mapa || {}, inflarNavegador);
    return new Blob([bytes], { type: MIME_PPTX });
  }

  var RoadmapPPT = { generar: generar, logica: logica, ESTILO: ESTILO, POS_DEFECTO: POS_DEFECTO };
  if (global) global.RoadmapPPT = RoadmapPPT;
  if (typeof module !== 'undefined' && module.exports) module.exports = RoadmapPPT;
})(typeof window !== 'undefined' ? window : null);
