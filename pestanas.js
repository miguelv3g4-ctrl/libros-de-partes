/* pestanas.js - lógica pura de las pestañas de hojas abiertas (sin DOM). Exporta window.Pestanas.
 *   var P = Pestanas.crear({ max: 8 })
 *   P.abrir(datos)      -> pestaña {id, ...datos} (queda activa) o null si ya hay el máximo
 *   P.cerrar(id)        -> id de la pestaña que queda activa (null si no quedó ninguna)
 *   P.activar(id)       -> true/false
 *   P.buscar(fn)        -> primera pestaña que cumple fn
 *   P.lista, P.activa   -> arreglo de pestañas e id de la activa
 *   P.indice()          -> {orden:[ids], activa} para guardar
 *   Pestanas.indiceValido(obj) -> {orden, activa} limpio o null
 * Sin librerías. */
(function (global) {
  'use strict';
  function crear(opc) {
    var max = (opc && opc.max) || 8;
    var cont = 0;
    var P = { lista: [], activa: null };
    function nuevoId() { cont++; return 'p' + Date.now().toString(36) + cont.toString(36); }
    P.abrir = function (datos, id) {
      if (P.lista.length >= max) return null;
      var t = Object.assign({}, datos || {}, { id: id || nuevoId() });
      P.lista.push(t);
      P.activa = t.id;
      return t;
    };
    P.obtener = function (id) { for (var i = 0; i < P.lista.length; i++) if (P.lista[i].id === id) return P.lista[i]; return null; };
    P.buscar = function (fn) { for (var i = 0; i < P.lista.length; i++) if (fn(P.lista[i])) return P.lista[i]; return null; };
    P.activar = function (id) { if (!P.obtener(id)) return false; P.activa = id; return true; };
    P.cerrar = function (id) {
      var i = -1;
      for (var k = 0; k < P.lista.length; k++) if (P.lista[k].id === id) i = k;
      if (i < 0) return P.activa;
      P.lista.splice(i, 1);
      if (P.activa === id) P.activa = P.lista.length ? P.lista[Math.min(i, P.lista.length - 1)].id : null;
      return P.activa;
    };
    P.indice = function () { return { orden: P.lista.map(function (t) { return t.id; }), activa: P.activa }; };
    P.lleno = function () { return P.lista.length >= max; };
    return P;
  }
  function indiceValido(o) {
    if (!o || !Array.isArray(o.orden)) return null;
    var orden = o.orden.filter(function (x, i, a) { return typeof x === 'string' && x && a.indexOf(x) === i; }).slice(0, 8);
    if (!orden.length) return null;
    return { orden: orden, activa: orden.indexOf(o.activa) >= 0 ? o.activa : orden[0] };
  }
  var api = { crear: crear, indiceValido: indiceValido };
  global.Pestanas = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
