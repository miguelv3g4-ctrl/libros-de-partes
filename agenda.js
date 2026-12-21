// Agenda de validaciones: lista de validaciones y, por cada una, la hoja de 5 etapas con tareas (copia del Excel «to do validaciones»).
// JS puro, sin dependencias. Exporta window.Agenda (y module.exports en Node, solo la lógica pura en .logica).
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  var ESTADOS = [
    { id: 'todo', nombre: 'to do', color: '#ECC9A6', texto: '#3a2a14' },
    { id: 'progreso', nombre: 'in progress', color: '#00FFFF', texto: '#00363a' },
    { id: 'hecho', nombre: 'done', color: '#59D347', texto: '#10300b' },
    { id: 'noreq', nombre: 'no aplica', color: '#D9D9D9', texto: '#555555' }
  ];

  function etapaPlantilla(n, nombre, color, textos) {
    var tareas = [];
    for (var i = 0; i < textos.length; i++) {
      tareas.push({ id: 'e' + n + 't' + (i + 1), texto: textos[i], estado: 'todo', inicio: '', fin: '', nota: '' });
    }
    return { id: 'e' + n, nombre: nombre, color: color, tareas: tareas };
  }

  var PLANTILLA = [
    etapaPlantilla(1, 'Solicitudes', '#F8E9DA', [
      'solicitud de creación de boquilla',
      'solicitud para creación de barras',
      'pedir tornillos para barras en suministros',
      'solicitud de secador',
      'solicitud de bomba hidráulica',
      'solicitud de calentador de agua',
      'buscar caja controladora de temperatura',
      'solicitud de cámaras',
      'solicitud de pendientes de validación anterior',
      'solicitud de liberación de molde y limpieza'
    ]),
    etapaPlantilla(2, 'Programación', '#D5E2FB', [
      'pedir resina para la validación',
      'buscar el bajante adecuado',
      'pedir molde'
    ]),
    etapaPlantilla(3, 'Ejecución y seteos', '#D0F2DA', [
      'poner en cola el montaje de molde',
      'iniciar la tarea del montaje',
      'llenar documentos del montaje de molde',
      'programación de cámaras, valve gate, air ejectors…',
      'revisión de parámetros en documentación del cliente y revisar ciclo cotizado'
    ]),
    etapaPlantilla(4, 'Fotos', '#EFCEF2', [
      'condiciones como se recibe el molde',
      'equipos ID periféricos',
      'seteos equipos auxiliares',
      'conexiones de los equipos periféricos',
      'defectos o findings de la validación',
      'fotos de pantallas de la máquina para el set up',
      'temp melt',
      'peso shot completo'
    ]),
    etapaPlantilla(5, 'Corrida', '#FFF2CC', [
      'reología',
      'balanceo',
      'presión de empaque',
      'tiempo de empaque',
      'envío de piezas a metrología',
      'guardar las piezas para ver empaque',
      'tiempo de enfriamiento',
      'temperatura del molde',
      'apuntar peso final del shot, peso de la colada y ciclo final',
      'envío de piezas a metrología',
      'envío de piezas con defecto para hacer el reporte de inspección',
      'realizar la ppt para entrega de la validación',
      'guardar receta en la máquina',
      'sacar etiquetas para envío de shots al cliente y para el PQ',
      'llenar Excel de mediciones a realizar, tomar foto y reportar entrega al grupo',
      'envío de información a almacén de cómo es la configuración de empaque',
      'hacer el documento de set up',
      'subir el Excel a la carpeta de set up junto a las fotos del set up',
      'hacer guía de trabajo',
      'subir la guía a Electrosoft',
      'mandar correo con foto de la creación de la guía para la aprobación',
      'hacer reporte general validación',
      'envío de correo con el reporte validación',
      'entrenamiento al personal sobre validación en Electrosoft'
    ])
  ];

  function copiaProfunda(x) { return JSON.parse(JSON.stringify(x)); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }

  // ---- fechas (texto AAAA-MM-DD, sin zonas horarias) ----
  function aDias(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }
  function deDias(n) {
    var d = new Date(n * 86400000);
    return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
  }
  // días desde a hasta b (positivo si b es después); null si falta una fecha
  function diasEntre(aISO, bISO) {
    var x = aDias(aISO), y = aDias(bISO);
    return (x == null || y == null) ? null : y - x;
  }
  function sumarDias(iso, n) { var x = aDias(iso); return x == null ? null : deDias(x + n); }
  function hoyISO(ahora) {
    var d = ahora ? new Date(ahora) : new Date();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }

  function nombrePorDefecto(pn) {
    var p = String(pn == null ? '' : pn).trim();
    if (!p) return 'V-';
    return /^v-/i.test(p) ? p : 'V-' + p;
  }

  function idNuevo(pref, ahora) {
    return pref + (ahora || Date.now()).toString(36) + Math.floor(Math.random() * 46656).toString(36);
  }

  function nuevaValidacion(datos, ahora) {
    datos = datos || {};
    var t = ahora || Date.now();
    var pn = String(datos.pn || '').trim();
    var nombre = String(datos.nombre || '').trim() || nombrePorDefecto(pn);
    return {
      id: idNuevo('v', t),
      pn: pn,
      nombre: nombre,
      cliente: String(datos.cliente || '').trim(),
      fechaInicio: datos.fechaInicio || '',
      fechaFinal: datos.fechaFinal || '',
      creada: t,
      modificada: t,
      notas: '',
      etapas: copiaProfunda(PLANTILLA)
    };
  }

  // Copia las tareas y sus textos; estados a 'todo', sin fechas ni notas.
  function duplicarValidacion(orig, pn, ahora) {
    var v = nuevaValidacion({ pn: pn, cliente: orig && orig.cliente }, ahora);
    if (orig && orig.etapas) {
      v.etapas = copiaProfunda(orig.etapas);
      v.etapas.forEach(function (e) {
        (e.tareas || []).forEach(function (t) { t.estado = 'todo'; t.inicio = ''; t.fin = ''; t.nota = ''; });
      });
    }
    return v;
  }

  function avanceEtapa(etapa) {
    var total = 0, hechas = 0, progreso = 0;
    ((etapa && etapa.tareas) || []).forEach(function (t) {
      if (t.estado === 'noreq') return;
      total++;
      if (t.estado === 'hecho') hechas++;
      else if (t.estado === 'progreso') progreso++;
    });
    var pct = total === 0 ? 100 : Math.round(hechas * 100 / total);
    var completa = total === 0 || hechas === total;
    return {
      total: total, hechas: hechas, progreso: progreso,
      pct: pct, restantes: 100 - pct,
      completa: completa,
      enProgreso: !completa && (progreso > 0 || hechas > 0)
    };
  }

  function avanceGeneral(val) {
    var total = 0, hechas = 0, completas = 0, enProg = 0;
    var etapas = (val && val.etapas) || [];
    etapas.forEach(function (e) {
      var a = avanceEtapa(e);
      total += a.total; hechas += a.hechas;
      if (a.completa) completas++;
      else if (a.enProgreso) enProg++;
    });
    var pct = total === 0 ? 100 : Math.round(hechas * 100 / total);
    return {
      total: total, hechas: hechas, pct: pct,
      etapasCompletas: completas, etapasTotal: etapas.length,
      enProgreso: enProg, terminada: pct === 100
    };
  }

  function estaAtrasada(val, hoy) {
    if (!val || !val.fechaFinal || aDias(val.fechaFinal) == null) return false;
    if (val.fechaFinal >= hoy) return false;
    return avanceGeneral(val).pct < 100;
  }

  // Tareas pendientes (ni hechas ni no requeridas) de validaciones en curso con fecha fin <= hoy + dias.
  function vencenPronto(validaciones, hoy, dias) {
    var limite = sumarDias(hoy, dias == null ? 7 : dias);
    var res = [];
    (validaciones || []).forEach(function (v) {
      if (avanceGeneral(v).pct >= 100) return;
      (v.etapas || []).forEach(function (e) {
        (e.tareas || []).forEach(function (t) {
          if (t.estado === 'hecho' || t.estado === 'noreq') return;
          if (!t.fin || aDias(t.fin) == null || t.fin > limite) return;
          res.push({
            valId: v.id, valNombre: v.nombre, pn: v.pn, etapaId: e.id, etapa: e.nombre,
            tareaId: t.id, texto: t.texto, fin: t.fin, vencida: t.fin < hoy
          });
        });
      });
    });
    res.sort(function (a, b) {
      if (a.fin !== b.fin) return a.fin < b.fin ? -1 : 1;
      return String(a.valNombre).localeCompare(String(b.valNombre));
    });
    return res;
  }

  // Atrasadas primero, luego fecha final más cercana, sin fecha al final.
  function ordenarValidaciones(lista, hoy) {
    function clave(v) {
      var f = aDias(v.fechaFinal);
      return { atr: estaAtrasada(v, hoy) ? 0 : 1, f: f == null ? Infinity : f };
    }
    return (lista || []).map(function (v) { return { v: v, k: clave(v) }; }).sort(function (a, b) {
      if (a.k.atr !== b.k.atr) return a.k.atr - b.k.atr;
      if (a.k.f !== b.k.f) return a.k.f < b.k.f ? -1 : 1;
      return (b.v.modificada || 0) - (a.v.modificada || 0);
    }).map(function (x) { return x.v; });
  }

  var Logica = {
    PLANTILLA: PLANTILLA, ESTADOS: ESTADOS,
    nuevaValidacion: nuevaValidacion, duplicarValidacion: duplicarValidacion,
    avanceEtapa: avanceEtapa, avanceGeneral: avanceGeneral,
    estaAtrasada: estaAtrasada, vencenPronto: vencenPronto, ordenarValidaciones: ordenarValidaciones,
    diasEntre: diasEntre, sumarDias: sumarDias, hoyISO: hoyISO, nombrePorDefecto: nombrePorDefecto,
    etiquetaGuardar: function (sucio, reciente) { return sucio ? '💾 Guardar •' : (reciente ? '💾 Guardado ✓' : '💾 Guardar'); }
  };
  var Agenda = { logica: Logica };

  /* =================== Pantalla (solo en el navegador) =================== */
  if (global && global.document) (function () {
    var doc = global.document;
    var app = null, raiz = null, cssPuesto = false;
    var vals = [], cargadas = false;
    var estado = { vista: 'lista', valId: null, filtro: 'curso' };
    var plegadas = {};        // valId -> { etapaId: true }
    var temporizadores = {};  // valId -> timer de guardado
    var dlgCierre = null;     // cierra el cuadro abierto (para Escape)
    var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

    function aviso(t, ms) { try { if (app && app.toast) app.toast(t, ms || 2500); } catch (e) { /* nada */ } }
    function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

    function h(tag, props, kids) {
      var e = doc.createElement(tag);
      if (props) for (var k in props) {
        var v = props[k];
        if (v === false || v == null) continue;
        if (k === 'class') e.className = v;
        else if (k === 'style') e.style.cssText = v;
        else if (k === 'text') e.textContent = v;
        else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      }
      if (kids) (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
        if (c == null || c === false) return;
        e.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
      });
      return e;
    }

    /* ---- IndexedDB ---- */
    var dbp = null;
    function abrirDB() {
      if (dbp) return dbp;
      dbp = new Promise(function (res, rej) {
        if (!global.indexedDB) { rej(new Error('Este navegador no guarda datos locales.')); return; }
        var r = global.indexedDB.open('ldp-agenda', 1);
        r.onupgradeneeded = function () {
          if (!r.result.objectStoreNames.contains('validaciones')) r.result.createObjectStore('validaciones', { keyPath: 'id' });
        };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      });
      dbp.catch(function () { dbp = null; });
      return dbp;
    }
    function tx(modo, fn) {
      return abrirDB().then(function (db) {
        return new Promise(function (res, rej) {
          var t = db.transaction('validaciones', modo);
          var st = t.objectStore('validaciones');
          var r = fn(st);
          t.oncomplete = function () { if (modo === 'readwrite' && global.Sync) global.Sync.pronto(); res(r && r.result); };
          t.onerror = function () { rej(t.error); };
          t.onabort = function () { rej(t.error); };
        });
      });
    }
    function dbTodas() { return tx('readonly', function (st) { return st.getAll(); }); }
    function dbPut(v) { return tx('readwrite', function (st) { return st.put(v); }); }
    function dbBorrar(id) { return tx('readwrite', function (st) { return st.delete(id); }); }

    function cargar() {
      if (cargadas) return Promise.resolve();
      return dbTodas().then(function (r) { vals = r || []; cargadas = true; })
        .catch(function (e) { aviso('No se pudo leer la agenda: ' + (e && e.message || e), 5000); });
    }
    var fallidos = {};        // valId -> true si el último guardado falló
    var botonesG = [], recienG = false, recienT = null;
    function haySucio() { return Object.keys(temporizadores).length > 0 || Object.keys(fallidos).length > 0; }
    function refrescarG() {
      botonesG = botonesG.filter(function (b) { return b.isConnected; });
      botonesG.forEach(function (b) { b.textContent = Logica.etiquetaGuardar(haySucio(), recienG); });
    }
    function btnGuardar() {
      var b = h('button', { class: 'ag-btn ag-guardar', type: 'button', 'aria-label': 'Guardar información', onclick: guardarAhora });
      b.textContent = Logica.etiquetaGuardar(haySucio(), recienG);
      botonesG.push(b);
      return b;
    }
    function guardarYa(v) {
      return dbPut(v).then(function () { delete fallidos[v.id]; refrescarG(); })
        .catch(function (e) { fallidos[v.id] = true; refrescarG(); aviso('No se pudo guardar: ' + (e && e.message || e), 5000); });
    }
    // guarda YA todo lo pendiente y espera a que IndexedDB confirme
    function guardarAhora() {
      try { var a = doc.activeElement; if (a && a !== doc.body && a.blur) a.blur(); } catch (e) { /* nada */ }
      var ids = Object.keys(temporizadores);
      Object.keys(fallidos).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
      Object.keys(temporizadores).forEach(function (id) { clearTimeout(temporizadores[id]); delete temporizadores[id]; });
      return abrirDB().then(function () {
        return Promise.all(ids.map(function (id) { var v = porId(id); return v ? dbPut(v).then(function () { delete fallidos[id]; }) : null; }));
      }).then(function () {
        recienG = true; clearTimeout(recienT);
        recienT = setTimeout(function () { recienG = false; refrescarG(); }, 3000);
        refrescarG(); aviso('Guardado ✓'); return true;
      }).catch(function (e) {
        ids.forEach(function (id) { fallidos[id] = true; });
        refrescarG(); aviso('No se pudo guardar: ' + (e && e.message || e), 5000); return false;
      });
    }
    // guardado automático con espera de 400 ms tras cada cambio
    function marcar(v) {
      v.modificada = Date.now();
      recienG = false;
      clearTimeout(temporizadores[v.id]);
      temporizadores[v.id] = setTimeout(function () { delete temporizadores[v.id]; guardarYa(v); }, 400);
      refrescarG();
    }
    function volcar() {
      Object.keys(temporizadores).forEach(function (id) {
        clearTimeout(temporizadores[id]); delete temporizadores[id];
        var v = porId(id); if (v) guardarYa(v);
      });
    }
    function porId(id) { for (var i = 0; i < vals.length; i++) if (vals[i].id === id) return vals[i]; return null; }

    /* ---- piezas visuales ---- */
    function colorPct(p) { return p >= 100 ? '#2e9e3a' : '#2f6fbd'; }
    function anillo(pct, tam, grosor, conTexto) {
      var r = (tam - grosor) / 2, c = 2 * Math.PI * r, lleno = c * Math.max(0, Math.min(100, pct)) / 100;
      var s = h('span', { class: 'ag-anillo', style: 'width:' + tam + 'px;height:' + tam + 'px' });
      s.innerHTML = '<svg width="' + tam + '" height="' + tam + '" viewBox="0 0 ' + tam + ' ' + tam + '" aria-hidden="true">' +
        '<circle cx="' + tam / 2 + '" cy="' + tam / 2 + '" r="' + r + '" fill="none" stroke="#e1ddd2" stroke-width="' + grosor + '"/>' +
        '<circle cx="' + tam / 2 + '" cy="' + tam / 2 + '" r="' + r + '" fill="none" stroke="' + colorPct(pct) + '" stroke-width="' + grosor +
        '" stroke-linecap="round" stroke-dasharray="' + lleno.toFixed(2) + ' ' + c.toFixed(2) + '" transform="rotate(-90 ' + tam / 2 + ' ' + tam / 2 + ')"/></svg>';
      if (conTexto) s.appendChild(h('b', { text: pct + '%', style: 'font-size:' + Math.round(tam * 0.27) + 'px' }));
      s.setAttribute('role', 'img'); s.setAttribute('aria-label', pct + ' por ciento');
      return s;
    }
    function fmtFecha(iso) {
      var d = Logica.diasEntre('2000-01-01', iso);
      if (d == null) return '';
      var p = iso.split('-');
      return (+p[2]) + ' ' + MESES[+p[1] - 1];
    }
    function fmtRango(v) {
      var a = fmtFecha(v.fechaInicio), b = fmtFecha(v.fechaFinal);
      if (!a && !b) return 'Sin fechas';
      return (a || '—') + ' → ' + (b || '—');
    }
    // devuelve {texto, rojo}
    function plazo(v, hoy) {
      var g = Logica.avanceGeneral(v);
      if (g.pct >= 100) return { texto: 'Terminada', rojo: false };
      var d = Logica.diasEntre(hoy, v.fechaFinal);
      if (d == null) return { texto: 'Sin fecha final', rojo: false };
      if (d < 0) return { texto: 'Atrasada ' + (-d) + (d === -1 ? ' día' : ' días'), rojo: true };
      if (d === 0) return { texto: 'Vence hoy', rojo: false };
      return { texto: d === 1 ? 'Falta 1 día' : 'Faltan ' + d + ' días', rojo: false };
    }

    /* ---- cuadros de diálogo ---- */
    function cerrarDlg() { if (dlgCierre) dlgCierre(); }
    function dialogo(o) {
      cerrarDlg();
      var vel = h('div', { class: 'ag-vel' });
      var caja = h('form', { class: 'ag-caja', novalidate: true });
      var inputs = {};
      function cerrar() { if (vel.parentNode) vel.parentNode.removeChild(vel); dlgCierre = null; }
      caja.appendChild(h('h2', { text: o.titulo }));
      if (o.texto) caja.appendChild(h('p', { text: o.texto, class: 'ag-mut' }));
      (o.campos || []).forEach(function (c) {
        var inp = c.tipo === 'textarea' ? h('textarea', { rows: 4 }) : h('input', { type: c.tipo || 'text' });
        inp.value = c.valor || '';
        if (c.ph) inp.setAttribute('placeholder', c.ph);
        inputs[c.k] = inp;
        caja.appendChild(h('label', { class: 'ag-campo' }, [h('span', { text: c.label + (c.req ? ' *' : '') }), inp]));
      });
      var bCancel = h('button', { type: 'button', class: 'ag-btn', text: 'Cancelar', onclick: cerrar });
      var bOk = h('button', { type: 'submit', class: 'ag-btn ag-prim', text: o.ok || 'Aceptar' });
      caja.appendChild(h('div', { class: 'ag-acc' }, [bCancel, bOk]));
      caja.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var out = {};
        for (var i = 0; i < (o.campos || []).length; i++) {
          var c = o.campos[i], val = inputs[c.k].value;
          if (c.tipo !== 'textarea') val = val.trim();
          if (c.req && !val) { aviso('Falta: ' + c.label, 2500); inputs[c.k].focus(); return; }
          out[c.k] = val;
        }
        if (o.alOk(out) !== false) cerrar();
      });
      vel.addEventListener('click', function (ev) { if (ev.target === vel) cerrar(); });
      vel.appendChild(caja); raiz.appendChild(vel); dlgCierre = cerrar;
      var primero = (o.campos || [])[0];
      if (primero) setTimeout(function () { try { inputs[primero.k].focus(); } catch (e) { /* nada */ } }, 30);
      return { cerrar: cerrar, inputs: inputs };
    }
    // hoja de opciones: [ [texto, función, peligro?] ]
    function hoja(titulo, opciones) {
      cerrarDlg();
      var vel = h('div', { class: 'ag-vel' });
      var caja = h('div', { class: 'ag-caja' });
      function cerrar() { if (vel.parentNode) vel.parentNode.removeChild(vel); dlgCierre = null; }
      caja.appendChild(h('h2', { text: titulo }));
      opciones.forEach(function (op) {
        caja.appendChild(h('button', {
          type: 'button', class: 'ag-btn ag-opc' + (op[2] ? ' ag-peligro' : ''), text: op[0],
          onclick: function () { cerrar(); op[1](); }
        }));
      });
      caja.appendChild(h('button', { type: 'button', class: 'ag-btn', text: 'Cancelar', onclick: cerrar }));
      vel.addEventListener('click', function (ev) { if (ev.target === vel) cerrar(); });
      vel.appendChild(caja); raiz.appendChild(vel); dlgCierre = cerrar;
    }

    /* ---- navegación ---- */
    function pintar() {
      if (!raiz) return;
      var viejo = raiz.querySelector('.ag-cuerpo');
      var top = (viejo && raiz.getAttribute('data-vista') === estado.vista + ':' + estado.valId) ? viejo.scrollTop : 0;
      raiz.innerHTML = '';
      dlgCierre = null;
      if (estado.vista === 'val') {
        var v = porId(estado.valId);
        if (!v) { estado.vista = 'lista'; pintar(); return; }
        pintarVal(v);
      } else pintarLista();
      raiz.setAttribute('data-vista', estado.vista + ':' + estado.valId);
      var nuevo = raiz.querySelector('.ag-cuerpo');
      if (nuevo) nuevo.scrollTop = top;
    }
    function abrirVal(id) {
      var v = porId(id); if (!v) return;
      if (!plegadas[id]) {
        plegadas[id] = {};
        v.etapas.forEach(function (e) { if (Logica.avanceEtapa(e).completa) plegadas[id][e.id] = true; });
      }
      estado.vista = 'val'; estado.valId = id;
      pintar();
    }
    function irALista() { volcar(); estado.vista = 'lista'; estado.valId = null; pintar(); }
    function cerrar() {
      volcar(); cerrarDlg();
      if (raiz) raiz.style.display = 'none';
    }
    function irA(fn) { cerrar(); try { fn(); } catch (e) { aviso('No se pudo abrir: ' + (e && e.message || e), 4000); } }

    /* ---- Pantalla 1: lista ---- */
    function dlgNueva(pnInicial) {
      var hoy = Logica.hoyISO();
      var tocado = false;
      var d = dialogo({
        titulo: 'Nueva validación', ok: 'Crear',
        campos: [
          { k: 'pn', label: 'Número de parte', req: true, valor: pnInicial || '' },
          { k: 'nombre', label: 'Nombre de la carpeta', valor: pnInicial ? Logica.nombrePorDefecto(pnInicial) : '' },
          { k: 'cliente', label: 'Cliente' },
          { k: 'fechaInicio', label: 'Fecha inicio', tipo: 'date', valor: hoy },
          { k: 'fechaFinal', label: 'Fecha final', tipo: 'date' }
        ],
        alOk: function (o) {
          var v = Logica.nuevaValidacion(o, Date.now());
          vals.push(v);
          guardarYa(v);
          abrirVal(v.id);
        }
      });
      d.inputs.nombre.addEventListener('input', function () { tocado = true; });
      d.inputs.pn.addEventListener('input', function () {
        if (!tocado) d.inputs.nombre.value = d.inputs.pn.value.trim() ? Logica.nombrePorDefecto(d.inputs.pn.value) : '';
      });
    }

    function pintarLista() {
      var hoy = Logica.hoyISO();
      var enCurso = vals.filter(function (v) { return Logica.avanceGeneral(v).pct < 100; });
      var filtradas = vals.filter(function (v) {
        var t = Logica.avanceGeneral(v).pct >= 100;
        return estado.filtro === 'todas' || (estado.filtro === 'terminadas' ? t : !t);
      });
      var cab = h('div', { class: 'ag-cab-pant' }, [
        (global.Secciones && global.Secciones.volverBitacora) ? global.Secciones.volverBitacora('', cerrar, 'ag-btn') : null,
        h('h1', { text: 'Agenda de validaciones' }),
        h('button', { class: 'ag-btn ag-prim', text: '+ Nueva validación', onclick: function () { dlgNueva(''); } }),
        (global.Archivo && global.Archivo.elegirYCargar) ? h('button', { class: 'ag-btn', text: 'Cargar libro archivado', onclick: function () { global.Archivo.elegirYCargar(); } }) : null,
        btnGuardar(),
        h('button', { class: 'ag-btn', text: 'Cerrar', onclick: global.Secciones && global.Secciones.cerrarA ? global.Secciones.cerrarA(cerrar) : cerrar })
      ]);
      var filtro = h('div', { class: 'ag-filtro', role: 'group', 'aria-label': 'Filtro' });
      [['curso', 'En curso'], ['terminadas', 'Terminadas'], ['todas', 'Todas']].forEach(function (f) {
        filtro.appendChild(h('button', {
          class: 'ag-btn' + (estado.filtro === f[0] ? ' ag-sel' : ''), text: f[1],
          'aria-pressed': estado.filtro === f[0] ? 'true' : 'false',
          onclick: function () { estado.filtro = f[0]; pintar(); }
        }));
      });
      var cuerpo = h('div', { class: 'ag-cuerpo' });
      cuerpo.appendChild(filtro);

      var pronto = Logica.vencenPronto(enCurso, hoy, 7);
      if (pronto.length) {
        var bloque = h('section', { class: 'ag-pronto' }, [h('h2', { text: 'Vence pronto' })]);
        pronto.forEach(function (p) {
          bloque.appendChild(h('button', { class: 'ag-item', onclick: function () { abrirVal(p.valId); } }, [
            h('span', { class: 'ag-item-t' }, [
              h('b', { text: cap(p.texto) }),
              h('small', { text: p.valNombre + ' · ' + p.etapa })
            ]),
            h('span', { class: 'ag-item-f' + (p.vencida ? ' ag-rojo' : '') }, [
              p.vencida ? h('b', { text: 'Vencida' }) : null,
              h('span', { text: fmtFecha(p.fin) })
            ])
          ]));
        });
        cuerpo.appendChild(bloque);
      }

      if (!filtradas.length) {
        var vacio = h('div', { class: 'ag-vacio' });
        if (!vals.length) {
          vacio.appendChild(h('p', { text: 'Aún no hay validaciones' }));
          vacio.appendChild(h('button', { class: 'ag-btn ag-prim', text: '+ Crear la primera validación', onclick: function () { dlgNueva(''); } }));
        } else vacio.appendChild(h('p', { text: estado.filtro === 'terminadas' ? 'No hay validaciones terminadas.' : 'No hay validaciones en curso.' }));
        cuerpo.appendChild(vacio);
      } else {
        var rej = h('div', { class: 'ag-rejilla' });
        Logica.ordenarValidaciones(filtradas, hoy).forEach(function (v) { rej.appendChild(tarjeta(v, hoy)); });
        cuerpo.appendChild(rej);
      }
      raiz.appendChild(cab); raiz.appendChild(cuerpo);
    }

    function tarjeta(v, hoy) {
      var g = Logica.avanceGeneral(v), pl = plazo(v, hoy);
      var barras = h('div', { class: 'ag-barras' });
      v.etapas.forEach(function (e) {
        var a = Logica.avanceEtapa(e);
        var rel = h('span', { class: 'ag-relleno', style: 'width:' + a.pct + '%;background:' + e.color });
        barras.appendChild(h('span', { class: 'ag-barra', title: e.nombre + ' ' + a.pct + '%' }, [
          h('span', { class: 'ag-pista' }, rel),
          h('small', { text: e.nombre.slice(0, 3) })
        ]));
      });
      return h('div', { class: 'ag-tarjeta', role: 'button', tabindex: '0', onclick: function () { abrirVal(v.id); },
        onkeydown: function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrirVal(v.id); } } }, [
        h('div', { class: 'ag-tarjeta-sup' }, [
          h('div', { class: 'ag-tarjeta-t' }, [
            h('b', { class: 'ag-nombre', text: v.nombre }),
            h('span', { class: 'ag-mut', text: [v.pn, v.cliente].filter(Boolean).join(' · ') }),
            h('span', { text: fmtRango(v) }),
            h('span', { class: 'ag-plazo' + (pl.rojo ? ' ag-rojo' : ''), text: pl.texto })
          ]),
          anillo(g.pct, 64, 8, true)
        ]),
        barras
      ]);
    }

    /* ---- Pantalla 2: la validación ---- */
    function dlgDatos(v) {
      dialogo({
        titulo: 'Datos de la validación', ok: 'Guardar',
        campos: [
          { k: 'nombre', label: 'Nombre de la carpeta', req: true, valor: v.nombre },
          { k: 'pn', label: 'Número de parte', req: true, valor: v.pn },
          { k: 'cliente', label: 'Cliente', valor: v.cliente }
        ],
        alOk: function (o) { v.nombre = o.nombre; v.pn = o.pn; v.cliente = o.cliente; marcar(v); pintar(); }
      });
    }
    function dlgDuplicar(v) {
      dialogo({
        titulo: 'Duplicar como nueva', ok: 'Duplicar',
        texto: 'Se copian las tareas; todas quedan en «to do» y sin fechas.',
        campos: [{ k: 'pn', label: 'Número de parte de la nueva', req: true }],
        alOk: function (o) {
          var n = Logica.duplicarValidacion(v, o.pn, Date.now());
          vals.push(n); guardarYa(n); abrirVal(n.id); aviso('Validación duplicada.');
        }
      });
    }
    // descarga el libro completo y, si Miguel quiere, lo borra de la app y de la nube para liberar espacio
    function dlgArchivar(v) {
      var pn = String(v.pn || '').trim();
      if (!pn) { aviso('Esta validación no tiene número de parte'); return; }
      guardarAhora().then(function () { return global.Archivo.tamanoDe(pn).catch(function () { return 0; }); }).then(function (t) {
        var mb = Math.max(0.1, Math.round(t / 1048576 * 10) / 10).toString().replace('.', ',');
        if (!global.confirm('Se descargará el libro completo (~' + mb + ' MB) y luego podrá borrarlo de la app y de la nube para liberar espacio.\n\n¿Continuar?')) return;
        return global.Archivo.archivar(pn, { borrar: true });
      }).catch(function (e) { aviso('No se pudo archivar: ' + (e && e.message || e), 6000); });
    }
    function borrarVal(v) {
      if (!global.confirm('¿Borrar la validación «' + v.nombre + '» completa? No se puede deshacer.')) return;
      clearTimeout(temporizadores[v.id]); delete temporizadores[v.id];
      vals = vals.filter(function (x) { return x.id !== v.id; });
      delete plegadas[v.id];
      dbBorrar(v.id).catch(function (e) { aviso('No se pudo borrar: ' + (e && e.message || e), 4000); });
      estado.vista = 'lista'; estado.valId = null; pintar(); aviso('Validación borrada.');
    }

    function pintarVal(v) {
      var hoy = Logica.hoyISO();
      var g = Logica.avanceGeneral(v), pl = plazo(v, hoy);
      var botones = [h('button', { class: 'ag-btn', text: '‹ Agenda', onclick: irALista })];
      var acc = h('div', { class: 'ag-acc-cab' });
      if (global.Biblioteca && global.Biblioteca.abrir) acc.appendChild(h('button', { class: 'ag-btn', text: 'Libro', onclick: function () { irA(function () { global.Biblioteca.abrir(v.pn); }); } }));
      if (global.Validacion && global.Validacion.abrir) acc.appendChild(h('button', { class: 'ag-btn', text: 'Fotos y ZIP', onclick: function () { irA(function () { global.Validacion.abrir(v.pn, false); }); } }));
      if (global.Protocolo && global.Protocolo.abrir) acc.appendChild(h('button', { class: 'ag-btn', text: 'Protocolo', onclick: function () { irA(function () { global.Protocolo.abrir(v.pn); }); } }));
      if (global.Roadmap && global.Roadmap.abrir) acc.appendChild(h('button', { class: 'ag-btn', text: 'Road map', onclick: function () { irA(function () { global.Roadmap.abrir(v.pn); }); } }));
      if (global.SetUp && global.SetUp.abrir) acc.appendChild(h('button', { class: 'ag-btn', text: 'Hoja de Set-Up', onclick: function () { irA(function () { global.SetUp.abrir(v.pn); }); } }));
      if (global.Archivo && global.Archivo.archivar) acc.appendChild(h('button', { class: 'ag-btn', text: 'Descargar y archivar', onclick: function () { dlgArchivar(v); } }));
      acc.appendChild(btnGuardar());
      acc.appendChild(h('button', { class: 'ag-btn', text: 'Cerrar', onclick: global.Secciones && global.Secciones.cerrarA ? global.Secciones.cerrarA(cerrar) : cerrar }));

      var fi = h('input', { type: 'date', value: v.fechaInicio || '', 'aria-label': 'Fecha inicio',
        onchange: function (ev) { v.fechaInicio = ev.target.value; marcar(v); } });
      var ff = h('input', { type: 'date', value: v.fechaFinal || '', 'aria-label': 'Fecha final',
        onchange: function (ev) { v.fechaFinal = ev.target.value; marcar(v); pintar(); } });
      var cab = h('div', { class: 'ag-cab-pant ag-cab-val' }, [
        botones[0],
        (global.Secciones && global.Secciones.volverBitacora) ? global.Secciones.volverBitacora(v.pn, cerrar, 'ag-btn') : null,
        (global.Secciones && global.Secciones.botonCerrar) ? global.Secciones.botonCerrar('agenda', v.pn, 'ag-btn') : null,
        (global.Secciones && global.Secciones.interruptor) ? global.Secciones.interruptor('agenda', v.pn, cerrar) : null,
        h('div', { class: 'ag-cab-tit' }, [
          h('h1', { text: v.nombre }),
          h('span', { class: 'ag-mut', text: [v.pn, v.cliente].filter(Boolean).join(' · ') })
        ]),
        h('button', { class: 'ag-btn', text: '✎ Datos', onclick: function () { dlgDatos(v); } }),
        h('div', { class: 'ag-fechas' }, [
          h('label', {}, [h('span', { text: 'Inicio' }), fi]),
          h('label', {}, [h('span', { text: 'Final' }), ff])
        ]),
        acc
      ]);

      var cuerpo = h('div', { class: 'ag-cuerpo' });
      cuerpo.appendChild(h('section', { class: 'ag-resumen' }, [
        anillo(g.pct, 96, 11, true),
        h('div', { class: 'ag-res-t' }, [
          h('b', { text: 'Avance general' }),
          h('span', { text: 'Etapas completas ' + g.etapasCompletas + ' de ' + g.etapasTotal }),
          h('span', { text: 'En progreso ' + g.enProgreso }),
          h('span', { class: pl.rojo ? 'ag-rojo' : '', text: pl.texto })
        ])
      ]));
      v.etapas.forEach(function (e) { cuerpo.appendChild(pintarEtapa(v, e)); });

      var notas = h('textarea', { rows: 4, 'aria-label': 'Notas de la validación', placeholder: 'Escribe aquí notas de la validación…',
        oninput: function (ev) { v.notas = ev.target.value; marcar(v); } });
      notas.value = v.notas || '';
      cuerpo.appendChild(h('section', { class: 'ag-notas' }, [h('h2', { text: 'Notas de la validación' }), notas]));
      cuerpo.appendChild(h('div', { class: 'ag-pie' }, [
        h('button', { class: 'ag-btn', text: 'Duplicar como nueva', onclick: function () { dlgDuplicar(v); } }),
        h('button', { class: 'ag-btn ag-peligro', text: 'Borrar validación', onclick: function () { borrarVal(v); } })
      ]));
      raiz.appendChild(cab); raiz.appendChild(cuerpo);
    }

    function menuTarea(v, e, t, i) {
      var op = [];
      op.push([t.estado === 'noreq' ? 'Sí aplica' : 'No aplica', function () { t.estado = t.estado === 'noreq' ? 'todo' : 'noreq'; marcar(v); pintar(); }]);
      op.push([t.nota ? 'Cambiar nota' : 'Nota', function () {
        dialogo({ titulo: 'Nota', ok: 'Guardar', campos: [{ k: 'nota', label: 'Nota corta', tipo: 'textarea', valor: t.nota }],
          alOk: function (o) { t.nota = o.nota.trim(); marcar(v); pintar(); } });
      }]);
      op.push(['Editar texto', function () {
        dialogo({ titulo: 'Editar texto', ok: 'Guardar', campos: [{ k: 'texto', label: 'Tarea', req: true, tipo: 'textarea', valor: t.texto }],
          alOk: function (o) { t.texto = o.texto.trim(); marcar(v); pintar(); } });
      }]);
      if (i > 0) op.push(['Subir', function () { e.tareas.splice(i - 1, 0, e.tareas.splice(i, 1)[0]); marcar(v); pintar(); }]);
      if (i < e.tareas.length - 1) op.push(['Bajar', function () { e.tareas.splice(i + 1, 0, e.tareas.splice(i, 1)[0]); marcar(v); pintar(); }]);
      op.push(['Borrar tarea', function () {
        if (!global.confirm('¿Borrar la tarea «' + cap(t.texto) + '»?')) return;
        e.tareas.splice(i, 1); marcar(v); pintar();
      }, true]);
      hoja(cap(t.texto), op);
    }

    function pintarEtapa(v, e) {
      var a = Logica.avanceEtapa(e);
      var plg = !!(plegadas[v.id] && plegadas[v.id][e.id]);
      var sec = h('section', { class: 'ag-etapa' });
      var cab = h('div', { class: 'ag-fila ag-cab', style: 'background:' + e.color }, [
        h('button', { class: 'ag-cab-nom ga-t', 'aria-expanded': plg ? 'false' : 'true',
          onclick: function () { plegadas[v.id][e.id] = !plg; pintar(); } }, [
          h('span', { class: 'ag-flecha', text: plg ? '▸' : '▾' }),
          h('b', { text: e.nombre }),
          h('small', { text: a.hechas + '/' + a.total + ' · ' + a.pct + '%' })
        ]),
        h('span', { class: 'ag-hc ag-solo-ancho ga-i', text: 'Fecha inicio' }),
        h('span', { class: 'ag-hc ag-solo-ancho ga-f', text: 'Fecha final' })
      ]);
      ESTADOS.forEach(function (s, k) {
        cab.appendChild(h('span', { class: 'ag-hc ag-solo-ancho ga-' + 'abcd'.charAt(k), style: 'background:' + s.color + ';color:' + s.texto, text: s.nombre }));
      });
      sec.appendChild(cab);
      if (!plg) {
        e.tareas.forEach(function (t, i) { sec.appendChild(pintarTarea(v, e, t, i)); });
        sec.appendChild(h('button', { class: 'ag-btn ag-agregar', text: '+ Agregar tarea', onclick: function () {
          dialogo({ titulo: 'Agregar tarea', ok: 'Agregar', campos: [{ k: 'texto', label: 'Tarea', req: true, tipo: 'textarea' }],
            alOk: function (o) {
              e.tareas.push({ id: 't' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), texto: o.texto.trim(), estado: 'todo', inicio: '', fin: '', nota: '' });
              marcar(v); pintar();
            } });
        } }));
      }
      sec.appendChild(h('div', { class: 'ag-fila-pie' }, [
        h('span', { text: 'Meta ' + a.hechas + '/' + a.total + ' · completados ' + a.pct + '% · restantes ' + a.restantes + '%' }),
        anillo(a.pct, 30, 5, false)
      ]));
      return sec;
    }

    function pintarTarea(v, e, t, i) {
      var noreq = t.estado === 'noreq';
      var fila = h('div', { class: 'ag-fila ag-tarea' + (noreq ? ' ag-noreq' : '') });
      var txt = h('div', { class: 'ag-txt ga-t' }, [h('span', { class: 'ag-tt', text: cap(t.texto) })]);
      if (noreq) txt.appendChild(h('small', { class: 'ag-nrtag', text: 'No aplica' }));
      if (t.nota) txt.appendChild(h('small', { class: 'ag-nota', text: t.nota }));
      fila.appendChild(txt);
      fila.appendChild(h('label', { class: 'ag-fe ga-i' }, [h('span', { class: 'ag-lbl', text: 'Inicio' }),
        h('input', { type: 'date', value: t.inicio || '', 'aria-label': 'Fecha inicio', onchange: function (ev) { t.inicio = ev.target.value; marcar(v); } })]));
      fila.appendChild(h('label', { class: 'ag-fe ga-f' }, [h('span', { class: 'ag-lbl', text: 'Final' }),
        h('input', { type: 'date', value: t.fin || '', 'aria-label': 'Fecha final', onchange: function (ev) { t.fin = ev.target.value; marcar(v); } })]));
      ESTADOS.forEach(function (s, k) {
        var sel = t.estado === s.id;
        fila.appendChild(h('button', {
          class: 'ag-est ga-' + 'abcd'.charAt(k) + (sel ? ' ag-elegido' : ''),
          style: sel ? 'background:' + s.color + ';color:' + s.texto + ';border-color:' + s.texto : '',
          'aria-pressed': sel ? 'true' : 'false', 'aria-label': s.nombre,
          onclick: function () { if (t.estado === s.id) { if (s.id !== 'noreq') return; t.estado = 'todo'; } else t.estado = s.id; marcar(v); pintar(); }   // «no aplica» se quita tocándola otra vez
        }, [h('span', { class: 'ag-ck', text: sel ? '✓' : '' }), h('span', { class: 'ag-el', text: s.nombre })]));
      });
      fila.appendChild(h('button', { class: 'ag-mas ga-m', text: '⋯', 'aria-label': 'Más opciones', onclick: function () { menuTarea(v, e, t, i); } }));
      return fila;
    }

    /* ---- estilos ---- */
    function ponerCss() {
      if (cssPuesto) return; cssPuesto = true;
      var s = doc.createElement('style');
      s.textContent =
        '#ag-raiz{position:fixed;inset:0;z-index:130;display:none;flex-direction:column;background:linear-gradient(160deg,#f8f5ef 0%,#efeadf 100%);color:#1f2430;font-family:system-ui,"Segoe UI",Roboto,sans-serif;font-size:16px}' +
        '#ag-raiz *{box-sizing:border-box}' +
        '#ag-raiz .ag-btn{min-height:44px;min-width:44px;padding:8px 14px;border:1px solid #b9b3a3;border-radius:10px;background:#fff;color:#1f2430;font:inherit;font-weight:600;cursor:pointer}' +
        '#ag-raiz .ag-prim{background:#2f6fbd;border-color:#2f6fbd;color:#fff}' +
        '#ag-raiz .ag-sel{background:#1f2430;border-color:#1f2430;color:#fff}' +
        '#ag-raiz .ag-peligro{color:#b3261e;border-color:#b3261e}' +
        '#ag-raiz .ag-rojo{color:#c0211a;font-weight:700}' +
        '#ag-raiz .ag-mut{color:#6a6f7a;font-size:14px}' +
        '#ag-raiz .ag-cab-pant{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:10px 14px;background:#fff;border-bottom:1px solid #d8d2c2}' +
        '#ag-raiz .ag-cab-pant h1{margin:0;font-size:20px;flex:1 1 200px}' +
        '#ag-raiz .ag-cab-tit{flex:1 1 180px;min-width:0;display:flex;flex-direction:column}' +
        '#ag-raiz .ag-cab-tit h1{flex:none;overflow-wrap:anywhere}' +
        '#ag-raiz .ag-fechas{display:flex;gap:8px}' +
        '#ag-raiz .ag-fechas label{display:flex;flex-direction:column;font-size:12px;color:#6a6f7a}' +
        '#ag-raiz .ag-fechas input,#ag-raiz .ag-fe input{min-height:44px;font:inherit;font-size:14px;border:1px solid #b9b3a3;border-radius:8px;padding:4px 6px;background:#fff;color:#1f2430;max-width:100%}' +
        '#ag-raiz .ag-acc-cab{display:flex;flex-wrap:wrap;gap:8px}' +
        '#ag-raiz .ag-cuerpo{flex:1;overflow:auto;padding:14px;-webkit-overflow-scrolling:touch}' +
        '#ag-raiz .ag-filtro{display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap}' +
        '#ag-raiz .ag-pronto{background:#fff;border:1px solid #e3c9a0;border-radius:12px;padding:10px 12px;margin-bottom:14px}' +
        '#ag-raiz .ag-pronto h2{margin:0 0 6px;font-size:17px}' +
        '#ag-raiz .ag-item{display:flex;width:100%;min-height:44px;justify-content:space-between;gap:10px;align-items:center;text-align:left;border:0;border-top:1px solid #eee6d6;background:none;padding:8px 2px;font:inherit;color:inherit;cursor:pointer}' +
        '#ag-raiz .ag-item-t{display:flex;flex-direction:column;min-width:0}#ag-raiz .ag-item-t small{color:#6a6f7a}' +
        '#ag-raiz .ag-item-f{display:flex;flex-direction:column;align-items:flex-end;white-space:nowrap}' +
        '#ag-raiz .ag-vacio{text-align:center;padding:40px 10px;font-size:18px}' +
        '#ag-raiz .ag-rejilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px}' +
        '#ag-raiz .ag-tarjeta{background:#fff;border:1px solid #d8d2c2;border-radius:14px;padding:12px;cursor:pointer;display:flex;flex-direction:column;gap:10px}' +
        '#ag-raiz .ag-tarjeta-sup{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}' +
        '#ag-raiz .ag-tarjeta-t{display:flex;flex-direction:column;gap:2px;min-width:0}' +
        '#ag-raiz .ag-nombre{font-size:20px;overflow-wrap:anywhere}' +
        '#ag-raiz .ag-plazo{font-weight:600}' +
        '#ag-raiz .ag-anillo{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none}' +
        '#ag-raiz .ag-anillo svg{position:absolute;inset:0}#ag-raiz .ag-anillo b{position:relative}' +
        '#ag-raiz .ag-barras{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}' +
        '#ag-raiz .ag-barra{display:flex;flex-direction:column;gap:2px;align-items:stretch}' +
        '#ag-raiz .ag-pista{display:block;height:12px;border:1px solid #9a9486;border-radius:6px;background:#f1eee6;overflow:hidden}' +
        '#ag-raiz .ag-relleno{display:block;height:100%}' +
        '#ag-raiz .ag-barra small{font-size:11px;color:#555;text-align:center}' +
        '#ag-raiz .ag-resumen{display:flex;gap:16px;align-items:center;background:#fff;border:1px solid #d8d2c2;border-radius:14px;padding:12px;margin-bottom:14px}' +
        '#ag-raiz .ag-res-t{display:flex;flex-direction:column;gap:2px}#ag-raiz .ag-res-t b{font-size:18px}' +
        '#ag-raiz .ag-etapa{background:#fff;border:1px solid #c9c3b3;border-radius:10px;margin-bottom:16px;overflow:hidden}' +
        '#ag-raiz .ag-fila{display:grid;gap:4px 6px;padding:4px 6px;align-items:center;grid-template-columns:minmax(0,1fr) 132px 132px 72px 90px 72px 82px 44px;grid-template-areas:"t i f a b c d m"}' +
        '#ag-raiz .ag-fila .ga-d{grid-area:d}' +
        '#ag-raiz .ag-fila .ga-t{grid-area:t}#ag-raiz .ag-fila .ga-i{grid-area:i}#ag-raiz .ag-fila .ga-f{grid-area:f}' +
        '#ag-raiz .ag-fila .ga-a{grid-area:a}#ag-raiz .ag-fila .ga-b{grid-area:b}#ag-raiz .ag-fila .ga-c{grid-area:c}#ag-raiz .ag-fila .ga-m{grid-area:m}' +
        '#ag-raiz .ag-cab{border-bottom:1px solid #c9c3b3;padding:0 6px}' +
        '#ag-raiz .ag-cab-nom{display:flex;align-items:center;gap:8px;min-height:48px;border:0;background:none;font:inherit;text-align:left;cursor:pointer;color:#1f2430}' +
        '#ag-raiz .ag-cab-nom b{font-size:18px}#ag-raiz .ag-cab-nom small{color:#444}' +
        '#ag-raiz .ag-hc{text-align:center;font-size:13px;font-weight:700;padding:6px 2px;border-radius:6px;color:#333}' +
        '#ag-raiz .ag-tarea{border-bottom:1px solid #ece7d9}' +
        '#ag-raiz .ag-txt{display:flex;flex-direction:column;gap:2px;padding:4px 2px;min-width:0}' +
        '#ag-raiz .ag-tt{overflow-wrap:anywhere}' +
        '#ag-raiz .ag-nota{color:#6a6f7a;font-style:italic;font-size:13px}' +
        '#ag-raiz .ag-nrtag{color:#777;font-size:12px}' +
        '#ag-raiz .ag-noreq .ag-tt{text-decoration:line-through;color:#8a8a8a}' +
        '#ag-raiz .ag-noreq{background:#f2f2f2}' +
        '#ag-raiz .ag-fe{display:flex;flex-direction:column;min-width:0}#ag-raiz .ag-lbl{display:none;font-size:11px;color:#6a6f7a}' +
        '#ag-raiz .ag-est{min-height:44px;border:1px solid #cfc9b8;border-radius:8px;background:#faf8f3;font:inherit;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:4px;padding:2px}' +
        '#ag-raiz .ag-est .ag-el{display:none;font-size:12px}' +
        '#ag-raiz .ag-est .ag-ck{font-size:20px}' +
        '#ag-raiz .ag-noreq .ag-est:not(.ag-elegido){background:#e9e9e9;opacity:.6}' +
        '#ag-raiz .ag-mas{min-height:44px;min-width:44px;border:1px solid #cfc9b8;border-radius:8px;background:#fff;font-size:22px;cursor:pointer;font-weight:700}' +
        '#ag-raiz .ag-agregar{margin:8px 6px;width:calc(100% - 12px)}' +
        '#ag-raiz .ag-fila-pie{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#D9D9D9;padding:6px 10px;font-weight:600;font-size:14px}' +
        '#ag-raiz .ag-notas h2{font-size:17px;margin:8px 0}' +
        '#ag-raiz textarea{width:100%;font:inherit;border:1px solid #b9b3a3;border-radius:10px;padding:8px;background:#fff;color:#1f2430}' +
        '#ag-raiz .ag-pie{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0 30px}' +
        '#ag-raiz .ag-vel{position:absolute;inset:0;z-index:5;background:rgba(15,20,30,.35);display:flex;align-items:center;justify-content:center;padding:16px}' +
        '#ag-raiz .ag-caja{background:#fff;border-radius:14px;padding:16px;width:100%;max-width:440px;max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:10px}' +
        '#ag-raiz .ag-caja h2{margin:0;font-size:19px}#ag-raiz .ag-caja p{margin:0}' +
        '#ag-raiz .ag-campo{display:flex;flex-direction:column;gap:4px;font-weight:600;font-size:14px}' +
        '#ag-raiz .ag-campo input{min-height:44px;font:inherit;border:1px solid #b9b3a3;border-radius:8px;padding:6px 8px;color:#1f2430;background:#fff}' +
        '#ag-raiz .ag-acc{display:flex;gap:10px;justify-content:flex-end}' +
        '#ag-raiz .ag-opc{text-align:left}' +
        '@media (min-width:700px) and (max-width:920px){#ag-raiz .ag-fila{gap:4px;grid-template-columns:minmax(0,1fr) 122px 122px 56px 74px 56px 66px 44px}#ag-raiz .ag-hc{font-size:12px}}' +
        '@media (max-width:699px){' +
          '#ag-raiz .ag-fila{grid-template-columns:repeat(6,minmax(0,1fr)) 44px;grid-template-areas:"t t t t t t m" "i i i f f f f" "a a b b c c c" "d d d d d d d"}' +
          '#ag-raiz .ag-cab{grid-template-columns:minmax(0,1fr);grid-template-areas:none}' +
          '#ag-raiz .ag-cab .ga-t{grid-area:auto}' +
          '#ag-raiz .ag-solo-ancho{display:none}' +
          '#ag-raiz .ag-lbl{display:block}' +
          '#ag-raiz .ag-est .ag-el{display:inline}' +
          '#ag-raiz .ag-est .ag-ck{font-size:16px}' +
        '}';
      doc.head.appendChild(s);
    }

    /* ---- API ---- */
    Agenda.init = function (a) {
      app = a; ponerCss();
      if (!raiz) {
        raiz = h('div', { id: 'ag-raiz', role: 'dialog', 'aria-label': 'Agenda de validaciones' });
        doc.body.appendChild(raiz);
        doc.addEventListener('keydown', function (ev) {
          if (ev.key !== 'Escape' || !raiz || raiz.style.display === 'none') return;
          if (dlgCierre) dlgCierre();
          else if (estado.vista === 'val') irALista();
          else cerrar();
        });
        global.addEventListener('pagehide', volcar);
        // llegaron cambios de otro aparato (o se cargó/borró un libro archivado)
        global.addEventListener('ldp:datos', function (ev) {
          var b = ev.detail && ev.detail.bases;
          if (!b || b.indexOf('ldp-agenda') < 0) return;
          var abierta = raiz && raiz.style.display === 'flex';
          if (abierta && (haySucio() || dlgCierre)) { aviso('Llegaron cambios de otro aparato; guarde y vuelva a abrir para verlos', 6000); return; }
          cargadas = false;
          if (abierta) cargar().then(function () { pintar(); });
        });
      }
    };
    Agenda.guardarAhora = guardarAhora;
    Agenda.abrir = function (id) {
      if (!raiz) return Promise.resolve();
      return cargar().then(function () {
        raiz.style.display = 'flex';
        if (id && porId(id)) abrirVal(id);
        else { estado.vista = 'lista'; estado.valId = null; pintar(); }
      });
    };
    Agenda.abrirPorPN = function (pn) {
      if (!raiz) return Promise.resolve();
      var clave = String(pn || '').trim().toLowerCase();
      return cargar().then(function () {
        var cand = vals.filter(function (v) { return String(v.pn || '').trim().toLowerCase() === clave && Logica.avanceGeneral(v).pct < 100; })
          .sort(function (a, b) { return (b.creada || 0) - (a.creada || 0); });
        if (cand.length) { raiz.style.display = 'flex'; abrirVal(cand[0].id); return; }
        raiz.style.display = 'flex';
        estado.vista = 'lista'; estado.valId = null; pintar();
        dlgNueva(String(pn || '').trim());
      });
    };
    // validación más reciente de ese PN (de preferencia una con cliente): { id, nombre, pn, cliente } o null
    Agenda.validacionPara = function (pn) {
      var clave = String(pn || '').trim().toLowerCase();
      if (!clave) return Promise.resolve(null);
      return cargar().then(function () {
        var cand = vals.filter(function (v) { return String(v.pn || '').trim().toLowerCase() === clave; })
          .sort(function (a, b) { return (!!b.cliente - !!a.cliente) || ((b.modificada || 0) - (a.modificada || 0)); });
        var v = cand[0];
        return v ? { id: v.id, nombre: v.nombre, pn: v.pn, cliente: v.cliente || '' } : null;
      });
    };
    // Para el ZIP de Validación: el checklist de cada validación de ese PN (HTML para ver o imprimir + CSV para Excel)
    Agenda.archivosPara = function (pn) {
      var clave = String(pn || '').trim().toLowerCase();
      if (!clave) return Promise.resolve([]);
      return cargar().then(function () {
        var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
        var csvC = function (t) { t = String(t == null ? '' : t); return /[";\n,]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
        var est = {}; ESTADOS.forEach(function (e) { est[e.id] = e; });
        var cand = vals.filter(function (v) { return String(v.pn || '').trim().toLowerCase() === clave; });
        var out = [], usados = {};
        cand.forEach(function (v) {
          var base = ('Checklist ' + (v.nombre || v.pn || 'validacion')).replace(/[\\\/:*?"<>|]/g, '-').trim(), n = base, k = 2;
          while (usados[n.toLowerCase()]) n = base + ' (' + (k++) + ')';
          usados[n.toLowerCase()] = true;
          var pct = Logica.avanceGeneral(v).pct;
          var h = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>' + esc(n) + '</title><style>body{font-family:system-ui,"Segoe UI",Roboto,sans-serif;color:#1f2430;margin:24px}h1{font-size:22px;margin:0 0 4px}p{margin:2px 0 14px;color:#4b5563}table{border-collapse:collapse;width:100%;margin-bottom:18px}th,td{border:1px solid #cfd4dc;padding:6px 8px;text-align:left;vertical-align:top;font-size:14px}th.et{font-size:16px;color:#111}td.e{white-space:nowrap;font-weight:600}footer{font-size:12px;color:#6b7280;text-align:center;margin-top:20px}</style></head><body>';
          h += '<h1>' + esc(v.nombre || 'Validación') + '</h1><p>Número de parte: ' + esc(v.pn || '') + (v.cliente ? ' · Cliente: ' + esc(v.cliente) : '') + ' · Avance: ' + pct + '%</p>';
          var csv = ['Etapa,Tarea,Estado,Inicio,Fin,Nota'];
          (v.etapas || []).forEach(function (e) {
            h += '<table><tr><th class="et" colspan="5" style="background:' + esc(e.color || '#eee') + '">' + esc(e.nombre) + '</th></tr><tr><th>Tarea</th><th>Estado</th><th>Inicio</th><th>Fin</th><th>Nota</th></tr>';
            (e.tareas || []).forEach(function (t) {
              var s = est[t.estado] || est.todo;
              h += '<tr><td>' + esc(t.texto) + '</td><td class="e" style="background:' + s.color + ';color:' + s.texto + '">' + esc(s.nombre) + '</td><td>' + esc(t.inicio) + '</td><td>' + esc(t.fin) + '</td><td>' + esc(t.nota) + '</td></tr>';
              csv.push([e.nombre, t.texto, s.nombre, t.inicio, t.fin, t.nota].map(csvC).join(','));
            });
            h += '</table>';
          });
          h += '<footer>© IMMD Injection Molding &amp; Medical Devices</footer></body></html>';
          out.push({ nombre: n + '.html', blob: new Blob([h], { type: 'text/html' }) });
          out.push({ nombre: n + '.csv', blob: new Blob(['\ufeff' + csv.join('\r\n')], { type: 'text/csv' }) });
        });
        return out;
      }).catch(function () { return []; });
    };
    Agenda.cerrar = cerrar;
  })();

  if (global) global.Agenda = Agenda;
  if (typeof module !== 'undefined' && module.exports) module.exports = Agenda;
})(typeof window !== 'undefined' ? window : null);
