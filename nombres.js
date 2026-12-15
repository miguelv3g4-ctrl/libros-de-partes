// Nombres de páginas y archivos del libro de partes.
// JS puro, sin dependencias. Exporta window.Nombres (y module.exports si existe).
(function (global) {
  'use strict';

  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var RE_FECHA_FINAL = /\b\d{1,2}(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)\d{2}$/i;

  function dos(n) { return (n < 10 ? '0' : '') + n; }

  // '12dic26'
  function fechaCorta(date) {
    return dos(date.getDate()) + MESES[date.getMonth()] + dos(date.getFullYear() % 100);
  }

  function terminaEnFecha(texto) {
    return RE_FECHA_FINAL.test(String(texto == null ? '' : texto));
  }

  // opc.reemplazar: si ya termina en fecha, la cambia por la nueva (por defecto la deja igual).
  function nombreConFecha(nombre, date, opc) {
    var n = String(nombre == null ? '' : nombre).replace(/\s+/g, ' ').trim();
    if (!n) n = 'Hoja';
    if (terminaEnFecha(n)) {
      if (!(opc && opc.reemplazar)) return n;
      n = n.replace(/\s*\d{1,2}(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)\d{2}$/i, '').trim();
      if (!n) n = 'Hoja';
    }
    return n + ' ' + fechaCorta(date);
  }

  function nombrePorDefecto(numero) { return 'Hoja ' + numero; }

  function limpiarArchivo(texto) {
    var t = String(texto == null ? '' : texto)
      .replace(/[\\\/:*?"<>|]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
    if (t.length > 80) t = t.slice(0, 80);
    return t.replace(/[. ]+$/, '');
  }

  function tres(n) {
    var s = String(n);
    while (s.length < 3) s = '0' + s;
    return s;
  }

  // '001 Hoja 1 12dic26'
  function base(numero, nombreConFechaTxt) {
    return tres(numero) + ' ' + limpiarArchivo(nombreConFechaTxt);
  }

  // Devuelve null si no es un archivo de página (o de sus derivados).
  function parseArchivo(nombreArchivo) {
    var m = /^(.*)\.(json|png|pdf|csv)$/i.exec(String(nombreArchivo || ''));
    if (!m) return null;
    var resto = m[1], ext = m[2].toLowerCase(), sufijo = '';
    var s = /(-B\d*|-protocolo)$/.exec(resto);
    if (s) { sufijo = s[1]; resto = resto.slice(0, resto.length - sufijo.length); }
    var n = /^pagina-(\d+)$/.exec(resto) || /^(\d{3,}) .+$/.exec(resto);
    if (!n) {
      // Quizá el "sufijo" era parte del nombre y el archivo es sin sufijo.
      if (sufijo) {
        resto = m[1];
        n = /^(\d{3,}) .+$/.exec(resto);
        if (n) sufijo = '';
      }
      if (!n) return null;
    }
    return { numero: parseInt(n[1], 10), base: resto, sufijo: sufijo, ext: ext };
  }

  // Los .json de página, ordenados por número.
  function ordenar(lista) {
    var out = [];
    (lista || []).forEach(function (f) {
      var p = parseArchivo(f);
      if (p && p.ext === 'json' && p.sufijo === '') out.push({ f: f, n: p.numero });
    });
    out.sort(function (a, b) { return a.n - b.n || (a.f < b.f ? -1 : a.f > b.f ? 1 : 0); });
    return out.map(function (x) { return x.f; });
  }

  var Nombres = {
    fechaCorta: fechaCorta,
    terminaEnFecha: terminaEnFecha,
    nombreConFecha: nombreConFecha,
    nombrePorDefecto: nombrePorDefecto,
    limpiarArchivo: limpiarArchivo,
    base: base,
    parseArchivo: parseArchivo,
    ordenar: ordenar
  };

  if (global) global.Nombres = Nombres;
  if (typeof module !== 'undefined' && module.exports) module.exports = Nombres;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
