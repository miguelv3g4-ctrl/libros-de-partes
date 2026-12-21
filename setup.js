// Hoja de Set-Up: formulario en la tablet que llena el Excel de Set-Up de la empresa («Set Up <PN>.xlsx»).
// JS puro, sin dependencias. Exporta window.SetUp (y module.exports en Node, solo la lógica pura en .logica).
// La plantilla de Excel viene en la app (plantillas/setup.xlsx, en caché sin internet). Solo se llenan las celdas amarillas y las de letra roja.
// REGLA DE MIGUEL: es un DOCUMENTO OFICIAL (única excepción: la tabla de zonas de la caja crece con filas nuevas). Nunca cambiar nada del formato (colores, celdas unidas, anchos, altos, bordes,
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
  // regla de Miguel: no todas las resinas llevan secado. El formato tiene una sola casilla (H20, junto a «Si»); con No o N/A
  // la X va delante del texto («X No», «X N/A») y temperatura y tiempo quedan N/A
  op('secado', 'Lleva secado', [['H20', 'Sí'], ['I20', 'No', { marca: 'X No', vacio: 'No' }], ['J20', 'N/A', { marca: 'X N/A', vacio: 'N/A' }]]);
  t('F21', 'Temperatura recomendada'); t('F22', 'Tiempo recomendado'); t('F23', 'Otra información');

  sec('Información sobre Expulsión');
  // regla de Miguel: se pregunta Sí / No (en el formato hay casilla para cada una: P19 junto a «Si», S19 junto a «No»)
  op('expulsion', 'Usa expulsión', [['P19', 'Sí'], ['S19', 'No']]);
  op('barra_sujecion', 'Sujeción de molde a placa expulsora de máquina', [['P20', 'Barra de arriba'], ['P21', 'Barra de abajo']]);   // P20/P21: celdas blancas que Miguel pidió llenar (EXTRA_INFO)
  t('N22', 'Longitud de barras'); n('N23', 'Cantidad de barras');
  op('medida_placa', 'Medida en placa de máquina', [['N25', 'Pulgada'], ['N26', 'Métrica']]);

  sec('Información Sobre Máquina de Inyección');
  n('F25', 'Número de máquina de inyección'); n('F26', 'Tonelaje de la máquina (ton)'); t('F27', 'Diámetro de husillo'); t('F28', 'Capacidad de inyección del husillo');
  el2('F29', 'Requiere aire para trabajar', ['Si', 'No']); t('F30', 'Máquina enfriada por');

  sec('Información sobre Enfriamiento del Molde');
  n('P28', 'Cantidad de equipos'); t('P29', 'Molde con filtro en parte fija'); t('P30', 'Molde con filtro en parte móvil');

  sec('Equipos y partes auxiliares · Robot');
  op('robot', 'Robot', [['D34', 'No'], ['E34', 'Sí']]);
  op('robot_tipo', 'Tipo', [['F34', 'Picker'], ['G34', 'Robot']]);
  x('J33', 'Usa pinza cortador de colada'); x('M33', 'Usa pinza traslado de colada'); x('Q33', 'Usa ventosa traslado de piezas'); t('S33', 'Guardado en memoria');

  sec('Equipos y partes auxiliares · Secador de resina');
  op('secador', 'Secador de resina', [['D37', 'No'], ['E37', 'Sí']]);
  x('F37', 'Deshumidificador'); x('H37', 'Secador');
  t('J37', 'Capacidad del secador'); t('L37', 'Número de secador (equipo general)');
  x('N37', 'Uso fuera de cuarto'); x('R37', 'Uso sobre máquina');

  sec('Equipos y partes auxiliares · Dosificador');
  op('dosificador', 'Dosificador', [['D40', 'No'], ['E40', 'Sí']]);
  x('F40', 'Gravimétrico'); x('H40', 'Volumétrico'); t('J40', 'Disco'); t('L40', 'RPM');
  t('N40', 'Número de dosificador (equipo general)'); t('R39', 'N° de programa');

  sec('Equipos y partes auxiliares · Cargador de resina');
  op('cargador', 'Cargador de resina', [['D43', 'No'], ['E43', 'Sí']]);
  x('F43', 'Manual'); x('H43', 'Filtro externo'); x('J43', 'Filtro incorporado'); x('L43', 'Limpieza por aire');
  t('N43', 'Número de cargador (equipo general)'); t('Q43', 'Tiempo de carga'); t('S43', 'Otro');

  sec('Equipos y partes auxiliares · Bomba hidráulica');
  op('bomba', 'Bomba hidráulica', [['D46', 'No'], ['E46', 'Sí']]);
  x('F46', 'Una electroválvula'); x('H46', 'Dos electroválvulas'); t('J46', 'Flujo'); t('L46', 'Presión');
  t('N46', 'Número de bomba (equipo general)');

  sec('Equipos y partes auxiliares · Seguridad del molde');
  op('segmolde', 'Seguridad del molde', [['D49', 'No'], ['E49', 'Sí']]);
  t('I49', 'Micro final de retroceso del expulsor · cantidad'); t('M49', 'Sensor posición correderas · cantidad'); t('S49', 'Sensor final de carrera parte móvil (core) · cantidad');

  sec('Equipos y partes auxiliares · Seguridad externa de molde');
  op('segext', 'Seguridad externa de molde', [['D52', 'No'], ['E52', 'Sí']]);
  // Cámara, pistón y sensor: botón «lo trae» (valores.__trae_*); al apretarlo aparecen su cantidad y su programa o parte del molde
  t('G52', 'Cámara · cantidad'); t('H52', 'Cámara · programa guardado como');
  t('M52', 'Pistón bota piezas · cantidad'); t('N52', 'Pistón bota piezas · parte del molde');
  t('R52', 'Sensor óptico · cantidad'); t('S52', 'Sensor óptico · parte del molde');

  sec('Equipos y partes auxiliares · Romana automática');
  op('romana', 'Romana automática', [['D55', 'No'], ['E55', 'Sí']]);
  t('F55', 'Número de romana (equipo general)');

  sec('Equipos y partes auxiliares · Ionizador de aire');
  op('ionizador', 'Ionizador de aire', [['D58', 'No'], ['E58', 'Sí']]);
  t('F58', 'Número de ionizador (equipo general)');

  sec('Equipos y partes auxiliares · Bandas transportadoras');
  op('bandas', 'Bandas transportadoras', [['D61', 'No'], ['E61', 'Sí']]);
  t('F61', 'Número de bandas (equipo general)');

  sec('Equipos y partes auxiliares · Mesa de inspección');
  op('mesa', 'Mesa de inspección', [['D64', 'No'], ['E64', 'Sí']]);
  t('F64', 'Número de mesa (equipo general)');

  sec('Equipos y partes auxiliares · Enfriamiento por vacío del molde');
  op('vacio', 'Enfriamiento por vacío del molde', [['D67', 'No'], ['E67', 'Sí']]);
  t('F67', 'Número de equipo de vacío (equipo general)');

  sec('Equipos y partes auxiliares · Tolva en máquina');
  op('tolva', 'Tolva en máquina', [['N55', 'Sí'], ['O55', 'No']]);
  op('tolva_tam', 'Tamaño de la tolva', [['P55', 'Pequeña'], ['Q55', 'Mediana'], ['R55', 'Grande'], ['S55', 'Especial']]);

  sec('Equipos y partes auxiliares · Requiere aire al botar piezas');
  op('aire_botar', 'Requiere aire al botar piezas', [['N58', 'Sí'], ['O58', 'No']]);
  op('aire_parte', 'Aire en', [['P58', 'Parte fija'], ['Q58', 'Parte móvil'], ['R58', 'Ambas'], ['S58', 'Otro']]);

  sec('Equipos y partes auxiliares · Valve Gate');
  op('valve_gate', 'Valve Gate', [['N61', 'Sí'], ['O61', 'No']]);
  op('vg_origen', 'Equipo', [['P61', 'Externo'], ['Q61', 'Máquina']]);
  op('vg_accion', 'Accionamiento', [['R61', 'Aire'], ['S61', 'Hidráulico']]);

  sec('Equipos y partes auxiliares · Equipo de enfriamiento del molde');
  op('enfria', 'Equipo de enfriamiento del molde', [['N64', 'Chiller'], ['P64', 'Calentador de aceite'], ['R64', 'Calentador de agua']]);   // uno solo: los demás y sus números se apagan
  t('N67', 'Número de chiller'); t('P67', 'Número de calentador de aceite'); t('R67', 'Número de calentador de agua');

  sec('Equipos y partes auxiliares · Controlador de temperatura de molde');
  x('N70', 'Usa controlador de temperatura de molde'); t('O70', 'Número de controlador'); t('Q70', 'Marca'); n('R70', 'Zonas'); n('S70', 'Zonas activas');

  sec('Punta de máquina de inyección');
  t('I55', 'Número de punta'); t('I57', 'Diámetro externo de boquilla'); t('I60', 'Largo de boquilla'); t('I61', 'Diámetro de agujero de boquilla');
  t('I64', 'Radio'); el2('I66', 'Punta general', ['Si', 'No', 'N/A']); el2('I67', 'Punta con sello', ['Si', 'No', 'N/A']); el2('I69', 'Punta filtro', ['Si', 'No', 'N/A']);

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
  for (var i = 0; i < 16; i++) n('C' + (110 + i), 'Cavidad ' + (i + 1) + ' · peso (g)');

  sec('Comentarios, notas, cuidados especiales');
  t('F109', 'Comentarios, notas, cuidados especiales', 'largo');

  sec('Otros parámetros de proceso');
  [['128', 'Temperatura de masa (°F)'], ['129', 'Contrapresión de carga (psi)'], ['130', 'Temperatura del equipo que enfría parte auxiliar móvil (°C)'],
   ['131', 'Temperatura del equipo que enfría parte auxiliar fija (°C)'], ['132', 'Cojín de inyección (mm)']].forEach(function (f) {
    n('H' + f[0], f[1] + ' · valor'); n('I' + f[0], f[1] + ' · +'); n('J' + f[0], f[1] + ' · −');
  });

  /* ---- utilidades ---- */
  var PREFILL = { F8: 1, F11: 1 };
  // código de la guía de trabajo (Q17) desde el nombre del archivo en «Guía de trabajo» de Fotos y ZIP: «GT157-P-SM-01 Guía de Trabajo …» → GT157-P-SM-01
  function codigoGuia(nombre) {
    var m = /^\s*([A-Za-z]{1,5}\d+[A-Za-z0-9]*(?:-[A-Za-z0-9]+)+)/.exec(String(nombre || ''));
    return m ? m[1].toUpperCase() : '';
  }
  // número de punta (I55) del cajetín del plano: «BOQUILLA - A -» + «Iny #65» → «Boquilla 65-A» (si el plano no trae la máquina, se usa F25)
  function numeroPunta(texto, maquina) {
    var t = String(texto || '');
    var ml = /BOQUILLA\s*[-–—]?\s*([A-Z])(?![A-Za-z])/i.exec(t);
    if (!ml) return '';
    var mm = /\bIny\.?\s*#?\s*(\d{1,4})\b/i.exec(t), maq = mm ? mm[1] : String(maquina == null ? '' : maquina).trim();
    if (!/^\d{1,4}$/.test(maq)) return '';
    return 'Boquilla ' + maq + '-' + ml[1].toUpperCase();
  }
  // prueba de Autocompletar: vacía todas las casillas verdes (menos la fecha) y guarda una copia en __respaldoVerde para deshacer
  var EXTRAS_AUTO = ['__zonasCaja', '__probes', '__tcus', '__revisar', '__sugeridos'];
  function vaciarVerdes(valores) {
    var vals = {}, resp = { celdas: {}, extras: {} }, n = 0, k;
    for (k in valores) if (Object.prototype.hasOwnProperty.call(valores, k)) vals[k] = valores[k];
    CAMPOS.forEach(function (c) {
      celdasDe(c).forEach(function (cel) {
        if (!esAuto(valores, cel) || !llena(vals[cel])) return;
        resp.celdas[cel] = vals[cel]; delete vals[cel]; n++;
      });
    });
    EXTRAS_AUTO.forEach(function (x) { if (vals[x] != null) { resp.extras[x] = vals[x]; delete vals[x]; if (x === '__zonasCaja') n += Object.keys(resp.extras[x]).length; } });
    if (n) vals.__respaldoVerde = resp;
    return { valores: vals, n: n };
  }
  // deshacer: devuelve lo respaldado solo a las casillas que siguen vacías
  function deshacerVaciado(valores) {
    var r = valores && valores.__respaldoVerde, vals = {}, n = 0, k;
    for (k in valores) if (Object.prototype.hasOwnProperty.call(valores, k)) vals[k] = valores[k];
    delete vals.__respaldoVerde;
    if (!r) return { valores: vals, n: 0 };
    Object.keys(r.celdas || {}).forEach(function (c) { if (!llena(vals[c])) { vals[c] = r.celdas[c]; n++; } });
    Object.keys(r.extras || {}).forEach(function (x) { if (vals[x] == null) vals[x] = r.extras[x]; });
    return { valores: vals, n: n };
  }
  // código del producto (F8) del nombre de la guía de trabajo: «GT157-P-SM-01 Guía de Trabajo PT00113899-R1 CAM…» → PT00113899-R1
  function productoGuia(nombre) {
    var s = String(nombre || '').replace(/\.[a-z0-9]{2,5}$/i, ''), g = codigoGuia(s);
    if (g) s = s.slice(s.toUpperCase().indexOf(g) + g.length);
    var m = /(?:^|[^A-Za-z0-9])([A-Za-z]{1,4}\d{5,}(?:-R\d+)?)(?![A-Za-z0-9])/.exec(s);
    return m ? m[1].toUpperCase() : '';
  }
  // número de parte sin sufijo: letras + 5 o más dígitos («PT00113899-R1», «PT 00113899» → «PT00113899»)
  function pnBase(t) { var m = /([A-Za-z]{1,4})[ \-]?(\d{5,})(?!\d)/.exec(String(t || '')); return m ? (m[1] + m[2]).toUpperCase() : ''; }
  // todos los números de parte de un texto (por ejemplo el cajetín del plano), sin sufijo y sin repetir
  function pnsEnTexto(t) {
    var re = /(?:^|[^A-Za-z0-9])([A-Za-z]{1,4})[ \-]?(\d{5,})(?!\d)/g, m, out = [], s = String(t || '');
    while ((m = re.exec(s))) { var p = (m[1] + m[2]).toUpperCase(); if (out.indexOf(p) < 0) out.push(p); }
    return out;
  }
  // regla de Miguel: el número de parte (sin sufijo) de la guía y del plano tiene que ser el del protocolo.
  // Solo se comparan los que empiezan con las mismas letras que el del protocolo (PT…); devuelve el aviso o ''
  function revisarPN(proto, fuente, encontrados) {
    var b = pnBase(proto), letras = (/^[A-Z]+/.exec(b) || [''])[0];
    var cand = (encontrados || []).map(pnBase).filter(function (p) { return p && p.indexOf(letras) === 0 && /^\d/.test(p.slice(letras.length)); });
    if (!b || !cand.length || cand.indexOf(b) >= 0) return '';
    return '⚠ El número de parte ' + fuente + ' (' + cand[0] + ') no coincide con el del protocolo (' + b + '). Revise cuál es el correcto.';
  }
  // F14 «Guardado en máquina con el nombre» (regla de Miguel): en la pantalla Arburg 3.1.2 (árbol de carpetas) el programa casi siempre
  // se llama como el número de parte del protocolo, a veces con algo más («PT00113897-R1»): se toma la palabra que contiene ese número
  // completa (la que más se repite; empate, la más larga). Lo que va antes de «=» (encabezado «Nombre del programa=») no cuenta.
  function nombreGuardado(texto, pnProto) {
    var b = pnBase(pnProto); if (!b) return '';
    var letras = (/^[A-Z]+/.exec(b) || [''])[0], nums = b.slice(letras.length);
    var re = new RegExp('[A-Za-z0-9_.\\-]*' + letras + '[ \\-]?' + nums + '[A-Za-z0-9_.\\-]*', 'gi'), m, cuenta = {};
    while ((m = re.exec(String(texto || '')))) {
      var w = m[0].replace(/\.(?:arb|[a-z]{2,4})$/i, '').replace(/^[-_.]+|[-_.]+$/g, '').toUpperCase().replace(new RegExp(letras + '[ \\-]' + nums), b);
      cuenta[w] = (cuenta[w] || 0) + 1;
    }
    return Object.keys(cuenta).sort(function (x, y) { return (cuenta[y] - cuenta[x]) || (y.length - x.length); })[0] || '';
  }
  // tiempo de Autocompletar: «45 s», «3 min 20 s»
  function textoDuracion(ms) {
    var s = Math.max(0, Math.round((Number(ms) || 0) / 1000)), m = Math.floor(s / 60); s -= m * 60;
    return m ? m + ' min' + (s ? ' ' + s + ' s' : '') : s + ' s';
  }
  // estimado = promedio de las últimas 3 corridas medidas en este aparato; sin medidas, lo medido con Miguel (AUTO_MS_DEFECTO)
  var AUTO_MS_DEFECTO = 203000;   // medido el 18-dic-2026 en la tablet de Miguel: 8:07:47 → 8:11:10
  function estimadoAuto(lista) { var l = (lista || []).filter(function (x) { return x > 0; }).slice(-3); return l.length ? Math.round(l.reduce(function (a, b) { return a + b; }, 0) / l.length) : AUTO_MS_DEFECTO; }
  // sufijo del número de parte: lo que sigue al PN del protocolo en el nombre de la carpeta («V-PT00113897-R1», «PT00113897» → «-R1»)
  function sufijoSugerido(pnTexto, pnProto) {
    var a = String(pnTexto || '').toUpperCase(), b = String(pnProto || '').trim().toUpperCase(), p = b ? a.indexOf(b) : -1;
    return p < 0 ? '' : a.slice(p + b.length).trim();
  }
  function unirSufijo(pn, suf) {
    var a = String(pn || '').trim(), s = String(suf || '').trim().toUpperCase();
    if (!s) return a;
    return a + (/^[-_./ ]/.test(s) ? s : '-' + s);
  }
  // casillas que llena Autocompletar (pantallas Arburg, fotos, plano, valores por defecto): en la app se ven en verde para no escribir ahí.
  // Además, toda casilla que Autocompletar haya llenado alguna vez queda en valores.__auto. En el Excel no cambia nada.
  var CELDAS_AUTO = {};
  ('K79 C79 G79 G82 G86 G90 G93 K93 K89 K91 C87 C88 C89 C91 C92 C93 ' +
   'K81 K82 K83 K84 K85 K86 K87 M81 M82 M83 M84 M85 M86 M87 H128 H129 H130 I130 J130 H131 I131 J131 H132 ' +
   'F7 F10 F16 F18 F21 F22 F25 P10 P11 P14 Q17 P80 P81 P84 P85 C100 C101 C102 C103 C104 C105 C106 E100 E101 E102 E103').split(' ').forEach(function (k) { CELDAS_AUTO[k] = 1; });
  // los ± del proceso no salen de ninguna pantalla: se escriben a mano y nunca se ven verdes
  var TOL_MANO = {};
  'E79 I79 M79 I82 I86 E87 E88 E89 I90 M89 E91 E92 E93 M91 I93 M93'.split(' ').forEach(function (k) { TOL_MANO[k] = 1; });
  // regla de Miguel: el ± puede ser distinto arriba y abajo. En la app hay un cuadro + y uno −; en la casilla del Excel
  // quedan juntos «+0.106/-0.22» (si son iguales, el número solo, como siempre)
  function limpiarTol(v) { return String(v == null ? '' : v).trim().replace(/^[+\-−±]\s*/, '').trim(); }
  function unirTol(mas, menos) {
    var a = limpiarTol(mas), b = limpiarTol(menos);
    if (!a && !b) return '';
    if (!b || a === b) return a;
    if (!a) return b;
    return '+' + a + '/-' + b;
  }
  function partirTol(v) {
    var t = String(v == null ? '' : v).trim(), m = /^\+\s*([^/]*?)\s*\/\s*[-−]\s*(.*)$/.exec(t);
    if (m) return { mas: m[1], menos: m[2] };
    t = limpiarTol(t); return { mas: t, menos: t };
  }
  function esAuto(valores, celda) { if (TOL_MANO[celda]) return false; return !!(CELDAS_AUTO[celda] || PREFILL[celda] || (valores && ((valores.__auto && valores.__auto[celda]) || (valores.__sugeridos && valores.__sugeridos[celda]))) || /^Z\d+$/.test(celda)); }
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
    var llenos = 0, total = 0, vis = cavidadesVisibles(valores || {});
    CAMPOS.forEach(function (c) {
      var m = /^C(1(?:1\d|2[0-5]))$/.exec(c.celda || '');
      if (m && vis.indexOf(+m[1] - 110) < 0) return;   // cavidades que no se ven no cuentan
      total++;
      if (celdasDe(c).some(function (k) { return llena(valores[k]); })) llenos++;
    });
    return { llenos: llenos, total: total };
  }
  function tieneDatos(valores) {
    return Object.keys(valores || {}).some(function (k) { return !PREFILL[k] && k !== '__sugeridos' && k !== '__unidades' && k !== '__marca' && k !== '__tcus' && k !== '__revisar' && k !== '__respaldoVerde' && k !== '__vistaExcel' && k !== '__vistaFecha' && k !== '__vistaVer' && k !== '__sufijoPN' && k !== '__pnPlano' && k !== '__auto' && k !== '__probes' && k !== '__zonasCaja' && k !== '__nZonasCaja' && k !== '__letraCav' && k !== '__tcuFija' && k !== '__tcuMovil' && (Array.isArray(valores[k]) || llena(valores[k])); });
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

  /* ---- unidades de los títulos (lo único del formato que cambia): valores.__unidades = { B78: 'psi', ... } (no es celda) ---- */
  // celda del título en sheet1 · sección de la app (título de sec) · etiqueta (solo filas de «Otros parámetros») · opciones · por defecto (pantallas Arburg) · texto de la celda
  function tituloUnidad(base) { return function (u) { return base + ' (' + u + ')'; }; }
  var UNIDADES = [
    { celda: 'B78', seccion: 'Presión de Inyección (psi)', opciones: ['psi', 'bar'], def: 'bar', texto: tituloUnidad('Presión de Inyección') },
    { celda: 'F78', seccion: 'Velocidad de Inyección (mm/s)', opciones: ['mm/s', 'cm³/s'], def: 'cm³/s', texto: tituloUnidad('Velocidad de Inyección') },
    { celda: 'J78', seccion: 'Límite de Presión de Inyección (psi)', opciones: ['psi', 'bar'], def: 'bar', texto: tituloUnidad('Limite de Presión Inyección') },
    { celda: 'J80', seccion: 'Temperatura de Barril (°F)', opciones: ['°F', '°C'], def: '°C', texto: tituloUnidad('Temperatura de Barril') },
    { celda: 'B86', seccion: 'Presión de Empaque (psi)', opciones: ['psi', 'bar'], def: 'bar', texto: tituloUnidad('Presión de Empaque') },
    { celda: 'F91', seccion: 'Transferencia (mm)', opciones: ['mm', 'cm³'], def: 'cm³', texto: tituloUnidad('Transferencia') },
    { celda: 'J92', seccion: 'Presión de Cierre Molde (Ton)', opciones: ['Ton', 'kN'], def: 'kN', texto: tituloUnidad('Presión de Cierre Molde') },
    { celda: 'A128', seccion: 'Otros parámetros de proceso', etiqueta: 'Temperatura de masa', opciones: ['°F', '°C'], def: '°C', texto: tituloUnidad('Temperatura de Masa') },
    { celda: 'A129', seccion: 'Otros parámetros de proceso', etiqueta: 'Contrapresión de carga', opciones: ['psi', 'bar'], def: 'bar', texto: tituloUnidad('Contrapresión de Carga') },
    { celda: 'A132', seccion: 'Otros parámetros de proceso', etiqueta: 'Cojín de inyección', opciones: ['mm', 'cm³'], def: 'cm³', texto: tituloUnidad('Cojín de inyección') }
  ];
  function entradaUnidad(celda) { for (var i = 0; i < UNIDADES.length; i++) if (UNIDADES[i].celda === celda) return UNIDADES[i]; return null; }
  function unidadDe(valores, celda) {
    var e = entradaUnidad(celda); if (!e) return null;
    var u = valores && valores.__unidades && valores.__unidades[celda];
    if (e.opciones.indexOf(u) >= 0) return u;
    return valores && valores.__marca === 'arburg' ? e.def : e.opciones[0];   // sin Arburg: la unidad original del formato
  }
  // reescribe los títulos de sheet1 con la unidad elegida; conserva el estilo s; si la celda no existe no hace nada
  function aplicarTitulos(sheetXml, valores) {
    UNIDADES.forEach(function (e) {
      var re = new RegExp('<c r="' + e.celda + '"([^>]*?)(?:/>|>[\\s\\S]*?</c>)');
      sheetXml = sheetXml.replace(re, function (todo, attrs) {
        var sm = /\bs="(\d+)"/.exec(attrs);
        return '<c r="' + e.celda + '"' + (sm ? ' s="' + sm[1] + '"' : '') + ' t="inlineStr"><is><t>' + String(e.texto(unidadDe(valores, e.celda))).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</t></is></c>';
      });
    });
    return sheetXml;
  }
  // Peso de piezas: letra del número de cavidad (J, K...) y cuántas cavidades mostrar
  function letraCav(valores) {
    return String((valores && valores.__letraCav) || '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  }
  function nCavidades(valores) {
    var v = valores && valores.P10;
    if (!llena(v)) return null;
    var s = String(v).trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    var n = Math.floor(Number(s));
    return n >= 1 && n <= 16 ? n : null;
  }
  function cavidadesVisibles(valores) {
    valores = valores || {};
    var conDato = [], i;
    for (i = 0; i < 16; i++) if (llena(valores['C' + (110 + i)])) conDato.push(i);
    if (!letraCav(valores) && !conDato.length) return [];
    var n = nCavidades(valores), out = [];
    if (n == null) n = 16;
    for (i = 0; i < 16; i++) if (i < n || conDato.indexOf(i) >= 0) out.push(i);
    return out;
  }
  // rótulos A110..A125: con letra se reescriben «J 1»...; las filas que pasan del número de cavidades (P10) quedan vacías; conserva el estilo s
  function aplicarRotulosCav(sheetXml, valores) {
    valores = valores || {};
    var letra = letraCav(valores), n = nCavidades(valores);
    if (!letra && n == null) return sheetXml;
    for (var i = 0; i < 16; i++) {
      var vis = n == null || i < n || llena(valores['C' + (110 + i)]);
      if (vis && !letra) continue;
      (function (celda, texto) {
        var re = new RegExp('<c r="' + celda + '"([^>]*?)(?:/>|>[\\s\\S]*?</c>)');
        sheetXml = sheetXml.replace(re, function (todo, attrs) {
          var sm = /\bs="(\d+)"/.exec(attrs), st = sm ? ' s="' + sm[1] + '"' : '';
          if (texto == null) return '<c r="' + celda + '"' + st + '/>';
          return '<c r="' + celda + '"' + st + ' t="inlineStr"><is><t>' + texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</t></is></c>';
        });
      })('A' + (110 + i), vis ? letra + ' ' + (i + 1) : null);
    }
    return sheetXml;
  }
  function cambiaUnidad(texto, u) { return String(texto).replace(/\([^)]*\)/, '(' + u + ')'); }
  // título de sección con la unidad elegida (solo para mostrar; el título interno no cambia)
  function tituloVista(valores, titulo) {
    for (var i = 0; i < UNIDADES.length; i++) if (UNIDADES[i].seccion === titulo && !UNIDADES[i].etiqueta) return cambiaUnidad(titulo, unidadDe(valores, UNIDADES[i].celda));
    return titulo;
  }
  // etiqueta de un campo con la unidad elegida (Zona N (°F) de Barril y Controlador; filas de Otros parámetros)
  function etiquetaVista(valores, c) {
    var et = c.etiqueta;
    if (c.seccion === 'Peso de Piezas y coladas' && /^C(\d+)$/.test(c.celda || '') && letraCav(valores)) return 'Cavidad ' + letraCav(valores) + ' ' + (+c.celda.slice(1) - 109) + ' · peso (g)';
    if (!c.seccion || !/\([^)]*\)/.test(et)) return et;
    for (var i = 0; i < UNIDADES.length; i++) {
      var e = UNIDADES[i];
      if (e.seccion !== c.seccion) continue;
      if (e.etiqueta) { if (et.indexOf(e.etiqueta + ' (') === 0) return cambiaUnidad(et, unidadDe(valores, e.celda)); }
      else if (/^Zona \d+ \(/.test(et)) return cambiaUnidad(et, unidadDe(valores, e.celda));
    }
    return et;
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


  /* ---- imágenes del formato: plano de la boquilla y forma del agujero (solo información; el formato no se mueve) ---- */
  // valores.__boquilla = dataURL de la imagen que reemplaza el plano de la plantilla («Imagen 3»/«Picture 3», I55:K70)
  // valores.__agujero  = 'izq' | 'der' | ''  (un aro negro alrededor del circulito del dibujo de «Imagen 11»). Ninguna de las dos claves es celda.
  var DRAWING = 'xl/drawings/drawing1.xml', DRAWING_RELS = 'xl/drawings/_rels/drawing1.xml.rels', TIPOS = '[Content_Types].xml';
  function anclasDe(xml) { return xml.match(/<xdr:(?:twoCellAnchor|oneCellAnchor|absoluteAnchor)\b[\s\S]*?<\/xdr:(?:twoCellAnchor|oneCellAnchor|absoluteAnchor)>/g) || []; }
  function anclaPorNombre(xml, nombres) {
    var a = anclasDe(xml);
    for (var i = 0; i < a.length; i++) for (var j = 0; j < nombres.length; j++) if (a[i].indexOf('name="' + nombres[j] + '"') >= 0) return a[i];
    return null;
  }
  // geometría del recuadro del plano: { ancla, rId, cx, cy, l, t, r, b } (l/t/r/b = recorte srcRect como fracción 0-1)
  function geometriaBoquilla(drawingXml) {
    var a = anclaPorNombre(drawingXml, ['Picture 3', 'Imagen 3']);
    if (!a) throw new Error('La plantilla no trae el plano de la boquilla');
    var rid = /r:embed="([^"]+)"/.exec(a), ext = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(a);
    if (!rid || !ext) throw new Error('No se pudo leer el plano de la boquilla de la plantilla');
    var sr = /<a:srcRect\b([^>]*)\/>/.exec(a), g = { ancla: a, rId: rid[1], cx: +ext[1], cy: +ext[2], l: 0, t: 0, r: 0, b: 0 };
    if (sr) ['l', 't', 'r', 'b'].forEach(function (k) { var m = new RegExp('\\b' + k + '="(-?\\d+)"').exec(sr[1]); if (m) g[k] = Math.max(0, +m[1]) / 100000; });
    return g;
  }
  // Imagen del plano de la plantilla (xl/media/image1.png, 586 x 348, fondo transparente) y rectángulo de su contenido opaco que
  // SÍ se ve en la hoja (ya recortado con el srcRect de la forma: l 2,915 %, b 12,356 %). Lo calcula bboxOpaco(); la prueba lo recalcula.
  var PLANO = { w: 586, h: 348, bbox: { x0: 44, y0: 8, x1: 575, y1: 305 } };   // x1/y1 exclusivos
  // rectángulo [x0,y0,x1,y1) de píxeles no transparentes (alfa > 0) dentro de la parte que deja ver srcRect (geo.l/t/r/b)
  function bboxOpaco(rgba, w, h, geo) {
    var vx0 = Math.round(w * (geo.l || 0)), vy0 = Math.round(h * (geo.t || 0)), vx1 = w - Math.round(w * (geo.r || 0)), vy1 = h - Math.round(h * (geo.b || 0));
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = vy0; y < vy1; y++) for (var x = vx0; x < vx1; x++) {
      if (rgba[(y * w + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return x1 < 0 ? null : { x0: x0, y0: y0, x1: x1 + 1, y1: y1 + 1 };
  }
  // Celdas I55:K68 (índices base 0: columnas 8..10, filas 54..67): el plano de la plantilla nunca sale de ahí. La foto, tampoco.
  var CELDAS_BOQUILLA = { col0: 8, col1: 11, fila0: 54, fila1: 68 };   // col1 y fila1 exclusivos
  var MARGEN_BOQUILLA = 25400;   // 2 pt en EMU, adentro de las celdas
  // La forma gira 270°: en la hoja, X (izq->der) = y del lienzo (arriba->abajo) y Y (arriba->abajo) = x del lienzo (derecha->izquierda),
  // ambos dentro de la parte que deja ver srcRect, estirada a la caja del ancla (from/to).
  function transformBoquilla(geo, gh) {
    var caja = cajaDeAncla(geo.ancla, gh);
    if (!caja) throw new Error('No se pudo leer el ancla del plano de la boquilla');
    var sx0 = PLANO.w * geo.l, sy0 = PLANO.h * geo.t, vwP = PLANO.w * (1 - geo.l - geo.r), vhP = PLANO.h * (1 - geo.t - geo.b), bw = caja.x1 - caja.x0, bh = caja.y1 - caja.y0;
    return {
      caja: caja,
      // sheet (EMU) -> lienzo 1x
      cy: function (Sx) { return sy0 + (Sx - caja.x0) / bw * vhP; },
      cx: function (Sy) { return sx0 + vwP - (Sy - caja.y0) / bh * vwP; },
      // lienzo 1x -> sheet (EMU)
      sx: function (cy) { return caja.x0 + (cy - sy0) / vhP * bw; },
      sy: function (cx) { return caja.y0 + (sx0 + vwP - cx) / vwP * bh; }
    };
  }
  // Lienzo del media nuevo (PNG con fondo transparente): mismo aspecto que la imagen original del plano, k veces más grande.
  // { w, h, x, y, vw, vh }: lienzo y rectángulo (en px del lienzo) donde va la foto = contenido opaco del plano original
  // ∩ celdas I55:K68 (con 2 pt de margen adentro; solo si se pasa gh, la geometría de la hoja).
  // La forma del plano gira 270° (rot=16200000), así que la foto debe ir girada 90° a la derecha para verse derecha en Excel.
  function lienzoBoquilla(geo, k, gh) {
    k = k || 2;
    var b = PLANO.bbox, x0 = b.x0, y0 = b.y0, x1 = b.x1, y1 = b.y1;
    if (gh) {
      var tf = transformBoquilla(geo, gh), c = CELDAS_BOQUILLA, m = MARGEN_BOQUILLA;
      var ya = tf.cy(gh.x(c.col0, 0) + m), yb = tf.cy(gh.x(c.col1, 0) - m), xa = tf.cx(gh.y(c.fila1, 0) - m), xb = tf.cx(gh.y(c.fila0, 0) + m);
      x0 = Math.max(x0, xa); x1 = Math.min(x1, xb); y0 = Math.max(y0, ya); y1 = Math.min(y1, yb);
      if (x1 <= x0 || y1 <= y0) throw new Error('El recuadro del plano de la boquilla no cae en las celdas esperadas');
    }
    var X = Math.ceil(x0 * k), Y = Math.ceil(y0 * k);
    return { w: PLANO.w * k, h: PLANO.h * k, x: X, y: Y, vw: Math.floor(x1 * k) - X, vh: Math.floor(y1 * k) - Y };
  }
  // dónde dibujar la foto (imgW x imgH) en ese lienzo: centro (cx, cy), tamaño derecho (dw x dh) y giro de +90° (a la derecha).
  // Se ajusta sin deformar dentro del rectángulo, que ya está girado: ancho disponible = lz.vh, alto disponible = lz.vw.
  function ajusteBoquilla(imgW, imgH, lz) {
    var esc = Math.min(lz.vh / imgW, lz.vw / imgH);
    return { cx: lz.x + lz.vw / 2, cy: lz.y + lz.vh / 2, dw: imgW * esc, dh: imgH * esc, esc: esc, giro: Math.PI / 2 };
  }
  function tipoImagen(b) {
    if (b && b.length > 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'png';
    if (b && b.length > 3 && b[0] === 0xFF && b[1] === 0xD8) return 'jpeg';
    return null;
  }
  function bytesDeDataUrl(du) {
    var m = /^data:image\/(?:png|jpe?g);base64,([A-Za-z0-9+\/=\s]+)$/i.exec(String(du || ''));
    if (!m) return null;
    var bin = atob(m[1].replace(/\s+/g, '')), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return tipoImagen(out) ? out : null;
  }
  // cambia SOLO el Target de la relación que usa el plano. Si otra imagen usa esa misma rId, crea una rId nueva
  // (y cambia el r:embed solo del plano). Devuelve { drawing, rels }.
  function apuntarBoquilla(drawingXml, relsXml, geo, destino) {
    var rid = geo.rId, usos = drawingXml.split('r:embed="' + rid + '"').length - 1;
    var reRel = new RegExp('<Relationship\\b[^>]*\\bId="' + rid + '"[^>]*/>');
    var rel = reRel.exec(relsXml);
    if (!rel) throw new Error('La plantilla no trae la relación del plano de la boquilla');
    if (usos <= 1) return { drawing: drawingXml, rels: relsXml.replace(reRel, function (t) { return t.replace(/\bTarget="[^"]*"/, 'Target="' + destino + '"'); }) };
    var mx = 0; (relsXml.match(/\bId="rId(\d+)"/g) || []).forEach(function (s) { mx = Math.max(mx, +/(\d+)/.exec(s)[1]); });
    var nueva = 'rId' + (mx + 1);
    var relNueva = rel[0].replace('Id="' + rid + '"', 'Id="' + nueva + '"').replace(/\bTarget="[^"]*"/, 'Target="' + destino + '"');
    var ancla2 = geo.ancla.replace('r:embed="' + rid + '"', 'r:embed="' + nueva + '"');
    return { drawing: drawingXml.replace(geo.ancla, function () { return ancla2; }), rels: relsXml.replace('</Relationships>', relNueva + '</Relationships>') };
  }
  function asegurarTipo(tiposXml, ext) {
    if (new RegExp('<Default\\b[^>]*Extension="' + ext + '"', 'i').test(tiposXml)) return tiposXml;
    var mime = ext === 'png' ? 'image/png' : 'image/jpeg';
    return tiposXml.replace(/(<Types\b[^>]*>)/, '$1<Default Extension="' + ext + '" ContentType="' + mime + '"/>');
  }
  // aro negro (copia del primer anillo de ejemplo de la placa) alrededor del circulito de la forma elegida en «Imagen 11».
  // Posición del circulito como fracción de la imagen completa; el aro mide 1.45 veces el circulito.
  function agregarMarcaAgujero(drawingXml, sheetXml, lado) {
    var a = anclaPorNombre(drawingXml, ['Imagen 11']);
    if (!a) throw new Error('La plantilla no trae el dibujo de la forma del agujero');
    var gh = geometriaHoja(sheetXml), caja = cajaDeAncla(a, gh);
    if (!caja) throw new Error('No se pudo leer el dibujo de la forma del agujero');
    var ej = anillosEjemplo(drawingXml, gh);
    if (!ej.length) throw new Error('La plantilla no trae los anillos de ejemplo para marcar la forma del agujero');
    var fx = lado === 'izq' ? 0.105 : 0.643, fy = lado === 'izq' ? 0.488 : 0.536;
    var cx = caja.x0 + fx * (caja.x1 - caja.x0), cy = caja.y0 + fy * (caja.y1 - caja.y0), D = Math.round(1.45 * 0.203 * (caja.x1 - caja.x0));
    var x0 = cx - D / 2, y0 = cy - D / 2, c0 = gh.aCol(x0), c1 = gh.aCol(x0 + D), r0 = gh.aFila(y0), r1 = gh.aFila(y0 + D);
    var id = 1; (drawingXml.match(/<xdr:cNvPr id="(\d+)"/g) || []).forEach(function (s) { id = Math.max(id, +/(\d+)/.exec(s)[1]); });
    id++;
    var forma = ej[0].ancla
      .replace(/<xdr:from>[\s\S]*?<\/xdr:from>/, '<xdr:from><xdr:col>' + c0.n + '</xdr:col><xdr:colOff>' + c0.off + '</xdr:colOff><xdr:row>' + r0.n + '</xdr:row><xdr:rowOff>' + r0.off + '</xdr:rowOff></xdr:from>')
      .replace(/<xdr:to>[\s\S]*?<\/xdr:to>/, '<xdr:to><xdr:col>' + c1.n + '</xdr:col><xdr:colOff>' + c1.off + '</xdr:colOff><xdr:row>' + r1.n + '</xdr:row><xdr:rowOff>' + r1.off + '</xdr:rowOff></xdr:to>')
      .replace(/<xdr:cNvPr id="\d+" name="[^"]*"/, '<xdr:cNvPr id="' + id + '" name="Marca forma agujero"')
      .replace(/<a:off x="-?\d+" y="-?\d+"\/>/, '<a:off x="' + Math.round(x0) + '" y="' + Math.round(y0) + '"/>')
      .replace(/<a:ext cx="\d+" cy="\d+"\/>/, '<a:ext cx="' + D + '" cy="' + D + '"/>')
      .replace(/<a16:creationId\b[^>]*\/>/g, '');
    return drawingXml.replace('</xdr:wsDr>', function () { return forma + '</xdr:wsDr>'; });
  }


  /* ---- celdas blancas que Miguel pidió llenar (no vienen de campos-finales.txt) ---- */
  // si la casilla «No» de un equipo está marcada, sus opciones dependientes quedan apagadas
  var DEPENDE = {
    D34: ['F34', 'G34', 'J33', 'M33', 'Q33', 'S33'], D37: ['F37', 'H37', 'J37', 'L37', 'N37', 'R37'], D40: ['F40', 'H40', 'J40', 'L40', 'N40', 'R39'],
    D43: ['F43', 'H43', 'J43', 'L43', 'N43', 'Q43', 'S43'], D46: ['F46', 'H46', 'J46', 'L46', 'N46'], D49: ['I49', 'M49', 'S49'], D52: ['G52', 'H52', 'M52', 'N52', 'R52', 'S52', '__trae_camara', '__trae_piston', '__trae_sensor'],
    D55: ['F55'], D58: ['F58'], D61: ['F61'], D64: ['F64'], D67: ['F67'],
    O55: ['P55', 'Q55', 'R55', 'S55'], O58: ['P58', 'Q58', 'R58', 'S58'], O61: ['P61', 'Q61', 'R61', 'S61']
  };
  // equipos con botón «lo trae»: sus casillas solo aparecen si se aprieta (o si ya tienen datos)
  var TRAE = { camara: { etiqueta: 'Cámara', celdas: ['G52', 'H52'] }, piston: { etiqueta: 'Pistón bota piezas', celdas: ['M52', 'N52'] }, sensor: { etiqueta: 'Sensor óptico', celdas: ['R52', 'S52'] } };
  function traeDe(celda) { for (var k in TRAE) if (TRAE[k].celdas.indexOf(celda) >= 0) return k; return null; }
  function trae(valores, k) { valores = valores || {}; return llena(valores['__trae_' + k]) || TRAE[k].celdas.some(function (c) { return llena(valores[c]); }); }
  // número de cada equipo de enfriamiento: solo activo si ese equipo está escogido
  var REQUIERE = { N67: 'N64', P67: 'P64', R67: 'R64', O70: 'N70', Q70: 'N70', R70: 'N70', S70: 'N70' };   // y los datos del controlador solo si se aprieta «Usa controlador»
  function bloqueadas(valores) {
    var out = {};
    Object.keys(REQUIERE).forEach(function (c) { var v = valores || {}; if (!llena(v[REQUIERE[c]]) && !llena(v[c])) out[c] = true; });   // con dato viejo no se apaga (no se pierde)
    Object.keys(DEPENDE).forEach(function (k) { if (llena((valores || {})[k])) DEPENDE[k].forEach(function (c) { out[c] = true; }); });
    return out;
  }
  // celdas blancas del formato que Miguel pidió llenar (dic 2026: filas completas de equipos)
  var EXTRA_EQUIPOS = ['J33', 'M33', 'Q33', 'S33', 'H37', 'J37', 'N37', 'H40', 'J40', 'L40', 'N40', 'R39', 'H43', 'J43', 'L43', 'N43', 'Q43', 'S43', 'H46', 'J46', 'L46', 'N46', 'I49', 'M49', 'S49', 'G52', 'H52', 'M52', 'N52', 'R52', 'S52', 'N55', 'N58', 'N61'];
  var EXTRA_INFO = ['P20', 'P21', 'N26'].concat(EXTRA_EQUIPOS);
  // casillas de preguntas Sí/No que Miguel pidió (dic 2026): usa expulsión «No» (S19) y lleva secado (H20 Sí; I20/J20 llevan su texto No / N/A)
  var EXTRA_PREGUNTAS = ['S19', 'H20', 'I20', 'J20'];   // celdas blancas que Miguel pidió llenar (sujeción de molde a placa expulsora; N26 = Métrica)

  /* ---- posición de las barras en la placa de la máquina («Imagen 10» dentro de «Grupo 1») ---- */
  // valores.__barras = [índices de agujero] (ausente = no tocado: la plantilla queda exactamente igual). No es celda.
  // valores.__barrasPos = [[x, y] x4] posición libre de los 4 anillos en unidades de PLACA (x 0..125, y 0..148, redondeado a 0.5); si existe manda sobre __barras.
  // Centros de los 13 agujeros de la placa (px de la imagen de 125 x 148), de izquierda a derecha y de arriba abajo.
  // La prueba comprueba que coinciden con detectarAgujeros() sobre la imagen real de la plantilla.
  var PLACA = { w: 125, h: 148 };
  var AGUJEROS = [[39, 15.5], [84.5, 15.5], [62.5, 37], [109, 51], [17, 52], [40.5, 73.5], [63, 73.5], [85, 73.5], [110.5, 94], [18.5, 95], [62.5, 110], [39, 134], [85, 134]];
  // componentes oscuros (cuadrados) de una imagen RGBA -> centros [[x, y]] ordenados por y y luego x
  function detectarAgujeros(rgba, w, h) {
    var oscuro = new Uint8Array(w * h), lab = new Int32Array(w * h), out = [], i;
    for (i = 0; i < w * h; i++) oscuro[i] = (rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11) < 110 && rgba[i * 4 + 3] > 128 ? 1 : 0;
    for (var s0 = 0; s0 < w * h; s0++) {
      if (!oscuro[s0] || lab[s0]) continue;
      var pila = [s0], x0 = w, x1 = 0, y0 = h, y1 = 0; lab[s0] = 1;
      while (pila.length) {
        var q = pila.pop(), x = q % w, y = (q - x) / w;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          var nx = x + d[0], ny = y + d[1];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
          var k = ny * w + nx;
          if (oscuro[k] && !lab[k]) { lab[k] = 1; pila.push(k); }
        });
      }
      var bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (bw >= 6 && bh >= 6 && bw <= 30 && bh <= 30) out.push([(x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2]);
    }
    return out.sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
  }
  // geometría de la hoja en EMU (ancho de columna con la fuente estándar de 7 px por dígito, alto de fila en puntos)
  function geometriaHoja(sheetXml) {
    var dcw = /<sheetFormatPr\b[^>]*\bdefaultColWidth="([\d.]+)"/.exec(sheetXml), drh = /<sheetFormatPr\b[^>]*\bdefaultRowHeight="([\d.]+)"/.exec(sheetXml);
    var cw = dcw ? +dcw[1] : 8.43, rh = drh ? +drh[1] : 12.75, cols = {}, filas = {}, m;
    var pxDe = function (w) { return Math.trunc((256 * w + Math.trunc(128 / 7)) / 256 * 7); };
    var rc = /<col\b[^>]*>/g;
    while ((m = rc.exec(sheetXml))) {
      var mn = /\bmin="(\d+)"/.exec(m[0]), mx = /\bmax="(\d+)"/.exec(m[0]), wd = /\bwidth="([\d.]+)"/.exec(m[0]);
      if (mn && mx && wd) for (var c = +mn[1]; c <= +mx[1] && c < 200; c++) cols[c - 1] = pxDe(+wd[1]) * 9525;
    }
    var rr = /<row\b[^>]*>/g;
    while ((m = rr.exec(sheetXml))) {
      var rn = /\br="(\d+)"/.exec(m[0]), ht = /\bht="([\d.]+)"/.exec(m[0]);
      if (rn && ht) filas[+rn[1] - 1] = Math.round(+ht[1] * 12700);
    }
    var cd = pxDe(cw) * 9525, rd = Math.round(rh * 12700);
    var ancho = function (i) { return cols[i] != null ? cols[i] : cd; }, alto = function (i) { return filas[i] != null ? filas[i] : rd; };
    return {
      x: function (col, off) { var v = off || 0; for (var i = 0; i < col; i++) v += ancho(i); return v; },
      y: function (fila, off) { var v = off || 0; for (var i = 0; i < fila; i++) v += alto(i); return v; },
      aCol: function (x) { var i = 0; while (x >= ancho(i) && i < 16000) { x -= ancho(i); i++; } return { n: i, off: Math.round(x) }; },
      aFila: function (y) { var i = 0; while (y >= alto(i) && i < 1000000) { y -= alto(i); i++; } return { n: i, off: Math.round(y) }; }
    };
  }
  function cajaDeAncla(ancla, gh) {
    var f = /<xdr:from><xdr:col>(\d+)<\/xdr:col><xdr:colOff>(-?\d+)<\/xdr:colOff><xdr:row>(\d+)<\/xdr:row><xdr:rowOff>(-?\d+)<\/xdr:rowOff><\/xdr:from>/.exec(ancla);
    var t = /<xdr:to><xdr:col>(\d+)<\/xdr:col><xdr:colOff>(-?\d+)<\/xdr:colOff><xdr:row>(\d+)<\/xdr:row><xdr:rowOff>(-?\d+)<\/xdr:rowOff><\/xdr:to>/.exec(ancla);
    if (!f || !t) return null;
    return { x0: gh.x(+f[1], +f[2]), y0: gh.y(+f[3], +f[4]), x1: gh.x(+t[1], +t[2]), y1: gh.y(+t[3], +t[4]) };
  }
  // caja de «Imagen 10» en la hoja (EMU): la caja del grupo y la posición del hijo según off/ext y chOff/chExt
  function cajaPlaca(drawingXml, gh) {
    var g = anclaPorNombre(drawingXml, ['Grupo 1']);
    if (!g) throw new Error('La plantilla no trae el grupo de la placa de la máquina');
    var caja = cajaDeAncla(g, gh), gx = /<xdr:grpSpPr[^>]*><a:xfrm[^>]*><a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/><a:chOff x="(-?\d+)" y="(-?\d+)"\/><a:chExt cx="(\d+)" cy="(\d+)"\/>/.exec(g);
    var i = g.indexOf('name="Imagen 10"'), hx = i >= 0 ? /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(g.slice(i)) : null;
    if (!caja || !gx || !hx) throw new Error('No se pudo leer la placa de la máquina de la plantilla');
    var fx0 = (+hx[1] - +gx[5]) / +gx[7], fy0 = (+hx[2] - +gx[6]) / +gx[8], fx1 = (+hx[1] + +hx[3] - +gx[5]) / +gx[7], fy1 = (+hx[2] + +hx[4] - +gx[6]) / +gx[8];
    var gw = caja.x1 - caja.x0, gh2 = caja.y1 - caja.y0;
    return { grupo: caja, x0: caja.x0 + fx0 * gw, y0: caja.y0 + fy0 * gh2, x1: caja.x0 + fx1 * gw, y1: caja.y0 + fy1 * gh2 };
  }
  function agujeroEn(caja, k) {
    var a = AGUJEROS[k];
    return { x: caja.x0 + a[0] / PLACA.w * (caja.x1 - caja.x0), y: caja.y0 + a[1] / PLACA.h * (caja.y1 - caja.y0) };
  }
  // anillos de ejemplo de la plantilla: formas «donut» cuyo centro cae dentro del grupo de la placa -> [{ ancla, caja, cx, cy }]
  function anillosEjemplo(drawingXml, gh) {
    var pl = cajaPlaca(drawingXml, gh).grupo, out = [];
    anclasDe(drawingXml).forEach(function (a) {
      if (a.indexOf('prst="donut"') < 0) return;
      var c = cajaDeAncla(a, gh);
      if (!c) return;
      var cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
      if (cx >= pl.x0 && cx <= pl.x1 && cy >= pl.y0 && cy <= pl.y1) out.push({ ancla: a, caja: c, cx: cx, cy: cy });
    });
    return out;
  }
  // índices de agujero que hoy tienen anillo en la plantilla (el más cercano a cada anillo de ejemplo)
  function barrasPlantilla(drawingXml, sheetXml) {
    var gh = geometriaHoja(sheetXml), pl = cajaPlaca(drawingXml, gh), res = [];
    anillosEjemplo(drawingXml, gh).forEach(function (r) {
      var mejor = -1, dm = Infinity;
      AGUJEROS.forEach(function (_, k) { var p = agujeroEn(pl, k), d = Math.hypot(p.x - r.cx, p.y - r.cy); if (d < dm) { dm = d; mejor = k; } });
      if (mejor >= 0 && res.indexOf(mejor) < 0) res.push(mejor);
    });
    return res.sort(function (a, b) { return a - b; });
  }
  // quita los anillos de ejemplo y agrega una copia del primero (mismo tamaño y estilo) centrada en cada agujero elegido
  // 4 puntos [x,y] (unidades de PLACA) para mostrar los anillos: barras (índices) o ejemplo del formato, completando con los agujeros 0, 1, 11, 12
  function posicionesIniciales(barras, ejemplo) {
    var src = Array.isArray(barras) ? barras : (Array.isArray(ejemplo) ? ejemplo : []), usados = [], out = [];
    src.forEach(function (k) { k = +k; if (k >= 0 && k < AGUJEROS.length && usados.indexOf(k) < 0 && usados.length < 4) usados.push(k); });
    [0, 1, 11, 12].forEach(function (k) { if (usados.length < 4 && usados.indexOf(k) < 0) usados.push(k); });
    usados.forEach(function (k) { out.push([AGUJEROS[k][0], AGUJEROS[k][1]]); });
    return out;
  }
  // quita los anillos de ejemplo y agrega una copia del primero (mismo tamaño y estilo) centrada en cada agujero elegido
  // (o, si llegan `puntos` [[x,y]] en unidades de PLACA, centrada en cada punto)
  function aplicarBarras(drawingXml, sheetXml, indices, puntos) {
    var gh = geometriaHoja(sheetXml), pl = cajaPlaca(drawingXml, gh), ej = anillosEjemplo(drawingXml, gh);
    var base = ej.length ? ej[0] : null;
    if (!base) throw new Error('La plantilla no trae los anillos de ejemplo de la placa');
    var tw = base.caja.x1 - base.caja.x0, th = base.caja.y1 - base.caja.y0, xml = drawingXml;
    ej.forEach(function (r) { xml = xml.replace(r.ancla, ''); });
    var id = 1; (xml.match(/<xdr:cNvPr id="(\d+)"/g) || []).forEach(function (t) { id = Math.max(id, +/(\d+)/.exec(t)[1]); });
    var nuevos = '';
    function ponerAnillo(cx, cy, nombre) {
      id++;
      var x0 = cx - tw / 2, y0 = cy - th / 2;
      var c0 = gh.aCol(x0), c1 = gh.aCol(x0 + tw), r0 = gh.aFila(y0), r1 = gh.aFila(y0 + th);
      nuevos += base.ancla
        .replace(/<xdr:from>[\s\S]*?<\/xdr:from>/, '<xdr:from><xdr:col>' + c0.n + '</xdr:col><xdr:colOff>' + c0.off + '</xdr:colOff><xdr:row>' + r0.n + '</xdr:row><xdr:rowOff>' + r0.off + '</xdr:rowOff></xdr:from>')
        .replace(/<xdr:to>[\s\S]*?<\/xdr:to>/, '<xdr:to><xdr:col>' + c1.n + '</xdr:col><xdr:colOff>' + c1.off + '</xdr:colOff><xdr:row>' + r1.n + '</xdr:row><xdr:rowOff>' + r1.off + '</xdr:rowOff></xdr:to>')
        .replace(/<xdr:cNvPr id="\d+" name="[^"]*"/, '<xdr:cNvPr id="' + id + '" name="' + nombre + '"')
        .replace(/<a:off x="-?\d+" y="-?\d+"\/>/, '<a:off x="' + Math.round(x0) + '" y="' + Math.round(y0) + '"/>')
        .replace(/<a16:creationId\b[^>]*\/>/g, '');
    }
    if (Array.isArray(puntos)) {
      var n = 0;
      puntos.forEach(function (p) {
        if (!Array.isArray(p) || !isFinite(+p[0]) || !isFinite(+p[1])) return;
        n++;
        ponerAnillo(pl.x0 + (+p[0]) / PLACA.w * (pl.x1 - pl.x0), pl.y0 + (+p[1]) / PLACA.h * (pl.y1 - pl.y0), 'Anillo barra ' + n);
      });
    } else {
      var vistos = {};
      (indices || []).forEach(function (k) {
        k = +k;
        if (!(k >= 0 && k < AGUJEROS.length) || vistos[k]) return;
        vistos[k] = 1;
        var p = agujeroEn(pl, k);
        ponerAnillo(p.x, p.y, 'Anillo barra ' + (k + 1));
      });
    }
    return xml.replace('</xdr:wsDr>', function () { return nuevos + '</xdr:wsDr>'; });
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

  // Zonas 12-21 de la caja (valores.__zonasCaja, °F) en la tabla de zonas del Excel: °F D104-E106 (zonas 12-14) y F100-G106 (15-21, se deshace la unión F100:G106);
  // °C L104-M106 y N100-P106 con fórmula. Sin zonas 12+ devuelve el mismo XML. Pura. Las zonas 22+ van en Comentarios (notaZonasCaja).
  function zonasEnTabla(xmlHoja, valores) {
    var ks = zonasExtra(valores);
    if (!ks.length || +ks[ks.length - 1] > 21) return xmlHoja;   // con zonas 22+ la tabla crece: lo hace ampliarTabla al final
    var z = valores.__zonasCaja, top = Math.min(+ks[ks.length - 1], 21), xml = xmlHoja, k;
    function cambiar(ref, nuevo) {   // reemplaza la celda ref por su XML nuevo (nuevo(attrs) -> xml); si no existe no hace nada
      var re = new RegExp('<c r="' + ref + '"([^>]*?)(?:/>|>[\\s\\S]*?</c>)');
      xml = xml.replace(re, function (todo, attrs) { return nuevo(attrs); });
    }
    function esNum(v) { return /^-?\d+(\.\d+)?$/.test(String(v).trim().replace(',', '.')); }
    function num(v) { return Number(String(v).trim().replace(',', '.')); }
    function poner(ref, s, p) { cambiar(ref, function () { return celdaXml(ref, s, p); }); }
    function formula(ref, celdaF, v) {
      cambiar(ref, function () {
        var val = llena(v) && esNum(v) ? '<v>' + (num(v) - 32) * 5 / 9 + '</v>' : '';
        return '<c r="' + ref + '" s="80"><f>(' + celdaF + '-32)* 5/9</f>' + val + '</c>';
      });
    }
    function valorF(ref, k) {
      var v = z[String(k)];
      if (!llena(v)) { poner(ref, 78, { k: 'v' }); return; }
      poner(ref, 78, esNum(v) ? { k: 'n', v: num(v) } : { k: 't', v: String(v).trim() });
    }
    var kf;
    for (k = 12; k <= top; k++) {
      var t = 'Zona ' + k;
      if (k <= 14) {
        var fa = 92 + k;   // 104-106
        poner('D' + fa, 43, { k: 't', v: t }); valorF('E' + fa, k);
        poner('L' + fa, 35, { k: 't', v: t }); formula('M' + fa, 'E' + fa, z[String(k)]);
      } else {
        var fb = 85 + k;   // 100-106
        poner('F' + fb, 43, { k: 't', v: t }); valorF('G' + fb, k);
        poner('N' + fb, 35, { k: 't', v: t }); poner('O' + fb, 35, { k: 'v' }); formula('P' + fb, 'G' + fb, z[String(k)]);
      }
    }
    var mc = xml.indexOf('<mergeCells'), mcFin = xml.indexOf('</mergeCells>'), cnt = null;
    function quitarUnion(ref) { var u = '<mergeCell ref="' + ref + '"/>'; if (xml.indexOf(u) >= 0) { xml = xml.replace(u, ''); cnt = (cnt || 0) - 1; return true; } return false; }
    function ponerUnion(ref) { var p = xml.indexOf('</mergeCells>'); xml = xml.slice(0, p) + '<mergeCell ref="' + ref + '"/>' + xml.slice(p); cnt = (cnt || 0) + 1; }
    if (top >= 15) {
      // F100:G106 se deshace: lo que no se usa queda gris liso (estilo de D104)
      if (mc >= 0 && mcFin > mc) quitarUnion('F100:G106');
      for (kf = 100; kf <= 106; kf++) if (kf - 85 > top) { poner('F' + kf, 51, { k: 'v' }); poner('G' + kf, 51, { k: 'v' }); }
      if (top >= 20 && mc >= 0 && quitarUnion('N105:P106')) { ponerUnion('N105:O105'); ponerUnion('N106:O106'); }
    }
    if (cnt) xml = xml.replace(/(<mergeCells\b[^>]*?\bcount=")(\d+)(")/, function (m, a, n, b) { return a + (+n + cnt) + b; });
    return xml;
  }

  /* ---- zonas de la caja en la tabla del Excel: orden por columnas (Z1..ZR, Z(R+1)..Z(2R), Z(2R+1)..ZN); con más de 21 zonas la tabla crece (única sección donde se cambia el formato) ---- */
  // N = zona más alta con dato (11 mínimo); R = filas de la tabla (7 mínimo); extra = filas nuevas después de la 106
  function filasZonas(valores) {
    var ks = zonasExtra(valores), n = ks.length ? Math.min(+ks[ks.length - 1], 99) : 11;
    if (n < 11) n = 11;
    var r = Math.max(7, Math.ceil(n / 3));
    return { n: n, r: r, extra: r - 7 };
  }
  // desplaza filas > despuesDe en una referencia o fórmula: «A107» → «A110» (n=3), «$A$107», «A100:B108». Pura.
  function moverRef(ref, despuesDe, n) {
    return String(ref).replace(/(?<![A-Za-z0-9_.])(\$?[A-Z]{1,3}\$?)(\d+)(?![\d(A-Za-z_])/g, function (m, col, fila) { return +fila > despuesDe ? col + (+fila + n) : m; });
  }
  // inserta n filas vacías de lugar después de la fila despuesDe: mueve filas, celdas, fórmulas, uniones, validaciones, formato condicional, hipervínculos, saltos y dimensión. No crea las filas nuevas. Pura.
  function insertarFilas(xmlHoja, despuesDe, n) {
    if (!(n > 0)) return xmlHoja;
    var x = xmlHoja;
    x = x.replace(/<row\b([^>]*?)\br="(\d+)"/g, function (m, a, f) { return +f > despuesDe ? '<row' + a + 'r="' + (+f + n) + '"' : m; });
    x = x.replace(/<c r="([A-Z]+)(\d+)"/g, function (m, c, f) { return +f > despuesDe ? '<c r="' + c + (+f + n) + '"' : m; });
    x = x.replace(/(<f\b[^>]*>)([^<]*)(<\/f>)/g, function (m, a, t, b) { return a + moverRef(t, despuesDe, n) + b; });
    x = x.replace(/\b(sqref|activeCell|ref)="([^"]*)"/g, function (m, a, v) { return a + '="' + moverRef(v, despuesDe, n) + '"'; });
    x = x.replace(/<brk\b([^>]*?)\bid="(\d+)"/g, function (m, a, f) { return +f > despuesDe ? '<brk' + a + 'id="' + (+f + n) + '"' : m; });
    return x;
  }
  // anclajes del dibujo (filas con base 0): lo que estaba después de la fila despuesDe baja n filas
  function ajustarDibujoFilas(dibujoXml, despuesDe, n) {
    if (!(n > 0)) return dibujoXml;
    return dibujoXml.replace(/<xdr:row>(\d+)<\/xdr:row>/g, function (m, f) { return +f >= despuesDe ? '<xdr:row>' + (+f + n) + '</xdr:row>' : m; });
  }
  // nombres definidos (área de impresión, etc.) del libro
  function ajustarLibroFilas(libroXml, despuesDe, n) {
    if (!(n > 0)) return libroXml;
    return libroXml.replace(/(<definedName\b[^>]*>)([^<]*)(<\/definedName>)/g, function (m, a, t, b) { return a + moverRef(t, despuesDe, n) + b; });
  }
  // quita y agrega uniones y deja bien el count
  function editarMerges(xml, quitar, poner) {
    var delta = 0;
    quitar.forEach(function (q) { var u = '<mergeCell ref="' + q + '"/>'; if (xml.indexOf(u) >= 0) { xml = xml.replace(u, ''); delta--; } });
    poner.forEach(function (p) { var i = xml.indexOf('</mergeCells>'); if (i < 0) return; xml = xml.slice(0, i) + '<mergeCell ref="' + p + '"/>' + xml.slice(i); delta++; });
    if (delta) xml = xml.replace(/(<mergeCells\b[^>]*?\bcount=")(\d+)(")/, function (m, a, c, b) { return a + (+c + delta) + b; });
    return xml;
  }
  // Con zonas 22+: inserta las filas que faltan después de la 106 y reescribe toda la tabla de zonas en orden por columnas. Va AL FINAL del armado
  // (después de llenar valores y dibujos) porque mueve todo lo que está debajo. Sin zonas 22+ devuelve el mismo XML. Pura.
  function ampliarTabla(xmlHoja, valores) {
    var d = filasZonas(valores);
    if (!d.extra) return xmlHoja;
    var R = d.r, N = d.n, E = d.extra, plan = planDe(valores), z = (valores && valores.__zonasCaja) || {}, xml = insertarFilas(xmlHoja, 106, E), i, k;
    // fila 106 como modelo de las filas nuevas
    var m106 = /<row r="106"([^>]*)>([\s\S]*?)<\/row>/.exec(xml);
    if (!m106) throw new Error('La plantilla no trae la fila 106 de la tabla de zonas');
    var nuevas = '';
    for (i = 1; i <= E; i++) nuevas += '<row r="' + (106 + i) + '"' + m106[1] + '>' + m106[2].replace(/<c r="([A-Z]+)106"/g, '<c r="$1' + (106 + i) + '"') + '</row>';
    xml = xml.replace(m106[0], function () { return m106[0] + nuevas; });
    function esNum(v) { return /^-?\d+(\.\d+)?$/.test(String(v).trim().replace(',', '.')); }
    function valorZona(k) {   // {k:'n'|'s'|'v', v} de la zona k (°F)
      var p = k <= 7 ? plan['C' + (99 + k)] : k <= 11 ? plan['E' + (92 + k)] : null;
      if (p) return p;
      var v = z[String(k)];
      if (!llena(v)) return { k: 'v' };
      return esNum(v) ? { k: 'n', v: String(v).trim().replace(',', '.') } : { k: 's', v: String(v).trim() };
    }
    function cambiar(ref, nuevoXml) {
      var re = new RegExp('<c r="' + ref + '"([^>]*?)(?:/>|>[\\s\\S]*?</c>)');
      xml = xml.replace(re, function () { return nuevoXml; });
    }
    function formulaC(ref, celdaF, p) {
      var val = p.k === 'n' ? '<v>' + (Number(p.v) - 32) * 5 / 9 + '</v>' : p.k === 's' && esNum(p.v) ? '<v>' + (Number(String(p.v).replace(',', '.')) - 32) * 5 / 9 + '</v>' : '';
      return '<c r="' + ref + '" s="80"><f>(' + celdaF + '-32)* 5/9</f>' + val + '</c>';
    }
    var quitar = ['F100:G106', 'N105:P106', 'H98:I106', 'Q98:T106'], poner = ['H98:I' + (99 + R), 'Q98:T' + (99 + R)];
    for (i = 0; i < R; i++) {
      var f = 100 + i, cols = [['A', 'C', 'J', 'K', 111, 78], ['D', 'E', 'L', 'M', 43, 78], ['F', 'G', 'N', 'P', 43, 78]];
      cols.forEach(function (c, ci) {
        k = ci * R + 1 + i;
        var usada = k <= N, rot = 'Zona ' + k;
        if (ci === 0) cambiar('B' + f, celdaXml('B' + f, 111, { k: 'v' }));
        if (usada) {
          var p = valorZona(k);
          cambiar(c[0] + f, celdaXml(c[0] + f, c[4], { k: 's', v: rot })); cambiar(c[1] + f, celdaXml(c[1] + f, c[5], p));
          cambiar(c[2] + f, celdaXml(c[2] + f, 35, { k: 's', v: rot }));
          if (ci === 2) cambiar('O' + f, celdaXml('O' + f, 35, { k: 'v' }));
          cambiar(c[3] + f, formulaC(c[3] + f, c[1] + f, p));
        } else {
          [c[0], c[1], c[2], c[3]].forEach(function (cc) { cambiar(cc + f, celdaXml(cc + f, 51, { k: 'v' })); });
          if (ci === 2) cambiar('O' + f, celdaXml('O' + f, 51, { k: 'v' }));
        }
      });
      // uniones de rótulos: A:B siempre; N:O solo donde hay zona de la columna 3
      var uA = 'A' + f + ':B' + f, uN = 'N' + f + ':O' + f, usaN = 2 * R + 1 + i <= N;
      if (i >= 7) { poner.push(uA); }
      if (usaN) { if (i >= 5) poner.push(uN); } else if (i < 5) quitar.push(uN);
      // bordes de las notas de tolerancia (H-I) que ahora cruzan toda la tabla
      var ult = i === R - 1;
      cambiar('H' + f, celdaXml('H' + f, ult ? 399 : 398, { k: 'v' })); cambiar('I' + f, celdaXml('I' + f, ult ? 400 : 397, { k: 'v' }));
    }
    return editarMerges(xml, quitar, poner);
  }

  // arma el xlsx lleno a partir de los bytes de la plantilla y los valores del formulario.
  // opciones.componerBoquilla(dataUrl, lienzo) -> Promise<{ bytes, ext }>: compone la imagen del usuario en el lienzo del plano
  // (en el navegador usa un canvas; sin ella se usa la imagen tal cual viene en el dataURL).
  async function armarXlsx(bytesPlantilla, valores, inflar, opciones) {
    var VL = validacionLogica(), enc = new TextEncoder(), dec = new TextDecoder('utf-8');
    valores = valores || {}; opciones = opciones || {};
    // zonas 12+ de la caja: van en la tabla de zonas (zonasEnTabla hasta la 21; con más, ampliarTabla agrega filas al final del armado)
    valores = quitarLineaCaja(valores).valores;
    var entradas = await leerZip(bytesPlantilla, inflar), vioHoja = false, ahora = Date.now();
    var quiereBoq = llena(valores.__boquilla), quiereAg = valores.__agujero === 'izq' || valores.__agujero === 'der', quiereBar = Array.isArray(valores.__barras) || Array.isArray(valores.__barrasPos);
    var textoDe = function (ruta) { var e = entradas.find(function (o) { return o.ruta === ruta; }); return e && e.datos ? dec.decode(e.datos) : null; };
    var nuevos = {}, extra = null;   // nuevos: ruta -> texto reemplazado; extra: media nuevo
    if (quiereBoq || quiereAg || quiereBar) {
      var dr = textoDe(DRAWING);
      if (dr == null) throw new Error('Esa plantilla no trae los dibujos de la hoja de Set-Up');
      if (quiereBoq) {
        var rels = textoDe(DRAWING_RELS), tipos = textoDe(TIPOS);
        if (rels == null || tipos == null) throw new Error('Esa plantilla no trae las relaciones de los dibujos');
        var geo = geometriaBoquilla(dr), img = null;
        if (opciones.componerBoquilla) { var shp = textoDe('xl/worksheets/sheet1.xml'); img = await opciones.componerBoquilla(valores.__boquilla, lienzoBoquilla(geo, 2, shp == null ? null : geometriaHoja(shp))); }
        else { var bb = bytesDeDataUrl(valores.__boquilla); if (bb) img = { bytes: bb, ext: tipoImagen(bb) }; }
        if (!img || !img.bytes || !tipoImagen(img.bytes)) throw new Error('No se pudo leer la imagen del plano de la boquilla');
        var ext = tipoImagen(img.bytes), nombre = 'boquilla-app.' + ext;
        var ap = apuntarBoquilla(dr, rels, geo, '../media/' + nombre);
        dr = ap.drawing; nuevos[DRAWING_RELS] = ap.rels; nuevos[TIPOS] = asegurarTipo(tipos, ext);
        extra = { ruta: 'xl/media/' + nombre, datos: img.bytes };
      }
      if (quiereAg) { var sh0 = textoDe('xl/worksheets/sheet1.xml'); if (sh0 == null) throw new Error('Esa plantilla no trae la hoja de Set-Up'); dr = agregarMarcaAgujero(dr, sh0, valores.__agujero); }
      if (quiereBar) { var sh = textoDe('xl/worksheets/sheet1.xml'); if (sh == null) throw new Error('Esa plantilla no trae la hoja de Set-Up'); dr = aplicarBarras(dr, sh, valores.__barras, Array.isArray(valores.__barrasPos) ? valores.__barrasPos : null); }
      nuevos[DRAWING] = dr;
    }
    var salida = entradas.map(function (e) {
      if (e.dir) return { ruta: e.ruta, dir: true };
      var datos = e.datos;
      var filasNuevas = filasZonas(valores).extra;   // con zonas 22+ la tabla crece: se inserta debajo de la fila 106 al final, sobre los XML ya listos
      if (e.ruta === 'xl/worksheets/sheet1.xml') { datos = enc.encode(ampliarTabla(aplicarRotulosCav(aplicarTitulos(zonasEnTabla(llenarHoja(dec.decode(datos), valores), valores), valores), valores), valores)); vioHoja = true; }
      else if (e.ruta === 'xl/workbook.xml') datos = enc.encode(ajustarLibroFilas(ajustarLibro(dec.decode(datos)), 106, filasNuevas));
      else if (nuevos[e.ruta] != null) datos = enc.encode(nuevos[e.ruta]);
      if (e.ruta === DRAWING && filasNuevas) datos = enc.encode(ajustarDibujoFilas(dec.decode(datos), 106, filasNuevas));
      return { ruta: e.ruta, datos: datos, crc: VL.crc32(datos), tam: datos.length, fecha: ahora };
    });
    // la tabla de zonas agrega o mueve fórmulas: se quita calcChain.xml (Excel lo rehace al abrir; si quedara viejo pediría «reparar»)
    if (zonasExtra(valores).length) {
      salida = salida.filter(function (o) { return o.ruta !== 'xl/calcChain.xml'; }).map(function (o) {
        if (o.dir || (o.ruta !== '[Content_Types].xml' && o.ruta !== 'xl/_rels/workbook.xml.rels')) return o;
        var tx = dec.decode(o.datos).replace(/<Override[^>]*calcChain[^>]*\/>/g, '').replace(/<Relationship[^>]*calcChain[^>]*\/>/g, '');
        var d2 = enc.encode(tx); return { ruta: o.ruta, datos: d2, crc: VL.crc32(d2), tam: d2.length, fecha: ahora };
      });
    }
    if (extra) salida.push({ ruta: extra.ruta, datos: extra.datos, crc: VL.crc32(extra.datos), tam: extra.datos.length, fecha: ahora });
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

  /* ---- Autocompletar: lógica pura (solo casillas vacías; todo valor puesto así queda marcado «sugerido» en valores.__sugeridos) ---- */
  var TIPOS_AUTO = { texto: 1, numero: 1, eleccion: 1, fecha: 1, largo: 1 };
  var NO_ENCONTRADO = /^\s*(no encontrado|no indicado)\.?\s*$/i;
  function campoDe(celda) { for (var i = 0; i < CAMPOS.length; i++) if (CAMPOS[i].celda === celda) return CAMPOS[i]; return null; }
  function vFicha(c) {
    if (c == null) return '';
    var v = typeof c === 'object' ? (c.v != null ? c.v : (c.valor != null ? c.valor : '')) : c;
    v = String(v).trim();
    return NO_ENCONTRADO.test(v) ? '' : v;
  }
  function nFicha(c) { return (c && typeof c === 'object' && c.n != null) ? String(c.n).trim() : ''; }
  // «1x4» → 4, «2x8» → 16, «16 cavidades» → 16; si no se puede, null
  function numeroCavidades(texto) {
    var s = String(texto == null ? '' : texto).trim();
    if (!s || NO_ENCONTRADO.test(s)) return null;
    var m = /(\d+)\s*[x×*]\s*(\d+)/i.exec(s), v;
    if (m) v = parseInt(m[1], 10) * parseInt(m[2], 10);
    else { m = /\d+/.exec(s); if (!m) return null; v = parseInt(m[0], 10); }
    return v >= 1 && v <= 64 ? v : null;
  }
  // «Press 12 (150 T)» → { id: '12', ton: '150' }
  function maquinaDe(texto) {
    var s = String(texto == null ? '' : texto).trim(), ton = '';
    if (!s || NO_ENCONTRADO.test(s)) return { id: '', ton: '' };
    var m = /(\d+(?:[.,]\d+)?)\s*(?:ton(?:s|eladas?)?|tn|t)(?![a-z0-9])/i.exec(s);
    if (m) { ton = m[1].replace(',', '.'); s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); }
    var lim = function (z) { return z.replace(/^[\s,;:\-–()\/]+|[\s,;:\-–()\/]+$/g, '').replace(/\s+/g, ' '); };
    s = lim(s.replace(/\(\s*\)/g, ' '));
    var sinEtiqueta = lim(s.replace(/^(?:press|machine|imm|m[aá]quina|inyectora)(?:\s*#\s*|\s+)(?:n[oº°.]+\s*)?/i, ''));
    return { id: sinEtiqueta || s, ton: ton };
  }
  // ficha del protocolo → { celda: valor } (solo lo que se pueda leer; «NO ENCONTRADO» = nada)
  function mapearFicha(ficha) {
    var out = {};
    if (!ficha || typeof ficha !== 'object') return out;
    function pon(celda, v) { v = String(v == null ? '' : v).trim(); if (v) out[celda] = v; }
    pon('F7', vFicha(ficha.cliente));
    pon('F8', vFicha(ficha.numero_parte));
    pon('F10', vFicha(ficha.descripcion));
    var cav = numeroCavidades(vFicha(ficha.cavitaje));
    if (cav == null) cav = numeroCavidades(nFicha(ficha.cavitaje));
    if (cav != null) { pon('P10', cav); pon('P11', cav); }
    pon('P14', vFicha(ficha.numero_molde_cliente));
    pon('F16', vFicha(ficha.material));
    var tm = ficha.tipo_material, tmv = vFicha(tm);
    if (/resina\s+base/i.test(tmv)) pon('F18', 'Natural');
    else if (nFicha(tm) && !NO_ENCONTRADO.test(nFicha(tm))) pon('F18', nFicha(tm));
    var mq = maquinaDe(vFicha(ficha.maquina));
    pon('F25', mq.id); pon('F26', mq.ton);
    return out;
  }
  // propuestas: { celda: valor } o { celda: { v, fuente } }. Solo llena casillas vacías; nunca sobrescribe.
  function combinar(valores, propuestas, fuente) {
    var nuevos = {}, vals = {}, sug = {}, n = 0, k;
    valores = valores || {};
    for (k in valores) if (Object.prototype.hasOwnProperty.call(valores, k)) vals[k] = valores[k];
    var previos = valores.__sugeridos && typeof valores.__sugeridos === 'object' ? valores.__sugeridos : {};
    for (k in previos) if (Object.prototype.hasOwnProperty.call(previos, k)) sug[k] = previos[k];
    function poner(celda, v, f) {
      var c = campoDe(celda);
      if (!c || !TIPOS_AUTO[c.tipo] || llena(vals[celda])) return false;
      v = String(v == null ? '' : v).trim();
      if (!v) return false;
      if (c.tipo === 'eleccion' && c.opciones.indexOf(v) < 0) return false;
      vals[celda] = v; sug[celda] = f; nuevos[celda] = f; n++;
      return true;
    }
    Object.keys(propuestas || {}).forEach(function (celda) {
      var p = propuestas[celda], v = p, f = fuente;
      if (p && typeof p === 'object') { v = p.v; if (p.fuente) f = p.fuente; }
      if (!poner(celda, v, f)) return;
      var par = convertirPar(celda, vals[celda]);   // °C ↔ °F: la otra celda del par se completa sola (si está vacía)
      if (par && par.valor !== '') poner(par.celda, par.valor, f);
    });
    if (Object.keys(sug).length) vals.__sugeridos = sug; else delete vals.__sugeridos;
    return { valores: vals, sugeridos: sug, nuevos: nuevos, n: n };
  }
  // «Se llenaron N casillas: X del protocolo, Y de las hojas…»
  function resumenAuto(nuevos) {
    var cuentas = {}, orden = [], total = 0;
    Object.keys(nuevos || {}).forEach(function (k) {
      var f = String(nuevos[k] || '');
      if (/^de la hoja/i.test(f)) f = 'de las hojas';
      if (!(f in cuentas)) { cuentas[f] = 0; orden.push(f); }
      cuentas[f]++; total++;
    });
    if (!total) return 'No se llenó ninguna casilla: no había datos para las que están vacías.';
    return (total === 1 ? 'Se llenó 1 casilla' : 'Se llenaron ' + total + ' casillas') + ': ' +
      orden.map(function (f) { return cuentas[f] + ' ' + f; }).join(', ') + '. Revíselas antes de guardar.';
  }
  // casillas vacías que Gemini puede leer de las hojas (parámetros de proceso y equipos; no comentarios ni casillas de marcar)
  function celdasVacias(valores) {
    valores = valores || {};
    return CAMPOS.filter(function (c) { return TIPOS_AUTO[c.tipo] && c.tipo !== 'largo' && c.tipo !== 'fecha' && !PREFILL[c.celda] && !llena(valores[c.celda]); });
  }
  // las N imágenes más recientes (hojas en orden de número) y todos los textos
  function armarContexto(paginas, maxImg) {
    var ps = (paginas || []).slice().sort(function (a, b) { return (a.numero || 0) - (b.numero || 0); });
    var imgs = [], textos = [];
    ps.forEach(function (p) {
      (p.imagenes || []).forEach(function (b) { imgs.push({ blob: b, hoja: p.numero }); });
      (p.textos || []).forEach(function (t) { if (String(t || '').trim()) textos.push({ hoja: p.numero, texto: String(t).trim() }); });
    });
    if (imgs.length > maxImg) imgs = imgs.slice(imgs.length - maxImg);
    var hojas = {}; imgs.forEach(function (i) { hojas[i.hoja] = 1; }); textos.forEach(function (t) { hojas[t.hoja] = 1; });
    return { imagenes: imgs, textos: textos, nHojas: Object.keys(hojas).length };
  }
  // instrucción para Gemini: solo las casillas vacías; null si no hay ninguna
  function construirInstruccion(valores, ctx) {
    var vac = celdasVacias(valores);
    if (!vac.length) return null;
    ctx = ctx || { imagenes: [], textos: [] };
    var L = [];
    L.push('Eres un ingeniero de proceso de moldeo por inyección. Te paso capturas de pantalla de la máquina de inyección y de los equipos, y las notas escritas de un libro de trabajo. Llena la hoja de Set-Up SOLO con lo que se lea CLARAMENTE en esas capturas o notas. Nunca inventes, nunca calcules lo que no se ve; si no se ve, no incluyas esa casilla.');
    if (valores && valores.__marca === 'arburg') L.push('Unidades: escribe cada valor TAL COMO aparece en la pantalla de la máquina, sin convertir (presiones en bar, velocidades en cm³/s, transferencia y cojín en cm³, temperaturas de barril y de masa en °C, fuerza de cierre en kN, tiempos en s). Solo el controlador de temperatura del molde va en °F (si la pantalla está en °C, convierte a °F y dilo en "nota"). En las casillas de tipo número escribe solo el número, sin unidades.');
    else L.push('Unidades de la hoja: temperaturas de barril y del controlador del molde en °F (si la pantalla está en °C, convierte a °F y dilo en "nota"); presiones en psi; velocidades en mm/s; tiempos en s; transferencia en mm. En las casillas de tipo número escribe solo el número, sin unidades.');
    if (ctx.imagenes.length) L.push('Las imágenes vienen en este orden: ' + ctx.imagenes.map(function (i, k) { return 'imagen ' + (k + 1) + ' = hoja ' + i.hoja; }).join('; ') + '.');
    L.push('Casillas vacías (celda | etiqueta | sección | tipo):');
    vac.forEach(function (c) {
      L.push(c.celda + ' | ' + c.etiqueta + ' | ' + c.seccion + ' | ' + (c.tipo === 'numero' ? 'número' : c.tipo === 'eleccion' ? 'elección, solo una de: ' + c.opciones.join(' / ') : 'texto'));
    });
    L.push('Responde SOLO con un objeto JSON válido, sin texto adicional, con este formato y solo con las casillas que sí se lean: {"CELDA":{"v":"valor","hoja":numero_de_hoja,"seguro":true|false,"nota":"opcional"}}. "seguro" es false si la lectura es dudosa.');
    if (ctx.textos.length) {
      L.push('Notas escritas del libro:');
      ctx.textos.forEach(function (t) { L.push('[Hoja ' + t.hoja + '] ' + t.texto); });
    }
    return L.join('\n');
  }
  // respuesta de Gemini (objeto ya leído) → { propuestas: { celda: { v, fuente } }, descartadas: [{ celda, motivo }] }
  function filtrarRespuesta(resp, valores) {
    var propuestas = {}, descartadas = [];
    if (!resp || typeof resp !== 'object' || Array.isArray(resp)) return { propuestas: propuestas, descartadas: descartadas };
    var vac = {}; celdasVacias(valores).forEach(function (c) { vac[c.celda] = c; });
    Object.keys(resp).forEach(function (celda) {
      var c = vac[celda];
      if (!c) { descartadas.push({ celda: celda, motivo: campoDe(celda) ? 'ya tiene valor o no se autocompleta' : 'celda desconocida' }); return; }
      var e = resp[celda], v = e, hoja = null, seguro = true;
      if (e && typeof e === 'object') { v = e.v; hoja = e.hoja; seguro = e.seguro !== false; }
      if (v == null || typeof v === 'object') { descartadas.push({ celda: celda, motivo: 'sin valor' }); return; }
      v = String(v).trim();
      if (!v || /^(no encontrado|no indicado|n\/a|null|no se ve|-+|—)$/i.test(v) || v.length > 200) { descartadas.push({ celda: celda, motivo: 'vacío o no válido' }); return; }
      if (c.tipo === 'numero') {
        var s = v.replace(/\s*(°\s*[CF]|psi|mm\/s|mm|sec|seg|s|ton|g)\s*$/i, '').replace(',', '.').trim();
        if (numTemp(s) === null) { descartadas.push({ celda: celda, motivo: 'no es número' }); return; }
        v = s;
      } else if (c.tipo === 'eleccion') {
        var op = c.opciones.filter(function (o) { return o.toLowerCase() === v.toLowerCase(); })[0];
        if (!op) { descartadas.push({ celda: celda, motivo: 'no es una de las opciones' }); return; }
        v = op;
      }
      var h = parseInt(hoja, 10);
      propuestas[celda] = { v: v, fuente: (h > 0 ? 'de la hoja ' + h : 'de las hojas') + (seguro ? '' : ' (dudoso)') };
    });
    return { propuestas: propuestas, descartadas: descartadas };
  }

  /* ---- secado de la resina desde el texto de la ficha técnica (sin IA) ---- */
  var ETQ_SECADO_T = ['drying temperature', 'drying temp', 'dryer temperature', 'temperatura de secado', 'temp. de secado', 'temperatura secado'];
  var ETQ_SECADO_H = ['drying time', 'dryer time', 'tiempo de secado', 'tiempo secado'];
  var NUM_S = '\\d+(?:[.,]\\d+)?';
  var RNG_S = NUM_S + '(?:\\s*[-\\u2013\\u2014]\\s*' + NUM_S + ')?';
  function extremosRango(s) { return String(s).split(/[-–—]/).map(function (x) { return parseFloat(x.replace(',', '.')); }); }
  function textoRango(arr) { return arr.length > 1 ? arr[0] + '-' + arr[1] : String(arr[0]); }
  function rangoLimpio(s) { return textoRango(String(s).split(/\s*[-–—]\s*/)); }
  function leerSecado(texto) {
    var t = String(texto == null ? '' : texto).replace(/[\u00ba\u02da]/g, '\u00b0').replace(/\s+/g, ' '), bajo = t.toLowerCase(), out = {}, i, p, ini, ven, m;
    var reT = new RegExp('(' + RNG_S + ')\\s*\\u00b0?\\s*([CF])(?![A-Za-z])(?:\\s*\\(\\s*(' + RNG_S + ')\\s*\\u00b0?\\s*([CF])(?![A-Za-z])\\s*\\))?', 'i');
    for (i = 0; i < ETQ_SECADO_T.length && !out.F21; i++) {
      p = bajo.indexOf(ETQ_SECADO_T[i]); if (p < 0) continue;
      ini = p + ETQ_SECADO_T[i].length; ven = t.slice(ini, ini + 80);
      m = reT.exec(ven); if (!m) continue;
      var u1 = m[2].toUpperCase(), r1 = rangoLimpio(m[1]), r2 = m[3] ? rangoLimpio(m[3]) : null, u2 = m[4] ? m[4].toUpperCase() : null, f, c;
      if (r2 && u2 && u2 !== u1) { f = u1 === 'F' ? r1 : r2; c = u1 === 'C' ? r1 : r2; }
      else if (u1 === 'F') { f = r1; c = textoRango(extremosRango(r1).map(function (x) { return Math.round(fAC(x)); })); }
      else { c = r1; f = textoRango(extremosRango(r1).map(function (x) { return Math.round(cAF(x)); })); }
      out.F21 = f + '°F (' + c + '°C)';
    }
    var reH = new RegExp('(' + RNG_S + ')\\s*(hrs|hr|hours|hour|horas|hora|h|minutes|minutos|min)(?![A-Za-z])', 'i');
    for (i = 0; i < ETQ_SECADO_H.length && !out.F22; i++) {
      m = null;
      for (p = bajo.indexOf(ETQ_SECADO_H[i]); p >= 0 && !m; p = bajo.indexOf(ETQ_SECADO_H[i], p + 1)) {   // la etiqueta puede salir antes sin horas («Fast drying times»)
        ini = p + ETQ_SECADO_H[i].length; ven = t.slice(ini, ini + 60); m = reH.exec(ven);
      }
      if (!m) continue;
      var r = rangoLimpio(m[1]), esMin = /^min/i.test(m[2]);
      out.F22 = esMin ? r + ' min' : (r === '1' ? '1 hora' : r + ' horas');
    }
    return out;
  }
  // leerPresion172: presión P1 (C79, psi) desde el texto OCR de la pantalla Arburg 1.7.2; en la fila «.. | 1900 | 1900 |bar» toma el 2.º número (bar)
  function leerPresion172(texto) {
    var lineas = String(texto == null ? '' : texto).split(/\r?\n/);
    for (var i = 0; i < lineas.length; i++) {
      var m = /(\d{2,4})\D{0,4}(\d{2,4})\D{0,4}(bar|psi)\b/i.exec(lineas[i].replace(/[|]/g, ' '));
      if (!m) continue;
      var bar = parseInt(m[2], 10);
      if (/psi/i.test(m[3]) ? (bar >= 1000) : (bar >= 100 && bar <= 3500)) return { C79: String(bar), unidad: m[3].toLowerCase() };   // tal como sale en la pantalla (Miguel: sin convertir)
    }
    return {};
  }
  // propuestas172: casillas de la pantalla Arburg 1.7.2. d = { Q:[V1..], p:[P1..], V:[..], t:'1.53' }; la etapa 1 es la primera de cada arreglo
  // 'N/A' en V2/V3 solo si se leyó al menos una velocidad y faltan esas etapas
  // tiempo de inyección (G90) desde la pantalla Arburg 2.3.7: columna «t4018», el valor que más se repite en sus filas
  function leerT4018(palabras) {
    var ps = palabras || [], hd = null;
    for (var i = 0; i < ps.length; i++) if (/^t\s*40\s*18$/i.test(String(ps[i].t || '').trim())) { hd = ps[i]; break; }
    if (!hd) return {};
    var cx = (hd.x0 + hd.x1) / 2, ancho = Math.max(40, hd.x1 - hd.x0), cuenta = {}, mejor = null;
    ps.forEach(function (p) {
      var t = String(p.t || '').trim();
      if (p.y0 <= hd.y1 || Math.abs((p.x0 + p.x1) / 2 - cx) > ancho || !/^\d+\.\d+$/.test(t)) return;
      cuenta[t] = (cuenta[t] || 0) + 1;
      if (!mejor || cuenta[t] > cuenta[mejor]) mejor = t;
    });
    return mejor ? { G90: mejor } : {};
  }
  // presión de cierre (K93) desde la pantalla Arburg 1.4.2: sección derecha («Mantener cerrado el molde»), fila F,
  // el valor que está justo a la izquierda de la unidad (kN o Ton). Se ignora la escala de la gráfica (arriba).
  function leerCierre142(palabras, W, H) {
    var ps = palabras || [], uni = null;
    ps.forEach(function (p) {
      var t = String(p.t || '').trim();
      if (p.x0 > 0.47 * W && p.y0 > 0.4 * H && /kn\b|^\(?ton\b/i.test(t) && (!uni || p.y0 < uni.y0)) uni = p;
    });
    if (!uni) return {};
    var yc = (uni.y0 + uni.y1) / 2, h = Math.max(8, uni.y1 - uni.y0), mejor = null;
    ps.forEach(function (p) {
      var t = String(p.t || '').trim().replace(/[^\d.]/g, '');
      if (!/^\d+(\.\d+)?$/.test(t) || p.x1 > uni.x0 + 2 || Math.abs((p.y0 + p.y1) / 2 - yc) > h) return;
      if (!mejor || p.x1 > mejor.x1) mejor = { v: t, x1: p.x1 };
    });
    return mejor ? { K93: mejor.v, unidad: /kn/i.test(uni.t) ? 'kN' : 'Ton' } : {};
  }
  // contrapresión (H129) desde la pantalla Arburg 1.8.2: fila «p … bar» de la dosificación (abajo, mitad izquierda del área de datos),
  // el número de la casilla blanca, que es el que está justo a la izquierda de «bar» (el verde queda más a la izquierda)
  function leerContra182(palabras, W, H) {
    var ps = palabras || [], uni = null;
    ps.forEach(function (p) { var t = String(p.t || '').trim(); if (/^[^a-z0-9]*bar\b/i.test(t) && p.y0 > 0.6 * H && p.x0 < 0.8 * W && (!uni || p.y0 > uni.y0)) uni = p; });
    if (!uni) return {};
    var yc = (uni.y0 + uni.y1) / 2, h = Math.max(8, uni.y1 - uni.y0), mejor = null;
    ps.forEach(function (p) {
      var t = String(p.t || '').trim().replace(/[^\d.]/g, '');
      if (!/^\d+(\.\d+)?$/.test(t) || p.x1 > uni.x0 + 2 || Math.abs((p.y0 + p.y1) / 2 - yc) > h) return;
      if (!mejor || p.x1 > mejor.x1) mejor = { v: t, x1: p.x1 };
    });
    return mejor ? { H129: mejor.v } : {};
  }
  // cojín (H132) desde la pantalla Arburg 2.3.9: columna «V4062», el valor de la última fila de producción (las que llevan hora hh:mm),
  // sin tomar las filas de estadística de abajo (máximo, promedio, σ, mínimo)
  function leerV4062(palabras) {
    var ps = palabras || [], hd = null, i;
    for (i = 0; i < ps.length; i++) if (/^v\s*40\s*62$/i.test(String(ps[i].t || '').trim())) { hd = ps[i]; break; }
    if (!hd) return {};
    var cx = (hd.x0 + hd.x1) / 2, ancho = Math.max(40, hd.x1 - hd.x0);
    var horas = ps.filter(function (p) { return p.y0 > hd.y1 && /^\d{1,2}:\d{2}$/.test(String(p.t || '').trim()); });
    if (!horas.length) return {};
    var ultima = horas.reduce(function (a, b) { return b.y0 > a.y0 ? b : a; }), yc = (ultima.y0 + ultima.y1) / 2, h = Math.max(6, (ultima.y1 - ultima.y0) * 0.6);
    var v = null;
    ps.forEach(function (p) { var t = String(p.t || '').trim(); if (/^\d+\.\d+$/.test(t) && Math.abs((p.x0 + p.x1) / 2 - cx) <= ancho && Math.abs((p.y0 + p.y1) / 2 - yc) <= h) v = t; });
    return v ? { H132: v } : {};
  }
  // ciclo del proceso (K91) desde la pantalla Arburg 2.3.7: columna «t4012» (tiempo de ciclo, junto a la hora t007), el valor más alto
  // de las filas de producción (las que llevan hora hh:mm); así no se toma el ajuste ni la tolerancia de arriba.
  function leerT4012(palabras) {
    var ps = palabras || [], hd = null, ref = null, i;
    for (i = 0; i < ps.length; i++) if (/^t\s*40\s*12$/i.test(String(ps[i].t || '').trim())) { hd = ps[i]; break; }
    var cx, ancho, y1;
    if (hd) { cx = (hd.x0 + hd.x1) / 2; ancho = Math.max(40, hd.x1 - hd.x0); y1 = hd.y1; }
    else {
      // la celda t4012 suele estar resaltada en azul y no se lee: una columna a la izquierda de t4018
      var h18 = null, otras = [];
      ps.forEach(function (p) { var t = String(p.t || '').trim(); if (/^t\s*40\s*18$/i.test(t)) h18 = p; if (/^[tpv]\s*\d{4}$/i.test(t)) otras.push(p); });
      if (!h18) return {};
      var cs = otras.filter(function (p) { return Math.abs(p.y0 - h18.y0) < 15; }).map(function (p) { return (p.x0 + p.x1) / 2; }).sort(function (a, b) { return a - b; }), paso = 0;
      for (i = 1; i < cs.length; i++) if (cs[i] - cs[i - 1] > 30 && (!paso || cs[i] - cs[i - 1] < paso)) paso = cs[i] - cs[i - 1];
      if (!paso) return {};
      cx = (h18.x0 + h18.x1) / 2 - paso; ancho = Math.max(40, h18.x1 - h18.x0); y1 = h18.y1;
    }
    var horas = ps.filter(function (p) { return p.y0 > y1 && /^\d{1,2}:\d{2}$/.test(String(p.t || '').trim()); });
    var vals = ps.filter(function (p) { return p.y0 > y1 && Math.abs((p.x0 + p.x1) / 2 - cx) <= ancho && /^\d+\.\d+$/.test(String(p.t || '').trim()); });
    if (horas.length) vals = vals.filter(function (v) { var yc = (v.y0 + v.y1) / 2; return horas.some(function (h) { return Math.abs((h.y0 + h.y1) / 2 - yc) <= Math.max(6, (h.y1 - h.y0) * 0.6); }); });
    else vals = vals.sort(function (a, b) { return a.y0 - b.y0; }).slice(2);   // sin horas: se saltan ajuste y tolerancia
    var max = null;
    vals.forEach(function (v) { var t = String(v.t).trim(); if (max == null || +t > +max) max = t; });
    return max != null ? { K91: max } : {};
  }
  // presión de inyección (C79) desde la pantalla Arburg 2.3.7: columna «p4055», el último valor (la fila de más abajo)
  function leerP4055(palabras) {
    var ps = palabras || [], hd = null;
    for (var i = 0; i < ps.length; i++) if (/^p\s*40\s*55$/i.test(String(ps[i].t || '').trim())) { hd = ps[i]; break; }
    if (!hd) return {};
    var cx = (hd.x0 + hd.x1) / 2, ancho = Math.max(40, hd.x1 - hd.x0), ult = null;
    ps.forEach(function (p) {
      var t = String(p.t || '').trim();
      if (p.y0 <= hd.y1 || Math.abs((p.x0 + p.x1) / 2 - cx) > ancho || !/^\d+(\.\d+)?$/.test(t)) return;
      if (!ult || p.y0 > ult.y0) ult = { t: t, y0: p.y0 };
    });
    return ult ? { C79: ult.t } : {};
  }
  // temperaturas de cañón desde la pantalla Arburg 1.9.2: filas con °C (real, ajuste = casillas blancas, tolerancia ±).
  // Zona 1 = la de la izquierda (boquilla) en adelante; valor = fila de ajuste; ± = fila de tolerancia (misma columna). Zonas que no vienen → N/A (valor y ±).
  function leerTemps192(palabras) {
    var nums = [], conC = [];
    (palabras || []).forEach(function (p) {
      var t = String(p.t || '').trim(), yc = (p.y0 + p.y1) / 2, xc = (p.x0 + p.x1) / 2;
      if (/°\s*[CF]/i.test(t)) conC.push({ yc: yc, f: /F/i.test(t) });
      var c = t.replace(/°\s*[CF]/ig, '').replace(/[^\d+\-.]/g, '');
      if (/^[+\-]?\d+(\.\d+)?$/.test(c) && /\d/.test(t.charAt(0) === '+' || t.charAt(0) === '-' ? t.charAt(1) : t.charAt(0))) nums.push({ v: c, xc: xc, yc: yc, h: Math.max(6, p.y1 - p.y0) });
    });
    var filas = [];
    nums.sort(function (a, b) { return a.yc - b.yc; }).forEach(function (n) {
      var f = filas.length ? filas[filas.length - 1] : null;
      if (f && Math.abs(n.yc - f.yc) <= n.h * 0.6) f.ps.push(n); else filas.push({ yc: n.yc, ps: [n] });
    });
    filas = filas.filter(function (f) { return f.ps.length >= 2 && conC.some(function (c) { return Math.abs(c.yc - f.yc) <= f.ps[0].h; }); });
    if (filas.length < 3) return {};
    var ajuste = filas[1].ps.slice().sort(function (a, b) { return a.xc - b.xc; }), tol = filas[2].ps, out = {};
    var unidad = conC.some(function (c) { return c.f; }) ? '°F' : '°C';
    for (var z = 0; z < 7; z++) {
      var fila = 81 + z, a = ajuste[z];
      if (!a) { out['K' + fila] = 'N/A'; out['M' + fila] = 'N/A'; continue; }   // el Excel tiene más zonas que el tornillo
      out['K' + fila] = a.v.replace(/^\+/, '');
      var mejor = null;
      tol.forEach(function (t) { var d = Math.abs(t.xc - a.xc); if (d < 60 && (!mejor || d < mejor.d)) mejor = { v: t.v, d: d }; });
      if (mejor) out['M' + fila] = mejor.v.replace(/^\+/, '');
    }
    out.unidad = unidad;
    return out;
  }
  // empaque desde la pantalla Arburg 1.7.3 (Post-presión): casillas blancas de la fila p (presiones) y de la fila t siguiente (tiempos),
  // etapa 1 = la de la IZQUIERDA. Etapas que no vienen → N/A (valor y ±), solo si se leyó al menos una.
  function propuestas173(d) {
    var NUM = /^-?\d+(\.\d+)?$/, out = {};
    function poner(arr, celdas, tol) {
      arr = (arr || []).map(function (v) { return String(v == null ? '' : v).trim(); });
      if (!arr.some(function (v) { return NUM.test(v); })) return;
      for (var i = 0; i < celdas.length; i++) {
        if (i < arr.length) { if (NUM.test(arr[i])) out[celdas[i]] = arr[i]; }
        else { out[celdas[i]] = 'N/A'; out[tol[i]] = 'N/A'; }
      }
    }
    poner(d && d.p, ['C87', 'C88', 'C89'], ['E87', 'E88', 'E89']);
    poner(d && d.t, ['C91', 'C92', 'C93'], ['E91', 'E92', 'E93']);
    return out;
  }
  function propuestas172(d) {
    d = d || {};
    var NUM = /^-?\d+(\.\d+)?$/, out = {};
    function lim(a) { return (Array.isArray(a) ? a : []).map(function (v) { v = String(v == null ? '' : v).trim(); return NUM.test(v) ? v : ''; }); }
    var Q = lim(d.Q), p = lim(d.p), t = String(d.t == null ? '' : d.t).trim();
    if (p[0]) out.C79 = p[0];
    if (Q[0]) out.G79 = Q[0];
    if (Q.some(Boolean)) {
      if (Q[1]) out.G82 = Q[1]; else if (Q.length < 2) { out.G82 = 'N/A'; out.I82 = 'N/A'; }
      if (Q[2]) out.G86 = Q[2]; else if (Q.length < 3) { out.G86 = 'N/A'; out.I86 = 'N/A'; }
    }
    if (NUM.test(t)) out.G90 = t;
    return out;
  }
  // leerPlano: medidas de la boquilla (I57 Ø externo, I60 largo, I61 Ø de agujero, I64 radio) desde el texto del plano (PDF u OCR); sin IA
  // palabras (opcional, del OCR): [{t, x0, y0, x1, y1}]. El agujero es la Ø de la punta: en el corte, las Ø del agujero
  // se acotan sobre el eje (misma fila); la de más a la derecha es la de la punta.
  function agujeroPorPosicion(palabras) {
    var dec = (palabras || []).map(function (p) {
      var m = /^([@$?#©&%§Ø⌀øΦφ]?)(\d+)[.,](\d+)/.exec(String(p.t || '').trim());
      return m ? { v: m[2] + '.' + m[3], pre: !!m[1], x: p.x0, yc: (p.y0 + p.y1) / 2, h: Math.max(6, p.y1 - p.y0) } : null;
    }).filter(Boolean);
    var mejor = null, cuenta = 0;
    dec.forEach(function (a) {
      if (!a.pre) return;
      var fila = dec.filter(function (b) { return Math.abs(b.yc - a.yc) <= a.h * 0.6; }), n = fila.filter(function (b) { return b.pre; }).length;
      if (n >= 2 && n > cuenta) { cuenta = n; mejor = fila; }
    });
    if (!mejor) return null;
    return mejor.reduce(function (m, b) { return b.x > m.x ? b : m; }).v;
  }
  function leerPlano(texto, palabras) {
    var t = String(texto == null ? '' : texto).replace(/[⌀øØΦφ]/g, 'Ø').replace(/(\d),(\d)/g, '$1.$2');
    var pulg = /inch|\bin\b|pulg/i.test(t), u = pulg ? ' in' : ' mm', out = {};
    t = t.replace(/\d+\s*\/\s*\d+\s*-\s*\d+\s*(UNF|UNC|UN)?/gi, ' ').replace(/\bM\d+(\.\d+)?(\s*[xX×]\s*\d+(\.\d+)?)?/g, ' ');
    var diam = [], rad = [], lar = [];
    function mayor(a) { return a.reduce(function (m, x) { return parseFloat(x) > parseFloat(m) ? x : m; }); }
    function menor(a) { return a.reduce(function (m, x) { return parseFloat(x) < parseFloat(m) ? x : m; }); }
    t = t.replace(/(?:Ø|\bDIAM?\.?)\s*(\d+(?:\.\d+)?)/gi, function (_, n) { if (parseFloat(n) > 0) diam.push(n); return ' '; });
    // el OCR suele leer la Ø como @ $ ? # © & % §: solo cuenta pegado a un número con decimales (así «Iny #65» no es diámetro)
    t = t.replace(/[@$?#©&%§](\d+\.\d+)/g, function (_, n) { if (parseFloat(n) > 0) diam.push(n); return ' '; });
    t = t.replace(/(^|[^A-Za-z])S?R\s*(\d+(?:\.\d+)?)/g, function (_, p, n) { if (parseFloat(n) > 0) rad.push(n); return p + ' '; });
    (t.match(/\d+(?:\.\d+)?/g) || []).forEach(function (n) { var x = parseFloat(n); if (x > 0 && x <= 1000) lar.push(n); });
    if (diam.length) out.I57 = mayor(diam) + u;
    if (diam.length > 1 && parseFloat(menor(diam)) !== parseFloat(mayor(diam))) out.I61 = menor(diam) + u;
    if (rad.length) out.I64 = mayor(rad) + u;
    if (lar.length) out.I60 = mayor(lar) + u;
    var ag = agujeroPorPosicion(palabras);
    if (ag && (!out.I57 || parseFloat(ag) < parseFloat(out.I57))) out.I61 = ag + u;
    return out;
  }

  /* ---- base de máquinas: se arma sola con las hojas de Set-Up guardadas (F25 → F26-F30, N25/N26) ---- */
  var CELDAS_MAQUINA = ['F26', 'F27', 'F28', 'F29', 'F30', 'N25', 'N26'];
  // «Máquina 65», «65 », «M-65», «Press #65» → «65»; sin número → ''
  function claveMaquina(texto) {
    var s = maquinaDe(texto).id.toLowerCase().replace(/[áà]/g, 'a').trim(), ant;
    do {
      ant = s;
      s = s.replace(/^(?:press|maquina|maq|machine|inyectora|iny|inj|imm|m)(?=[\s\-#.\d])[\s\-#.]*/, '').replace(/^(?:no\.?|n[º°o]\.?)(?=[\s\-#.\d])\s*/, '').replace(/^#\s*/, '');
    } while (s !== ant);
    return s.replace(/\s+/g, '');
  }
  // fuentes: [{pn, fecha, datos}] de la más reciente a la más vieja → { datos, pn, fecha }
  function mezclarMaquina(fuentes) {
    var datos = {}, par = false;
    fuentes.forEach(function (f) {
      ['F26', 'F27', 'F28', 'F29', 'F30'].forEach(function (c) { if (!llena(datos[c]) && llena(f.datos[c])) datos[c] = f.datos[c]; });
      if (!par && (llena(f.datos.N25) || llena(f.datos.N26))) {   // el par Pulgada/Métrica va junto, de una sola hoja
        par = true;
        if (llena(f.datos.N25)) datos.N25 = f.datos.N25;
        if (llena(f.datos.N26)) datos.N26 = f.datos.N26;
      }
    });
    return { datos: datos, pn: fuentes[0].pn, fecha: fuentes[0].fecha };
  }
  // hojas: [{ pn, valores, fecha }] → { clave: { maquina, datos, pn, fecha, fuentes } }; gana la hoja más reciente
  function baseMaquinas(hojas) {
    var grupos = {};
    (hojas || []).forEach(function (h, i) {
      var v = h && h.valores; if (!v || typeof v !== 'object') return;
      var k = claveMaquina(v.F25); if (!k) return;
      var datos = {}, hay = false;
      CELDAS_MAQUINA.forEach(function (c) { if (llena(v[c])) { datos[c] = String(v[c]).trim(); hay = true; } });
      if (!hay) return;
      (grupos[k] = grupos[k] || []).push({ pn: h.pn, fecha: Number(h.fecha) || 0, datos: datos, maquina: String(v.F25).trim(), i: i });
    });
    var base = {};
    Object.keys(grupos).forEach(function (k) {
      var fu = grupos[k].sort(function (a, b) { return (b.fecha - a.fecha) || (b.i - a.i); });   // empate: la que viene después es más reciente
      var m = mezclarMaquina(fu);
      base[k] = { maquina: fu[0].maquina, datos: m.datos, pn: m.pn, fecha: m.fecha, fuentes: fu };
    });
    return base;
  }
  // datos de la máquina f25 sin contar la hoja de excluirPn → { celda: valor } o null
  function datosMaquina(base, f25, excluirPn) {
    var e = base && base[claveMaquina(f25)]; if (!e) return null;
    var ex = claveDe(excluirPn), fu = e.fuentes.filter(function (f) { return !ex || claveDe(f.pn) !== ex; });
    if (!fu.length) return null;
    var d = mezclarMaquina(fu).datos;
    return Object.keys(d).length ? d : null;
  }
  // llena las casillas vacías con los datos de la máquina (combinar + el par N25/N26 solo si ambas vacías)
  function llenarDeMaquina(valores, datos, fuente) {
    var base = {}, k, par = {};
    for (k in datos) if (Object.prototype.hasOwnProperty.call(datos, k)) { if (k === 'N25' || k === 'N26') par[k] = datos[k]; else base[k] = datos[k]; }
    var r = combinar(valores, base, fuente);
    if (!llena(valores && valores.N25) && !llena(valores && valores.N26) && (par.N25 || par.N26)) {
      var sug = r.valores.__sugeridos || {};
      Object.keys(par).forEach(function (c) { r.valores[c] = par[c]; sug[c] = fuente; r.nuevos[c] = fuente; r.n++; });
      r.valores.__sugeridos = sug; r.sugeridos = sug;
    }
    return r;
  }

  /* ---- base de equipos (generaliza la de máquinas): todo equipo con número en un Set-Up queda en la base y autocompleta otros productos ---- */
  // celda = casilla con el número del equipo; datos = casillas propias que se guardan y se autocompletan
  var EQUIPOS = [
    { id: 'maquina', nombre: 'Máquina de inyección', celda: 'F25', datos: ['F26', 'F27', 'F28', 'F29', 'F30', 'N25', 'N26'] },
    { id: 'secador', nombre: 'Secador de resina', celda: 'L37', datos: ['F37', 'H37', 'J37'] },
    { id: 'dosificador', nombre: 'Dosificador', celda: 'N40', datos: ['F40', 'H40', 'J40'] },
    { id: 'cargador', nombre: 'Cargador de resina', celda: 'N43', datos: ['F43', 'H43', 'J43', 'L43'] },
    { id: 'bomba', nombre: 'Bomba hidráulica', celda: 'N46', datos: ['F46', 'H46', 'J46', 'L46'] },
    { id: 'controlador', nombre: 'Controlador de temperatura de molde', celda: 'O70', datos: ['Q70', 'R70'] },
    { id: 'chiller', nombre: 'Chiller', celda: 'N67', datos: [] },
    { id: 'aceite', nombre: 'Calentador de aceite', celda: 'P67', datos: [] },
    { id: 'agua', nombre: 'Calentador de agua', celda: 'R67', datos: [] },
    { id: 'romana', nombre: 'Romana automática', celda: 'F55', datos: [] },
    { id: 'ionizador', nombre: 'Ionizador de aire', celda: 'F58', datos: [] },
    { id: 'bandas', nombre: 'Bandas transportadoras', celda: 'F61', datos: [] },
    { id: 'mesa', nombre: 'Mesa de inspección', celda: 'F64', datos: [] },
    { id: 'vacio', nombre: 'Enfriamiento por vacío del molde', celda: 'F67', datos: [] }
  ];
  function equipoPorId(id) { for (var i = 0; i < EQUIPOS.length; i++) if (EQUIPOS[i].id === id) return EQUIPOS[i]; return null; }
  // «Secador 3», «3 », «S-3» → clave comparable; la máquina usa su propia regla; sin número → ''
  function claveEquipo(tipo, texto) {
    if (tipo === 'maquina') return claveMaquina(texto);
    var s = String(texto == null ? '' : texto).trim();
    if (!s || NO_ENCONTRADO.test(s)) return '';
    return s.toLowerCase().replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i').replace(/[óò]/g, 'o').replace(/[úù]/g, 'u').replace(/^#\s*/, '').replace(/\s+/g, '');
  }
  // las casillas que son marcas (x) o de grupo de opciones (como N25/N26) van juntas, de una sola hoja; el resto, la más reciente de cada una
  function esMarcaEquipo(celda) { var c = campoDe(celda); return !c || c.tipo === 'x'; }
  function mezclarEquipo(def, fuentes) {
    var datos = {}, par = false;
    fuentes.forEach(function (f) {
      def.datos.forEach(function (c) { if (!esMarcaEquipo(c) && !llena(datos[c]) && llena(f.datos[c])) datos[c] = f.datos[c]; });
      if (!par && def.datos.some(function (c) { return esMarcaEquipo(c) && llena(f.datos[c]); })) {
        par = true;
        def.datos.forEach(function (c) { if (esMarcaEquipo(c) && llena(f.datos[c])) datos[c] = f.datos[c]; });
      }
    });
    return { datos: datos, pn: fuentes[0].pn, fecha: fuentes[0].fecha };
  }
  // hojas: [{ pn, valores, fecha }] → { tipo: { clave: { numero, datos, pns, pn, fecha, fuentes } } }; gana la hoja más reciente
  function baseEquipos(hojas) {
    var out = {};
    EQUIPOS.forEach(function (def) {
      var grupos = {};
      (hojas || []).forEach(function (h, i) {
        var v = h && h.valores; if (!v || typeof v !== 'object') return;
        var k = claveEquipo(def.id, v[def.celda]); if (!k) return;
        var datos = {};
        def.datos.forEach(function (c) { if (llena(v[c])) datos[c] = String(v[c]).trim(); });
        (grupos[k] = grupos[k] || []).push({ pn: h.pn, fecha: Number(h.fecha) || 0, datos: datos, numero: String(v[def.celda]).trim(), maquina: String(v.F25 == null ? '' : v.F25).trim(), i: i });
      });
      var res = {};
      Object.keys(grupos).forEach(function (k) {
        var fu = grupos[k].sort(function (a, b) { return (b.fecha - a.fecha) || (b.i - a.i); });
        var m = mezclarEquipo(def, fu), pns = [];
        fu.forEach(function (f) { var p = String(f.pn == null ? '' : f.pn).trim(); if (p && pns.indexOf(p) < 0) pns.push(p); });
        res[k] = { numero: fu[0].numero, datos: m.datos, pns: pns, pn: m.pn, fecha: m.fecha, fuentes: fu };
      });
      out[def.id] = res;
    });
    return out;
  }
  /* ---- a qué máquina pertenece cada equipo auxiliar (fijo / portátil) ----
     Se guarda en el store «hojas» con la clave CLAVE_PERT (registro sin `pn`: no aparece como número de parte y viaja a la nube
     como las hojas). pert = { 'secador|3': { modo: 'fijo' | 'portatil', maquina: '12', ts } } */
  var CLAVE_PERT = '__equipos__';
  function clavePert(tipo, numero) { var k = claveEquipo(tipo, numero); return k ? tipo + '|' + k : ''; }
  function ordenNum(a, b) {
    var x = parseFloat(a), y = parseFloat(b);
    if (!isNaN(x) && !isNaN(y) && x !== y) return x - y;
    a = String(a).toLowerCase(); b = String(b).toLowerCase();
    return a < b ? -1 : a > b ? 1 : 0;
  }
  // máquina del Set-Up más reciente donde salió el equipo ('' si ninguna hoja tenía máquina)
  function maquinaSugerida(e) {
    var fu = (e && e.fuentes) || [];
    for (var i = 0; i < fu.length; i++) if (claveMaquina(fu[i].maquina)) return String(fu[i].maquina).trim();
    return '';
  }
  function estadoEquipo(e, tipo, pert) {
    var p = (pert && pert[clavePert(tipo, e && e.numero)]) || null, sug = maquinaSugerida(e);
    if (p && p.modo === 'portatil') return { modo: 'portatil', maquina: '', sugerida: sug, definido: true };
    if (p && p.modo === 'fijo') return { modo: 'fijo', maquina: String(p.maquina || sug || '').trim(), sugerida: sug, definido: true };
    return { modo: '', maquina: '', sugerida: sug, definido: false };
  }
  function pnsUnicos(fuentes) {
    var out = [], vis = {};
    (fuentes || []).forEach(function (f) { var p = String(f.pn == null ? '' : f.pn).trim(), k = claveDe(p); if (p && !vis[k]) { vis[k] = 1; out.push(p); } });
    return out;
  }
  // { maquinas: [{ clave, numero, eq, fijos: [item], usados: [item] }], portatiles: [item], sinDefinir: [item] }
  // item = { tipo, nombre, numero, e, estado, fecha?, pns? }; «usados» = equipos que no son fijos de esa máquina pero salieron en sus Set-Up
  function equiposPorMaquina(base, pert) {
    base = base || {};
    var maqs = base.maquina || {}, porClave = {}, lista = [];
    function maq(k, numero, eq) { if (!porClave[k]) { porClave[k] = { clave: k, numero: numero, eq: eq || null, fijos: [], usados: [] }; lista.push(porClave[k]); } return porClave[k]; }
    Object.keys(maqs).forEach(function (k) { maq(k, maqs[k].numero, maqs[k]); });
    var portatiles = [], sinDefinir = [];
    EQUIPOS.forEach(function (def) {
      if (def.id === 'maquina') return;
      var t = base[def.id] || {};
      Object.keys(t).sort(ordenNum).forEach(function (k) {
        var e = t[k], st = estadoEquipo(e, def.id, pert), item = { tipo: def.id, nombre: def.nombre, numero: e.numero, e: e, estado: st };
        var kFijo = st.modo === 'fijo' ? claveMaquina(st.maquina) : '';
        if (kFijo) maq(kFijo, st.maquina, null).fijos.push(item);
        else if (st.modo === 'portatil') portatiles.push(item);
        else sinDefinir.push(item);
        var porMaq = {};
        (e.fuentes || []).forEach(function (f) { var km = claveMaquina(f.maquina); if (km && porClave[km] && km !== kFijo) (porMaq[km] = porMaq[km] || []).push(f); });
        Object.keys(porMaq).forEach(function (km) {
          var fu = porMaq[km];
          porClave[km].usados.push({ tipo: def.id, nombre: def.nombre, numero: e.numero, e: e, estado: st, fecha: fu[0].fecha, pns: pnsUnicos(fu) });
        });
      });
    });
    lista.sort(function (a, b) { return ordenNum(a.clave, b.clave); });   // por número (la clave), no por cómo se escribió
    return { maquinas: lista, portatiles: portatiles, sinDefinir: sinDefinir };
  }
  function fechaIso(ms) { var d = ms ? new Date(Number(ms)) : null; return d && !isNaN(d) ? d.toISOString().slice(0, 10) : null; }
  // datos con nombres en palabras (no celdas): las marcas «X» quedan en true
  function datosLegibles(def, datos, etiqueta) {
    var o = {};
    (def ? def.datos : []).forEach(function (c) {
      if (!datos || !llena(datos[c])) return;
      var v = String(datos[c]).trim();
      o[etiqueta ? etiqueta(c) : c] = /^x$/i.test(v) ? true : v;
    });
    return o;
  }
  // archivo para compartir con otra app (o una IA): nombres en palabras, versión del formato y fecha
  function jsonEquipos(base, pert, etiqueta, ahora) {
    var v = equiposPorMaquina(base, pert);
    function equipo(it, extra) {
      var def = equipoPorId(it.tipo), o = {
        tipo: it.tipo, nombre: it.nombre, numero: it.numero,
        pertenencia: it.estado.modo === 'fijo' ? 'fijo' : it.estado.modo === 'portatil' ? 'portatil' : 'sin definir',
        maquina: it.estado.modo === 'fijo' ? nomMaq(it.estado.maquina) : null,
        datos: datosLegibles(def, it.e.datos, etiqueta),
        numerosDeParte: it.e.pns.slice(), ultimoSetUp: fechaIso(it.e.fecha)
      };
      for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k];
      return o;
    }
    function nomMaq(txt) { var km = claveMaquina(txt), m = km && base && base.maquina && base.maquina[km]; return m ? m.numero : String(txt || '').trim(); }   // mismo nombre que en «maquinas»
    function maquinasDe(e) { var out = [], vis = {}; (e.fuentes || []).forEach(function (f) { var km = claveMaquina(f.maquina); if (km && !vis[km]) { vis[km] = 1; out.push(nomMaq(f.maquina)); } }); return out; }
    return {
      formato: 'libros-de-partes.equipos', version: 1, generado: new Date(ahora || Date.now()).toISOString(),
      descripcion: 'Máquinas de inyección y sus equipos auxiliares, tomados de las Hojas de Set-Up. pertenencia: «fijo» = el equipo va con esa máquina; «portatil» = se mueve entre máquinas; «sin definir» = aún no se marcó (maquinaSugerida = la del Set-Up más reciente).',
      maquinas: v.maquinas.map(function (m) {
        return {
          numero: m.numero,
          datos: m.eq ? datosLegibles(equipoPorId('maquina'), m.eq.datos, etiqueta) : {},
          numerosDeParte: m.eq ? m.eq.pns.slice() : [], ultimoSetUp: m.eq ? fechaIso(m.eq.fecha) : null,
          equiposFijos: m.fijos.map(function (it) { return equipo(it); }),
          otrosEquiposUsados: m.usados.map(function (u) { return { tipo: u.tipo, nombre: u.nombre, numero: u.numero, pertenencia: u.estado.modo === 'portatil' ? 'portatil' : u.estado.modo === 'fijo' ? 'fijo' : 'sin definir', numerosDeParte: u.pns, ultimaVez: fechaIso(u.fecha) }; })
        };
      }),
      equiposPortatiles: v.portatiles.map(function (it) { return equipo(it, { maquinasDondeSeUso: maquinasDe(it.e) }); }),
      equiposSinDefinir: v.sinDefinir.map(function (it) { return equipo(it, { maquinaSugerida: it.estado.sugerida ? nomMaq(it.estado.sugerida) : null, maquinasDondeSeUso: maquinasDe(it.e) }); })
    };
  }
  // datos del equipo `numero` del tipo dado sin contar la hoja de excluirPn → { celda: valor } o null
  function datosEquipo(base, tipo, numero, excluirPn) {
    var def = equipoPorId(tipo), e = def && base && base[tipo] && base[tipo][claveEquipo(tipo, numero)]; if (!e) return null;
    var ex = claveDe(excluirPn), fu = e.fuentes.filter(function (f) { return !ex || claveDe(f.pn) !== ex; });
    if (!fu.length) return null;
    var d = mezclarEquipo(def, fu).datos;
    return Object.keys(d).length ? d : null;
  }
  // llena solo las casillas vacías y las marca como sugeridas; las marcas (x / opciones) solo si ninguna de ellas está llena
  function llenarDeEquipo(valores, tipo, datos, fuente) {
    var def = equipoPorId(tipo), base = {}, marcas = {}, k;
    for (k in datos) if (Object.prototype.hasOwnProperty.call(datos, k) && (!def || def.datos.indexOf(k) >= 0)) { if (esMarcaEquipo(k)) marcas[k] = datos[k]; else base[k] = datos[k]; }
    var r = combinar(valores, base, fuente);
    var hayMarca = def && def.datos.some(function (c) { return esMarcaEquipo(c) && llena(valores && valores[c]); });
    if (!hayMarca && Object.keys(marcas).length) {
      var sug = r.valores.__sugeridos || {};
      Object.keys(marcas).forEach(function (c) { if (!llena(marcas[c])) return; r.valores[c] = marcas[c]; sug[c] = fuente; r.nuevos[c] = fuente; r.n++; });
      r.valores.__sugeridos = sug; r.sugeridos = sug;
    }
    return r;
  }

  // TCU (controladores de temperatura del molde): lectura con Gemini de las fotos de «5. Calentador de agua»
  // temperatura de masa (H128) desde la foto del termómetro en «1. Máquina» (nombre con melt / masa / fundido)
  var INSTR_MASA = 'La imagen es la foto de un termómetro (pirómetro) que mide la temperatura del plástico fundido. Lee el número que muestra su pantalla y su unidad (°C o °F). ' +
    'Responde SOLO con JSON: {"valor":"260.6","unidad":"°C"}. Si no se lee claro, responde {"valor":""}. Nunca inventes.';
  function masaDeRespuesta(json) {
    var v = String(json && json.valor != null ? json.valor : '').trim().replace(',', '.');
    if (!/^\d{2,3}(\.\d+)?$/.test(v)) return null;
    return { H128: v, unidad: /F/i.test(String(json.unidad || '')) ? '°F' : '°C' };
  }
  // caja controladora del molde: fotos de «2. Caja» (nombre con «temp»); Gemini lee cada Probe y su temperatura (al lado del círculo amarillo con la unidad)
  var INSTR_CAJA = 'Las imágenes son fotos de la pantalla de una caja controladora de temperatura de molde (hot runner). Algunas pueden estar giradas: léelas igual. ' +
    'Cada recuadro dice «Probe N» y, en su segunda fila (fondo gris), un círculo amarillo con la unidad (°C o °F) y a su lado la temperatura. Lee de TODAS las fotos cada Probe con su número, su temperatura y su unidad. ' +
    'Responde SOLO con JSON: {"probes":[{"n":1,"valor":"290","unidad":"°C"}]}, ordenado por n. Nunca inventes: si un valor no se lee claro, no incluyas ese Probe.';
  var ZONAS_CAJA = ['C100', 'C101', 'C102', 'C103', 'C104', 'C105', 'C106', 'E100', 'E101', 'E102', 'E103'];
  function probesDeRespuesta(json) {
    var lista = [], vistos = {}, out = [];
    if (Array.isArray(json)) lista = json;
    else if (json && typeof json === 'object') Object.keys(json).forEach(function (k) { if (!lista.length && Array.isArray(json[k])) lista = json[k]; });
    lista.forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      var n = parseInt(String(p.n != null ? p.n : p.probe != null ? p.probe : '').replace(/\D/g, ''), 10);
      var crudo = String(p.valor != null ? p.valor : p.temp != null ? p.temp : ''), m = /\d+(?:[.,]\d+)?/.exec(crudo);
      if (!(n >= 1 && n <= 99) || !m || vistos[n]) return;
      vistos[n] = true;
      out.push({ n: n, valor: m[0].replace(',', '.'), unidad: /f/i.test(String(p.unidad || '')) || /°\s*F/i.test(crudo) ? '°F' : '°C' });
    });
    return out.sort(function (a, b) { return a.n - b.n; });
  }
  // Probe 1-11 → zonas del formulario en °F (la parte °C del Excel sale por fórmula); Probe 12+ → extra {'12': '554'} en °F (zonas solo de la app, valores.__zonasCaja)
  function propuestasCaja(probes) {
    var out = {}, extra = {};
    (probes || []).forEach(function (p) {
      var f = p.unidad === '°F' ? +p.valor : Math.round(cAF(+p.valor) * 10) / 10;
      if (p.n <= ZONAS_CAJA.length) out[ZONAS_CAJA[p.n - 1]] = String(f);
      else extra[String(p.n)] = String(f);
    });
    return { propuestas: out, extra: extra };
  }
  // zonas 12+ de la caja (solo en la app): claves numéricas >= 12 con dato, ordenadas
  function zonasExtra(valores) {
    var z = valores && valores.__zonasCaja && typeof valores.__zonasCaja === 'object' ? valores.__zonasCaja : {};
    return Object.keys(z).filter(function (k) { return /^\d+$/.test(k) && +k >= 12 && llena(z[k]); }).sort(function (a, b) { return a - b; });
  }
  // cantidad de zonas a pintar (mínimo 11): lo mayor entre Probe leídos, zonas con dato y las pedidas con «+ Zona» (tope 40)
  function nZonasCaja(valores) {
    var n = ZONAS_CAJA.length, v = valores || {};
    (Array.isArray(v.__probes) ? v.__probes : []).forEach(function (p) { if (p && p.n > n) n = p.n; });
    zonasExtra(v).forEach(function (k) { if (+k > n) n = +k; });
    var pedidas = parseInt(v.__nZonasCaja, 10);
    if (pedidas > n) n = pedidas;
    return Math.min(n, 40);
  }
  // quita de F109 la línea «Caja controladora (°C): P12 290, …» que escribía la app antes; si no hay zonas extra guardadas, pasa sus valores (a °F) a __zonasCaja. Pura: no cambia el original.
  function quitarLineaCaja(valores) {
    valores = valores || {};
    var txt = typeof valores.F109 === 'string' ? valores.F109 : '';
    if (txt.indexOf('Caja controladora (') < 0) return { valores: valores, cambio: false };
    var lineas = txt.split('\n'), resto = [], hallada = [], i;
    for (i = 0; i < lineas.length; i++) {
      var m = /^\s*Caja controladora \(([^)]*)\)\s*:\s*(.*)$/.exec(lineas[i]);
      if (m) hallada.push(m); else resto.push(lineas[i]);
    }
    if (!hallada.length) return { valores: valores, cambio: false };
    var vals = {}, k;
    for (k in valores) if (Object.prototype.hasOwnProperty.call(valores, k)) vals[k] = valores[k];
    if (!zonasExtra(valores).length) {
      var z = {};
      hallada.forEach(function (m) {
        var enF = /F/i.test(m[1]), re = /P(\d+)\s+(-?\d+(?:[.,]\d+)?)/g, mm;
        while ((mm = re.exec(m[2]))) {
          var n = +mm[1], x = parseFloat(mm[2].replace(',', '.'));
          if (n >= 12 && n <= 99) z[String(n)] = String(enF ? x : Math.round(cAF(x) * 10) / 10);
        }
      });
      if (Object.keys(z).length) vals.__zonasCaja = z;
    }
    var nuevoTxt = resto.join('\n');
    if (nuevoTxt.trim() === '') {
      delete vals.F109;
      if (vals.__sugeridos && vals.__sugeridos.F109) {
        var sg = {}; Object.keys(vals.__sugeridos).forEach(function (c) { if (c !== 'F109') sg[c] = vals.__sugeridos[c]; });
        if (Object.keys(sg).length) vals.__sugeridos = sg; else delete vals.__sugeridos;
      }
    } else vals.F109 = nuevoTxt;
    return { valores: vals, cambio: true };
  }
  // doble lectura (dos modelos): solo se llena lo que coincide; lo demás queda para revisar
  function mismoNum(a, b) { return a != null && b != null && Math.abs(parseFloat(a) - parseFloat(b)) < 1e-9; }
  function dobleMasa(a, b) {
    if (a && b) return mismoNum(a.H128, b.H128) ? { valor: a, revisar: null } : { valor: null, revisar: a.H128 + ' o ' + b.H128 + ' ' + a.unidad };
    return { valor: a || b || null, revisar: null };
  }
  function dobleTCU(la, lb) {
    la = la || []; if (!lb || !lb.length) return la;
    return la.map(function (t, i) { var u = lb[i]; return u && mismoNum(t.set, u.set) ? t : { etiqueta: t.etiqueta, set: t.set, unidad: t.unidad, dudoso: t.set + ' o ' + (u ? u.set : '—') + ' ' + t.unidad }; });
  }
  function dobleProbes(pa, pb) {
    pa = pa || []; if (!pb || !pb.length) return { probes: pa, revisar: {} };
    var mb = {}, ma = {}, out = [], rev = {};
    pb.forEach(function (p) { mb[p.n] = p; }); pa.forEach(function (p) { ma[p.n] = p; });
    pa.forEach(function (p) { var q = mb[p.n]; if (q && mismoNum(p.valor, q.valor)) out.push(p); else rev[p.n] = p.valor + ' o ' + (q ? q.valor : '—') + ' ' + p.unidad; });
    pb.forEach(function (q) { if (!ma[q.n]) rev[q.n] = '— o ' + q.valor + ' ' + q.unidad; });
    return { probes: out, revisar: rev };
  }
  var INSTR_TCU = 'Las imágenes son fotos de controladores de temperatura de molde (TCU). En cada TCU visible, lee la etiqueta pegada arriba (como «TCU-32»; usa "" si no se ve) y el valor SET: la SEGUNDA fila de la columna DERECHA de la pantalla, el número que está debajo de «SET intern», con su unidad (°C o °F). ' +
    'Responde SOLO con JSON, con este formato: {"tcus":[{"foto":1,"etiqueta":"TCU-32","set":"65.0","unidad":"°C"}]}. ' +
    'Orden: por número de foto (en el orden en que se envían) y, dentro de cada foto, de IZQUIERDA a DERECHA. ' +
    'Nunca inventes: si no se lee claro, no incluyas esa TCU.';
  function tcusDeRespuesta(json) {
    // tolerante con lo que conteste Gemini: {tcus:[…]}, {TCUs:[…]}, una lista suelta, o un solo objeto
    var lista = [], out = [], vistas = {};
    if (Array.isArray(json)) lista = json;
    else if (json && typeof json === 'object') {
      Object.keys(json).forEach(function (k) { if (!lista.length && Array.isArray(json[k])) lista = json[k]; });
      if (!lista.length && (json.set != null || json.SET != null || json.valor != null)) lista = [json];
    }
    for (var i = 0; i < lista.length && out.length < 6; i++) {
      var t = lista[i];
      if (!t || typeof t !== 'object') continue;
      var crudo = String(t.set != null ? t.set : t.SET != null ? t.SET : t.valor != null ? t.valor : ''), mn = /-?\d+(?:[.,]\d+)?/.exec(crudo);
      if (!mn) continue;
      var set = mn[0].replace(',', '.');
      var et = String(t.etiqueta == null ? '' : t.etiqueta).trim();
      if (et) { var kk = et.toLowerCase(); if (vistas[kk]) continue; vistas[kk] = true; }
      out.push({ etiqueta: et, set: set, unidad: /f/i.test(String(t.unidad == null ? '' : t.unidad)) || /°\s*F|\bF\b/.test(crudo) ? '°F' : '°C' });
    }
    return out;
  }
  function propuestasTCU(valores) {
    valores = valores || {};
    var lista = Array.isArray(valores.__tcus) ? valores.__tcus : [], out = {};
    function poner(idx, celC, celF) {
      var t = lista[idx];
      if (!t || t.dudoso || !/^-?\d+(\.\d+)?$/.test(String(t.set))) return;
      out[t.unidad === '°F' ? celF : celC] = String(t.set);
    }
    poner(valores.__tcuFija == null ? 0 : valores.__tcuFija, 'P80', 'P81');
    if (lista.length > 1) poner(valores.__tcuMovil == null ? 1 : valores.__tcuMovil, 'P84', 'P85');
    return out;
  }

  var Logica = {
    INSTR_TCU: INSTR_TCU, ZONAS_CAJA: ZONAS_CAJA, dobleMasa: dobleMasa, dobleTCU: dobleTCU, dobleProbes: dobleProbes, INSTR_CAJA: INSTR_CAJA, probesDeRespuesta: probesDeRespuesta, propuestasCaja: propuestasCaja, zonasExtra: zonasExtra, nZonasCaja: nZonasCaja, quitarLineaCaja: quitarLineaCaja, zonasEnTabla: zonasEnTabla, filasZonas: filasZonas, ampliarTabla: ampliarTabla, insertarFilas: insertarFilas, moverRef: moverRef, ajustarDibujoFilas: ajustarDibujoFilas, ajustarLibroFilas: ajustarLibroFilas, tcusDeRespuesta: tcusDeRespuesta, propuestasTCU: propuestasTCU,
    EQUIPOS: EQUIPOS, claveEquipo: claveEquipo, baseEquipos: baseEquipos, CLAVE_PERT: CLAVE_PERT, clavePert: clavePert, estadoEquipo: estadoEquipo, maquinaSugerida: maquinaSugerida, equiposPorMaquina: equiposPorMaquina, jsonEquipos: jsonEquipos, datosEquipo: datosEquipo, llenarDeEquipo: llenarDeEquipo,
    CELDAS_MAQUINA: CELDAS_MAQUINA, claveMaquina: claveMaquina, baseMaquinas: baseMaquinas, datosMaquina: datosMaquina, llenarDeMaquina: llenarDeMaquina,
    leerSecado: leerSecado, leerPlano: leerPlano, leerPresion172: leerPresion172, propuestas172: propuestas172, leerT4018: leerT4018, leerP4055: leerP4055, leerT4012: leerT4012, leerCierre142: leerCierre142, leerV4062: leerV4062, leerContra182: leerContra182, INSTR_MASA: INSTR_MASA, masaDeRespuesta: masaDeRespuesta, leerTemps192: leerTemps192, propuestas173: propuestas173,
    SECCIONES: SECCIONES, CAMPOS: CAMPOS, llenarHoja: llenarHoja, leerZip: leerZip, armarXlsx: armarXlsx, nombreArchivo: nombreArchivo,
    UNIDADES: UNIDADES, unidadDe: unidadDe, aplicarTitulos: aplicarTitulos, letraCav: letraCav, nCavidades: nCavidades, cavidadesVisibles: cavidadesVisibles, aplicarRotulosCav: aplicarRotulosCav, tituloVista: tituloVista, etiquetaVista: etiquetaVista,
    ajustarLibro: ajustarLibro, planDe: planDe, celdasDe: celdasDe, todasLasCeldas: todasLasCeldas, avanceDe: avanceDe, tieneDatos: tieneDatos,
    claveDe: claveDe, serialDe: serialDe, hoyIso: hoyIso, PREFILL: PREFILL, vaciarVerdes: vaciarVerdes, deshacerVaciado: deshacerVaciado, codigoGuia: codigoGuia, sufijoSugerido: sufijoSugerido, unirSufijo: unirSufijo, pnBase: pnBase, pnsEnTexto: pnsEnTexto, nombreGuardado: nombreGuardado, textoDuracion: textoDuracion, unirTol: unirTol, partirTol: partirTol, TOL_MANO: TOL_MANO, estimadoAuto: estimadoAuto, revisarPN: revisarPN, productoGuia: productoGuia, numeroPunta: numeroPunta, CELDAS_AUTO: CELDAS_AUTO, esAuto: esAuto, ROJAS: ROJAS, SECCIONES_TEMP: SECCIONES_TEMP,
    cAF: cAF, fAC: fAC, tolCAF: tolCAF, tolFAC: tolFAC, PARES_TEMP: PARES_TEMP, ZONAS_F: ZONAS_F, convTexto: convTexto, convertirPar: convertirPar,
    geometriaBoquilla: geometriaBoquilla, lienzoBoquilla: lienzoBoquilla, ajusteBoquilla: ajusteBoquilla, bboxOpaco: bboxOpaco, PLANO: PLANO, transformBoquilla: transformBoquilla, CELDAS_BOQUILLA: CELDAS_BOQUILLA, MARGEN_BOQUILLA: MARGEN_BOQUILLA, bytesDeDataUrl: bytesDeDataUrl, tipoImagen: tipoImagen,
    apuntarBoquilla: apuntarBoquilla, agregarMarcaAgujero: agregarMarcaAgujero, asegurarTipo: asegurarTipo, anclaPorNombre: anclaPorNombre,
    EXTRA_INFO: EXTRA_INFO, EXTRA_PREGUNTAS: EXTRA_PREGUNTAS, DEPENDE: DEPENDE, REQUIERE: REQUIERE, bloqueadas: bloqueadas, TRAE: TRAE, traeDe: traeDe, trae: trae, AGUJEROS: AGUJEROS, PLACA: PLACA, detectarAgujeros: detectarAgujeros, geometriaHoja: geometriaHoja, cajaPlaca: cajaPlaca,
    agujeroEn: agujeroEn, anillosEjemplo: anillosEjemplo, barrasPlantilla: barrasPlantilla, aplicarBarras: aplicarBarras, posicionesIniciales: posicionesIniciales,
    numeroCavidades: numeroCavidades, maquinaDe: maquinaDe, mapearFicha: mapearFicha, combinar: combinar, resumenAuto: resumenAuto,
    celdasVacias: celdasVacias, armarContexto: armarContexto, construirInstruccion: construirInstruccion, filtrarRespuesta: filtrarRespuesta,
    etiquetaGuardar: function (sucio, reciente) { return sucio ? '💾 Guardar •' : (reciente ? '💾 Guardado ✓' : '💾 Guardar'); }
  };

  /* =================== Interfaz (solo en el navegador) =================== */
  var SetUp = { logica: Logica };
  if (global && global.document) (function () {
    var doc = global.document;
    var app = null, raiz = null, cssPuesto = false, cuerpo = null, avTxt = null, avBarra = null;
    var pnAct = '', desdeBib = false, valores = {}, plantillaBytes = null, tok = 0, tmr = null, sucio = false, dbp = null, armando = false;
    var refCampos = [];   // para repintar píldoras
    var autoOcupado = false, resumenAuto = '';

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
      '@media (min-width:600px){.su-grid.su-grid3{grid-template-columns:1fr 1fr 1fr;align-items:end}}' +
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
      '.su-off{opacity:.35;pointer-events:none;filter:grayscale(1)}' +
      '.su-pil{min-height:44px;padding:0 16px;border-radius:22px;border:2px solid #9aa3b2;background:#FFF7B0;color:#1f2430;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation}' +
      '.su-pil.on{background:#15803d;border-color:#15803d;color:#fff}' +
      '.su-pil:active{transform:scale(.97)}' +
      '.su-img{display:flex;flex-wrap:wrap;gap:12px;align-items:center}' +
      '.su-prev{max-width:260px;max-height:170px;border:1px solid rgba(15,23,42,.25);border-radius:8px;background:#fff;object-fit:contain}' +
      '.su-formas{display:flex;flex-wrap:wrap;gap:10px}' +
      '.su-forma{min-height:72px;min-width:120px;padding:8px 12px;border-radius:14px;border:3px solid #9aa3b2;background:#fff;color:#1f2430;font:inherit;font-weight:600;cursor:pointer;touch-action:manipulation;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:4px}' +
      '.su-forma img{height:44px;width:auto;display:block}' +
      '.su-forma.on{border-color:#15803d;background:#e7f5ec}' +
      '.su-placa{position:relative;width:min(100%,340px);aspect-ratio:125/148;background:#fff;border:1px solid rgba(15,23,42,.25);border-radius:8px;margin:6px 0}' +
      '.su-placa img{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none}' +
      '.su-placa{container-type:inline-size}' +
      '.su-anillo{position:absolute;aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;border:solid #000;background:transparent;box-sizing:border-box;cursor:grab;touch-action:none}' +
      '.su-anillo.mov{cursor:grabbing}' +
      '.su-pie{display:flex;align-items:center;gap:14px;padding:10px 16px;background:rgba(255,255,255,.92);border-top:1px solid rgba(15,23,42,.08)}' +
      '.su-pie b{white-space:nowrap}' +
      '.su-auto{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:6px 16px;background:rgba(255,255,255,.9)}' +
      '.su-tiempo{font-size:13px;font-weight:600;color:#1f2a44;align-self:center;white-space:nowrap}' +
      '.su-auto .su-res{flex:1 1 260px;font-size:13px;color:#374151}' +
      '.su-campo.auto .su-in,.su-campo.auto .su-pil{background:#d1fae5;border-color:#34d399}' +
      '.su-campo.sug .su-in,.su-campo.sug .su-pil{border:2px dashed #059669;background:#bbf7d0}' +
      '.su-rev{color:#fff;background:#b91c1c}' +
      '.su-sug{align-self:flex-start;font-size:12px;font-weight:600;color:#065f46;background:#bbf7d0;border-radius:8px;padding:1px 8px}' +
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
          tx.oncomplete = function () { if (modo === 'readwrite' && store !== 'plantilla' && global.Sync) global.Sync.pronto(); ok(rq ? rq.result : undefined); };
          tx.onerror = tx.onabort = function () { mal(tx.error); };
        });
      });
    }
    function leerHoja(pn) { return pedir('hojas', 'readonly', function (s) { return s.get(Logica.claveDe(pn)); }); }
    function guardarHoja(pn, vals) { return pedir('hojas', 'readwrite', function (s) { return s.put({ pn: String(pn).trim(), valores: vals, modificada: Date.now() }, Logica.claveDe(pn)); }); }

    // Solo lectura: todas las hojas guardadas (store «hojas» de ldp-setup). fecha = «modificada» del registro (Date.now() al guardar);
    // si un registro no la trae (0), manda el orden en que vienen (el último cuenta como más reciente).
    function todasLasHojas() {
      return pedir('hojas', 'readonly', function (s) { return s.getAll(); }).then(function (rs) {
        return (rs || []).map(function (r) { return { pn: r && r.pn, valores: r && r.valores, fecha: r && r.modificada }; });
      });
    }
    // datos de la máquina f25 en las demás hojas guardadas (null si no hay)
    async function datosDeMaquina(f25, pn) {
      if (!Logica.claveMaquina(f25)) return null;
      return Logica.datosMaquina(Logica.baseMaquinas(await todasLasHojas()), f25, pn);
    }
    // al escribir/cambiar F25: llena las casillas vacías con lo que ya se guardó de esa máquina (sin aviso si no hay nada)
    // datos del equipo `def` (número escrito en su casilla) en las demás hojas guardadas (null si no hay)
    async function datosDeEquipo(def, numero, pn) {
      if (!Logica.claveEquipo(def.id, numero)) return null;
      return Logica.datosEquipo(Logica.baseEquipos(await todasLasHojas()), def.id, numero, pn);
    }
    // al escribir/cambiar el número de un equipo: llena las casillas vacías con lo que ya se guardó de ese equipo (sin aviso si no hay nada)
    async function llenarEquipo(def) {
      var mio = tok, pn = pnAct, num = valores[def.celda];
      try {
        var datos = await datosDeEquipo(def, num, pn);
        if (mio !== tok || !datos) return;
        var res = Logica.llenarDeEquipo(valores, def.id, datos, 'de la base de equipos (otras hojas)');
        if (!res.n) return;
        valores = res.valores;
        var ks = Object.keys(res.nuevos); valores.__auto = valores.__auto || {}; ks.forEach(function (k) { valores.__auto[k] = 1; });
        programarGuardado(); pintarConScroll();
        toast('Se llenaron ' + res.n + (res.n === 1 ? ' dato' : ' datos') + ' del equipo ' + String(num).trim() + ' (' + def.nombre + ')');
      } catch (e) { /* sin base de equipos */ }
    }

    /* ---- vista «Equipos» (solo lectura; funciona sin abrir ninguna hoja) ---- */
    var panelMq = null;
    // etiqueta de una casilla de equipo: «Tonelaje de la máquina (ton)», «Medida en placa de máquina · Pulgada»
    function etiquetaCelda(celda) {
      for (var i = 0; i < CAMPOS.length; i++) {
        var c = CAMPOS[i];
        if (c.celda === celda) return c.etiqueta;
        if (c.tipo === 'opcion') for (var j = 0; j < c.celdas.length; j++) if (c.celdas[j].celda === celda) return c.etiqueta + ' · ' + c.celdas[j].etiqueta;
      }
      return celda;
    }
    // marca fijo / portátil de cada equipo (registro aparte en «hojas», sin pn: viaja a la nube y no es un número de parte)
    function leerPert() {
      return pedir('hojas', 'readonly', function (s) { return s.get(Logica.CLAVE_PERT); }).then(function (r) { return (r && r.pert && typeof r.pert === 'object') ? r.pert : {}; });
    }
    function guardarPert(pert) {
      return pedir('hojas', 'readwrite', function (s) { return s.put({ pert: pert, modificada: Date.now() }, Logica.CLAVE_PERT); });
    }
    function escH(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function hoyTxt() { return new Date().toISOString().slice(0, 10); }
    function bajarArchivo(nombre, blob) {
      var u = URL.createObjectURL(blob), a = doc.createElement('a');
      a.href = u; a.download = nombre; doc.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
    }
    // hoja para imprimir / guardar en PDF (impresión del navegador)
    function htmlEquipos(j) {
      function fila(c) { return '<tr>' + c.map(function (x) { return '<td>' + x + '</td>'; }).join('') + '</tr>'; }
      function datosTxt(d) { var k = Object.keys(d || {}); return k.length ? k.map(function (n) { return d[n] === true ? '✔ ' + escH(n) : escH(n) + ': <b>' + escH(d[n]) + '</b>'; }).join('<br>') : '<span class="g">—</span>'; }
      function tabla(cab, filas) { return filas.length ? '<table><thead><tr>' + cab.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '</tr></thead><tbody>' + filas.join('') + '</tbody></table>' : '<p class="g">Ninguno.</p>'; }
      var h = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Equipos por máquina ' + hoyTxt() + '</title><style>' +
        'body{font:12px/1.35 Arial,sans-serif;color:#111;margin:18px}h1{font-size:19px;margin:0 0 2px}h2{font-size:15px;margin:18px 0 6px;padding:6px 8px;background:#D9D9D9;border:1px solid #999;break-after:avoid}' +
        'h3{font-size:13px;margin:10px 0 4px}table{border-collapse:collapse;width:100%;margin:0 0 6px;break-inside:auto}th,td{border:1px solid #999;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f1f1f1}' +
        'tr{break-inside:avoid}.g{color:#666}.sec{break-inside:avoid-page}.pie{margin-top:18px;color:#555;font-size:11px}.np{margin:0 0 10px}@media print{.np{display:none}}' +
        '</style></head><body><p class="np"><button onclick="window.print()">Imprimir / guardar PDF</button></p>' +
        '<h1>Equipos por máquina</h1><div class="g">Generado el ' + hoyTxt() + ' · tomado de las Hojas de Set-Up</div>';
      j.maquinas.forEach(function (m) {
        h += '<div class="sec"><h2>Máquina ' + escH(m.numero) + '</h2>' + tabla(['Datos de la máquina', 'Números de parte', 'Último Set-Up'], [fila([datosTxt(m.datos), escH(m.numerosDeParte.join(', ') || '—'), escH(m.ultimoSetUp || '—')])]) +
          '<h3>📌 Equipos fijos en esta máquina</h3>' + tabla(['Equipo', 'Número', 'Datos', 'Números de parte'], m.equiposFijos.map(function (e) { return fila([escH(e.nombre), '<b>' + escH(e.numero) + '</b>', datosTxt(e.datos), escH(e.numerosDeParte.join(', '))]); })) +
          '<h3>🔄 Otros equipos usados con esta máquina</h3>' + tabla(['Equipo', 'Número', 'Pertenencia', 'Números de parte', 'Última vez'], m.otrosEquiposUsados.map(function (e) { return fila([escH(e.nombre), '<b>' + escH(e.numero) + '</b>', escH(e.pertenencia), escH(e.numerosDeParte.join(', ')), escH(e.ultimaVez || '—')]); })) + '</div>';
      });
      h += '<div class="sec"><h2>🔄 Equipos portátiles (se mueven entre máquinas)</h2>' + tabla(['Equipo', 'Número', 'Datos', 'Máquinas donde se usó', 'Números de parte'], j.equiposPortatiles.map(function (e) { return fila([escH(e.nombre), '<b>' + escH(e.numero) + '</b>', datosTxt(e.datos), escH(e.maquinasDondeSeUso.join(', ') || '—'), escH(e.numerosDeParte.join(', '))]); })) + '</div>';
      if (j.equiposSinDefinir.length) h += '<div class="sec"><h2>Equipos sin definir (falta marcar fijo o portátil)</h2>' + tabla(['Equipo', 'Número', 'Datos', 'Máquina sugerida', 'Números de parte'], j.equiposSinDefinir.map(function (e) { return fila([escH(e.nombre), '<b>' + escH(e.numero) + '</b>', datosTxt(e.datos), escH(e.maquinaSugerida || '—'), escH(e.numerosDeParte.join(', '))]); })) + '</div>';
      h += '<div class="pie">© IMMD Injection Molding & Medical Devices</div><script>setTimeout(function(){window.print()},400)<\/script></body></html>';
      return h;
    }
    async function verEquipos() {
      ponerCss();
      var hojas = [], pert = {};
      try { hojas = await todasLasHojas(); pert = await leerPert(); } catch (e) { toast('No se pudo leer las hojas: ' + (e && e.message || e), 4000); return; }
      var base = Logica.baseEquipos(hojas), total = 0;
      Logica.EQUIPOS.forEach(function (q) { total += Object.keys(base[q.id] || {}).length; });
      var vista = Logica.equiposPorMaquina(base, pert);
      var maqNums = vista.maquinas.map(function (m) { return m.numero; });
      var scrollAntes = panelMq && panelMq.querySelector('.su-cuerpo') ? panelMq.querySelector('.su-cuerpo').scrollTop : 0;
      if (panelMq && panelMq.parentNode) panelMq.parentNode.removeChild(panelMq);
      panelMq = el('div'); panelMq.id = 'su-mq';
      panelMq.classList.add('su-mq'); panelMq.style.cssText = 'position:fixed;inset:0;z-index:122;display:flex;flex-direction:column;background:#fff;color:#1f2430;font-family:system-ui,"Segoe UI",Roboto,sans-serif;font-size:15px';
      function cerrarPanel() { if (panelMq && panelMq.parentNode) panelMq.parentNode.removeChild(panelMq); panelMq = null; }
      var cab = el('div', 'su-cab'), bV = el('button', 'su-btn', '‹ Volver'); bV.type = 'button';
      bV.addEventListener('click', cerrarPanel);
      cab.appendChild(bV);
      if (global.Secciones && global.Secciones.volverBitacora) cab.appendChild(global.Secciones.volverBitacora('', cerrarPanel, 'su-btn'));
      var h2 = el('h2', '', 'Equipos (' + total + ')'); h2.style.flex = '1 1 auto'; cab.appendChild(h2);
      function json() { return Logica.jsonEquipos(base, pert, etiquetaCelda, Date.now()); }
      var bP = el('button', 'su-btn', '⬇ PDF'); bP.type = 'button'; bP.title = 'Hoja para imprimir o guardar en PDF';
      bP.addEventListener('click', function () {
        var u = URL.createObjectURL(new Blob([htmlEquipos(json())], { type: 'text/html' }));
        var w = global.open(u, '_blank'); if (!w) bajarArchivo('equipos-' + hoyTxt() + '.html', new Blob([htmlEquipos(json())], { type: 'text/html' }));
        setTimeout(function () { URL.revokeObjectURL(u); }, 120000);
      });
      var bJ = el('button', 'su-btn', '⬇ JSON'); bJ.type = 'button'; bJ.title = 'Archivo para compartir con otra app';
      bJ.addEventListener('click', function () { bajarArchivo('equipos-' + hoyTxt() + '.json', new Blob([JSON.stringify(json(), null, 2)], { type: 'application/json' })); toast('Archivo de equipos listo', 2500); });
      var bC = el('button', 'su-btn', '📋 Copiar'); bC.type = 'button'; bC.title = 'Copiar el JSON para pegarlo en otra app';
      bC.addEventListener('click', function () {
        var t = JSON.stringify(json(), null, 2);
        if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast('Copiado: péguelo en la otra app', 3000); }, function () { toast('No se pudo copiar; use ⬇ JSON', 4000); });
        else toast('Este navegador no deja copiar; use ⬇ JSON', 4000);
      });
      if (total) { cab.appendChild(bP); cab.appendChild(bJ); cab.appendChild(bC); }
      var cu = el('div', 'su-cuerpo');
      if (!total) cu.appendChild(el('p', '', 'Aún no hay equipos. Se agregan solos al guardar una Hoja de Set-Up con el número del equipo (máquina, secador, dosificador…); así se autocompletan en otros productos.'));
      function fechaCorta(ms) { var f = ms ? new Date(ms) : null; return f && !isNaN(f) ? f.toISOString().slice(0, 10) : ''; }
      function caja() { var c = el('div', 'su-campo ancho'); c.style.cssText = 'border:1px solid #d6d6d6;border-radius:10px;padding:8px 12px'; return c; }
      function lineasDatos(c, q, datos) {
        q.datos.forEach(function (cel) {
          if (!llena(datos[cel])) return;
          var marca = String(datos[cel]).trim().toUpperCase() === 'X';
          c.appendChild(el('div', '', marca ? '✔ ' + etiquetaCelda(cel) : etiquetaCelda(cel) + ': ' + datos[cel]));
        });
      }
      // 1. por máquina
      if (vista.maquinas.length) {
        cu.appendChild(el('div', 'su-sec osc', 'Máquinas (' + vista.maquinas.length + ')'));
        var gm = el('div', 'su-grid');
        vista.maquinas.forEach(function (m) {
          var c = caja(); c.appendChild(el('b', '', 'Máquina ' + m.numero));
          if (m.eq) { lineasDatos(c, Logica.EQUIPOS[0], m.eq.datos); c.appendChild(el('div', 'su-tnota', 'Usada en: ' + (m.eq.pns.join(', ') || '—') + (fechaCorta(m.eq.fecha) ? ' · última hoja ' + fechaCorta(m.eq.fecha) : ''))); }
          else c.appendChild(el('div', 'su-tnota', 'Sin Hoja de Set-Up con esta máquina.'));
          var t1 = el('div', '', '📌 Equipos fijos'); t1.style.cssText = 'margin-top:8px;font-weight:700'; c.appendChild(t1);
          if (!m.fijos.length) c.appendChild(el('div', 'su-tnota', 'Ninguno marcado todavía.'));
          m.fijos.forEach(function (it) { c.appendChild(el('div', '', it.nombre + ' ' + it.numero)); });
          if (m.usados.length) {
            var t2 = el('div', '', '🔄 Otros equipos usados con esta máquina'); t2.style.cssText = 'margin-top:8px;font-weight:700'; c.appendChild(t2);
            m.usados.forEach(function (u) {
              var est = u.estado.modo === 'portatil' ? 'portátil' : u.estado.modo === 'fijo' ? 'fijo en máquina ' + u.estado.maquina : 'sin definir';
              c.appendChild(el('div', '', u.nombre + ' ' + u.numero + ' · ' + est));
              c.appendChild(el('div', 'su-tnota', (u.pns.join(', ') || '—') + (fechaCorta(u.fecha) ? ' · ' + fechaCorta(u.fecha) : '')));
            });
          }
          gm.appendChild(c);
        });
        cu.appendChild(gm);
      }
      // 2. cada equipo auxiliar con su marca fijo / portátil
      async function marcar(tipo, numero, modo, maquina) {
        var k = Logica.clavePert(tipo, numero); if (!k) return;
        try {
          var p = await leerPert();   // lo último guardado (otra pantalla o la nube pudo cambiarlo)
          if (modo) p[k] = { modo: modo, maquina: modo === 'fijo' ? String(maquina || '').trim() : '', ts: Date.now() }; else delete p[k];
          await guardarPert(p);
          toast('Guardado ✓', 1500);
        } catch (e) { toast('No se pudo guardar: ' + (e && e.message || e), 4000); }
        verEquipos();
      }
      Logica.EQUIPOS.forEach(function (q) {
        var tipo = base[q.id] || {}, claves = Object.keys(tipo).sort(function (a, b) { var x = parseFloat(a), y = parseFloat(b); if (!isNaN(x) && !isNaN(y) && x !== y) return x - y; return a < b ? -1 : a > b ? 1 : 0; });
        if (!claves.length) return;
        if (q.id === 'maquina') return;   // las máquinas ya salen arriba
        cu.appendChild(el('div', 'su-sec', q.nombre + ' (' + claves.length + ')'));
        var g = el('div', 'su-grid');
        claves.forEach(function (k) {
          var e = tipo[k], c = caja(), st = Logica.estadoEquipo(e, q.id, pert);
          c.appendChild(el('b', '', q.nombre + ' ' + e.numero));
          lineasDatos(c, q, e.datos);
          if (q.datos.length && !Object.keys(e.datos).length) c.appendChild(el('div', 'su-tnota', 'Sin datos guardados todavía.'));
          c.appendChild(el('div', 'su-tnota', 'Usado en: ' + (e.pns.length ? e.pns.join(', ') : '—') + (fechaCorta(e.fecha) ? ' · última hoja ' + fechaCorta(e.fecha) : '')));
          // control: 📌 Fijo en máquina [▼]  /  🔄 Portátil
          var fil = el('div'); fil.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px';
          var bF = el('button', 'su-btn' + (st.modo === 'fijo' ? ' az' : ''), '📌 Fijo'); bF.type = 'button';
          var sel = doc.createElement('select'); sel.className = 'su-in'; sel.style.cssText = 'min-height:40px;max-width:170px';
          var opciones = maqNums.slice(); if (st.maquina && opciones.indexOf(st.maquina) < 0) opciones.push(st.maquina);
          var elegida = st.modo === 'fijo' ? st.maquina : (st.sugerida && opciones.some(function (o) { return Logica.claveMaquina(o) === Logica.claveMaquina(st.sugerida); }) ? opciones.filter(function (o) { return Logica.claveMaquina(o) === Logica.claveMaquina(st.sugerida); })[0] : (opciones[0] || ''));
          opciones.forEach(function (o) { var op = doc.createElement('option'); op.value = o; op.textContent = 'Máquina ' + o; if (o === elegida) op.selected = true; sel.appendChild(op); });
          sel.setAttribute('aria-label', 'Máquina a la que pertenece ' + q.nombre + ' ' + e.numero);
          var bPo = el('button', 'su-btn' + (st.modo === 'portatil' ? ' az' : ''), '🔄 Portátil'); bPo.type = 'button';
          bF.addEventListener('click', function () { if (!sel.value) { toast('Primero guarde un Set-Up con el número de la máquina', 3500); return; } marcar(q.id, e.numero, st.modo === 'fijo' && Logica.claveMaquina(st.maquina) === Logica.claveMaquina(sel.value) ? '' : 'fijo', sel.value); });
          sel.addEventListener('change', function () { if (st.modo === 'fijo') marcar(q.id, e.numero, 'fijo', sel.value); });
          bPo.addEventListener('click', function () { marcar(q.id, e.numero, st.modo === 'portatil' ? '' : 'portatil', ''); });
          fil.appendChild(bF); if (opciones.length) fil.appendChild(sel); fil.appendChild(bPo);
          c.appendChild(fil);
          var nota = st.modo === 'fijo' ? 'Va con la máquina ' + st.maquina + '.' : st.modo === 'portatil' ? 'Se mueve entre máquinas.' : (st.sugerida ? 'Sin marcar. Sugerido: máquina ' + st.sugerida + ' (último Set-Up).' : 'Sin marcar.');
          c.appendChild(el('div', 'su-tnota', nota + (st.definido ? ' Toque otra vez el botón azul para quitar la marca.' : '')));
          g.appendChild(c);
        });
        cu.appendChild(g);
      });
      var pie = el('div', 'su-nota', '© IMMD Injection Molding & Medical Devices');
      panelMq.appendChild(cab); panelMq.appendChild(cu); panelMq.appendChild(pie);
      doc.body.appendChild(panelMq);
      if (scrollAntes) cu.scrollTop = scrollAntes;
    }

    function inflarNavegador(bytes) {
      return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
    }

    /* ---- guardado automático ---- */
    var botonG = null, recienG = false, recienT = null;
    function refrescarG() { if (botonG && botonG.isConnected) botonG.textContent = Logica.etiquetaGuardar(sucio, recienG); }
    function programarGuardado() {
      sucio = true; recienG = false; refrescarG();
      if (tmr) clearTimeout(tmr);
      tmr = setTimeout(vaciarGuardado, 400);
    }
    function vaciarGuardado() {
      if (tmr) { clearTimeout(tmr); tmr = null; }
      if (!sucio) return Promise.resolve();
      sucio = false;
      var limpio = {}; Object.keys(valores).forEach(function (k) { if (Array.isArray(valores[k]) || llena(valores[k])) limpio[k] = valores[k]; });
      return guardarHoja(pnAct, limpio).then(function () { refrescarG(); }).catch(function (e) { sucio = true; refrescarG(); toast('No se pudo guardar: ' + (e && e.message || e), 4000); });
    }
    // botón «Guardar»: guarda YA lo pendiente (sin descargar) y espera a que IndexedDB confirme
    function guardarAhora() {
      try { var a = doc.activeElement; if (a && a !== doc.body && a.blur) a.blur(); } catch (e) { /* nada */ }
      if (tmr) { clearTimeout(tmr); tmr = null; }
      if (!pnAct) return Promise.resolve(false);
      var limpio = {}; Object.keys(valores).forEach(function (k) { if (Array.isArray(valores[k]) || llena(valores[k])) limpio[k] = valores[k]; });
      sucio = false;
      return guardarHoja(pnAct, limpio).then(function () {
        recienG = true; clearTimeout(recienT); recienT = setTimeout(function () { recienG = false; refrescarG(); }, 3000);
        refrescarG(); toast('Guardado ✓'); return true;
      }).catch(function (e) { sucio = true; refrescarG(); toast('No se pudo guardar: ' + (e && e.message || e), 5000); return false; });
    }
    // marca «sugerido» (Autocompletar): se quita al tocar o editar la casilla
    function quitarMarca(celda) {
      var sg = valores.__sugeridos;
      if (!sg || !sg[celda]) return;
      delete sg[celda];
      if (!Object.keys(sg).length) delete valores.__sugeridos;
      var e = doc.getElementById('su-' + celda), f = e && e.closest ? e.closest('.su-campo') : null;
      if (f) { f.classList.remove('sug'); var b = f.querySelector('.su-sug'); if (b) b.remove(); }
      programarGuardado();
    }
    function poner(celda, v) { quitarMarca(celda); if (llena(v)) valores[celda] = v; else delete valores[celda]; programarGuardado(); pintarAvance(); }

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

    // fila de pastillas «TCU de esta parte»: al tocar una, sus °C/°F reemplazan los de esa sección (acción del usuario)
    function campoTCU(parte) {
      var fija = parte === 'fija', clave = fija ? '__tcuFija' : '__tcuMovil', sel = valores[clave] == null ? (fija ? 0 : 1) : valores[clave];
      var celC = fija ? 'P80' : 'P84', celF = fija ? 'P81' : 'P85';
      return campoPildoras({ etiqueta: 'TCU de esta parte:' }, function (cont) {
        valores.__tcus.forEach(function (t, i) {
          cont.appendChild(pildora((t.etiqueta || 'TCU ' + (i + 1)) + ' · ' + t.set + ' ' + t.unidad, i === sel, function () {
            valores[clave] = i;
            delete valores[celC]; delete valores[celF];
            var pr = {}; pr[t.unidad === '°F' ? celF : celC] = t.set;
            var res = Logica.combinar(valores, pr, 'de las fotos de las TCU');
            valores = res.valores;
            programarGuardado(); pintarConScroll();
          }));
        });
      });
    }
    // apaga los campos cuyas celdas dependen de un «No» marcado
    function aplicarBloqueos() {
      if (!cuerpo) return;
      var b = Logica.bloqueadas(valores);
      Array.prototype.forEach.call(cuerpo.querySelectorAll('[data-celdas]'), function (f) {
        var cs = f.getAttribute('data-celdas').split(' '), off = cs.length > 0 && cs.every(function (c) { return b[c]; });
        f.classList.toggle('su-off', off);
        Array.prototype.forEach.call(f.querySelectorAll('button,input,textarea,select'), function (e) { e.disabled = off; });
      });
    }
    // al marcar «No»: vacía sus dependientes (acción del usuario) y repinta
    function limpiarDependientes(celda) {
      var dep = Logica.DEPENDE[celda], n = 0;
      if (!dep || !llena(valores[celda])) return false;
      dep.forEach(function (c) { if (valores[c] != null) { delete valores[c]; n++; } });
      if (n) { programarGuardado(); pintarAvance(); pintarConScroll(); }
      return n > 0;
    }
    // botón «lo trae» de cámara / pistón / sensor: al apretarlo aparecen sus casillas; al soltarlo se vacían
    function campoTrae(k) {
      var d = Logica.TRAE[k];
      var f = campoPildoras({ etiqueta: '' }, function (cont) {
        cont.appendChild(pildora(d.etiqueta, Logica.trae(valores, k), function () {
          if (Logica.trae(valores, k)) { delete valores['__trae_' + k]; d.celdas.forEach(function (c) { delete valores[c]; }); }
          else valores['__trae_' + k] = 'X';
          programarGuardado(); pintarAvance(); pintarConScroll();
        }));
      });
      f.setAttribute('data-celdas', d.celdas.join(' '));
      f.style.gridColumn = '1 / -1';
      return f;
    }
    // al soltar un botón del que dependen casillas (REQUIERE), se vacían esas casillas y se repinta
    function limpiarRequeridos() {
      var n = 0;
      Object.keys(Logica.REQUIERE).forEach(function (c) { if (!llena(valores[Logica.REQUIERE[c]]) && valores[c] != null) { delete valores[c]; n++; } });
      if (n) { programarGuardado(); pintarAvance(); pintarConScroll(); }
      return n > 0;
    }
    function ponerRevisar(f, id) {
      var r = valores.__revisar && valores.__revisar[id];
      if (!r) return;
      f.appendChild(el('div', 'su-sug su-rev', 'revisar: ' + r));
      var q = function () { if (valores.__revisar && valores.__revisar[id]) { delete valores.__revisar[id]; if (!Object.keys(valores.__revisar).length) delete valores.__revisar; programarGuardado(); } var b = f.querySelector('.su-rev'); if (b) b.remove(); };
      f.addEventListener('input', q);
    }
    function construirCampo(c) {
      var f = construirCampo0(c), fuente = c.celda && valores.__sugeridos && valores.__sugeridos[c.celda];
      if (fuente && llena(valores[c.celda])) {
        f.classList.add('sug'); f.appendChild(el('div', 'su-sug', 'sugerido · ' + fuente));
        var quitar = function () { quitarMarca(c.celda); f.classList.remove('sug'); var b = f.querySelector('.su-sug'); if (b) b.remove(); };
        f.addEventListener('focusin', quitar); f.addEventListener('input', quitar); f.addEventListener('click', quitar);
      }
      if (c.celda) ponerRevisar(f, c.celda);
      if (c.celda && Logica.esAuto(valores, c.celda)) f.classList.add('auto');
      try { f.setAttribute('data-celdas', Logica.celdasDe(c).join(' ')); } catch (e) { /* nada */ }
      return f;
    }
    // zonas 12+ de la caja controladora: solo en la app (valores.__zonasCaja, °F); el Excel las lleva como línea en Comentarios
    function campoZonaExtra(n) {
      var f = el('div', 'su-campo'), id = 'Z' + n, et = 'Zona ' + n + ' (°F)', lb = el('label', '', et), inp = el('input', 'su-in');
      inp.id = 'su-' + id; lb.htmlFor = inp.id; inp.type = 'text'; inp.setAttribute('inputmode', 'decimal'); inp.setAttribute('autocomplete', 'off');
      var z0 = valores.__zonasCaja && valores.__zonasCaja[n];
      inp.value = z0 != null ? z0 : '';
      var fila = el('div', 'su-par'), cw = el('div', 'su-cw'), clb = el('span', 'su-cl', '°C'), cin = el('input', 'su-in su-c');
      cin.type = 'text'; cin.setAttribute('inputmode', 'decimal'); cin.setAttribute('autocomplete', 'off'); cin.setAttribute('aria-label', 'Zona ' + n + ' (°C)');
      cin.value = Logica.convTexto(inp.value, Logica.fAC);
      function guardarZ(v) {
        quitarMarca(id);
        var z = valores.__zonasCaja && typeof valores.__zonasCaja === 'object' ? valores.__zonasCaja : {};
        if (llena(v)) z[n] = v; else delete z[n];
        if (Object.keys(z).length) valores.__zonasCaja = z; else delete valores.__zonasCaja;
        programarGuardado(); pintarAvance();
      }
      inp.addEventListener('input', function () { guardarZ(inp.value); cin.value = Logica.convTexto(inp.value, Logica.fAC); });
      cin.addEventListener('input', function () { var v = Logica.convTexto(cin.value, Logica.cAF); inp.value = v; guardarZ(v); });
      cw.appendChild(clb); cw.appendChild(cin); fila.appendChild(inp); fila.appendChild(cw);
      f.appendChild(lb); f.appendChild(fila);
      var fuente = valores.__sugeridos && valores.__sugeridos[id];
      if (fuente && llena(z0)) {
        f.classList.add('sug'); f.appendChild(el('div', 'su-sug', 'sugerido · ' + fuente));
        var quitar = function () { quitarMarca(id); f.classList.remove('sug'); var b = f.querySelector('.su-sug'); if (b) b.remove(); };
        f.addEventListener('focusin', quitar); f.addEventListener('input', quitar); f.addEventListener('click', quitar);
      }
      ponerRevisar(f, id);
      f.classList.add('auto');
      return f;
    }
    function construirCampo0(c) {
      var f, inp;
      if (c.tipo === 'opcion' && c.grupo === 'barra_sujecion') return campoSujecion(c);
      if (c.tipo === 'opcion') {
        return campoPildoras(c, function pint(cont) {
          cont.innerHTML = '';
          var unico = c.grupo === 'enfria', escogida = unico && c.celdas.filter(function (o) { return llena(valores[o.celda]); })[0];
          c.celdas.forEach(function (k) {
            var pb = pildora(k.etiqueta, llena(valores[k.celda]), function () {
              var estaba = llena(valores[k.celda]);
              if (!c.multiple) c.celdas.forEach(function (o) { if (o.celda !== k.celda) delete valores[o.celda]; });
              if (estaba) delete valores[k.celda]; else valores[k.celda] = 'X';
              if (c.grupo === 'secado') { var sinSec = llena(valores.I20) || llena(valores.J20); ['F21', 'F22'].forEach(function (q) { if (sinSec && !llena(valores[q])) valores[q] = 'N/A'; else if (!sinSec && String(valores[q] || '').trim() === 'N/A') delete valores[q]; }); programarGuardado(); pintarAvance(); pintarConScroll(); return; }
              if (unico) { var cambio = false; Object.keys(Logica.REQUIERE).forEach(function (n) { if (!llena(valores[Logica.REQUIERE[n]]) && valores[n] != null) { delete valores[n]; cambio = true; } }); if (cambio) { programarGuardado(); pintarAvance(); pintarConScroll(); return; } }
              programarGuardado(); pintarAvance(); pint(cont);
              if (!limpiarDependientes(k.celda)) aplicarBloqueos();
            });
            if (escogida && escogida.celda !== k.celda) { pb.disabled = true; pb.classList.add('su-off'); pb.style.pointerEvents = 'none'; }
            cont.appendChild(pb);
          });
        });
      }
      if (c.tipo === 'x') {
        return campoPildoras({ etiqueta: '' }, function pint(cont) {
          cont.innerHTML = '';
          cont.appendChild(pildora(c.etiqueta, llena(valores[c.celda]), function () {
            if (llena(valores[c.celda])) delete valores[c.celda]; else valores[c.celda] = 'X';
            programarGuardado(); pintarAvance(); pint(cont);
            if (!limpiarDependientes(c.celda) && !limpiarRequeridos()) aplicarBloqueos();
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
      var lb = el('label', '', Logica.etiquetaVista(valores, c)); inp = c.tipo === 'largo' ? el('textarea', 'su-in') : el('input', 'su-in');
      if (ROJAS[c.celda]) inp.className += ' rojo';
      inp.id = 'su-' + c.celda; lb.htmlFor = inp.id; inp.setAttribute('autocomplete', 'off');
      if (c.tipo !== 'largo') {
        inp.type = c.tipo === 'fecha' ? 'date' : 'text';
        if (c.tipo === 'numero') inp.setAttribute('inputmode', 'decimal');
      }
      inp.value = valores[c.celda] != null ? valores[c.celda] : '';
      var cin = null;
      if (c.tipo === 'largo') {   // crece con el texto: sin barra de desplazamiento dentro del cuadro
        var crecer = function () { inp.style.height = 'auto'; inp.style.height = (inp.scrollHeight + 4) + 'px'; };
        inp.style.overflow = 'hidden';
        inp.addEventListener('input', crecer);
        setTimeout(crecer, 0); setTimeout(crecer, 300);
        if (global.addEventListener) global.addEventListener('resize', crecer);
      }
      var defEq = Logica.EQUIPOS.filter(function (q) { return q.celda === c.celda && q.datos.length; })[0];
      if (defEq) inp.addEventListener('change', function () { llenarEquipo(defEq); });
      if (c.celda === 'P10') inp.addEventListener('change', function () { if (Logica.letraCav(valores)) pintarConScroll(); });
      inp.addEventListener('input', function () {
        poner(c.celda, inp.value);
        var par = Logica.convertirPar(c.celda, inp.value);
        if (par) { var o = doc.getElementById('su-' + par.celda); if (o) o.value = par.valor; poner(par.celda, par.valor); }
        if (cin) cin.value = Logica.convTexto(inp.value, Logica.fAC);
      });
      f.appendChild(lb);
      if (Logica.TOL_MANO[c.celda]) {
        // ± con dos cuadros: + y −. Mientras sean iguales, lo que se escribe en + se copia en −
        var pt = Logica.partirTol(valores[c.celda]), filaT = el('div', 'su-par'), juntos = pt.mas === pt.menos;
        var cuadro = function (signo, val, nombre) {
          var w = el('div', 'su-cw'), sg = el('span', 'su-cl', signo), i = el('input', 'su-in su-c' + (ROJAS[c.celda] ? ' rojo' : ''));
          i.type = 'text'; i.setAttribute('inputmode', 'decimal'); i.setAttribute('autocomplete', 'off'); i.setAttribute('aria-label', c.etiqueta + ' ' + nombre); i.value = val;
          w.appendChild(sg); w.appendChild(i); filaT.appendChild(w); return i;
        };
        var tMas = cuadro('+', pt.mas, 'más'), tMenos = cuadro('−', pt.menos, 'menos');
        tMas.id = inp.id;
        var guardarT = function () { poner(c.celda, Logica.unirTol(tMas.value, tMenos.value)); };
        tMas.addEventListener('input', function () { if (juntos) tMenos.value = tMas.value; guardarT(); });
        tMenos.addEventListener('input', function () { juntos = tMenos.value === tMas.value; guardarT(); });
        f.appendChild(filaT);
        return f;
      }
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

    /* ---- imágenes del formato (plano de la boquilla y forma del agujero) ---- */
    var fmtImgs = null;   // { plano: url, agujero: Image }
    async function imagenesFormato() {
      if (fmtImgs) return fmtImgs;
      var plant = await bytesPlantilla();
      if (!plant) return null;
      var ents = await leerZip(plant, inflarNavegador), dec = new TextDecoder('utf-8');
      function ent(r) { return ents.find(function (e) { return e.ruta === r; }); }
      var dr = ent('xl/drawings/drawing1.xml'), rl = ent('xl/drawings/_rels/drawing1.xml.rels');
      if (!dr || !rl) return null;
      var dxml = dec.decode(dr.datos), rxml = dec.decode(rl.datos);
      function bytesDe(nombres) {
        // la imagen puede estar dentro de un grupo (barras): tomar el r:embed que sigue a SU nombre, no el primero del ancla
        var a = Logica.anclaPorNombre(dxml, nombres), rid = null;
        if (a) for (var ni = 0; ni < nombres.length && !rid; ni++) { var pn0 = a.indexOf('name="' + nombres[ni] + '"'); if (pn0 >= 0) rid = /r:embed="([^"]+)"/.exec(a.slice(pn0)); }
        if (a && !rid) rid = /r:embed="([^"]+)"/.exec(a);
        var rel = rid && new RegExp('<Relationship\\b[^>]*\\bId="' + rid[1] + '"[^>]*/>').exec(rxml);
        var tg = rel && /\bTarget="\.\.\/media\/([^"]+)"/.exec(rel[0]), m = tg && ent('xl/media/' + tg[1]);
        return m ? m.datos : null;
      }
      function url(b) { return b ? URL.createObjectURL(new Blob([b], { type: 'image/' + (Logica.tipoImagen(b) || 'png') })) : null; }
      var bp = bytesDe(['Picture 3', 'Imagen 3']), ba = bytesDe(['Imagen 11']), barras = [];
      var anilloFrac = 0.16;
      try { var sh = ent('xl/worksheets/sheet1.xml'); if (sh) barras = Logica.barrasPlantilla(dxml, dec.decode(sh.datos)); } catch (e) { barras = []; }
      try {
        var sh2 = ent('xl/worksheets/sheet1.xml');
        if (sh2) {
          var sx = dec.decode(sh2.datos), gh0 = Logica.geometriaHoja(sx), ej0 = Logica.anillosEjemplo(dxml, gh0), pl0 = Logica.cajaPlaca(dxml, gh0), fr = ej0.length ? (ej0[0].caja.x1 - ej0[0].caja.x0) / (pl0.x1 - pl0.x0) : 0;
          if (fr > 0.03 && fr < 0.5) anilloFrac = fr;
        }
      } catch (e) { anilloFrac = 0.16; }
      fmtImgs = { plano: url(bp), agujero: url(ba), barra1: url(bytesDe(['Imagen 6'])), barra2: url(bytesDe(['Imagen 7'])), placa: url(bytesDe(['Imagen 10'])), barras: barras, anilloFrac: anilloFrac };
      return fmtImgs;
    }
    function cargarImg(src) {
      return new Promise(function (ok, mal) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { mal(new Error('No se pudo leer la imagen')); }; i.src = src; });
    }
    // mitad izquierda ('izq') o derecha ('der') del dibujo de formas de agujero del formato -> dataURL
    async function mitadAgujero(url, lado) {
      var im = await cargarImg(url), w = Math.floor(im.naturalWidth / 2), c = doc.createElement('canvas');
      c.width = w; c.height = im.naturalHeight;
      c.getContext('2d').drawImage(im, lado === 'izq' ? 0 : im.naturalWidth - w, 0, w, im.naturalHeight, 0, 0, w, im.naturalHeight);
      return c.toDataURL('image/png');
    }
    function elegirArchivo(captura, tipos) {
      return new Promise(function (res) {
        var i = doc.createElement('input');
        i.type = 'file'; i.accept = tipos || 'image/*';
        if (captura) i.setAttribute('capture', 'environment');
        i.style.display = 'none';
        i.onchange = function () { var f = i.files && i.files[0] || null; if (i.parentNode) i.parentNode.removeChild(i); res(f); };
        doc.body.appendChild(i); i.click();
      });
    }
    // recorta (si hay Recorte) y devuelve un dataURL JPEG de máx. 1600 px, o null si se cancela
    async function prepararPlano(blob) {
      var c;
      if (global.Recorte && global.Recorte.abrir) {
        var r = await global.Recorte.abrir(blob, { titulo: 'Recortar plano de la boquilla', conTamano: false, fondo: '#fff' });
        if (!r) return null;
        c = r.canvas;
      } else {
        var u = URL.createObjectURL(blob);
        try { var im = await cargarImg(u); c = doc.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; var x0 = c.getContext('2d'); x0.fillStyle = '#fff'; x0.fillRect(0, 0, c.width, c.height); x0.drawImage(im, 0, 0); }
        finally { URL.revokeObjectURL(u); }
      }
      var esc = Math.min(1, 1600 / Math.max(c.width, c.height)), o = doc.createElement('canvas');
      o.width = Math.max(1, Math.round(c.width * esc)); o.height = Math.max(1, Math.round(c.height * esc));
      var x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0, o.width, o.height);
      return o.toDataURL('image/jpeg', 0.85);
    }
    // arma el PNG final con fondo TRANSPARENTE (como el plano original): la foto va derecha para Excel (pre-girada 90° a la derecha,
    // porque la forma gira 270°), ajustada sin deformar y centrada dentro del contenido opaco del plano original
    async function componerBoquilla(dataUrl, lz) {
      var im = await cargarImg(dataUrl), c = doc.createElement('canvas');
      c.width = lz.w; c.height = lz.h;
      var x = c.getContext('2d'), aj = Logica.ajusteBoquilla(im.naturalWidth, im.naturalHeight, lz);
      x.imageSmoothingQuality = 'high';
      x.translate(aj.cx, aj.cy); x.rotate(aj.giro);
      x.drawImage(im, -aj.dw / 2, -aj.dh / 2, aj.dw, aj.dh);
      var b64 = c.toDataURL('image/png').split(',')[1], bin = atob(b64), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      c.width = c.height = 0;
      return { bytes: bytes, ext: 'png' };
    }
    // sujeción de molde a placa expulsora: dos botones con los dibujos de barra (P20 arriba, P21 abajo) + Ninguna
    function campoSujecion(c) {
      var f = el('div', 'su-campo ancho'), cont = el('div', 'su-formas'), bs = {}, bn = el('button', 'su-forma', 'Ninguna');
      f.appendChild(el('div', 'su-lb', c.etiqueta)); bn.type = 'button';
      function pintar() {
        c.celdas.forEach(function (k) { var on = llena(valores[k.celda]); bs[k.celda].classList.toggle('on', on); bs[k.celda].setAttribute('aria-pressed', on ? 'true' : 'false'); });
        var ninguna = !c.celdas.some(function (k) { return llena(valores[k.celda]); });
        bn.classList.toggle('on', ninguna); bn.setAttribute('aria-pressed', ninguna ? 'true' : 'false');
      }
      c.celdas.forEach(function (k, n) {
        var b = el('button', 'su-forma'), im = el('img'), tx = el('span', '', k.etiqueta);
        b.type = 'button'; im.alt = ''; im.style.height = '28px'; im.style.maxWidth = '220px'; b.appendChild(im); b.appendChild(tx); bs[k.celda] = b;
        b.addEventListener('click', function () {
          var estaba = llena(valores[k.celda]);
          c.celdas.forEach(function (o) { delete valores[o.celda]; });
          if (!estaba) valores[k.celda] = 'X';
          programarGuardado(); pintarAvance(); pintar();
        });
        cont.appendChild(b);
        imagenesFormato().then(function (fi) { var u = fi && (n === 0 ? fi.barra1 : fi.barra2); if (u) im.src = u; else im.style.display = 'none'; }).catch(function () { im.style.display = 'none'; });
      });
      bn.addEventListener('click', function () { c.celdas.forEach(function (o) { delete valores[o.celda]; }); programarGuardado(); pintarAvance(); pintar(); });
      cont.appendChild(bn); f.appendChild(cont); pintar();
      return f;
    }
    // posición de las barras en la placa de la máquina: 4 anillos negros que se arrastran a donde va cada barra
    function campoBarras() {
      var f = el('div', 'su-campo ancho');
      f.appendChild(el('div', 'su-lb', 'Marque posición de barras en placa máquina'));
      var nota = el('div', 'su-tnota'), caja = el('div', 'su-placa'), img = el('img'), anillos = [];
      nota.style.padding = '0';
      img.alt = 'Placa de la máquina'; img.draggable = false; caja.appendChild(img);
      var bV = el('button', 'su-btn', 'Volver a los anillos del formato'); bV.type = 'button';
      function posiciones() {
        var p = valores.__barrasPos;
        if (Array.isArray(p) && p.length === 4 && p.every(function (q) { return Array.isArray(q) && isFinite(+q[0]) && isFinite(+q[1]); })) return p.map(function (q) { return [+q[0], +q[1]]; });
        return Logica.posicionesIniciales(valores.__barras, fmtImgs && fmtImgs.barras);
      }
      function pintar() {
        var pos = posiciones(), tocado = Array.isArray(valores.__barrasPos), diam = ((fmtImgs && fmtImgs.anilloFrac) || 0.16) * 100;
        anillos.forEach(function (a, k) {
          a.style.left = (pos[k][0] / Logica.PLACA.w * 100) + '%'; a.style.top = (pos[k][1] / Logica.PLACA.h * 100) + '%';
          a.style.width = diam + '%'; a.style.borderWidth = (diam * 0.22) + 'cqw';
        });
        nota.textContent = tocado ? 'Anillos colocados por usted. Arrástrelos para ajustar.' : (Array.isArray(valores.__barras) ? 'Anillos marcados antes. Arrastre cada anillo negro a donde va cada barra.' : 'Se dejan los anillos del formato. Arrastre cada anillo negro a donde va cada barra.');
        bV.style.display = (tocado || Array.isArray(valores.__barras)) ? '' : 'none';
      }
      function redondear(v) { return Math.round(v * 2) / 2; }
      for (var i = 0; i < 4; i++) (function (k) {
        var a = el('div', 'su-anillo'); a.setAttribute('aria-label', 'Anillo ' + (k + 1));
        var dx = 0, dy = 0, activo = false;
        function aPunto(e) {
          var r = caja.getBoundingClientRect();
          var fx = Math.min(1, Math.max(0, (e.clientX - dx - r.left) / r.width)), fy = Math.min(1, Math.max(0, (e.clientY - dy - r.top) / r.height));
          return [fx * Logica.PLACA.w, fy * Logica.PLACA.h];
        }
        a.addEventListener('pointerdown', function (e) {
          var r = a.getBoundingClientRect();
          dx = e.clientX - (r.left + r.width / 2); dy = e.clientY - (r.top + r.height / 2); activo = true;
          try { a.setPointerCapture(e.pointerId); } catch (x) { /* nada */ }
          a.classList.add('mov'); e.preventDefault();
        });
        a.addEventListener('pointermove', function (e) {
          if (!activo) return;
          var p = aPunto(e); a.style.left = (p[0] / Logica.PLACA.w * 100) + '%'; a.style.top = (p[1] / Logica.PLACA.h * 100) + '%';
        });
        function soltar(e) {
          if (!activo) return;
          if (e.type === 'pointercancel') { activo = false; a.classList.remove('mov'); pintar(); return; }
          activo = false; a.classList.remove('mov');
          try { a.releasePointerCapture(e.pointerId); } catch (x) { /* nada */ }
          var pos = posiciones(); pos[k] = aPunto(e).map(redondear);
          valores.__barrasPos = pos; programarGuardado(); pintarAvance(); pintar();
        }
        a.addEventListener('pointerup', soltar); a.addEventListener('pointercancel', soltar);
        anillos.push(a); caja.appendChild(a);
      })(i);
      bV.addEventListener('click', function () { delete valores.__barras; delete valores.__barrasPos; programarGuardado(); pintarAvance(); pintar(); });
      // «Guardar configuración»: fija las 4 posiciones que se ven (también las del formato) y guarda ya
      var bG = el('button', 'su-btn', '💾 Guardar configuración'); bG.type = 'button';
      bG.addEventListener('click', function () { valores.__barrasPos = posiciones().map(function (q) { return [redondear(q[0]), redondear(q[1])]; }); pintarAvance(); pintar(); guardarAhora(); });
      var filaB = el('div'); filaB.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
      filaB.appendChild(bG); filaB.appendChild(bV);
      f.appendChild(nota); f.appendChild(caja); f.appendChild(filaB);
      imagenesFormato().then(function (fi) { if (fi && fi.placa) img.src = fi.placa; pintar(); }).catch(function () { /* nada */ });
      pintar();
      return f;
    }
    function campoImagenes() {
      var f = el('div', 'su-campo ancho');
      // --- plano de la boquilla ---
      f.appendChild(el('div', 'su-lb', 'Plano de la boquilla'));
      var fila = el('div', 'su-img'), prev = el('img', 'su-prev'), nota = el('div', 'su-tnota');
      prev.alt = 'Plano de la boquilla'; nota.style.padding = '0';
      var bFoto = el('button', 'su-btn', 'Tomar foto'), bImg = el('button', 'su-btn', 'Escoger imagen o PDF'), bL = el('button', 'su-btn', 'Leer medidas'), bQ = el('button', 'su-btn', 'Quitar');
      [bFoto, bImg, bL, bQ].forEach(function (b) { b.type = 'button'; });
      var vp = 0;
      function pintarPlano() {
        var mio = ++vp, hay = llena(valores.__boquilla);
        bQ.style.display = hay ? '' : 'none'; bL.style.display = hay ? '' : 'none';
        nota.textContent = hay ? 'Imagen propia (se recortó y se ajusta al recuadro del formato).' : 'Se deja la del formato';
        if (hay) { prev.src = valores.__boquilla; return; }
        prev.removeAttribute('src');
        imagenesFormato().then(function (im) { if (mio === vp && im && im.plano) prev.src = im.plano; }).catch(function () { /* nada */ });
      }
      // primera página del PDF como imagen PNG (lado mayor ~2000 px)
      async function pdfAImagen(blob) {
        var lib = await cargarLectorPdf();
        var docPdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        try {
          var pag = await docPdf.getPage(1), v1 = pag.getViewport({ scale: 1 });
          var vw = pag.getViewport({ scale: 2000 / Math.max(v1.width, v1.height) });
          var c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(vw.width)); c.height = Math.max(1, Math.round(vw.height));
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
          await pag.render({ canvasContext: g, viewport: vw }).promise;
          return await new Promise(function (res, rej) { c.toBlob(function (b) { b ? res(b) : rej(new Error('no se pudo convertir el PDF')); }, 'image/png'); });
        } finally { try { docPdf.destroy(); } catch (e) { /* nada */ } }
      }
      async function ocrImagen(du) {
        var im = await cargarImg(du);
        var lado = Math.max(im.naturalWidth, im.naturalHeight), k = lado >= 1200 ? 1 : Math.min(2, 1600 / lado), c = doc.createElement('canvas');
        c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        return ocrDatos(c);
      }
      // lee las medidas del plano (texto del PDF si lo hay; si no, OCR) y llena las casillas vacías
      async function leerMedidasPlano(texto, du) {
        var mio = tok;
        try {
          toast('Leyendo medidas del plano…', 3000);
          var sug = Logica.leerPlano(texto), txtPlano = texto || '';
          if (!Object.keys(sug).length && du) { var od = await ocrImagen(du); sug = Logica.leerPlano(od.texto, od.palabras); txtPlano = od.texto || ''; }
          var pnsP = Logica.pnsEnTexto(txtPlano).slice(0, 8);
          if (pnsP.length) { valores.__pnPlano = pnsP; programarGuardado(); }
          var avP = llena(valores.F8) ? Logica.revisarPN(valores.F8, 'del plano', pnsP) : '';
          if (avP && mio === tok) { marcarRevisar('F8', avP); toast(avP, 7000); }
          var punta = Logica.numeroPunta(txtPlano, valores.F25);
          if (punta) sug.I55 = punta;
          if (mio !== tok) return;
          var res = Logica.combinar(valores, sug, 'del plano de la boquilla');
          if (!res.n) { toast('No se encontraron medidas legibles en el plano; llénelas a mano.', 4500); return; }
          valores = res.valores; programarGuardado(); pintarConScroll();
          toast('Se llenaron ' + res.n + (res.n === 1 ? ' medida' : ' medidas') + ' del plano. Revíselas.', 4000);
        } catch (e) {
          toast(/sin lector|import|fetch|network|load/i.test(String(e && e.message || e)) ? 'Para leer el plano se necesita internet.' : 'No se pudieron leer las medidas del plano: ' + (e && e.message || e), 4500);
        }
      }
      async function tomar(captura) {
        try {
          var blob = await elegirArchivo(captura, captura ? 'image/*' : 'image/*,application/pdf'), texto = '';
          if (!blob) return;
          if (blob.type === 'application/pdf' || /\.pdf$/i.test(blob.name || '')) {
            try { texto = await textoPdf(blob); } catch (e) { texto = ''; }
            blob = await pdfAImagen(blob);
          }
          var du = await prepararPlano(blob);
          if (!du) return;
          poner('__boquilla', du); pintarPlano();
          leerMedidasPlano(texto, du);
        } catch (e) { toast('No se pudo usar la imagen: ' + (e && e.message || e), 4000); }
      }
      bFoto.addEventListener('click', function () { tomar(true); });
      bImg.addEventListener('click', function () { tomar(false); });
      bQ.addEventListener('click', function () { delete valores.__pnPlano; poner('__boquilla', ''); pintarPlano(); });
      bL.addEventListener('click', function () { if (llena(valores.__boquilla)) leerMedidasPlano('', valores.__boquilla); });
      var col = el('div', 'su-campo'); col.appendChild(nota);
      var bs = el('div', 'su-pils'); bs.appendChild(bFoto); bs.appendChild(bImg); bs.appendChild(bL); bs.appendChild(bQ); col.appendChild(bs);
      fila.appendChild(prev); fila.appendChild(col); f.appendChild(fila);
      pintarPlano();
      // --- forma del agujero ---
      var lb2 = el('div', 'su-lb', 'Forma del agujero (marque con un aro)'); lb2.style.marginTop = '10px'; f.appendChild(lb2);
      var cont = el('div', 'su-formas'), bi = {}, aros = {}, bn = el('button', 'su-forma', 'Ninguna');
      bn.type = 'button';
      function pintarFormas() {
        var v = valores.__agujero || '';
        ['izq', 'der'].forEach(function (k) { bi[k].classList.toggle('on', v === k); bi[k].setAttribute('aria-pressed', v === k ? 'true' : 'false'); aros[k].style.display = v === k ? '' : 'none'; });
        bn.classList.toggle('on', v === ''); bn.setAttribute('aria-pressed', v === '' ? 'true' : 'false');
      }
      [['izq', 'Círculo con media luna'], ['der', 'Círculo con anillo grueso']].forEach(function (p) {
        var b = el('button', 'su-forma'), im = el('img'), tx = el('span', '', p[1]);
        b.type = 'button'; im.alt = '';
        // aro negro sobre el circulito (posición relativa a la mitad recortada; el circulito mide ~0.41 del ancho de la mitad)
        var env = el('span'), aro = el('span'), izq = p[0] === 'izq';
        env.style.cssText = 'position:relative;display:inline-block;line-height:0';
        aro.style.cssText = 'position:absolute;box-sizing:border-box;border:3px solid #000;border-radius:50%;pointer-events:none;width:59%;aspect-ratio:1;transform:translate(-50%,-50%);left:' + (izq ? '21%' : '28.6%') + ';top:' + (izq ? '48.8%' : '53.6%');
        aro.style.display = 'none'; aros[p[0]] = aro;
        env.appendChild(im); env.appendChild(aro); b.appendChild(env); b.appendChild(tx); bi[p[0]] = b;
        b.addEventListener('click', function () { poner('__agujero', valores.__agujero === p[0] ? '' : p[0]); pintarFormas(); });
        cont.appendChild(b);
        imagenesFormato().then(function (fi) { return fi && fi.agujero ? mitadAgujero(fi.agujero, p[0]) : null; }).then(function (u) { if (u) im.src = u; else im.style.display = 'none'; }).catch(function () { im.style.display = 'none'; });
      });
      bn.addEventListener('click', function () { poner('__agujero', ''); pintarFormas(); });
      cont.appendChild(bn); f.appendChild(cont);
      pintarFormas();
      return f;
    }

    /* ---- generar y descargar ---- */
    async function generar(pn, vals) {
      var plant = await bytesPlantilla();
      if (!plant) return null;
      var bytes = await armarXlsx(plant, vals, inflarNavegador, { componerBoquilla: componerBoquilla });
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
        await guardarVistaExcel(r);   // imagen para la Bitácora; sin avisos si falla
      } catch (e) { toast('No se pudo armar el Excel: ' + (e && e.message || e), 5000); }
      finally { armando = false; btn.disabled = false; btn.textContent = 'Guardar y descargar Excel'; }
    }
    // imagen (JPEG) del Excel ya lleno: viaja con la hoja a la nube (valores.__vistaExcel)
    async function guardarVistaExcel(r) {
      try {
        if (!global.VistaExcel) return false;
        var url = await global.VistaExcel.jpeg(await r.blob.arrayBuffer(), inflarNavegador, { ancho: 1600 });
        if (!url) return false;
        valores.__vistaExcel = url; valores.__vistaFecha = Date.now(); valores.__vistaVer = 7; programarGuardado();
        return true;
      } catch (e) { return false; }
    }
    async function actualizarImagen(btn) {
      if (armando) return;
      armando = true; btn.disabled = true; btn.textContent = 'Armando imagen…';
      try {
        await vaciarGuardado();
        var r = await generar(pnAct, valores);
        if (!r) { toast('No se pudo leer la plantilla del Excel; conéctese a internet una vez', 5000); return; }
        if (await guardarVistaExcel(r)) toast('Imagen del Excel guardada para la Bitácora', 3500);
        else toast('No se pudo armar la imagen del Excel', 4000);
      } catch (e) { toast('No se pudo armar la imagen: ' + (e && e.message || e), 5000); }
      finally { armando = false; btn.disabled = false; btn.textContent = '🖼 Actualizar imagen para la Bitácora'; }
    }

    /* ---- Autocompletar ---- */
    function cuantosSugeridos() { return valores.__sugeridos ? Object.keys(valores.__sugeridos).length : 0; }
    function aplicar(res, acum) {
      valores = res.valores;
      var ks = Object.keys(res.nuevos || {});
      if (ks.length) { valores.__auto = valores.__auto || {}; ks.forEach(function (k) { valores.__auto[k] = 1; }); }
      Object.keys(res.nuevos).forEach(function (k) { acum[k] = res.nuevos[k]; });
      programarGuardado();
    }
    // número de cavidades del Road map guardado de este PN (solo lectura; sin tocar roadmap.js)
    function cavidadesRoadmap(pn) {
      return new Promise(function (ok) {
        if (!global.indexedDB) { ok(null); return; }
        try {
          var q = global.indexedDB.open('ldp-roadmap', 1);
          q.onupgradeneeded = function () { if (!q.result.objectStoreNames.contains('mapas')) q.result.createObjectStore('mapas', { keyPath: 'clave' }); };
          q.onerror = function () { ok(null); };
          q.onsuccess = function () {
            var d = q.result;
            try {
              var g = d.transaction('mapas', 'readonly').objectStore('mapas').get(Logica.claveDe(pn));
              g.onsuccess = function () { var m = g.result; d.close(); ok(m && m.cavidades && m.cavidades.length ? m.cavidades.length : null); };
              g.onerror = function () { d.close(); ok(null); };
            } catch (e) { d.close(); ok(null); }
          };
        } catch (e) { ok(null); }
      });
    }
    // PDFs de Validación de este PN (solo lectura; mismo esquema que validacion.js para no dañar nada)
    function pdfsValidacion(pn) {
      return new Promise(function (ok) {
        if (!global.indexedDB) { ok([]); return; }
        try {
          var q = global.indexedDB.open('ldp-validacion', 1);
          q.onupgradeneeded = function () {
            var d = q.result;
            if (!d.objectStoreNames.contains('archivos')) { var s = d.createObjectStore('archivos', { keyPath: 'id', autoIncrement: true }); s.createIndex('pn', 'pn', { unique: false }); }
            if (!d.objectStoreNames.contains('estado')) d.createObjectStore('estado');
          };
          q.onerror = function () { ok([]); };
          q.onsuccess = function () {
            var d = q.result;
            try {
              var g = d.transaction('archivos', 'readonly').objectStore('archivos').index('pn').getAll(Logica.claveDe(pn));
              g.onsuccess = function () {
                var rs = (g.result || []).filter(function (r) {
                  return r && r.blob && (r.tipo === 'application/pdf' || /\.pdf$/i.test(String(r.nombre || r.name || '')));
                });
                rs.sort(function (a, b) { return (b.item === 'datasheet' ? 1 : 0) - (a.item === 'datasheet' ? 1 : 0); });
                d.close(); ok(rs.map(function (r) { return r.blob; }));
              };
              g.onerror = function () { d.close(); ok([]); };
            } catch (e) { d.close(); ok([]); }
          };
        } catch (e) { ok([]); }
      });
    }
    // lector de PDF (pdf.js desde CDN), se carga una sola vez
    var lectorPdf = null, lectorOcr = null;
    // lector de texto en imágenes (Tesseract.js desde CDN), se carga una sola vez
    function cargarOcr() {
      if (global.Tesseract) return Promise.resolve(global.Tesseract);
      if (!lectorOcr) {
        lectorOcr = new Promise(function (res, rej) {
          var s = doc.createElement('script');
          s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
          s.onload = function () { global.Tesseract ? res(global.Tesseract) : rej(new Error('sin lector')); };
          s.onerror = function () { rej(new Error('sin lector')); };
          doc.head.appendChild(s);
        });
        lectorOcr.catch(function () { lectorOcr = null; });
      }
      return lectorOcr;
    }
    // texto de una imagen (Blob, dataURL o canvas) con OCR, sin IA
    async function ocrTexto(src) {
      var T = await cargarOcr();
      var w = await T.createWorker('eng');
      try {
        await w.setParameters({ tessedit_pageseg_mode: '11' });
        var r = await w.recognize(src);
        return r.data.text;
      } finally { try { await w.terminate(); } catch (e) { /* nada */ } }
    }
    // como ocrTexto, pero además las palabras con su posición (para ubicar la Ø de la punta en el plano)
    async function ocrDatos(src) {
      var T = await cargarOcr();
      var w = await T.createWorker('eng');
      try {
        await w.setParameters({ tessedit_pageseg_mode: '11' });
        var r = await w.recognize(src);
        return { texto: r.data.text, palabras: (r.data.words || []).map(function (p) { return { t: p.text, x0: p.bbox.x0, y0: p.bbox.y0, x1: p.bbox.x1, y1: p.bbox.y1 }; }) };
      } finally { try { await w.terminate(); } catch (e) { /* nada */ } }
    }
    // pantalla Arburg 1.7.2 por casillas: { texto, arburg, Q (velocidades), p (presiones), V (volúmenes), t (tiempo de inyección) }; etapa 1 = columna de la derecha
    // pantalla Arburg 1.7.3: casillas blancas de la fila «bar» (presiones de empaque) y de la fila de abajo (tiempos), de izquierda a derecha
    async function leerCeldas173(blob) {
      var T = await cargarOcr();
      var w = await T.createWorker('eng');
      try {
        var url = global.URL.createObjectURL(blob), img;
        try {
          img = await new Promise(function (ok, no) { var im = new global.Image(); im.onload = function () { ok(im); }; im.onerror = function () { no(new Error('imagen no válida')); }; im.src = url; });
        } finally { global.URL.revokeObjectURL(url); }
        var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
        var cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
        var g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0);
        await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' });
        var r = await w.recognize(cv), texto = r.data.text || '', res = { texto: texto, arburg: /arburg/i.test(texto), p: [], t: [] };
        if (!res.arburg) return res;
        var bar = null;
        (r.data.words || []).forEach(function (q) { if (/^bar$/i.test(String(q.text || '').trim()) && q.bbox.y0 > 0.4 * H && (!bar || q.bbox.y0 > bar.bbox.y0)) bar = q; });
        if (!bar) return res;
        var datos = g.getImageData(0, 0, W, H).data;
        function lum(x, y) { var i = (Math.round(y) * W + Math.round(x)) * 4; return (datos[i] + datos[i + 1] + datos[i + 2]) / 3; }
        // casillas blancas: se busca una línea de la celda sin texto (un poco arriba del centro) con tramos blancos anchos
        function celdas(yc) {
          var mejor = [];
          for (var dy = Math.round(-0.023 * H); dy <= Math.round(-0.008 * H); dy++) {
            var y = Math.max(0, Math.min(H - 1, yc + dy)), runs = [], s = -1;
            for (var x = Math.round(0.05 * W); x < bar.bbox.x0; x++) {
              var ok = lum(x, y) > 240;
              if (ok && s < 0) s = x;
              if (!ok && s >= 0) { if (x - s > 0.035 * W) runs.push([s, x]); s = -1; }
            }
            if (runs.length > mejor.length) mejor = runs;
          }
          return mejor;
        }
        var ch = 0.046 * H, NUM = /^-?\d+(\.\d+)?$/;
        await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789.-' });
        async function leer(x0, x1, cy) {
          var sx = x0 + 2, sy = Math.max(0, Math.round(cy - ch / 2) + 2), sw = Math.max(1, x1 - x0 - 4), sh = Math.max(1, Math.min(H - sy, Math.round(ch) - 4));
          var c2 = doc.createElement('canvas'); c2.width = sw * 3; c2.height = sh * 3;
          var g2 = c2.getContext('2d', { willReadFrequently: true }); g2.drawImage(cv, sx, sy, sw, sh, 0, 0, c2.width, c2.height);
          var im2 = g2.getImageData(0, 0, c2.width, c2.height), d2 = im2.data;
          for (var j = 0; j < d2.length; j += 4) { var gr = (d2[j] + d2[j + 1] + d2[j + 2]) / 3; d2[j] = d2[j + 1] = d2[j + 2] = gr; }
          g2.putImageData(im2, 0, 0);
          var tx = String((await w.recognize(c2)).data.text || '').trim();
          return NUM.test(tx) ? tx : '';
        }
        var yc = (bar.bbox.y0 + bar.bbox.y1) / 2, paso = 0.053 * H, i, cs;
        cs = celdas(yc); for (i = 0; i < cs.length; i++) res.p.push(await leer(cs[i][0], cs[i][1], yc));
        cs = celdas(yc + paso); for (i = 0; i < cs.length; i++) res.t.push(await leer(cs[i][0], cs[i][1], yc + paso));
        return res;
      } finally { try { await w.terminate(); } catch (e) { /* nada */ } }
    }
    // pantalla Arburg 1.8.2: primera fila «Tiempo restante de enfriamiento» → la casilla blanca de más a la derecha de esa fila
    async function leerEnfriamiento182(blob) {
      var T = await cargarOcr();
      var w = await T.createWorker('eng');
      try {
        var url = global.URL.createObjectURL(blob), img;
        try {
          img = await new Promise(function (ok, no) { var im = new global.Image(); im.onload = function () { ok(im); }; im.onerror = function () { no(new Error('imagen no válida')); }; im.src = url; });
        } finally { global.URL.revokeObjectURL(url); }
        var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
        var cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
        var g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0);
        await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' });
        var r = await w.recognize(cv), texto = r.data.text || '', res = { texto: texto, arburg: /arburg/i.test(texto), valor: '', W: W, H: H, palabras: (r.data.words || []).map(function (q) { return { t: q.text, x0: q.bbox.x0, y0: q.bbox.y0, x1: q.bbox.x1, y1: q.bbox.y1 }; }) };
        if (!res.arburg) return res;
        var lb = null;
        (r.data.words || []).forEach(function (q) { if (!lb && /enfriamiento|cooling|k(ü|u)hl/i.test(String(q.text || ''))) lb = q; });
        if (!lb) return res;
        var datos = g.getImageData(0, 0, W, H).data;
        function lum(x, y) { var i = (Math.round(y) * W + Math.round(x)) * 4; return (datos[i] + datos[i + 1] + datos[i + 2]) / 3; }
        var yc = (lb.bbox.y0 + lb.bbox.y1) / 2, mejor = [];
        for (var dy = Math.round(-0.023 * H); dy <= Math.round(-0.008 * H); dy++) {
          var y = Math.max(0, Math.min(H - 1, yc + dy)), runs = [], s0 = -1;
          for (var x = lb.bbox.x1; x < 0.93 * W; x++) {
            var ok = lum(x, y) > 240;
            if (ok && s0 < 0) s0 = x;
            if (!ok && s0 >= 0) { if (x - s0 > 0.035 * W) runs.push([s0, x]); s0 = -1; }
          }
          if (runs.length > mejor.length) mejor = runs;
        }
        if (!mejor.length) return res;
        var c0 = mejor[mejor.length - 1], ch = 0.046 * H;
        var sx = c0[0] + 2, sy = Math.max(0, Math.round(yc - ch / 2) + 2), sw = Math.max(1, c0[1] - c0[0] - 4), sh = Math.max(1, Math.min(H - sy, Math.round(ch) - 4));
        var c2 = doc.createElement('canvas'); c2.width = sw * 3; c2.height = sh * 3;
        var g2 = c2.getContext('2d', { willReadFrequently: true }); g2.drawImage(cv, sx, sy, sw, sh, 0, 0, c2.width, c2.height);
        var im2 = g2.getImageData(0, 0, c2.width, c2.height), d2 = im2.data;
        for (var j = 0; j < d2.length; j += 4) { var gr = (d2[j] + d2[j + 1] + d2[j + 2]) / 3; d2[j] = d2[j + 1] = d2[j + 2] = gr; }
        g2.putImageData(im2, 0, 0);
        await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789.-' });
        var tx = String((await w.recognize(c2)).data.text || '').trim();
        if (/^\d+(\.\d+)?$/.test(tx)) res.valor = tx;
        return res;
      } finally { try { await w.terminate(); } catch (e) { /* nada */ } }
    }
    async function leerCeldas172(blob) {
      var T = await cargarOcr();
      var w = await T.createWorker('eng');
      try {
        var url = global.URL.createObjectURL(blob), img;
        try {
          img = await new Promise(function (ok, no) { var im = new global.Image(); im.onload = function () { ok(im); }; im.onerror = function () { no(new Error('imagen no válida')); }; im.src = url; });
        } finally { global.URL.revokeObjectURL(url); }
        var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
        var cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
        var g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0);
        await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' });
        var r = await w.recognize(cv);
        var texto = r.data.text || '', res = { texto: texto, arburg: /arburg/i.test(texto), Q: [], p: [], V: [], t: '' };
        if (!res.arburg) return res;
        var pal = (r.data.words || []).map(function (q) { return { t: String(q.text || ''), x0: q.bbox.x0, y0: q.bbox.y0, x1: q.bbox.x1, y1: q.bbox.y1 }; });
        var bar = null;
        pal.forEach(function (q) { if (/bar\b/i.test(q.t) && q.y0 > 0.4 * H && (!bar || q.y0 > bar.y0)) bar = q; });
        if (!bar) return res;
        var yc = (bar.y0 + bar.y1) / 2, h = bar.y1 - bar.y0;
        var fila = pal.filter(function (q) { return /\d/.test(q.t) && Math.abs((q.y0 + q.y1) / 2 - yc) < h && q.x1 < bar.x0; }).sort(function (a, b) { return a.x0 - b.x0; });
        if (!fila.length) return res;
        var datos = g.getImageData(0, 0, W, H).data;
        function lum(x, y) { x = Math.max(0, Math.min(W - 1, Math.round(x))); y = Math.max(0, Math.min(H - 1, Math.round(y))); var i = (y * W + x) * 4; return (datos[i] + datos[i + 1] + datos[i + 2]) / 3; }
        var etapas = fila.filter(function (q) { return lum(q.x0 - 3, q.y0 - 1) > 240; }).sort(function (a, b) { return b.x0 - a.x0; });
        var izq = fila[0];
        var paso = 0.056 * H, pasoV = 0.061 * H, cw = 0.06 * W, ch = 0.048 * H;
        var NUM = /^-?\d+(\.\d+)?$/;
        async function leerCasilla(cx, cy, ks) {
          for (var i = 0; i < ks.length; i++) {
            var yy = cy + ch * ks[i];
            var sx = Math.max(0, Math.round(cx - cw / 2) + 3), sy = Math.max(0, Math.round(yy - ch / 2) + 3);
            var sw = Math.max(1, Math.min(W - sx, Math.round(cw) - 6)), sh = Math.max(1, Math.min(H - sy, Math.round(ch) - 6));
            var c2 = doc.createElement('canvas'); c2.width = sw * 3; c2.height = sh * 3;
            var g2 = c2.getContext('2d', { willReadFrequently: true });
            g2.imageSmoothingEnabled = true; g2.drawImage(cv, sx, sy, sw, sh, 0, 0, c2.width, c2.height);
            var im2 = g2.getImageData(0, 0, c2.width, c2.height), d2 = im2.data, suma = 0, n = d2.length / 4, j;
            for (j = 0; j < d2.length; j += 4) { var gr = (d2[j] + d2[j + 1] + d2[j + 2]) / 3; d2[j] = d2[j + 1] = d2[j + 2] = gr; suma += gr; }
            if (suma / n < 128) for (j = 0; j < d2.length; j += 4) { d2[j] = d2[j + 1] = d2[j + 2] = 255 - d2[j]; }
            g2.putImageData(im2, 0, 0);
            var rr = await w.recognize(c2), tx = String(rr.data.text || '').trim();
            if (NUM.test(tx)) return tx;
          }
          return '';
        }
        await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789.-' });
        var K = [0, -0.1, -0.3, 0.1];
        for (var e = 0; e < etapas.length; e++) {
          var cx = (etapas[e].x0 + etapas[e].x1) / 2;
          res.Q.push(await leerCasilla(cx, yc - paso, K));
          var vp = await leerCasilla(cx, yc, K);
          if (!vp) { var sp = etapas[e].t.replace(/[^0-9.\-]/g, ''); vp = NUM.test(sp) ? sp : ''; }
          res.p.push(vp);
          res.V.push(await leerCasilla(cx, yc + pasoV, K));
        }
        res.t = await leerCasilla((izq.x0 + izq.x1) / 2, yc - paso, [-0.1, 0, -0.3, 0.1]);
        res.transf = await leerCasilla((izq.x0 + izq.x1) / 2, yc + pasoV, [-0.1, 0.1, 0, -0.3]);   // 3.ª fila (V), primera columna = transferencia
        return res;
      } finally { try { await w.terminate(); } catch (e) { /* nada */ } }
    }
    // foto de Validación (item 'su1') de este PN cuyo nombre cumple re; si hay varias, la de orden más alto
    function fotoValidacion(pn, re) {
      return new Promise(function (ok) {
        if (!global.indexedDB) { ok(null); return; }
        try {
          var q = global.indexedDB.open('ldp-validacion', 1);
          q.onupgradeneeded = function () {
            var d = q.result;
            if (!d.objectStoreNames.contains('archivos')) { var s = d.createObjectStore('archivos', { keyPath: 'id', autoIncrement: true }); s.createIndex('pn', 'pn', { unique: false }); }
            if (!d.objectStoreNames.contains('estado')) d.createObjectStore('estado');
          };
          q.onerror = function () { ok(null); };
          q.onsuccess = function () {
            var d = q.result;
            try {
              var g = d.transaction('archivos', 'readonly').objectStore('archivos').index('pn').getAll(Logica.claveDe(pn));
              g.onsuccess = function () {
                var rs = (g.result || []).filter(function (r) {
                  return r && r.blob && r.item === 'su1' && re.test(String(r.nombre || r.name || ''));
                });
                rs.sort(function (a, b) { return (Number(b.orden) || 0) - (Number(a.orden) || 0); });
                d.close(); ok(rs.length ? rs[0].blob : null);
              };
              g.onerror = function () { d.close(); ok(null); };
            } catch (e) { d.close(); ok(null); }
          };
        } catch (e) { ok(null); }
      });
    }
    function cargarLectorPdf() {
      if (!lectorPdf) {
        lectorPdf = import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs').then(function (lib) {
          lib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
          return lib;
        });
        lectorPdf.catch(function () { lectorPdf = null; });
      }
      return lectorPdf;
    }
    async function textoPdf(blob) {
      var lib = await cargarLectorPdf();
      var docPdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      try {
        var txt = '', n = Math.min(docPdf.numPages, 8);
        for (var i = 1; i <= n; i++) {
          var pag = await docPdf.getPage(i), tc = await pag.getTextContent();
          txt += tc.items.map(function (it) { return (it.str || '') + (it.hasEOL ? '\n' : ' '); }).join('') + '\n';
        }
        return txt;
      } finally { try { docPdf.destroy(); } catch (e) { /* nada */ } }
    }
    // todas las imágenes del item (p. ej. 'su5') de este PN, ordenadas por orden
    function fotosItem(pn, item, reNombre) {
      return new Promise(function (ok) {
        if (!global.indexedDB) { ok([]); return; }
        try {
          var q = global.indexedDB.open('ldp-validacion', 1);
          q.onupgradeneeded = function () {
            var d = q.result;
            if (!d.objectStoreNames.contains('archivos')) { var s = d.createObjectStore('archivos', { keyPath: 'id', autoIncrement: true }); s.createIndex('pn', 'pn', { unique: false }); }
            if (!d.objectStoreNames.contains('estado')) d.createObjectStore('estado');
          };
          q.onerror = function () { ok([]); };
          q.onsuccess = function () {
            var d = q.result;
            try {
              var g = d.transaction('archivos', 'readonly').objectStore('archivos').index('pn').getAll(Logica.claveDe(pn));
              g.onsuccess = function () {
                var rs = (g.result || []).filter(function (r) {
                  return r && r.blob && r.item === item && (/^image\//i.test(String(r.tipo || r.blob.type || '')) || /\.(jpe?g|png)$/i.test(String(r.nombre || r.name || '')));
                });
                if (reNombre) { var fr = rs.filter(function (r) { return reNombre.test(String(r.nombre || r.name || '')); }); if (fr.length) rs = fr; }
                rs.sort(function (a, b) { return (Number(a.orden) || 0) - (Number(b.orden) || 0); });
                d.close(); ok(rs.map(function (r) { return r.blob; }));
              };
              g.onerror = function () { d.close(); ok([]); };
            } catch (e) { d.close(); ok([]); }
          };
        } catch (e) { ok([]); }
      });
    }
    // lectura de fotos con Gemini: dos lecturas con modelos distintos (2.5 Pro y 2.5 Flash, gratis), dejándolos pensar
    async function geminiDoble(partes, instr) {
      var a = app.parsearJSON(await app.gemini(partes, instr, { temperature: 0, responseMimeType: 'application/json', modelo: 'gemini-2.5-pro' }));
      var b = null;
      try { b = app.parsearJSON(await app.gemini(partes, instr, { temperature: 0, responseMimeType: 'application/json', modelo: 'gemini-2.5-flash' })); } catch (e) { b = null; }
      return [a, b];
    }
    function marcarRevisar(id, txt) { valores.__revisar = valores.__revisar || {}; valores.__revisar[id] = txt; }
    // nombres de los archivos de un item de Fotos y ZIP (solo lectura), del más nuevo al más viejo
    function nombresItem(pn, item) {
      return new Promise(function (ok) {
        if (!global.indexedDB) { ok([]); return; }
        try {
          var q = global.indexedDB.open('ldp-validacion', 1);
          q.onupgradeneeded = function () {
            var d = q.result;
            if (!d.objectStoreNames.contains('archivos')) { var s = d.createObjectStore('archivos', { keyPath: 'id', autoIncrement: true }); s.createIndex('pn', 'pn', { unique: false }); }
            if (!d.objectStoreNames.contains('estado')) d.createObjectStore('estado');
          };
          q.onerror = function () { ok([]); };
          q.onsuccess = function () {
            var d = q.result;
            try {
              var g = d.transaction('archivos', 'readonly').objectStore('archivos').index('pn').getAll(Logica.claveDe(pn));
              g.onsuccess = function () {
                var rs = (g.result || []).filter(function (r) { return r && r.item === item; });
                rs.sort(function (a, b) { return (Number(b.orden) || 0) - (Number(a.orden) || 0); });
                d.close(); ok(rs.map(function (r) { return String(r.nombre || r.name || ''); }));
              };
              g.onerror = function () { d.close(); ok([]); };
            } catch (e) { d.close(); ok([]); }
          };
        } catch (e) { ok([]); }
      });
    }
    function reducirImagen(blob) {
      return Promise.resolve().then(function () { return global.createImageBitmap(blob); }).then(function (bm) {
        var k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), c = doc.createElement('canvas');
        c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height);
        if (bm.close) bm.close();
        return new Promise(function (ok) { c.toBlob(function (b) { ok(b || blob); }, 'image/jpeg', 0.85); });
      }).catch(function () { return blob; });
    }
    function tiemposAuto() { try { var l = JSON.parse(global.localStorage.getItem('ldp-auto-ms') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
    function textoEstimado() { var e = Logica.estimadoAuto(tiemposAuto()); return e ? 'Tiempo estimado: ~' + Logica.textoDuracion(e) : ''; }
    function ponerTiempo(txt) { var e = doc.getElementById('su-tiempo'); if (e) e.textContent = txt; }
    function estadoAuto(txt) { resumenAuto = txt; var e = doc.getElementById('su-res'); if (e) e.textContent = txt; }
    async function autocompletar(btn) {
      if (autoOcupado) return;
      autoOcupado = true; btn.disabled = true;
      var t0 = Date.now(), est0 = Logica.estimadoAuto(tiemposAuto()), terminoBien = false;
      var reloj = global.setInterval(function () { ponerTiempo('Lleva ' + Logica.textoDuracion(Date.now() - t0) + (est0 ? ' de ~' + Logica.textoDuracion(est0) : '')); }, 1000);
      var mio = tok, pn = pnAct, acum = {}, avisos = [], pnProto = '';
      var limpiaC = Logica.quitarLineaCaja(valores); if (limpiaC.cambio) { valores = limpiaC.valores; programarGuardado(); }
      try {
        estadoAuto('Buscando datos del protocolo, la Agenda y el Road map…');
        // Fuente 1: directo, sin IA
        try {
          var ficha = global.Protocolo && global.Protocolo.fichaPara ? await global.Protocolo.fichaPara(pn) : null;
          if (mio !== tok) return;
          // código del producto: el que la app puso al abrir (el número de parte tal cual) lo reemplaza el del protocolo
          var mf = ficha ? Logica.mapearFicha(ficha) : {};
          pnProto = mf.F8 || '';
          var sgF8 = valores.__sugeridos && valores.__sugeridos.F8;
          // código del producto (regla de Miguel): el número de parte del PROTOCOLO + el sufijo que diga el usuario (se pregunta una vez por hoja)
          if (mf.F8) {
            var sgF = valores.__sugeridos && valores.__sugeridos.F8;
            if (!llena(valores.F8) || sgF || String(valores.F8).trim().toUpperCase() === String(pnAct || '').trim().toUpperCase()) {
              var suf = valores.__sufijoPN;
              if (typeof suf !== 'string' && global.prompt) {
                var r0 = global.prompt('El número de parte del protocolo es ' + mf.F8 + '.\n¿Lleva un sufijo después (por ejemplo -R1)? Escríbalo, o déjelo vacío si no lleva.', Logica.sufijoSugerido(pnAct, mf.F8));
                if (r0 != null) { suf = String(r0).trim(); valores.__sufijoPN = suf; }
              }
              delete valores.F8; if (sgF) delete valores.__sugeridos.F8;
              mf.F8 = Logica.unirSufijo(mf.F8, typeof suf === 'string' ? suf : '');
            } else delete mf.F8;
          }
          if (ficha) aplicar(Logica.combinar(valores, mf, 'del protocolo'), acum);
        } catch (e) { /* sin protocolo */ }
        if (!llena(valores.F11)) aplicar(Logica.combinar(valores, { F11: Logica.hoyIso() }, 'fecha de hoy'), acum);
        if (!llena(valores.F8) || (String(valores.F8).trim() === String(pnAct || '').trim() && !(valores.__sugeridos && valores.__sugeridos.F8))) {
          delete valores.F8;
          aplicar(Logica.combinar(valores, { F8: String(pnAct || '').trim().toUpperCase() }, 'del número de parte'), acum);
        }
        // Fuente 1m: código de la guía de trabajo (Q17) desde el nombre del archivo en «Guía de trabajo» de Fotos y ZIP
        try {
          if (!llena(valores.Q17)) {
            var nGuia = await nombresItem(pn, 'guia');
            if (mio !== tok) return;
            var cGuia = '';
            for (var ig = 0; ig < nGuia.length && !cGuia; ig++) cGuia = Logica.codigoGuia(nGuia[ig]);
            if (cGuia) aplicar(Logica.combinar(valores, { Q17: cGuia }, 'del archivo de la guía de trabajo'), acum);
            else if (!nGuia.length) avisos.push('No hay archivo en «Guía de trabajo» de Fotos y ZIP para el código de la guía.');
          }
        } catch (e) { /* sin guía */ }
        // regla de Miguel: el número de parte de la guía (nombre del archivo) y del plano tiene que coincidir con el del protocolo, sin sufijo
        try {
          if (pnProto) {
            var nG2 = await nombresItem(pn, 'guia');
            if (mio !== tok) return;
            var aG = Logica.revisarPN(pnProto, 'de la guía de trabajo', nG2.map(function (n) { return Logica.productoGuia(n); }));
            var aP = Logica.revisarPN(pnProto, 'del plano', valores.__pnPlano || []);
            var malPN = [aG, aP].filter(Boolean);
            if (malPN.length) { avisos.unshift(malPN.join(' ')); marcarRevisar('F8', malPN.join(' ')); }
          }
        } catch (e) { /* sin guía */ }
        // Fuente 1a: equipos que enfrían las partes auxiliares móvil y fija = agua del chiller que alimenta las TCU: 15 °C por defecto (regla de Miguel)
        aplicar(Logica.combinar(valores, { H130: '15', I130: '2', J130: '2', H131: '15', I131: '2', J131: '2' }, 'valor por defecto (agua del chiller)'), acum);
        // Fuente 1b: temperatura y tiempo de secado desde el PDF de la ficha técnica (sin IA)
        try {
          if (!llena(valores.I20) && !llena(valores.J20) && (!llena(valores.F21) || !llena(valores.F22))) {
            estadoAuto('Buscando temperatura y tiempo de secado en la ficha técnica…');
            var pdfs = await pdfsValidacion(pn);
            if (mio !== tok) return;
            if (!pdfs.length) avisos.push('No hay ficha técnica (PDF) en la carpeta «Datasheet de resina» de Fotos y ZIP.');
            else {
              var hallado = false, lectorOk = true;
              for (var ip = 0; ip < pdfs.length && ip < 4 && !hallado; ip++) {
                var txtPdf = '';
                try { txtPdf = await textoPdf(pdfs[ip]); } catch (e) { if (!lectorPdf) lectorOk = false; txtPdf = ''; }
                if (mio !== tok) return;
                var sec = Logica.leerSecado(txtPdf);
                if (sec.F21 || sec.F22) { if (!llena(valores.H20)) sec.H20 = 'X'; aplicar(Logica.combinar(valores, sec, 'de la ficha técnica'), acum); hallado = true; }
              }
              if (!hallado) avisos.push(lectorOk ? 'La ficha técnica no trae «Drying Temperature / Temperatura de secado» como texto (puede ser escaneada): llene esas casillas a mano.' : 'No se pudo abrir el lector de PDF (revise el internet).');
            }
          }
        } catch (e) { /* sin ficha técnica */ }
        // Fuente 1c: pantalla Arburg 1.7.2 por casillas: velocidades V1-V3 y presión máxima (fila p, etapa 1) = Límite de presión (K79)
        var pViejo172 = '';
        try {
          if (!llena(valores.K79) || !llena(valores.C79) || !llena(valores.G79) || !llena(valores.G82) || !llena(valores.G86) || !llena(valores.G90) || !llena(valores.G93) || (valores.__sugeridos && valores.__sugeridos.G93 === 'de la pantalla 1.7.2') || /^\d{4,6}$/.test(String(valores.C79).trim())) {
            var foto = await fotoValidacion(pn, /^1\.7\.2(?:[-.]|$)/i);
            if (mio !== tok) return;
            if (foto) {
              estadoAuto('Leyendo la pantalla 1.7.2…');
              try {
                var d172 = await leerCeldas172(foto);
                if (mio !== tok) return;
                if (!d172.arburg) avisos.push('La foto 1.7.2 no parece una pantalla Arburg; no se leyó.');
                else {
                  valores.__marca = 'arburg';
                  valores.__unidades = valores.__unidades || {}; valores.__unidades.B78 = 'bar'; valores.__unidades.F78 = 'cm³/s';
                  var pr172 = Logica.propuestas172(d172); delete pr172.G90;   // el tiempo de inyección sale de la 2.3.7 (t4018)
                  if (!pr172.C79) {
                    var p172 = Logica.leerPresion172(d172.texto);   // respaldo: solo el texto
                    if (p172.C79) pr172.C79 = p172.C79;
                  }
                  // versiones anteriores la ponían convertida a psi (1900 bar → 27557): se corrige solo ese valor
                  pViejo172 = pr172.C79 || '';
                  if (pr172.C79) pr172.K79 = pr172.C79;
                  // transferencia = fila V, casilla blanca de más a la izquierda (el ajuste, p. ej. 25.00), no la verde del valor real
                  var vIzq = (d172.V || []).filter(function (v) { return /^\d+(\.\d+)?$/.test(String(v)); });
                  vIzq = vIzq.length ? vIzq[vIzq.length - 1] : '';
                  if (vIzq) {
                    // versiones anteriores ponían el valor real (casilla verde): se corrige solo ese valor
                    if (d172.transf && String(valores.G93 == null ? '' : valores.G93).trim() === d172.transf && d172.transf !== vIzq) delete valores.G93;
                    pr172.G93 = vIzq; valores.__unidades.F91 = 'cm³';
                  }
                  delete pr172.C79;   // la presión de inyección sale de la 2.3.7 (p4055)
                  valores.__unidades.J78 = 'bar';
                  aplicar(Logica.combinar(valores, pr172, 'de la pantalla 1.7.2'), acum);
                  if (!pr172.K79) avisos.push('Se leyó la foto 1.7.2 pero no se encontró la fila de presión (p … bar): llene el límite de presión a mano.');
                }
              } catch (e) { if (mio !== tok) return; avisos.push('No se pudo leer la pantalla 1.7.2: ' + (e && e.message || e) + ' (la primera vez se necesita internet).'); }
            } else avisos.push('No hay foto «1.7.2» en «1. Máquina» de Fotos y ZIP para este número de parte (use «Verificar y nombrar» para nombrarla).');
          }
        } catch (e) { /* sin foto */ }
        // Fuente 1d: pantalla Arburg 2.3.7: tiempo de inyección (G90) = t4018 (valor que más se repite); presión de inyección (C79) = último valor de p4055
        try {
          if (!llena(valores.G90) || !llena(valores.C79) || !llena(valores.K91) || (pViejo172 && llena(valores.C79))) {
            var f237 = await fotoValidacion(pn, /^2\.3\.7(?:[-.]|$)/i);
            if (mio !== tok) return;
            if (f237) {
              estadoAuto('Leyendo la pantalla 2.3.7…');
              try {
                var od237 = await ocrDatos(f237);
                if (mio !== tok) return;
                if (!/arburg/i.test(od237.texto)) avisos.push('La foto 2.3.7 no parece una pantalla Arburg; no se leyó.');
                else {
                  valores.__marca = 'arburg';
                  var t237 = Logica.leerT4018(od237.palabras);
                  if (t237.G90) aplicar(Logica.combinar(valores, t237, 'de la pantalla 2.3.7'), acum);
                  var k237 = Logica.leerT4012(od237.palabras);
                  if (k237.K91) aplicar(Logica.combinar(valores, k237, 'de la pantalla 2.3.7'), acum);
                  else if (!llena(valores.K91)) avisos.push('Se leyó la foto 2.3.7 pero no se encontró la columna t4012: llene el ciclo del proceso a mano.');
                  var c237 = Logica.leerP4055(od237.palabras);
                  if (c237.C79) {
                    // versiones anteriores ponían en P1 la presión máxima de la 1.7.2 (1900, o 27557 en psi): se corrige solo ese valor
                    var cv = String(valores.C79 == null ? '' : valores.C79).trim();
                    if (pViejo172 && (cv === pViejo172 || cv === String(Math.round(+pViejo172 * 14.5038)))) delete valores.C79;
                    valores.__unidades = valores.__unidades || {}; valores.__unidades.B78 = 'bar';
                    aplicar(Logica.combinar(valores, c237, 'de la pantalla 2.3.7'), acum);
                  } else if (!llena(valores.C79)) avisos.push('Se leyó la foto 2.3.7 pero no se encontró la columna p4055: llene la presión de inyección a mano.');
                  else avisos.push('Se leyó la foto 2.3.7 pero no se encontró la columna t4018: llene el tiempo de inyección a mano.');
                }
              } catch (e) { if (mio !== tok) return; avisos.push('No se pudo leer la pantalla 2.3.7: ' + (e && e.message || e) + ' (la primera vez se necesita internet).'); }
            } else avisos.push('No hay foto «2.3.7» en «1. Máquina» de Fotos y ZIP para el tiempo de inyección.');
          }
        } catch (e) { /* sin foto */ }
        // Fuente 1e: temperaturas del cañón (K81-K87 y ±) desde la pantalla Arburg 1.9.2
        try {
          if (['K81', 'K82', 'K83', 'K84', 'K85', 'K86', 'K87'].some(function (c) { return !llena(valores[c]); })) {
            var f192 = await fotoValidacion(pn, /^1\.9\.2(?:[-.]|$)/i);
            if (mio !== tok) return;
            if (f192) {
              estadoAuto('Leyendo la pantalla 1.9.2…');
              try {
                var od192 = await ocrDatos(f192);
                if (mio !== tok) return;
                if (!/arburg/i.test(od192.texto)) avisos.push('La foto 1.9.2 no parece una pantalla Arburg; no se leyó.');
                else {
                  valores.__marca = 'arburg';
                  var t192 = Logica.leerTemps192(od192.palabras), u192 = t192.unidad; delete t192.unidad;
                  if (t192.K81) {
                    valores.__unidades = valores.__unidades || {}; valores.__unidades.J80 = u192;
                    aplicar(Logica.combinar(valores, t192, 'de la pantalla 1.9.2'), acum);
                  } else avisos.push('Se leyó la foto 1.9.2 pero no se encontraron las temperaturas del cañón: llénelas a mano.');
                }
              } catch (e) { if (mio !== tok) return; avisos.push('No se pudo leer la pantalla 1.9.2: ' + (e && e.message || e) + ' (la primera vez se necesita internet).'); }
            } else avisos.push('No hay foto «1.9.2» en «1. Máquina» de Fotos y ZIP para las temperaturas del cañón.');
          }
        } catch (e) { /* sin foto */ }
        // Fuente 1g: presiones y tiempos de empaque (C87-C89, C91-C93) desde la pantalla Arburg 1.7.3
        try {
          if (['C87', 'C88', 'C89', 'C91', 'C92', 'C93'].some(function (c) { return !llena(valores[c]); })) {
            var f173 = await fotoValidacion(pn, /^1\.7\.3(?:[-.]|$)/i);
            if (mio !== tok) return;
            if (f173) {
              estadoAuto('Leyendo la pantalla 1.7.3…');
              try {
                var d173 = await leerCeldas173(f173);
                if (mio !== tok) return;
                if (!d173.arburg) avisos.push('La foto 1.7.3 no parece una pantalla Arburg; no se leyó.');
                else {
                  valores.__marca = 'arburg';
                  var pr173 = Logica.propuestas173(d173);
                  if (Object.keys(pr173).length) {
                    valores.__unidades = valores.__unidades || {}; valores.__unidades.B86 = 'bar';
                    aplicar(Logica.combinar(valores, pr173, 'de la pantalla 1.7.3'), acum);
                  } else avisos.push('Se leyó la foto 1.7.3 pero no se encontraron las presiones ni los tiempos de empaque: llénelos a mano.');
                }
              } catch (e) { if (mio !== tok) return; avisos.push('No se pudo leer la pantalla 1.7.3: ' + (e && e.message || e) + ' (la primera vez se necesita internet).'); }
            } else avisos.push('No hay foto «1.7.3» en «1. Máquina» de Fotos y ZIP para el empaque.');
          }
        } catch (e) { /* sin foto */ }
        // Fuente 1k: presión de cierre (K93) desde la pantalla Arburg 1.4.2
        try {
          if (!llena(valores.K93)) {
            var f142 = await fotoValidacion(pn, /^1\.4\.2(?:[-.]|$)/i);
            if (mio !== tok) return;
            if (f142) {
              estadoAuto('Leyendo la pantalla 1.4.2…');
              try {
                var od142 = await ocrDatos(f142);
                if (mio !== tok) return;
                if (!/arburg/i.test(od142.texto)) avisos.push('La foto 1.4.2 no parece una pantalla Arburg; no se leyó.');
                else {
                  valores.__marca = 'arburg';
                  var dim142 = await new Promise(function (ok) { var u = global.URL.createObjectURL(f142), im = new global.Image(); im.onload = function () { global.URL.revokeObjectURL(u); ok({ W: im.naturalWidth, H: im.naturalHeight }); }; im.onerror = function () { global.URL.revokeObjectURL(u); ok({ W: 962, H: 770 }); }; im.src = u; });
                  var c142 = Logica.leerCierre142(od142.palabras, dim142.W, dim142.H);
                  if (c142.K93) {
                    valores.__unidades = valores.__unidades || {}; valores.__unidades.J92 = c142.unidad;
                    aplicar(Logica.combinar(valores, { K93: c142.K93 }, 'de la pantalla 1.4.2'), acum);
                  } else avisos.push('Se leyó la foto 1.4.2 pero no se encontró la fuerza de cierre: llénela a mano.');
                }
              } catch (e) { if (mio !== tok) return; avisos.push('No se pudo leer la pantalla 1.4.2: ' + (e && e.message || e) + ' (la primera vez se necesita internet).'); }
            } else avisos.push('No hay foto «1.4.2» en «1. Máquina» de Fotos y ZIP para la presión de cierre.');
          }
        } catch (e) { /* sin foto */ }
        // Fuente 1n: nombre con que se guardó el programa en la máquina (F14) desde la pantalla Arburg 3.1.2
        try {
          if (!llena(valores.F14)) {
            var f312 = await fotoValidacion(pn, /^3\.1\.2(?:[-.]|$)/i);
            if (mio !== tok) return;
            if (f312) {
              estadoAuto('Leyendo la pantalla 3.1.2…');
              try {
                var od312 = await ocrDatos(f312);
                if (mio !== tok) return;
                var g312 = Logica.nombreGuardado(od312.texto, pnProto || valores.F8 || pnAct);
                if (g312) aplicar(Logica.combinar(valores, { F14: g312 }, 'de la pantalla 3.1.2'), acum);
                else avisos.push('Se leyó la foto 3.1.2 pero no se encontró el número de parte del protocolo: llene «Guardado en máquina con el nombre» a mano.');
              } catch (e) { if (mio !== tok) return; avisos.push('No se pudo leer la pantalla 3.1.2: ' + (e && e.message || e) + ' (la primera vez se necesita internet).'); }
            } else avisos.push('No hay foto «3.1.2» en «1. Máquina» de Fotos y ZIP para el nombre del programa en la máquina.');
          }
        } catch (e) { /* sin foto */ }
        // Fuente 1l: cojín (H132) desde la pantalla Arburg 2.3.9, columna V4062, última fila de producción
        try {
          if (!llena(valores.H132)) {
            var f239 = await fotoValidacion(pn, /^2\.3\.9(?:[-.]|$)/i);
            if (mio !== tok) return;
            if (f239) {
              estadoAuto('Leyendo la pantalla 2.3.9…');
              try {
                var od239 = await ocrDatos(f239);
                if (mio !== tok) return;
                if (!/arburg/i.test(od239.texto)) avisos.push('La foto 2.3.9 no parece una pantalla Arburg; no se leyó.');
                else {
                  valores.__marca = 'arburg';
                  var c239 = Logica.leerV4062(od239.palabras);
                  if (c239.H132) { valores.__unidades = valores.__unidades || {}; valores.__unidades.A132 = 'cm³'; aplicar(Logica.combinar(valores, c239, 'de la pantalla 2.3.9'), acum); }
                  else avisos.push('Se leyó la foto 2.3.9 pero no se encontró la columna V4062: llene el cojín a mano.');
                }
              } catch (e) { if (mio !== tok) return; avisos.push('No se pudo leer la pantalla 2.3.9: ' + (e && e.message || e) + ' (la primera vez se necesita internet).'); }
            } else avisos.push('No hay foto «2.3.9» en «1. Máquina» de Fotos y ZIP para el cojín.');
          }
        } catch (e) { /* sin foto */ }
        // Fuente 1h: tiempo de enfriamiento (K89) desde la pantalla Arburg 1.8.2, primera fila
        try {
          if (!llena(valores.K89) || !llena(valores.H129)) {
            var f182 = await fotoValidacion(pn, /^1\.8\.2(?:[-.]|$)/i);
            if (mio !== tok) return;
            if (f182) {
              estadoAuto('Leyendo la pantalla 1.8.2…');
              try {
                var d182 = await leerEnfriamiento182(f182);
                if (mio !== tok) return;
                if (!d182.arburg) avisos.push('La foto 1.8.2 no parece una pantalla Arburg; no se leyó.');
                else {
                  valores.__marca = 'arburg';
                  if (d182.valor) aplicar(Logica.combinar(valores, { K89: d182.valor }, 'de la pantalla 1.8.2'), acum);
                  var cp182 = Logica.leerContra182(d182.palabras, d182.W, d182.H);
                  if (cp182.H129) { valores.__unidades = valores.__unidades || {}; valores.__unidades.A129 = 'bar'; aplicar(Logica.combinar(valores, cp182, 'de la pantalla 1.8.2'), acum); }
                  else if (!llena(valores.H129)) avisos.push('Se leyó la foto 1.8.2 pero no se encontró la contrapresión: llénela a mano.');
                  else avisos.push('Se leyó la foto 1.8.2 pero no se encontró el tiempo de enfriamiento: llénelo a mano.');
                }
              } catch (e) { if (mio !== tok) return; avisos.push('No se pudo leer la pantalla 1.8.2: ' + (e && e.message || e) + ' (la primera vez se necesita internet).'); }
            } else avisos.push('No hay foto «1.8.2» en «1. Máquina» de Fotos y ZIP para el tiempo de enfriamiento.');
          }
        } catch (e) { /* sin foto */ }
        // Fuente 1i: temperatura de masa (H128) con Gemini, desde la foto del termómetro en «1. Máquina»
        try {
          if (!llena(valores.H128) && app && app.gemini) {
            var fMasa = await fotoValidacion(pn, /melt|masa|fundid/i);
            if (mio !== tok) return;
            if (fMasa) {
              estadoAuto('Leyendo la foto de la temperatura de masa…');
              try {
                var rbM = await reducirImagen(fMasa);
                var dM = await geminiDoble([{ mime: rbM.type || 'image/jpeg', blob: rbM }], Logica.INSTR_MASA);
                if (mio !== tok) return;
                var cmpM = Logica.dobleMasa(Logica.masaDeRespuesta(dM[0]), Logica.masaDeRespuesta(dM[1])), masa = cmpM.valor;
                if (cmpM.revisar) { marcarRevisar('H128', cmpM.revisar); avisos.push('Temperatura de masa: las dos lecturas no coinciden (' + cmpM.revisar + '); revísela.'); }
                if (masa) {
                  valores.__unidades = valores.__unidades || {}; valores.__unidades.A128 = masa.unidad;
                  aplicar(Logica.combinar(valores, { H128: masa.H128 }, 'de la foto del termómetro'), acum);
                } else if (!cmpM.revisar) avisos.push('No se pudo leer la temperatura de masa en la foto: llénela a mano.');
              } catch (e) {
                if (mio !== tok) return;
                var mM = (e && e.message) || String(e);
                avisos.push(mM.indexOf('Falta la llave') >= 0 ? 'No hay llave de Gemini en Ajustes para leer la temperatura de masa.' : 'No se pudo leer la temperatura de masa: ' + mM);
              }
            } else avisos.push('No hay foto de la temperatura de masa (nombre con «melt» o «masa») en «1. Máquina».');
          }
        } catch (e) { /* sin foto */ }
        // Fuente 1j: caja controladora del molde (C100-C106, E100-E103 en °F; Probe 12+ en valores.__zonasCaja) con Gemini, fotos de «2. Caja»
        try {
          if (!llena(valores.C100) && app && app.gemini) {
            var fotosCaja = await fotosItem(pn, 'su2', /temp|probe/i);
            if (mio !== tok) return;
            if (!fotosCaja.length) avisos.push('No hay fotos en «2. Caja» para las temperaturas de la caja controladora.');
            else {
              estadoAuto('Leyendo las fotos de la caja controladora…');
              try {
                var partesC = [];
                for (var ic = 0; ic < fotosCaja.length; ic++) { var rbC = await reducirImagen(fotosCaja[ic]); partesC.push({ mime: rbC.type || 'image/jpeg', blob: rbC }); }
                var dC = await geminiDoble(partesC, Logica.INSTR_CAJA);
                if (mio !== tok) return;
                var cmpC = Logica.dobleProbes(Logica.probesDeRespuesta(dC[0]), dC[1] ? Logica.probesDeRespuesta(dC[1]) : null), probes = cmpC.probes;
                var nRev = Object.keys(cmpC.revisar);
                nRev.forEach(function (n) { marcarRevisar(+n <= Logica.ZONAS_CAJA.length ? Logica.ZONAS_CAJA[n - 1] : 'Z' + n, cmpC.revisar[n]); });
                if (nRev.length) avisos.push('Caja controladora: ' + nRev.length + ' zona(s) con lecturas que no coinciden quedaron vacías y marcadas «revisar».');
                if (probes.length) {
                  valores.__probes = probes;
                  var pc = Logica.propuestasCaja(probes), zc = valores.__zonasCaja && typeof valores.__zonasCaja === 'object' ? valores.__zonasCaja : {}, sgZ = valores.__sugeridos || {}, fuenteZ = 'de las fotos de la caja controladora';
                  Object.keys(pc.extra).forEach(function (n) {
                    if (llena(zc[n])) return;
                    zc[n] = pc.extra[n]; sgZ['Z' + n] = fuenteZ; acum['Z' + n] = fuenteZ;
                  });
                  if (Object.keys(zc).length) valores.__zonasCaja = zc;
                  if (Object.keys(sgZ).length) valores.__sugeridos = sgZ;
                  aplicar(Logica.combinar(valores, pc.propuestas, 'de las fotos de la caja controladora'), acum);
                } else avisos.push('No se pudieron leer las temperaturas de la caja controladora: llénelas a mano.');
              } catch (e) {
                if (mio !== tok) return;
                var mC = (e && e.message) || String(e);
                avisos.push(mC.indexOf('Falta la llave') >= 0 ? 'No hay llave de Gemini en Ajustes para leer la caja controladora.' : 'No se pudo leer la caja controladora: ' + mC);
              }
            }
          }
        } catch (e) { /* sin fotos */ }
        // Fuente 1f: temperaturas de las TCU (P80/P81 y P84/P85) desde las fotos de «5. Calentador de agua», con Gemini
        try {
          if ((!llena(valores.P80) || !llena(valores.P84)) && app && app.gemini) {
            var fotosTcu = await fotosItem(pn, 'su5');
            if (mio !== tok) return;
            if (!fotosTcu.length) avisos.push('No hay fotos en «5. Calentador de agua» para las temperaturas de las TCU.');
            else {
              estadoAuto('Leyendo las fotos de las TCU…');
              try {
                var partesT = [];
                for (var it = 0; it < fotosTcu.length; it++) {
                  var rbT = await reducirImagen(fotosTcu[it]);
                  partesT.push({ mime: rbT.type || 'image/jpeg', blob: rbT });
                }
                var dT = await geminiDoble(partesT, Logica.INSTR_TCU);
                if (mio !== tok) return;
                var listaT = Logica.dobleTCU(Logica.tcusDeRespuesta(dT[0]), dT[1] ? Logica.tcusDeRespuesta(dT[1]) : null);
                var fI = valores.__tcuFija == null ? 0 : valores.__tcuFija, mI = valores.__tcuMovil == null ? 1 : valores.__tcuMovil;
                if (listaT[fI] && listaT[fI].dudoso) marcarRevisar('P80', listaT[fI].dudoso);
                if (listaT.length > 1 && listaT[mI] && listaT[mI].dudoso) marcarRevisar('P84', listaT[mI].dudoso);
                if (listaT.some(function (t) { return t.dudoso; })) avisos.push('TCU: alguna lectura no coincide; quedó marcada «revisar».');
                if (listaT.length) {
                  valores.__tcus = listaT;
                  aplicar(Logica.combinar(valores, Logica.propuestasTCU(valores), 'de las fotos de las TCU'), acum);
                } else avisos.push('No se pudieron leer las TCU en las fotos: llene las temperaturas a mano.');
              } catch (e) {
                if (mio !== tok) return;
                var mT = (e && e.message) || String(e);
                avisos.push(mT.indexOf('Falta la llave') >= 0 ? 'No hay llave de Gemini en Ajustes para leer las TCU.' : 'No se pudieron leer las TCU: ' + mT);
              }
            }
          }
        } catch (e) { /* sin fotos */ }
        try {
          if (!llena(valores.F7) && global.Agenda && global.Agenda.validacionPara) {
            var v = await global.Agenda.validacionPara(pn);
            if (mio !== tok) return;
            if (v && llena(v.cliente)) aplicar(Logica.combinar(valores, { F7: v.cliente }, 'de la Agenda'), acum);
          }
        } catch (e) { /* sin agenda */ }
        try {
          if (!llena(valores.P10) || !llena(valores.P11)) {
            var nc = await cavidadesRoadmap(pn);
            if (mio !== tok) return;
            if (nc) aplicar(Logica.combinar(valores, { P10: nc, P11: nc }, 'del Road map'), acum);
          }
        } catch (e) { /* sin road map */ }
        try {
          var baseEq = Logica.baseEquipos(await todasLasHojas());
          if (mio !== tok) return;
          Logica.EQUIPOS.forEach(function (q) {
            if (!q.datos.length || !llena(valores[q.celda])) return;
            var de = Logica.datosEquipo(baseEq, q.id, valores[q.celda], pn);
            if (de) aplicar(Logica.llenarDeEquipo(valores, q.id, de, 'de la base de equipos (otras hojas)'), acum);
          });
        } catch (e) { /* sin base de equipos */ }
        aplicar(Logica.combinar(valores, { F11: Logica.hoyIso() }, 'de hoy'), acum);
        if (mio !== tok) return;
        pintarConScroll();
        // Fuente 2: hojas del libro con Gemini (solo si quedan casillas vacías de proceso y equipos)
        if (Logica.celdasVacias(valores).length) {
          if (!app || !app.gemini || !app.paginasPN) avisos.push('Las hojas del libro no se pudieron leer en esta versión.');
          else {
            var paginas = [];
            try { paginas = await app.paginasPN(pn); } catch (e) { paginas = []; }
            if (mio !== tok) return;
            var ctx = Logica.armarContexto(paginas, 12);
            if (!ctx.imagenes.length && !ctx.textos.length) avisos.push('El libro de este número de parte no tiene capturas ni notas para leer.');
            else {
              var msg = 'Leyendo ' + ctx.nHojas + (ctx.nHojas === 1 ? ' hoja' : ' hojas') + ' del libro… puede tardar un minuto';
              estadoAuto(msg); toast(msg, 4000);
              try {
                var partes = [];
                for (var i = 0; i < ctx.imagenes.length; i++) {
                  var rb = await reducirImagen(ctx.imagenes[i].blob);
                  partes.push({ mime: rb.type || 'image/jpeg', blob: rb });
                }
                var instr = Logica.construirInstruccion(valores, ctx);
                var txt = await app.gemini(partes, instr, { temperature: 0.1, responseMimeType: 'application/json' });
                if (mio !== tok) return;
                var json = app.parsearJSON(txt);
                var fr = Logica.filtrarRespuesta(json, valores);
                aplicar(Logica.combinar(valores, fr.propuestas, 'de las hojas'), acum);
                if (fr.descartadas.length) avisos.push(fr.descartadas.length + ' dato(s) de las hojas se descartaron por no ser válidos.');
              } catch (e) {
                var m = (e && e.message) || String(e);
                avisos.push(m.indexOf('Falta la llave') >= 0 ? 'No hay llave de Gemini en Ajustes: solo se llenó lo del protocolo, la Agenda y el Road map.' : 'No se pudieron leer las hojas: ' + m);
              }
            }
          }
        }
        if (mio !== tok) return;
        pintarConScroll();
        var r = Logica.resumenAuto(acum) + (avisos.length ? ' ' + avisos.join(' ') : '');
        estadoAuto(r); toast(r, 7000); terminoBien = mio === tok;
      } catch (e) {
        toast('Autocompletar falló: ' + (e && e.message || e), 5000);
      } finally {
        autoOcupado = false; btn.disabled = false; global.clearInterval(reloj);
        var dur = Date.now() - t0;
        if (terminoBien && dur > 5000) { try { var l = tiemposAuto(); l.push(dur); global.localStorage.setItem('ldp-auto-ms', JSON.stringify(l.slice(-5))); } catch (e) { /* sin espacio */ } }
        ponerTiempo((terminoBien ? 'Tardó ' + Logica.textoDuracion(dur) + ' · ' : '') + textoEstimado());
      }
    }
    function quitarSugeridos() {
      var sg = valores.__sugeridos, n = 0;
      if (!sg) { toast('No hay casillas sugeridas'); return; }
      Object.keys(sg).forEach(function (k) {
        var mz = /^Z(\d+)$/.exec(k);   // zonas 12+ de la caja (solo de la app)
        if (mz) { if (valores.__zonasCaja) { delete valores.__zonasCaja[mz[1]]; if (!Object.keys(valores.__zonasCaja).length) delete valores.__zonasCaja; } } else delete valores[k];
        n++;
      });
      delete valores.__sugeridos;
      programarGuardado(); pintarConScroll();
      estadoAuto('Se vaciaron ' + n + (n === 1 ? ' casilla sugerida.' : ' casillas sugeridas.'));
    }
    function vaciarVerdesClick() {
      var prueba = Logica.vaciarVerdes(valores);
      if (!prueba.n) { toast('No hay casillas verdes llenas'); return; }
      if (!global.confirm('Se vaciarán ' + prueba.n + ' casillas verdes (lo que llena Autocompletar, también código y fecha) para probarlo. Queda una copia: con «Deshacer vaciado» vuelven los valores. ¿Seguir?')) return;
      valores = prueba.valores; programarGuardado(); pintarConScroll();
      estadoAuto('Se vaciaron ' + prueba.n + ' casillas verdes. Apriete Autocompletar para probar.');
    }
    function deshacerVaciadoClick() {
      var r = Logica.deshacerVaciado(valores);
      valores = r.valores; programarGuardado(); pintarConScroll();
      estadoAuto(r.n ? 'Se devolvieron ' + r.n + ' valores a las casillas que seguían vacías.' : 'No quedaba nada por devolver: Autocompletar ya las llenó.');
    }
    function pintarConScroll() { var y = cuerpo ? cuerpo.scrollTop : 0; pintar(); if (cuerpo) cuerpo.scrollTop = y; }

    /* ---- pantalla ---- */
    function pintar() {
      if (!raiz) return;
      setTimeout(aplicarBloqueos, 0);
      raiz.innerHTML = '';
      var cab = el('div', 'su-cab');
      var bAt = el('button', 'su-btn', '‹ Atrás'); bAt.type = 'button'; bAt.addEventListener('click', atras);
      var bD = el('button', 'su-btn az', 'Guardar y descargar Excel'); bD.type = 'button'; bD.addEventListener('click', function () { descargar(bD); });
      botonG = el('button', 'su-btn', ''); botonG.type = 'button'; botonG.setAttribute('aria-label', 'Guardar información'); botonG.addEventListener('click', guardarAhora); botonG.textContent = Logica.etiquetaGuardar(sucio, recienG);
      cab.appendChild(bAt); cab.appendChild(el('h2', '', 'Hoja de Set-Up · ' + pnAct)); cab.appendChild(botonG); cab.appendChild(bD);
      var bIm = el('button', 'su-btn', '🖼 Actualizar imagen para la Bitácora'); bIm.type = 'button'; bIm.addEventListener('click', function () { actualizarImagen(bIm); }); cab.appendChild(bIm);
      if (global.Secciones) cab.appendChild(global.Secciones.barra('setup', pnAct, cerrar, 'su-btn'));
      var nota = el('div', 'su-nota', 'Llene solo lo amarillo y lo rojo; lo demás queda igual que su formato.');
      var bar = el('div', 'su-auto');
      var bA = el('button', 'su-btn', 'Autocompletar'); bA.type = 'button'; bA.addEventListener('click', function () { autocompletar(bA); });
      var bQ = el('button', 'su-btn', 'Quitar sugeridos'); bQ.type = 'button'; bQ.addEventListener('click', quitarSugeridos);
      var bV = el('button', 'su-btn', 'Vaciar verdes (probar)'); bV.type = 'button'; bV.addEventListener('click', vaciarVerdesClick);
      var bDV = valores.__respaldoVerde ? el('button', 'su-btn', 'Deshacer vaciado') : null; if (bDV) { bDV.type = 'button'; bDV.addEventListener('click', deshacerVaciadoClick); }
      var rs = el('div', 'su-res', resumenAuto); rs.id = 'su-res';
      var tA = el('span', 'su-tiempo', autoOcupado ? '' : textoEstimado()); tA.id = 'su-tiempo';
      var bM = el('button', 'su-btn', '🏭 Equipos'); bM.type = 'button'; bM.addEventListener('click', verEquipos);
      bar.appendChild(bA); bar.appendChild(tA); bar.appendChild(bQ); bar.appendChild(bV); if (bDV) bar.appendChild(bDV); bar.appendChild(bM); bar.appendChild(rs);
      cuerpo = el('div', 'su-cuerpo');
      SECCIONES.forEach(function (s) {
        var g = el('div', s.titulo === 'Otros parámetros de proceso' ? 'su-grid su-grid3' : 'su-grid'), hay = false, esPeso = s.titulo === 'Peso de Piezas y coladas', visCav = esPeso ? Logica.cavidadesVisibles(valores) : null;
        CAMPOS.forEach(function (c) {
          if (c.seccion !== s.titulo) return;
          if (esPeso) { var ic = /^C(\d+)$/.test(c.celda || '') ? +c.celda.slice(1) - 110 : -1; if (ic < 0 || visCav.indexOf(ic) < 0) return; }
          var k = c.celda && Logica.traeDe(c.celda);
          if (k && Logica.TRAE[k].celdas[0] === c.celda) g.appendChild(campoTrae(k));
          if (k && !Logica.trae(valores, k)) return;
          g.appendChild(construirCampo(c)); hay = true;
        });
        if (s.titulo === 'Información sobre Expulsión') { g.appendChild(campoBarras()); hay = true; }
        if (s.titulo === 'Punta de máquina de inyección') { g.appendChild(campoImagenes()); hay = true; }
        if (!hay && !esPeso) return;
        cuerpo.appendChild(el('div', 'su-sec' + (s.oscuro ? ' osc' : ''), Logica.tituloVista(valores, s.titulo)));
        if (esPeso) {
          var letraCampo = el('div', 'su-campo'), letraLb = el('label', '', 'Letra de las cavidades (ej. J)'), letraIn = el('input', 'su-in');
          letraIn.id = 'su-letraCav'; letraLb.htmlFor = letraIn.id; letraIn.type = 'text'; letraIn.maxLength = 3; letraIn.setAttribute('autocomplete', 'off'); letraIn.setAttribute('autocapitalize', 'characters');
          letraIn.value = valores.__letraCav || '';
          letraIn.addEventListener('input', function () {
            var v = letraIn.value.replace(/\s+/g, '').toUpperCase();
            if (v !== letraIn.value) letraIn.value = v;
            if (v) valores.__letraCav = v; else delete valores.__letraCav;
            programarGuardado();
          });
          letraIn.addEventListener('change', function () { pintarConScroll(); });
          letraCampo.appendChild(letraLb); letraCampo.appendChild(letraIn); cuerpo.appendChild(letraCampo);
          if (!visCav.length) cuerpo.appendChild(el('div', 'su-tnota', 'Escriba la letra para ver las cavidades.'));
          else if (Logica.letraCav(valores) && Logica.nCavidades(valores) == null) cuerpo.appendChild(el('div', 'su-tnota', 'Llene el número de cavidades del encabezado para ver solo esas.'));
        }
        if (s.titulo === 'Información Sobre Máquina de Inyección' && valores.__marca === 'arburg') cuerpo.appendChild(el('div', 'su-tnota', 'Máquina Arburg: se leen sus pantallas y las unidades salen como en la pantalla.'));
        if (Logica.SECCIONES_TEMP.indexOf(s.titulo) >= 0) cuerpo.appendChild(el('div', 'su-tnota', 'Escriba en °C o en °F: el otro se llena solo.'));
        var parteTcu = s.titulo === 'Temperatura de Enfriamiento Parte Fija del Molde (Chiller)' ? 'fija' : s.titulo === 'Temperatura de Enfriamiento Parte Móvil del Molde (Chiller)' ? 'movil' : '';
        if (parteTcu && Array.isArray(valores.__tcus) && valores.__tcus.length) cuerpo.appendChild(campoTCU(parteTcu));
        if (s.titulo === 'Controlador de Temperaturas Molde (°F)' && Array.isArray(valores.__probes) && valores.__probes.length) {
          cuerpo.appendChild(el('div', 'su-tnota', 'Leído de la caja (' + valores.__probes[0].unidad + '): ' + valores.__probes.map(function (p) { return 'P' + p.n + ' ' + p.valor; }).join(' · ') + '. Del Probe 12 en adelante van en las zonas de abajo (solo en la app; en el Excel salen como una línea en Comentarios).'));
        }
        if (s.titulo === 'Controlador de Temperaturas Molde (°F)') {
          var nZ = Logica.nZonasCaja(valores);
          for (var zi = 12; zi <= nZ; zi++) g.appendChild(campoZonaExtra(zi));
          if (nZ < 40) {
            var filaZ = el('div', 'su-campo'), bZ = el('button', 'su-btn', '+ Zona'); bZ.type = 'button'; filaZ.style.gridColumn = '1 / -1';
            bZ.addEventListener('click', function () { valores.__nZonasCaja = Logica.nZonasCaja(valores) + 1; programarGuardado(); pintarConScroll(); });
            filaZ.appendChild(bZ); g.appendChild(filaZ);
          }
        }
        cuerpo.appendChild(g);
      });
      var pie = el('div', 'su-pie'); avTxt = el('b'); var br = el('div', 'su-barra'); avBarra = el('i'); br.appendChild(avBarra);
      pie.appendChild(avTxt); pie.appendChild(br);
      raiz.appendChild(cab); raiz.appendChild(nota); raiz.appendChild(bar); raiz.appendChild(cuerpo); raiz.appendChild(pie);
      pintarAvance();
    }

    function cerrar() { tok++; vaciarGuardado(); if (raiz) { raiz.style.display = 'none'; raiz.innerHTML = ''; } cuerpo = null; avTxt = null; avBarra = null; }
    function atras() {
      var pn = pnAct, vuelve = desdeBib;
      cerrar();
      if (vuelve && global.Biblioteca && global.Biblioteca.abrir) global.Biblioteca.abrir(pn);
      else if (global.Secciones && global.Secciones.inicio) global.Secciones.inicio();
    }

    SetUp.init = function (a) {
      app = a; ponerCss();
      if (!raiz) {
        raiz = el('div'); raiz.id = 'su-raiz'; doc.body.appendChild(raiz);
        // llegaron cambios de otro aparato (o se cargó/borró un libro archivado)
        global.addEventListener('ldp:datos', function (ev) {
          var b = ev.detail && ev.detail.bases;
          if (!b || b.indexOf('ldp-setup') < 0 || !raiz || raiz.style.display !== 'flex' || !pnAct) return;
          if (sucio || tmr) { toast('Llegaron cambios de otro aparato; guarde y vuelva a abrir para verlos', 6000); return; }
          SetUp.abrir(pnAct, desdeBib);
        });
      }
    };
    SetUp.abrir = async function (pn, desdeBiblioteca) {
      if (!raiz) return;
      if (!String(pn || '').trim()) { toast('Escriba primero el número de parte'); return; }
      if (!global.indexedDB) { toast('Este navegador no puede guardar la hoja de Set-Up'); return; }
      var mio = ++tok;
      pnAct = String(pn).trim(); desdeBib = !!desdeBiblioteca; sucio = false; resumenAuto = '';
      try {
        var h = await leerHoja(pnAct);
        if (mio !== tok) return;
        valores = h && h.valores ? h.valores : {};
      } catch (e) { toast('No se pudo abrir la hoja de Set-Up: ' + (e && e.message || e), 5000); return; }
      var limpiaCaja = Logica.quitarLineaCaja(valores);   // línea «Caja controladora (…)» que escribía la app antes en F109
      if (limpiaCaja.cambio) valores = limpiaCaja.valores;
      // P13 (número de molde de 3 dígitos) se escribe a mano: si el protocolo lo puso solo y nadie lo editó, se borra
      var p13Auto = !!(valores.__sugeridos && valores.__sugeridos.P13 === 'del protocolo');
      if (p13Auto) {
        delete valores.P13; delete valores.__sugeridos.P13;
        if (!Object.keys(valores.__sugeridos).length) delete valores.__sugeridos;
        if (valores.__auto) delete valores.__auto.P13;
      }
      if (!llena(valores.F8)) valores.F8 = pnAct;
      if (!llena(valores.F11)) valores.F11 = Logica.hoyIso();
      raiz.style.display = 'flex';
      pintar();
      if (limpiaCaja.cambio || p13Auto) programarGuardado();
    };
    SetUp.verEquipos = verEquipos;
    SetUp.cerrar = cerrar;
    SetUp.guardarAhora = guardarAhora;
    // para el ZIP de Validación: { nombre, blob } o null (sin plantilla o sin datos en la hoja de ese PN)
    // para la Bitácora: { src, fecha } de la imagen guardada del Excel, o null
    SetUp.vistaExcel = async function (pn) {
      if (!global.indexedDB) return null;
      var h = await leerHoja(pn);
      var v = h && h.valores;
      return v && v.__vistaExcel ? { src: v.__vistaExcel, fecha: v.__vistaFecha || 0, ver: v.__vistaVer || 1 } : null;
    };
    // para la Bitácora: { llenos, total, modificada } o null si no hay hoja
    SetUp.avancePara = async function (pn) {
      if (!global.indexedDB) return null;
      var h = await leerHoja(pn);
      if (!h || !h.valores) return null;
      var a = Logica.avanceDe(h.valores);
      return { llenos: a.llenos, total: a.total, modificada: h.modificada || 0 };
    };
    SetUp.xlsxPara = async function (pn) {
      if (!global.indexedDB) return null;
      if (sucio && Logica.claveDe(pn) === Logica.claveDe(pnAct)) await vaciarGuardado();
      var h = await leerHoja(pn);
      if (!h || !Logica.tieneDatos(h.valores)) return null;
      return generar(pn, h.valores);
    };
    // para la Bitácora: arma el Excel de ese PN con la plantilla oficial (sin tocar su formato), le saca la imagen y la guarda
    // con la hoja (viaja a la nube). No cambia la fecha de modificación de la hoja. { src, fecha } o null si no hay datos
    SetUp.generarVista = async function (pn) {
      if (!global.indexedDB || !global.VistaExcel) return null;
      var mismo = Logica.claveDe(pn) === Logica.claveDe(pnAct);
      if (sucio && mismo) await vaciarGuardado();
      var h = await leerHoja(pn);
      if (!h || !Logica.tieneDatos(h.valores)) return null;
      var r = await generar(pn, h.valores);
      if (!r) return null;
      var url = await global.VistaExcel.jpeg(await r.blob.arrayBuffer(), inflarNavegador, { ancho: 1600 });
      if (!url) return null;
      var fecha = Date.now(), h2 = (await leerHoja(pn)) || h;
      var v = Object.assign({}, h2.valores, { __vistaExcel: url, __vistaFecha: fecha, __vistaVer: 7 });
      await pedir('hojas', 'readwrite', function (st) { return st.put({ pn: h2.pn || String(pn).trim(), valores: v, modificada: h2.modificada || fecha }, Logica.claveDe(pn)); });
      if (mismo && valores) { valores.__vistaExcel = url; valores.__vistaFecha = fecha; valores.__vistaVer = 7; }
      return { src: url, fecha: fecha };
    };
  })();

  if (global) global.SetUp = SetUp;
  if (typeof module !== 'undefined' && module.exports) module.exports = SetUp;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
