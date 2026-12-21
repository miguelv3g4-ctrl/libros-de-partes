// Modo oscuro de toda la app (Miguel, dic 2026: «oscuro de verdad», incluidos menús y secciones de edición).
// No hay colores nocturnos por sección: se lee cada hoja de estilos de la app y se arma su versión oscura con reglas `html.oscuro …`
// justo después de la original. Una sección nueva queda oscura sola. Lo que debe seguir claro (papel, fotos, documentos) va en ISLAS.
// JS puro. Exporta window.Oscuro (y module.exports en Node, solo la lógica).
(function (global) {
  'use strict';

  /* =================== Lógica pura (se prueba en Node) =================== */
  // siguen con sus colores de siempre, con todo lo que llevan adentro
  var ISLAS = 'img,canvas,iframe,video,#edTexto,#camV,#banner,#rc-raiz,#rm-raiz,.esc-lienzo-caja,.aum-lienzo,.sel-card,.su-prev,.su-placa,.su-forma,' +
    '.ag-cab,.lan-esc,.bit-libro,.bit-est1,.bit-vuelo,.bit-visor,.bit-cktj,.bit-sutj,.bit-notj,.bit-carp[open]';
  var FUERA = ':not(:where(' + ISLAS.split(',').map(function (s) { return s + ',' + s + ' *'; }).join(',') + '))';
  // variables de index.html
  var VARS = { '--tinta': '#e4e1da', '--suave': '#a7aebb', '--acento': '#4a80f0', '--superficie': 'rgba(31,34,40,.94)', '--borde': 'rgba(255,255,255,.14)' };

  function hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn, l = (mx + mn) / 2, h = 0;
    if (c) { h = mx === r ? ((g - b) / c + 6) % 6 : (mx === g ? (b - r) / c + 2 : (r - g) / c + 4); h *= 60; }
    return { h: h, s: c ? c / (1 - Math.abs(2 * l - 1)) : 0, l: l, c: c };
  }
  function deHsl(h, s, l, a) {
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    var t = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return { r: Math.round((t[0] + m) * 255), g: Math.round((t[1] + m) * 255), b: Math.round((t[2] + m) * 255), a: a };
  }
  var RE = /#[0-9a-f]{3,8}\b|rgba?\([^()]*\)|\b(?:white|black)\b(?![-(])/gi;
  function leer(t) {
    t = String(t).toLowerCase(); var m;
    if (t === 'white') return { r: 255, g: 255, b: 255, a: 1 };
    if (t === 'black') return { r: 0, g: 0, b: 0, a: 1 };
    if (t.charAt(0) === '#') {
      var h = t.slice(1); if (h.length < 5) h = h.replace(/./g, '$&$&');
      if (h.length !== 6 && h.length !== 8) return null;
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 };
    }
    m = t.match(/[\d.]+%?/g); if (!m || m.length < 3) return null;
    return { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : (/%/.test(m[3]) ? parseFloat(m[3]) / 100 : +m[3]) };
  }
  function txt(c) { return c.a >= 1 ? 'rgb(' + c.r + ',' + c.g + ',' + c.b + ')' : 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + (+c.a.toFixed(3)) + ')'; }
  function amarillo(k) { return k.h >= 44 && k.h <= 66 && k.c > 0.25 && k.l > 0.7; }

  function fondo(c) {
    var k = hsl(c.r, c.g, c.b);
    if (k.l < 0.55) return (c.a < 0.3 && k.c < 0.2 && c.r + c.g + c.b > 0) ? { r: 255, g: 255, b: 255, a: Math.min(0.3, c.a * 1.4) } : c;   // sombreado leve: sobre oscuro se aclara
    if (amarillo(k)) return deHsl(k.h, 0.6, 0.62, c.a);   // las casillas amarillas siguen amarillas, menos fuertes
    if (k.c > 0.45) return c;
    if (k.c >= 0.075 && k.l < 0.985) return deHsl(k.h, Math.min(k.s, 0.4), 0.19, c.a);
    var l = k.l >= 0.97 ? 0.14 : (k.l >= 0.92 ? 0.105 : 0.16 + (0.92 - k.l) * 0.85);
    return deHsl(220, 0.11, l, c.a);
  }
  function letra(c) {
    var k = hsl(c.r, c.g, c.b);
    if (k.l >= 0.62) return c;
    if (k.c > 0.15) return deHsl(k.h, Math.min(k.s, 0.85), 0.74, c.a);
    return deHsl(k.s < 0.02 ? 40 : k.h, 0.1, 0.93 - 0.45 * k.l, Math.max(c.a, Math.min(1, c.a * 1.3)));
  }
  function borde(c) {
    var k = hsl(c.r, c.g, c.b);
    if (c.a < 1 && k.l < 0.3) return { r: 255, g: 255, b: 255, a: Math.min(0.34, c.a * 1.2 + 0.05) };
    if (c.a < 1 || k.c > 0.45) return c;
    if (k.l > 0.7) return k.c > 0.16 ? deHsl(k.h, 0.4, 0.38, 1) : deHsl(220, 0.1, 0.3, 1);
    return k.c < 0.2 ? deHsl(220, 0.1, 0.42, 1) : c;
  }
  function cambiar(v, f) { return v.replace(RE, function (m) { var c = leer(m); return c ? txt(f(c)) : m; }); }

  function lum(c) { function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); } return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function contraste(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

  // parte por un separador que no esté dentro de comillas ni paréntesis
  function partir(s, sep) {
    var out = [], q = null, d = 0, i0 = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--;
      else if (c === sep && d === 0) { out.push(s.slice(i0, i)); i0 = i + 1; }
    }
    out.push(s.slice(i0)); return out;
  }
  function selector(s) {
    s = s.trim();
    if (s === ':root' || s === 'html') return 'html.oscuro';
    if (s === 'body') return 'html.oscuro body';
    if (/^html\b/.test(s)) s = s.replace(/^html/, 'html.oscuro'); else s = 'html.oscuro ' + s;
    var m = s.match(/::[\w-]+(\([^)]*\))?$|:(?:before|after)$/), p = m ? m[0] : '';
    return s.slice(0, s.length - p.length) + FUERA + p;
  }
  // propiedades que se repiten en la versión oscura, aunque no cambien, para que el orden de unas sobre otras siga igual
  function pesa(p) { return p === 'color' || p === 'fill' || p === 'stroke' || p === 'caret-color' || /^background(-|$)/.test(p) || (/^border(-|$)/.test(p) && !/radius|collapse|spacing/.test(p)) || VARS[p] !== undefined; }
  function declaraciones(cuerpo) {
    var ds = [], bg = null, iC = -1, orig = null;
    partir(cuerpo, ';').forEach(function (d) {
      var i = d.indexOf(':'); if (i < 0) return;
      var p = d.slice(0, i).trim().toLowerCase(), v = d.slice(i + 1).trim(); if (!v || !pesa(p)) return;
      if (VARS[p] !== undefined) v = VARS[p];
      else if (/^background/.test(p)) {
        v = cambiar(v, fondo);
        var m = v.match(RE); if ((p === 'background' || p === 'background-color') && m && !/url\(/.test(v)) bg = leer(m[0]);
      } else if (/^border/.test(p)) v = cambiar(v, borde);
      else { if (p === 'color') { iC = ds.length; orig = v; } v = cambiar(v, letra); }
      ds.push([p, v]);
    });
    // si el fondo propio quedó claro (amarillo, dorado), se conserva la letra oscura
    if (iC >= 0 && bg && bg.a > 0.6) {
      var a = leer((orig.match(RE) || [''])[0]), b = leer((ds[iC][1].match(RE) || [''])[0]);
      if (a && b && contraste(a, bg) > contraste(b, bg)) ds[iC][1] = orig;
    }
    return ds.map(function (d) { return d[0] + ':' + d[1]; }).join(';');
  }
  function reglas(css) {
    var out = '', i = 0, n = css.length;
    while (i < n) {
      var a = css.indexOf('{', i); if (a < 0) break;
      var cab = css.slice(i, a).trim(), d = 1, q = null, j = a + 1;
      for (; j < n && d; j++) { var c = css.charAt(j); if (q) { if (c === '\\') j++; else if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '{') d++; else if (c === '}') d--; }
      var cu = css.slice(a + 1, j - 1); i = j;
      cab = cab.replace(/^(?:@(?:import|charset)[^;]*;\s*)+/, '');
      if (cab.charAt(0) === '@') { if (/^@(media|supports|container|layer)/.test(cab) && !/\bprint\b/.test(cab)) { var r = reglas(cu); if (r) out += cab + '{' + r + '}'; } continue; }
      if (cab.indexOf('html.oscuro') >= 0) continue;   // ya es de modo oscuro (escrita a mano)
      var ds = declaraciones(cu);
      if (ds) out += partir(cab, ',').map(selector).join(',') + '{' + ds + '}';
    }
    return out;
  }
  function oscurecer(css) { var r = reglas(String(css).replace(/\/\*[\s\S]*?\*\//g, '')); return r ? '@media screen{' + r + '}' : ''; }

  // retoques a mano: van con html.oscuro.oscuro para quedar por encima de lo automático
  var H = 'html.oscuro.oscuro ';
  function h(sel, d) { return sel.split(',').map(function (s) { return H + s; }).join(',') + '{' + d + '}'; }
  var RETOQUES = '@media screen{html.oscuro{color-scheme:dark}' +
    h('iframe,#edTexto,.esc-lienzo-caja,.bit-cktj,.bit-sutj,.bit-notj,.bit-carp[open],.bit-visor', 'color-scheme:light') +
    h('.bit-cktj,.bit-sutj,.bit-notj,.bit-carp[open]', 'color:#2a1d0e') +
    // papel y documentos dentro de la app: un poco más tenues
    h('.bit-cuerpo>.bit-visor,.bit-cktj,.bit-ficha', 'filter:brightness(.87)') +
    // hoja de notas: colores de tinta y barra de desplazamiento visibles sobre la barra oscura
    h('#tinta .col .pt', 'outline:1px solid rgba(255,255,255,.4)') + h('#sbar', 'background:rgba(255,255,255,.34)') + h('#sbar.arr', 'background:rgba(110,155,255,.75)') +
    h('.btn.tono,.pill,.gr.sel,#tinta .btn.sel,#bAumento.on,#bMas.on,#menuBorr .btn.sel', 'background-color:rgba(90,140,255,.2)') +
    h('#toast,#tip,#chipBorr', 'background:#3a404c') + h('#tip::before', 'background:#3a404c') + h('#nube.sy-aldia,#nube.sy-sincronizando,#nube.sy-sinconexion,#nube.sy-apagado,#nube.sy-error', 'border-color:rgba(255,255,255,.14)') +
    h('.sel-card,.su-forma,.sel-card span', 'color:#1f2430') + h('.sel-card', 'background:#d9dce2') + h('.su-forma,.su-placa,.su-prev', 'filter:brightness(.88)') +
    // Set-Up: amarillo = se llena, rojo = se revisa, verde = lo puso la app; la letra siempre se lee
    h('.su-in:focus', 'background:#f1e48f;color:#17181c') + h('.su-in.su-c', 'background:#15171b;color:#e4e1da') + h('.su-in.rojo:focus', 'background:#15171b;color:#ff9a90') +
    h('.su-campo.auto .su-in,.su-campo.auto .su-pil:not(.on)', 'background:#8fcfae;color:#10231a') + h('.su-campo.sug .su-in,.su-campo.sug .su-pil:not(.on)', 'background:#a3d9b4;color:#10231a') +
    h('.su-mq', 'background:#16181d!important;color:#e4e1da!important') +
    // Agenda: el encabezado de etapa conserva su color, más tenue
    h('.ag-cab', 'filter:brightness(.82);color:#1f2430') + h('.ag-sel', 'background:#3a62b0;border-color:#3a62b0') +
    h('.bib-meta', 'color:#a7aebb!important') + h('.bus-fr mark', 'color:#17181c') +
    h('.ldp-cerrar-secc.reabrir', 'background:#1d3527!important;color:#8fdcaa!important;border-color:#3d6b4e!important') +
    h('.ldp-modo>span.on', 'color:#ffb45c') + h('#iniTapa,#adios', 'background:#201d1a;color:#e4d9c4') +
    '}';

  var logica = { oscurecer: oscurecer, fondo: fondo, letra: letra, borde: borde, leer: leer, contraste: contraste, selector: selector, ISLAS: ISLAS, RETOQUES: RETOQUES };
  if (!global || !global.document) { if (typeof module !== 'undefined' && module.exports) module.exports = { logica: logica }; return; }

  /* =================== Navegador =================== */
  var doc = global.document, raiz = doc.documentElement, obs = null, CLAVE = 'ldp.oscuro';
  function activo() { return raiz.classList.contains('oscuro'); }
  function una(st) {
    if (st.hasAttribute('data-osc')) return;
    st.setAttribute('data-osc', '1');
    var css = ''; try { css = oscurecer(st.textContent); } catch (e) { return; }   // si una hoja no se puede leer, esa parte queda clara
    if (!css) return;
    var n = doc.createElement('style'); n.setAttribute('data-osc', 'n'); n.textContent = css; st.parentNode.insertBefore(n, st.nextSibling);
  }
  function todas() { Array.prototype.forEach.call(doc.querySelectorAll('style'), una); }
  function encender() {
    if (!doc.getElementById('osc-retoques')) { var r = doc.createElement('style'); r.id = 'osc-retoques'; r.setAttribute('data-osc', 'n'); r.textContent = RETOQUES; doc.head.appendChild(r); }
    todas();
    // cada sección agrega sus estilos la primera vez que se abre: se oscurecen antes de que se pinten
    if (!obs && global.MutationObserver) { obs = new global.MutationObserver(function () { if (activo()) todas(); }); obs.observe(doc.head, { childList: true }); }
  }
  function barra() { var m = doc.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', activo() ? '#1e2127' : '#2f6fed'); }
  function poner(si) {
    raiz.classList.toggle('oscuro', !!si);
    try { global.localStorage.setItem(CLAVE, si ? '1' : ''); } catch (e) { /* nada */ }
    if (si) encender();
    barra();
  }
  if (activo()) { encender(); barra(); }   // la clase la pone index.html antes de pintar
  global.Oscuro = { activo: activo, poner: poner, logica: logica };
})(typeof window !== 'undefined' ? window : null);
