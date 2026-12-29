/* Trabajador: hace las inversiones y el muestreo fuera del hilo de la página para que no se congele. */
/* global importScripts, Inversion */
// Con la misma huella que la página, para no mezclar archivos de dos versiones.
importScripts("filtro.js" + self.location.search, "directo.js" + self.location.search, "inversion.js" + self.location.search);
self.onmessage = function (ev) {
  var m = ev.data, id = m.id;
  var avance = function (f) { self.postMessage({ id: id, progreso: f }); };
  try {
    self.postMessage({ id: id, resultado: Inversion.ejecutar(m, avance) });
  } catch (e) {
    self.postMessage({ id: id, error: String(e && e.message || e) });
  }
};
