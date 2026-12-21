// Páginas sin scroll (regla de Miguel, dic 2026): ninguna ficha se desliza hacia abajo; lo que no cabe pasa a una ficha adicional.
// Reparte tarjetas (título + contenido) en páginas de alto fijo y parte tablas por filas, listas por puntos y textos por palabras.
// JS puro: quien llama crea las páginas y dice si algo cabe. Exporta window.Paginas (y module.exports en Node).
(function (global) {
  'use strict';
  var TODO = 'todo';   // no se pudo dejar nada: hay que pasar la pieza completa

  function clase(n, c) { return (' ' + (n.className || '') + ' ').indexOf(' ' + c + ' ') >= 0; }
  function hijos(n) { return Array.prototype.slice.call(n.children || []); }
  function contenedor(n) {
    return /^(TABLE|TBODY|UL|OL)$/.test(n.tagName) || (n.tagName === 'DIV' && ['tjc', 'gen', 'nt', 'al'].some(function (c) { return clase(n, c); }));
  }
  function esCabecera(fila) { var h = hijos(fila); return h.length > 0 && h.every(function (c) { return c.tagName === 'TH'; }); }
  function alInicio(p, n) { p.insertBefore(n, p.firstChild); }

  // texto corrido (resumen, notas largas): se queda lo que cabe, por palabras
  function partirTexto(n, cabe) {
    var ps = String(n.textContent || '').split(/\s+/).filter(Boolean), total = ps.length;
    if (total < 16) return TODO;
    var a = 0, b = total - 1;
    while (a < b) { var m = Math.ceil((a + b) / 2); n.textContent = ps.slice(0, m).join(' '); if (cabe()) a = m; else b = m - 1; }
    if (a < 8) { n.textContent = ps.join(' '); return TODO; }
    a = Math.min(a, total - 4);
    n.textContent = ps.slice(0, a).join(' ');
    var r = n.cloneNode(false); r.textContent = ps.slice(a).join(' ');
    return r;
  }

  // deja en «n» lo que cabe y devuelve una copia con lo demás; null si todo cabía; TODO si no puede quedar nada
  function partir(n, cabe) {
    if (cabe()) return null;
    var hs = hijos(n);
    if (!hs.length) return /^(LI|DIV|P)$/.test(n.tagName) ? partirTexto(n, cabe) : TODO;
    if (!contenedor(n)) return TODO;
    var cab = n.tagName === 'TBODY' && esCabecera(hs[0]) ? hs.shift() : null;
    var resto = n.cloneNode(false), quedan = hs.length;
    while (quedan > 0 && !cabe()) {
      var k = hs[quedan - 1], sig = k.nextSibling;
      n.removeChild(k);
      if (cabe()) {   // k es la pieza que cruza el borde: se intenta partirla
        n.insertBefore(k, sig);
        var r = partir(k, cabe);
        if (r && r !== TODO) { alInicio(resto, r); break; }
        n.removeChild(k);
      }
      alInicio(resto, k); quedan--;
    }
    if (quedan === 0) { while (resto.firstChild) n.appendChild(resto.firstChild); return TODO; }
    if (cab) alInicio(resto, cab.cloneNode(true));
    return resto;
  }

  /* o.grupos: [{ secs: [sección] }] · o.nueva(iGrupo) → página · o.poner(página, sección, continuación) → { tarjeta, cuerpo } (cuerpo = .tjc)
     o.mover(tarjeta, página) · o.cabe(página) · o.ajustar(página): último recurso, letra más pequeña */
  function repartir(o) {
    var total = 0;
    (o.grupos || []).forEach(function (g, ig) {
      if (!g.secs || !g.secs.length) return;
      var pag = o.nueva(ig), llenas = 0; total++;
      g.secs.forEach(function (sec) {
        var t = o.poner(pag, sec, false);
        if (!o.cabe(pag) && llenas > 0) { var ant = pag; pag = o.nueva(ig); total++; o.mover(t.tarjeta, pag); o.ajustar(ant); llenas = 0; }
        for (var v = 0; v < 60 && !o.cabe(pag); v++) {
          var p = pag, r = partir(t.cuerpo, function () { return o.cabe(p); });
          if (!r || r === TODO) break;
          o.ajustar(pag); pag = o.nueva(ig); total++;
          t = o.poner(pag, sec, true);
          while (r.firstChild) t.cuerpo.appendChild(r.firstChild);
        }
        llenas++;
      });
      o.ajustar(pag);
    });
    return total;
  }

  // la letra más grande con la que salen menos páginas: medir(escala) → cuántas salen
  var ESCALAS = [1, 0.93, 0.86];   // con 0.86 la letra de las tablas queda en unos 15 px: se lee claro
  function mejorEscala(medir, escalas) {
    var m = null;
    (escalas || ESCALAS).forEach(function (z) { var n = medir(z); if (!m || n < m.n) m = { z: z, n: n }; });
    return m.z;
  }

  var Paginas = { ESCALAS: ESCALAS, mejorEscala: mejorEscala, partir: partir, repartir: repartir, TODO: TODO };
  if (global) global.Paginas = Paginas;
  if (typeof module !== 'undefined' && module.exports) module.exports = Paginas;
})(typeof window !== 'undefined' ? window : null);
