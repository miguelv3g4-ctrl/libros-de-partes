// Hoja de Set-Up: formulario en la tablet que llena el Excel de Set-Up de la empresa («Set Up <PN>.xlsx»).
// JS puro, sin dependencias. Exporta window.SetUp (y module.exports en Node, solo la lógica pura en .logica).
// La plantilla de Excel viene en la app (plantillas/setup.xlsx, en caché sin internet). Solo se llenan las celdas amarillas y las de letra roja.
// REGLA DE MIGUEL: es un DOCUMENTO OFICIAL. Nunca cambiar nada del formato (colores, celdas unidas, anchos, altos, bordes,
// fuentes, logos, encabezado, impresión, textos fijos): solo la información de esas celdas. Comprobar contra el original antes de publicar.
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  /* ---- definición de los campos (celdas de llenado de la hoja 'Set-Up (1)') ---- */
  // tipos: texto, numero, fecha (ISO aaaa-mm-dd en pantalla, número de serie en Excel), largo (textarea),
  //        x (casilla que escribe «X»), eleccion (una de varias palabras en una sola celda: opciones[]),
  //        opcion (grupo de casillas: celdas[{celda, etiqueta, marca?, vacio?}], multiple)
  // En valores: x y opcion guardan 'X' en la celda marcada; eleccion guarda la palabra elegida.
  var SECCIONES = [];   // [{ titulo, oscuro }] en el orden de la hoja
  var CAMPOS = [];
  var cur = '';
  function sec(titulo, oscuro) { cur = titulo; SECCIONES.push({ titulo: titulo, oscuro: !!oscuro }); }
  function add(o) { o.seccion = cur; CAMPOS.push(o); }
  function t(celda, etiqueta, tipo) { add({ celda: celda, etiqueta: etiqueta, tipo: tipo || 'texto' }); }
  function n(celda, etiqueta) { t(celda, etiqueta, 'numero'); }
  function x(celda, etiqueta) { t(celda, etiqueta, 'x'); }
  function el2(celda, etiqueta, opciones) { add({ celda: celda, etiqueta: etiqueta, tipo: 'eleccion', opciones: opciones }); }
  // op('grupo', 'Etiqueta', [['D34','No'],['E34','Si']], multiple)
  function op(grupo, etiqueta, celdas, multiple) {
    add({ tipo: 'opcion', grupo: grupo, etiqueta: etiqueta, multiple: !!multiple, celdas: celdas.map(function (c) { return typeof c[2] === 'object' ? { celda: c[0], etiqueta: c[1], marca: c[2].marca, vacio: c[2].vacio } : { celda: c[0], etiqueta: c[1] }; }) });
  }
  // valor y ± de una fila de parámetros
  function vm(c1, c2, nombre, tipo) { t(c1, nombre + ' valor', tipo || 'numero'); t(c2, nombre + ' ±', tipo || 'numero'); }

  // ---- Página 1 ----
  sec('Información sobre hoja de SET-UP');
  t('F7', 'Cliente'); t('F8', 'Código del Producto'); t('F10', 'Descripción del Producto');
  t('F11', 'Fecha', 'fecha'); el2('F12', 'Molde Validado', ['SI', 'NO']); n('F13', 'Consecutivo de Set-Up'); t('F14', 'Guardado en máquina con el nombre');

  sec('Información sobre Molde');
  n('P10', 'Número de cavidades'); n('P11', 'Cavidades activas'); t('P12', 'Posición del molde en máquina'); n('P13', 'Número interno dado por EP'); t('P14', 'Número externo dado por el cliente');
  t('Q17', 'Guía de trabajo de producto con código');

  sec('Información Sobre Resina');
  t('F16', 'Código de resina'); t('F18', 'Color');
  t('F21', 'Temperatura recomendada'); t('F22', 'Tiempo recomendado'); t('F23', 'Otra información');

  sec('Información sobre Expulsión');
  x('P19', 'Usa expulsión');
  t('N22', 'Longitud de barras'); n('N23', 'Cantidad de barras');
  x('N25', 'Medida en placa de máquina: Pulgada');

  sec('Información Sobre Máquina de Inyección');
  n('F25', 'Número de máquina de inyección'); n('F26', 'Tonelaje de la máquina (ton)'); t('F27', 'Diámetro de husillo'); t('F28', 'Capacidad de inyección del husillo');
  el2('F29', 'Requiere aire para trabajar', ['Si', 'No']); t('F30', 'Máquina enfriada por');

  sec('Información sobre Enfriamiento del Molde');
  n('P28', 'Cantidad de equipos'); t('P29', 'Molde con filtro en parte fija'); t('P30', 'Molde con filtro en parte móvil');

  sec('Equipos y partes auxiliares · Robot');
  op('robot', 'Robot', [['D34', 'No'], ['E34', 'Sí']]);
  op('robot_tipo', 'Tipo', [['F34', 'Picker'], ['G34', 'Robot']]);

  sec('Equipos y partes auxiliares · Secador de resina');
  op('secador', 'Secador de resina', [['D37', 'No'], ['E37', 'Sí']]);
  x('F37', 'Secador: Deshumidificador');
  t('L37', 'Número (equipo general)');
  x('R37', 'Secador: Uso sobre máquina');

  sec('Equipos y partes auxiliares · Dosificador');
  op('dosificador', 'Dosificador', [['D40', 'No'], ['E40', 'Sí']]);
  x('F40', 'Dosificador: Gravimétrico');

  sec('Equipos y partes auxiliares · Cargador de resina');
  op('cargador', 'Cargador de resina', [['D43', 'No'], ['E43', 'Sí']]);
  x('F43', 'Cargador: Manual');

  sec('Equipos y partes auxiliares · Bomba hidráulica');
  op('bomba', 'Bomba hidráulica', [['D46', 'No'], ['E46', 'Sí']]);
  x('F46', 'Bomba: Una electroválvula');

  sec('Equipos y partes auxiliares · Seguridad del molde');
  op('segmolde', 'Seguridad del molde', [['D49', 'No'], ['E49', 'Sí']]);

  sec('Equipos y partes auxiliares · Seguridad externa de molde');
  op('segext', 'Seguridad externa de molde', [['D52', 'No'], ['E52', 'Sí']]);

  sec('Equipos y partes auxiliares · Romana automática y tolva');
  op('romana', 'Romana automática', [['D55', 'No'], ['E55', 'Sí']]);
  t('F55', 'Romana · número (equipo general)'); t('I55', 'Punta de máquina de inyección · número');
  x('O55', 'Tolva en máquina: No');
  op('tolva_tam', 'Tamaño de la tolva', [['P55', 'Pequeña'], ['Q55', 'Mediana'], ['R55', 'Grande'], ['S55', 'Especial']]);

  sec('Equipos y partes auxiliares · Ionizador de aire');
  op('ionizador', 'Ionizador de aire', [['D58', 'No'], ['E58', 'Sí']]);
  t('F58', 'Ionizador · número (equipo general)'); t('I57', 'Diámetro externo de la boquilla');
  x('O58', 'Requiere aire al botar piezas: No');
  op('aire_parte', 'Aire en', [['P58', 'Parte fija'], ['Q58', 'Parte móvil'], ['R58', 'Ambas'], ['S58', 'Otro']]);

  sec('Equipos y partes auxiliares · Bandas transportadoras y Valve Gate');
  op('bandas', 'Bandas transportadoras', [['D61', 'No'], ['E61', 'Sí']]);
  t('F61', 'Bandas · número (equipo general)'); t('I60', 'Largo de boquilla'); t('I61', 'Diámetro de agujero de la boquilla');
  x('O61', 'Valve Gate: No');
  op('vg_origen', 'Valve Gate · equipo', [['P61', 'Externo'], ['Q61', 'Máquina']]);
  op('vg_accion', 'Valve Gate · accionamiento', [['R61', 'Aire'], ['S61', 'Hidráulico']]);

  sec('Equipos y partes auxiliares · Mesa de inspección y enfriamiento');
  op('mesa', 'Mesa de inspección', [['D64', 'No'], ['E64', 'Sí']]);
  t('F64', 'Mesa · número (equipo general)'); t('I64', 'Radio');
  op('enfria', 'Equipo de enfriamiento del molde', [['N64', 'Chiller'], ['P64', 'Calentador de aceite'], ['R64', 'Calentador de agua']], true);
  t('N67', 'Chiller · número'); t('P67', 'Calentador de aceite · número'); t('R67', 'Calentador de agua · número');

  sec('Equipos y partes auxiliares · Enfriamiento por vacío del molde');
  op('vacio', 'Enfriamiento por vacío del molde', [['D67', 'No'], ['E67', 'Sí']]);
  t('F67', 'Vacío · número (equipo general)'); t('I66', 'Punta general'); t('I67', 'Punta con sello');

  sec('Equipos y partes auxiliares · Punta filtro y controlador de temperatura del molde');
  t('I69', 'Punta filtro');
  x('N70', 'Usa controlador de temperatura de molde'); t('O70', 'Controlador · número'); t('Q70', 'Controlador · marca'); n('R70', 'Controlador · zonas'); n('S70', 'Controlador · zonas activas');

  // ---- Página 2 ----
  sec('Presión de Inyección (psi)', true); vm('C79', 'E79', 'P1');
  sec('Velocidad de Inyección (mm/s)', true); vm('G79', 'I79', 'V1'); vm('G82', 'I82', 'V2', 'texto'); vm('G86', 'I86', 'V3', 'texto');
  sec('Límite de Presión de Inyección (psi)', true); vm('K79', 'M79', 'P');
  sec('Temperatura de Barril (°F)', true);
  vm('K81', 'M81', 'Zona 1 (°F)'); vm('K82', 'M82', 'Zona 2 (°F)'); vm('K83', 'M83', 'Zona 3 (°F)'); vm('K84', 'M84', 'Zona 4 (°F)'); vm('K85', 'M85', 'Zona 5 (°F)');
  vm('K86', 'M86', 'Zona 6 (°F)', 'texto'); vm('K87', 'M87', 'Zona 7 (°F)', 'texto');
  sec('Temperatura de Enfriamiento Parte Fija del Molde (Chiller)', true); vm('P80', 'R80', '°C'); vm('P81', 'R81', '°F');
  sec('Temperatura de Enfriamiento Parte Móvil del Molde (Chiller)', true); vm('P84', 'R84', '°C'); vm('P85', 'R85', '°F');
  sec('Presión de Empaque (psi)', true); vm('C87', 'E87', 'P1'); vm('C88', 'E88', 'P2'); vm('C89', 'E89', 'P3');
  sec('Tiempo de Inyección (sec)', true); vm('G90', 'I90', 'T', 'texto');
  sec('Tiempo de Enfriamiento (sec)', true); vm('K89', 'M89', 'T');
  sec('Tiempo de Empaque (sec)', true); vm('C91', 'E91', 'T1'); vm('C92', 'E92', 'T2'); vm('C93', 'E93', 'T3');
  sec('Ciclo del Proceso (sec)', true); vm('K91', 'M91', 'C');
  sec('Transferencia (mm)', true); vm('G93', 'I93', 'P');
  sec('Presión de Cierre Molde (Ton)', true); vm('K93', 'M93', 'P', 'texto');

  sec('Controlador de Temperaturas Molde (°F)');
  n('C100', 'Zona 1 (°F)'); n('C101', 'Zona 2 (°F)'); n('C102', 'Zona 3 (°F)'); n('C103', 'Zona 4 (°F)'); n('C104', 'Zona 5 (°F)'); n('C105', 'Zona 6 (°F)'); n('C106', 'Zona 7 (°F)');
  n('E100', 'Zona 8 (°F)'); n('E101', 'Zona 9 (°F)'); n('E102', 'Zona 10 (°F)'); n('E103', 'Zona 11 (°F)');

  sec('Peso de Piezas y coladas');
  for (var i = 0; i < 16; i++) n('C' + (110 + i), 'Cavidad J ' + (i + 1) + ' · peso (g)');

  sec('Comentarios, notas, cuidados especiales');
  t('F109', 'Comentarios, notas, cuidados especiales', 'largo');

  sec('Otros parámetros de proceso');
  [['128', 'Temperatura de masa (°F)'], ['129', 'Contrapresión de carga (psi)'], ['130', 'Temperatura del equipo que enfría parte auxiliar móvil (°C)'],
   ['131', 'Temperatura del equipo que enfría parte auxiliar fija (°C)'], ['132', 'Cojín de inyección (mm)']].forEach(function (f) {
    n('H' + f[0], f[1] + ' · valor'); n('I' + f[0], f[1] + ' · +'); n('J' + f[0], f[1] + ' · −');
  });

  /* ---- utilidades ---- */
  var PREFILL = { F8: 1, F11: 1 };
  // celdas de letra roja en el Excel (se muestran en rojo con fondo gris claro)
  var ROJAS = {};
  'G79,I79,G82,I82,G86,I86,C87,E87,C88,E88,C89,E89,K89,M89,G90,I90,C91,E91,C92,E92,C93,E93'.split(',').forEach(function (k) { ROJAS[k] = 1; });
  function colNum(col) { var v = 0; for (var i = 0; i < col.length; i++) v = v * 26 + (col.charCodeAt(i) - 64); return v; }
  function partesRef(ref) { var m = /^([A-Z]+)(\d+)$/.exec(ref); return { col: m[1], cn: colNum(m[1]), fila: +m[2] }; }
  function celdasDe(c) { return c.tipo === 'opcion' ? c.celdas.map(function (k) { return k.celda; }) : [c.celda]; }
  function todasLasCeldas() { var out = []; CAMPOS.forEach(function (c) { celdasDe(c).forEach(function (k) { out.push(k); }); }); return out; }
  function llena(v) { return v != null && String(v).trim() !== ''; }
  // unidades de conteo: cada campo suelto y cada grupo de opciones cuenta uno
  function avanceDe(valores) {
    var llenos = 0;
    CAMPOS.forEach(function (c) { if (celdasDe(c).some(function (k) { return llena(valores[k]); })) llenos++; });
    return { llenos: llenos, total: CAMPOS.length };
  }
  function tieneDatos(valores) {
    return Object.keys(valores || {}).some(function (k) { return !PREFILL[k] && llena(valores[k]); });
  }
  function claveDe(pn) { return String(pn == null ? '' : pn).trim().toLowerCase(); }
  function nombreArchivo(pn) {
    var s = String(pn == null ? '' : pn).replace(/[\u0000-\u001f<>:"\/\\|?*]/g, '').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
    return s ? 'Set Up ' + s + '.xlsx' : 'Set Up.xlsx';
  }
  function hoyIso() {
    var d = new Date(), p = function (v) { return (v < 10 ? '0' : '') + v; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function serialDe(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) + 25569;
  }

  /* ---- plan de escritura: para cada celda de CAMPOS qué se escribe ---- */
  // devuelve { 'F7': {k:'s'|'n'|'v', v:'...'} }  (s = texto, n = número, v = vacío)
  function planDe(valores) {
    valores = valores || {};
    var plan = {};
    function texto(celda, v) { v = v == null ? '' : String(v).replace(/\r\n?/g, '\n'); plan[celda] = v.trim() === '' ? { k: 'v' } : { k: 's', v: v }; }
    CAMPOS.forEach(function (c) {
      if (c.tipo === 'opcion') {
        c.celdas.forEach(function (k) { texto(k.celda, llena(valores[k.celda]) ? (k.marca || 'X') : (k.vacio || '')); });
      } else if (c.tipo === 'x') {
        texto(c.celda, llena(valores[c.celda]) ? 'X' : '');
      } else if (c.tipo === 'numero') {
        var v = valores[c.celda];
        if (/^\s*-?\d+(?:[.,]\d+)?\s*$/.test(String(v == null ? '' : v))) plan[c.celda] = { k: 'n', v: String(v).trim().replace(',', '.') };
        else texto(c.celda, v);
      } else if (c.tipo === 'fecha') {
        var sr = serialDe(valores[c.celda]);
        if (sr != null) plan[c.celda] = { k: 'n', v: String(sr) }; else texto(c.celda, valores[c.celda]);
      } else texto(c.celda, valores[c.celda]);
    });
    return plan;
  }

  function escXml(s) {
    return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function celdaXml(ref, s, p) {
    var sa = s != null ? ' s="' + s + '"' : '';
    if (p.k === 'v') return '<c r="' + ref + '"' + sa + '/>';
    if (p.k === 'n') return '<c r="' + ref + '"' + sa + '><v>' + p.v + '</v></c>';
    return '<c r="' + ref + '"' + sa + ' t="inlineStr"><is><t xml:space="preserve">' + escXml(p.v) + '</t></is></c>';
  }

  // Llena el XML de la hoja: para cada celda de CAMPOS pone su valor (o la deja vacía), conservando el estilo s.
  // No toca celdas con fórmula. Inserta celdas y filas que falten, en orden.
  function llenarHoja(xml, valores) {
    var plan = planDe(valores);
    var porFila = {};
    Object.keys(plan).forEach(function (ref) { var pr = partesRef(ref); (porFila[pr.fila] = porFila[pr.fila] || []).push({ ref: ref, cn: pr.cn, p: plan[ref] }); });

    var ini = xml.indexOf('<sheetData'), fin = xml.indexOf('</sheetData>');
    var vacio = false;
    if (ini < 0) throw new Error('La plantilla no tiene datos de hoja');
    var ini2 = xml.indexOf('>', ini);
    if (xml.charAt(ini2 - 1) === '/') { vacio = true; fin = ini2 + 1; }
    var antes = xml.slice(0, ini), dentro = vacio ? '' : xml.slice(ini2 + 1, fin), despues = vacio ? xml.slice(fin) : xml.slice(fin + '</sheetData>'.length);

    // filas existentes
    var filas = [], re = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g, m;
    while ((m = re.exec(dentro))) {
      var rm = /\br="(\d+)"/.exec(m[1]);
      filas.push({ n: rm ? +rm[1] : 0, attrs: m[1], inner: m[2] || '' });
    }
    var existentes = {};
    filas.forEach(function (f) { existentes[f.n] = f; });

    Object.keys(porFila).forEach(function (fn) {
      var ops = porFila[fn].sort(function (a, b) { return a.cn - b.cn; });
      var f = existentes[fn];
      if (!f) { f = { n: +fn, attrs: ' r="' + fn + '"', inner: '' }; filas.push(f); existentes[fn] = f; }
      // separar celdas
      var celdas = [], rc = /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, cm, inserto = false;
      while ((cm = rc.exec(f.inner))) celdas.push({ cn: colNum(cm[1]), ref: cm[1] + fn, attrs: cm[2], inner: cm[3], xml: cm[0] });
      ops.forEach(function (o) {
        var idx = -1;
        for (var i = 0; i < celdas.length; i++) if (celdas[i].cn === o.cn) { idx = i; break; }
        if (idx >= 0) {
          var c = celdas[idx];
          if (c.inner && /<f[\s>\/]/.test(c.inner)) return; // fórmula: no se toca
          var sm = /\bs="(\d+)"/.exec(c.attrs);
          c.xml = celdaXml(o.ref, sm ? sm[1] : null, o.p);
        } else {
          var pos = celdas.length;
          for (var j = 0; j < celdas.length; j++) if (celdas[j].cn > o.cn) { pos = j; break; }
          celdas.splice(pos, 0, { cn: o.cn, ref: o.ref, xml: celdaXml(o.ref, null, o.p) });
          inserto = true;
        }
      });
      f.inner = celdas.map(function (c) { return c.xml; }).join('');
      if (inserto) f.attrs = f.attrs.replace(/\sspans="[^"]*"/, '');
    });

    filas.sort(function (a, b) { return a.n - b.n; });
    var nuevo = filas.map(function (f) { return '<row' + f.attrs + '>' + f.inner + '</row>'; }).join('');
    return antes + '<sheetData>' + nuevo + '</sheetData>' + despues;
  }

  // fullCalcOnLoad para que Excel recalcule las fórmulas (°C) al abrir
  function ajustarLibro(xml) {
    if (/<calcPr\b[^>]*\/>/.test(xml)) {
      return xml.replace(/<calcPr\b([^>]*?)\/>/, function (all, a) {
        a = a.replace(/\sfullCalcOnLoad="[^"]*"/, '');
        return '<calcPr' + a + ' fullCalcOnLoad="1"/>';
      });
    }
    var sig = /<(oleSize|customWorkbookViews|pivotCaches|smartTagPr|smartTagTypes|webPublishing|fileRecoveryPr|webPublishObjects|extLst)\b/.exec(xml);
    var pos = sig ? sig.index : xml.lastIndexOf('</workbook>');
    if (pos < 0) return xml;
    return xml.slice(0, pos) + '<calcPr fullCalcOnLoad="1"/>' + xml.slice(pos);
  }

  /* ---- ZIP: lectura (directorio central) ---- */
  // inflar(Uint8Array) -> Uint8Array | Promise<Uint8Array>, para método 8 (deflate sin cabecera)
  async function leerZip(bytes, inflar) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), fin = -1;
    for (var i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) { if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break; } }
    if (fin < 0) throw new Error('El archivo no es un Excel válido (.xlsx)');
    var cuantas = dv.getUint16(fin + 10, true), p = dv.getUint32(fin + 16, true), out = [], dec = new TextDecoder('utf-8');
    for (var k = 0; k < cuantas; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('El Excel está dañado');
      var metodo = dv.getUint16(p + 10, true), comp = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      var ruta = dec.decode(bytes.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + el + cl;
      if (ruta.slice(-1) === '/') { out.push({ ruta: ruta, dir: true }); continue; }
      if (dv.getUint32(off, true) !== 0x04034b50) throw new Error('El Excel está dañado');
      var ini = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      var crudo = bytes.subarray(ini, ini + comp), datos;
      if (metodo === 0) datos = crudo.slice();
      else if (metodo === 8) datos = await inflar(crudo);
      else throw new Error('El Excel usa una compresión no compatible');
      out.push({ ruta: ruta, datos: datos });
    }
    return out;
  }

  function validacionLogica() {
    if (global && global.Validacion && global.Validacion.logica) return global.Validacion.logica;
    if (typeof require === 'function') return require('./validacion.js').logica;
    throw new Error('Falta validacion.js');
  }

  // arma el xlsx lleno a partir de los bytes de la plantilla y los valores del formulario
  async function armarXlsx(bytesPlantilla, valores, inflar) {
    var VL = validacionLogica(), enc = new TextEncoder(), dec = new TextDecoder('utf-8');
    var entradas = await leerZip(bytesPlantilla, inflar), vioHoja = false, ahora = Date.now();
    var salida = entradas.map(function (e) {
      if (e.dir) return { ruta: e.ruta, dir: true };
      var datos = e.datos;
      if (e.ruta === 'xl/worksheets/sheet1.xml') { datos = enc.encode(llenarHoja(dec.decode(datos), valores)); vioHoja = true; }
      else if (e.ruta === 'xl/workbook.xml') datos = enc.encode(ajustarLibro(dec.decode(datos)));
      return { ruta: e.ruta, datos: datos, crc: VL.crc32(datos), tam: datos.length, fecha: ahora };
    });
    if (!vioHoja) throw new Error('Esa plantilla no trae la hoja de Set-Up (xl/worksheets/sheet1.xml)');
    var partes = VL.armarZip(salida), total = 0, i;
    for (i = 0; i < partes.length; i++) total += partes[i].length;
    var out = new Uint8Array(total), pos = 0;
    for (i = 0; i < partes.length; i++) { out.set(partes[i], pos); pos += partes[i].length; }
    return out;
  }

  /* ---- conversión °C ↔ °F (solo ayuda al llenar; las celdas son las mismas de CAMPOS) ---- */
  function cAF(c) { return c * 9 / 5 + 32; }
  function fAC(f) { return (f - 32) * 5 / 9; }
  function tolCAF(c) { return c * 9 / 5; }
  function tolFAC(f) { return f * 5 / 9; }
  // pares [celda °C, celda °F, es tolerancia]
  var PARES_TEMP = [['P80', 'P81', false], ['R80', 'R81', true], ['P84', 'P85', false], ['R84', 'R85', true]];
  // zonas del controlador del molde: el °F es campo; el °C del Excel es fórmula (no se escribe)
  var ZONAS_F = ['C100', 'C101', 'C102', 'C103', 'C104', 'C105', 'C106', 'E100', 'E101', 'E102', 'E103'];
  var SECCIONES_TEMP = ['Temperatura de Enfriamiento Parte Fija del Molde (Chiller)', 'Temperatura de Enfriamiento Parte Móvil del Molde (Chiller)', 'Controlador de Temperaturas Molde (°F)'];
  function numTemp(v) {
    var s = String(v == null ? '' : v).trim().replace(',', '.');
    return /^-?\d+(\.\d*)?$|^-?\.\d+$/.test(s) ? parseFloat(s) : null;
  }
  // convierte un texto con la función f: vacío → vacío; no numérico → mismo texto; número → 1 decimal
  function convTexto(v, f) {
    var t = String(v == null ? '' : v).trim();
    if (t === '') return '';
    var x = numTemp(t);
    if (x === null) return t;
    return String(Math.round(f(x) * 10) / 10);
  }
  // celdaEditada → { celda: la otra celda del par, valor: su texto } o null si no pertenece a un par
  function convertirPar(celdaEditada, valor) {
    for (var i = 0; i < PARES_TEMP.length; i++) {
      var p = PARES_TEMP[i];
      if (celdaEditada === p[0]) return { celda: p[1], valor: convTexto(valor, p[2] ? tolCAF : cAF) };
      if (celdaEditada === p[1]) return { celda: p[0], valor: convTexto(valor, p[2] ? tolFAC : fAC) };
    }
    return null;
  }

  var Logica = {
    SECCIONES: SECCIONES, CAMPOS: CAMPOS, llenarHoja: llenarHoja, leerZip: leerZip, armarXlsx: armarXlsx, nombreArchivo: nombreArchivo,
    ajustarLibro: ajustarLibro, planDe: planDe, celdasDe: celdasDe, todasLasCeldas: todasLasCeldas, avanceDe: avanceDe, tieneDatos: tieneDatos,
    claveDe: claveDe, serialDe: serialDe, hoyIso: hoyIso, PREFILL: PREFILL, ROJAS: ROJAS, SECCIONES_TEMP: SECCIONES_TEMP,
    cAF: cAF, fAC: fAC, tolCAF: tolCAF, tolFAC: tolFAC, PARES_TEMP: PARES_TEMP, ZONAS_F: ZONAS_F, convTexto: convTexto, convertirPar: convertirPar
  };

  /* =================== Interfaz (solo en el navegador) =================== */
  var SetUp = { logica: Logica };
  if (global && global.document) (function () {
    var doc = global.document;
    var app = null, raiz = null, cssPuesto = false, cuerpo = null, avTxt = null, avBarra = null;
    var pnAct = '', desdeBib = false, valores = {}, plantillaBytes = null, tok = 0, tmr = null, sucio = false, dbp = null, armando = false;
    var refCampos = [];   // para repintar píldoras

    var CSS = '' +
      '#su-raiz{position:fixed;inset:0;z-index:121;display:none;flex-direction:column;background:linear-gradient(160deg,#f8f5ef 0%,#efeadf 100%);color:#1f2430;font-family:system-ui,"Segoe UI",Roboto,sans-serif;font-size:16px}' +
      '#su-raiz *{box-sizing:border-box}' +
      '.su-cab{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 16px;background:rgba(255,255,255,.9);border-bottom:1px solid rgba(15,23,42,.08)}' +
      '.su-cab h2{margin:0;font-size:22px;font-weight:600;flex:1 1 200px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.su-btn{min-height:44px;min-width:44px;padding:0 16px;border-radius:14px;border:1px solid rgba(15,23,42,.12);background:#fff;color:#1f2430;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation;display:inline-flex;align-items:center;justify-content:center;gap:6px}' +
      '.su-btn.az{background:#2F6FED;border-color:#2F6FED;color:#fff}' +
      '.su-btn[disabled]{opacity:.5}' +
      '.su-btn:active{transform:scale(.97)}' +
      '.su-nota{padding:4px 16px;font-size:13px;color:#4b5563;background:rgba(255,255,255,.9)}' +
      '.su-cuerpo{flex:1 1 auto;overflow:auto;padding:8px 16px 24px;-webkit-overflow-scrolling:touch;touch-action:pan-y}' +
      '.su-sec{margin:16px 0 0;padding:10px 14px;border-radius:12px 12px 0 0;font-size:17px;font-weight:700;background:#D9D9D9;color:#1f2430}' +
      '.su-sec.osc{background:#404040;color:#fff}' +
      '.su-grid{display:grid;grid-template-columns:1fr;gap:10px 16px;padding:12px 14px;background:#fff;border-radius:0 0 12px 12px;box-shadow:0 1px 2px rgba(15,23,42,.06)}' +
      '@media (min-width:760px){.su-grid{grid-template-columns:1fr 1fr}}' +
      '.su-campo{display:flex;flex-direction:column;gap:4px;min-width:0}' +
      '.su-campo.ancho{grid-column:1/-1}' +
      '.su-campo label,.su-campo .su-lb{font-weight:600;font-size:14px;color:#374151}' +
      '.su-in{width:100%;min-height:44px;border-radius:10px;border:1px solid rgba(15,23,42,.25);padding:6px 12px;font:inherit;font-size:16px;background:#FFF7B0;color:#1f2430}' +
      '.su-in.rojo{background:#eeeeee;color:#C00000}' +
      'textarea.su-in{min-height:220px;resize:vertical;line-height:1.35}' +
      '.su-in:focus{outline:3px solid #2F6FED;outline-offset:1px;background:#fff}' +
      '.su-tnota{padding:6px 14px 0;font-size:12px;color:#4b5563;background:#fff}' +
      '.su-par{display:flex;gap:8px;align-items:center}' +
      '.su-par>.su-in{flex:1 1 auto;min-width:0}' +
      '.su-cw{display:flex;align-items:center;gap:4px;flex:0 0 38%}' +
      '.su-cl{font-weight:600;font-size:14px;color:#374151}' +
      '.su-in.su-c{background:#fff}' +
      '.su-pils{display:flex;flex-wrap:wrap;gap:8px}' +
      '.su-pil{min-height:44px;padding:0 16px;border-radius:22px;border:2px solid #9aa3b2;background:#FFF7B0;color:#1f2430;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation}' +
      '.su-pil.on{background:#15803d;border-color:#15803d;color:#fff}' +
      '.su-pil:active{transform:scale(.97)}' +
      '.su-pie{display:flex;align-items:center;gap:14px;padding:10px 16px;background:rgba(255,255,255,.92);border-top:1px solid rgba(15,23,42,.08)}' +
      '.su-pie b{white-space:nowrap}' +
      '.su-barra{flex:1 1 auto;height:12px;border-radius:7px;background:#dfe3ea;overflow:hidden}' +
      '.su-barra i{display:block;height:100%;background:#15803d;width:0;transition:width .2s}';

    function ponerCss() {
      if (cssPuesto) return;
      var s = doc.createElement('style'); s.id = 'su-css'; s.textContent = CSS; doc.head.appendChild(s); cssPuesto = true;
    }
    function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
    function toast(t, ms) { try { if (app && app.toast) app.toast(t, ms); } catch (e) { /* nada */ } }

    /* ---- IndexedDB propia ---- */
    function abrirDb() {
      if (dbp) return dbp;
      dbp = new Promise(function (ok, mal) {
        var rq = global.indexedDB.open('ldp-setup', 1);
        rq.onupgradeneeded = function () {
          var db = rq.result;
          if (!db.objectStoreNames.contains('hojas')) db.createObjectStore('hojas');
          if (!db.objectStoreNames.contains('plantilla')) db.createObjectStore('plantilla');
        };
        rq.onsuccess = function () { ok(rq.result); };
        rq.onerror = function () { dbp = null; mal(rq.error); };
      });
      return dbp;
    }
    function pedir(store, modo, f) {
      return abrirDb().then(function (db) {
        return new Promise(function (ok, mal) {
          var tx = db.transaction(store, modo), rq = f(tx.objectStore(store));
          tx.oncomplete = function () { ok(rq ? rq.result : undefined); };
          tx.onerror = tx.onabort = function () { mal(tx.error); };
        });
      });
    }
    function leerHoja(pn) { return pedir('hojas', 'readonly', function (s) { return s.get(Logica.claveDe(pn)); }); }
    function guardarHoja(pn, vals) { return pedir('hojas', 'readwrite', function (s) { return s.put({ pn: String(pn).trim(), valores: vals, modificada: Date.now() }, Logica.claveDe(pn)); }); }

    function inflarNavegador(bytes) {
      return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
    }

    /* ---- guardado automático ---- */
    function programarGuardado() {
      sucio = true;
      if (tmr) clearTimeout(tmr);
      tmr = setTimeout(vaciarGuardado, 400);
    }
    function vaciarGuardado() {
      if (tmr) { clearTimeout(tmr); tmr = null; }
      if (!sucio) return Promise.resolve();
      sucio = false;
      var limpio = {}; Object.keys(valores).forEach(function (k) { if (llena(valores[k])) limpio[k] = valores[k]; });
      return guardarHoja(pnAct, limpio).catch(function (e) { toast('No se pudo guardar: ' + (e && e.message || e), 4000); });
    }
    function poner(celda, v) { if (llena(v)) valores[celda] = v; else delete valores[celda]; programarGuardado(); pintarAvance(); }

    function pintarAvance() {
      var a = Logica.avanceDe(valores);
      if (avTxt) avTxt.textContent = 'Llenos ' + a.llenos + ' de ' + a.total;
      if (avBarra) avBarra.style.width = Math.round(100 * a.llenos / a.total) + '%';
    }

    /* ---- píldoras ---- */
    function pildora(texto, activa, alTocar) {
      var b = el('button', 'su-pil' + (activa ? ' on' : ''), (activa ? '✓ ' : '') + texto);
      b.type = 'button'; b.setAttribute('aria-pressed', activa ? 'true' : 'false');
      b.addEventListener('click', alTocar);
      return b;
    }
    function campoPildoras(c, pintarPils) {
      var f = el('div', 'su-campo'), lb = el('div', 'su-lb', c.etiqueta), cont = el('div', 'su-pils');
      f.appendChild(lb); f.appendChild(cont);
      pintarPils(cont);
      return f;
    }

    function construirCampo(c) {
      var f, inp;
      if (c.tipo === 'opcion') {
        return campoPildoras(c, function pint(cont) {
          cont.innerHTML = '';
          c.celdas.forEach(function (k) {
            cont.appendChild(pildora(k.etiqueta, llena(valores[k.celda]), function () {
              var estaba = llena(valores[k.celda]);
              if (!c.multiple) c.celdas.forEach(function (o) { if (o.celda !== k.celda) delete valores[o.celda]; });
              if (estaba) delete valores[k.celda]; else valores[k.celda] = 'X';
              programarGuardado(); pintarAvance(); pint(cont);
            }));
          });
        });
      }
      if (c.tipo === 'x') {
        return campoPildoras({ etiqueta: '' }, function pint(cont) {
          cont.innerHTML = '';
          cont.appendChild(pildora(c.etiqueta, llena(valores[c.celda]), function () {
            if (llena(valores[c.celda])) delete valores[c.celda]; else valores[c.celda] = 'X';
            programarGuardado(); pintarAvance(); pint(cont);
          }));
        });
      }
      if (c.tipo === 'eleccion') {
        return campoPildoras(c, function pint(cont) {
          cont.innerHTML = '';
          c.opciones.forEach(function (o) {
            cont.appendChild(pildora(o, valores[c.celda] === o, function () {
              if (valores[c.celda] === o) delete valores[c.celda]; else valores[c.celda] = o;
              programarGuardado(); pintarAvance(); pint(cont);
            }));
          });
        });
      }
      f = el('div', 'su-campo' + (c.tipo === 'largo' ? ' ancho' : ''));
      var lb = el('label', '', c.etiqueta); inp = c.tipo === 'largo' ? el('textarea', 'su-in') : el('input', 'su-in');
      if (ROJAS[c.celda]) inp.className += ' rojo';
      inp.id = 'su-' + c.celda; lb.htmlFor = inp.id; inp.setAttribute('autocomplete', 'off');
      if (c.tipo !== 'largo') {
        inp.type = c.tipo === 'fecha' ? 'date' : 'text';
        if (c.tipo === 'numero') inp.setAttribute('inputmode', 'decimal');
      }
      inp.value = valores[c.celda] != null ? valores[c.celda] : '';
      var cin = null;
      inp.addEventListener('input', function () {
        poner(c.celda, inp.value);
        var par = Logica.convertirPar(c.celda, inp.value);
        if (par) { var o = doc.getElementById('su-' + par.celda); if (o) o.value = par.valor; poner(par.celda, par.valor); }
        if (cin) cin.value = Logica.convTexto(inp.value, Logica.fAC);
      });
      f.appendChild(lb);
      if (Logica.ZONAS_F.indexOf(c.celda) >= 0) {
        // casilla °C auxiliar: NO es campo (el °C del Excel es fórmula); solo llena el °F
        var fila = el('div', 'su-par'), cw = el('div', 'su-cw'), clb = el('span', 'su-cl', '°C');
        cin = el('input', 'su-in su-c'); cin.type = 'text'; cin.setAttribute('inputmode', 'decimal'); cin.setAttribute('autocomplete', 'off'); cin.setAttribute('aria-label', c.etiqueta.replace('°F', '°C'));
        cin.value = Logica.convTexto(valores[c.celda], Logica.fAC);
        cin.addEventListener('input', function () { var v = Logica.convTexto(cin.value, Logica.cAF); inp.value = v; poner(c.celda, v); });
        cw.appendChild(clb); cw.appendChild(cin);
        fila.appendChild(inp); fila.appendChild(cw); f.appendChild(fila);
      } else f.appendChild(inp);
      return f;
    }

    /* ---- plantilla (viene en la app) ---- */
    async function bytesPlantilla() {
      if (plantillaBytes) return plantillaBytes;
      try {
        var rs = await fetch('plantillas/setup.xlsx');
        if (!rs.ok) return null;
        plantillaBytes = new Uint8Array(await rs.arrayBuffer());
        return plantillaBytes;
      } catch (e) { return null; }
    }

    /* ---- generar y descargar ---- */
    async function generar(pn, vals) {
      var plant = await bytesPlantilla();
      if (!plant) return null;
      var bytes = await armarXlsx(plant, vals, inflarNavegador);
      return { nombre: nombreArchivo(pn), blob: new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) };
    }
    async function descargar(btn) {
      if (armando) return;
      armando = true; btn.disabled = true; btn.textContent = 'Guardando y armando…';
      try {
        await vaciarGuardado();
        var r = await generar(pnAct, valores);
        if (!r) { toast('No se pudo leer la plantilla del Excel; conéctese a internet una vez', 5000); return; }
        var u = URL.createObjectURL(r.blob), a = doc.createElement('a');
        a.href = u; a.download = r.nombre; doc.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
        toast('Excel listo: ' + r.nombre, 3500);
      } catch (e) { toast('No se pudo armar el Excel: ' + (e && e.message || e), 5000); }
      finally { armando = false; btn.disabled = false; btn.textContent = 'Guardar y descargar Excel'; }
    }

    /* ---- pantalla ---- */
    function pintar() {
      if (!raiz) return;
      raiz.innerHTML = '';
      var cab = el('div', 'su-cab');
      var bAt = el('button', 'su-btn', '‹ Atrás'); bAt.type = 'button'; bAt.addEventListener('click', atras);
      var bD = el('button', 'su-btn az', 'Guardar y descargar Excel'); bD.type = 'button'; bD.addEventListener('click', function () { descargar(bD); });
      cab.appendChild(bAt); cab.appendChild(el('h2', '', 'Hoja de Set-Up · ' + pnAct)); cab.appendChild(bD);
      var nota = el('div', 'su-nota', 'Llene solo lo amarillo y lo rojo; lo demás queda igual que su formato.');
      cuerpo = el('div', 'su-cuerpo');
      SECCIONES.forEach(function (s) {
        var g = el('div', 'su-grid'), hay = false;
        CAMPOS.forEach(function (c) { if (c.seccion === s.titulo) { g.appendChild(construirCampo(c)); hay = true; } });
        if (!hay) return;
        cuerpo.appendChild(el('div', 'su-sec' + (s.oscuro ? ' osc' : ''), s.titulo));
        if (Logica.SECCIONES_TEMP.indexOf(s.titulo) >= 0) cuerpo.appendChild(el('div', 'su-tnota', 'Escriba en °C o en °F: el otro se llena solo.'));
        cuerpo.appendChild(g);
      });
      var pie = el('div', 'su-pie'); avTxt = el('b'); var br = el('div', 'su-barra'); avBarra = el('i'); br.appendChild(avBarra);
      pie.appendChild(avTxt); pie.appendChild(br);
      raiz.appendChild(cab); raiz.appendChild(nota); raiz.appendChild(cuerpo); raiz.appendChild(pie);
      pintarAvance();
    }

    function cerrar() { tok++; vaciarGuardado(); if (raiz) { raiz.style.display = 'none'; raiz.innerHTML = ''; } cuerpo = null; avTxt = null; avBarra = null; }
    function atras() {
      var pn = pnAct, vuelve = desdeBib;
      cerrar();
      if (vuelve && global.Biblioteca && global.Biblioteca.abrir) global.Biblioteca.abrir(pn);
    }

    SetUp.init = function (a) {
      app = a; ponerCss();
      if (!raiz) { raiz = el('div'); raiz.id = 'su-raiz'; doc.body.appendChild(raiz); }
    };
    SetUp.abrir = async function (pn, desdeBiblioteca) {
      if (!raiz) return;
      if (!String(pn || '').trim()) { toast('Escriba primero el número de parte'); return; }
      if (!global.indexedDB) { toast('Este navegador no puede guardar la hoja de Set-Up'); return; }
      var mio = ++tok;
      pnAct = String(pn).trim(); desdeBib = !!desdeBiblioteca; sucio = false;
      try {
        var h = await leerHoja(pnAct);
        if (mio !== tok) return;
        valores = h && h.valores ? h.valores : {};
      } catch (e) { toast('No se pudo abrir la hoja de Set-Up: ' + (e && e.message || e), 5000); return; }
      if (!llena(valores.F8)) valores.F8 = pnAct;
      if (!llena(valores.F11)) valores.F11 = Logica.hoyIso();
      raiz.style.display = 'flex';
      pintar();
    };
    SetUp.cerrar = cerrar;
    // para el ZIP de Validación: { nombre, blob } o null (sin plantilla o sin datos en la hoja de ese PN)
    SetUp.xlsxPara = async function (pn) {
      if (!global.indexedDB) return null;
      if (sucio && Logica.claveDe(pn) === Logica.claveDe(pnAct)) await vaciarGuardado();
      var h = await leerHoja(pn);
      if (!h || !Logica.tieneDatos(h.valores)) return null;
      return generar(pn, h.valores);
    };
  })();

  if (global) global.SetUp = SetUp;
  if (typeof module !== 'undefined' && module.exports) module.exports = SetUp;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
