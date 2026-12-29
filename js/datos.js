/* Lectura de datos de campo (CSV o texto pegado), ejemplos sintéticos e interpretación orientativa. */
(function (root) {
  "use strict";
  var D = (typeof module !== "undefined" && module.exports) ? require("./directo.js") : root.Directo;
  var N = (typeof module !== "undefined" && module.exports) ? require("../vendor/nucleo/nucleo.js") : root.Nucleo;

  // La lectura histórica de filas excluidas se mantiene aparte en numeroAnterior.
  var numero = N.numero, listaNumeros = N.lista;

  /* Columnas reconocidas por su encabezado (sin distinguir mayúsculas ni tildes). */
  var NOMBRES = [
    ["s", /^(ab\/?2|ab2|l|semiab|ab_2|a\/?b\/?2|distancia)$/],
    ["a", /^(a|wenner|sep|separacion|espaciado)$/],
    ["b", /^(mn\/?2|mn2|b|mn_2)$/],
    ["mn", /^(mn)$/],
    ["ab", /^(ab)$/],
    ["obs", /^(rho_?a|ρa|ρ_?a|ra|rhoa|pa|resistividad|resistividad_?aparente|rho|ohm\.?m|ohmm)$/],
    ["V", /^(v|dv|δv|mv|voltaje|potencial|vmn|delta_?v)$/],
    ["I", /^(i|ma|corriente|intensidad)$/],
    ["R", /^(r|resistencia|v\/i|ohm|ohmios)$/],
    ["err", /^(err|error|error_?%|%|desv|sd|err%)$/]
  ];
  function normalizarNombre(t) {
    return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/\s+/g, "").trim();
  }

  /* Unidad escrita en el encabezado de V, I o R: "V (mV)", "I [A]", "mA", "R (mΩ)".
     Devuelve {factor, nombre} respecto de V, A u Ω, o null si el encabezado no la dice. */
  var UNIDADES = {
    V: [[/^(v|volts?|voltios?)$/, 1, "V"], [/^(mv|milivolts?|milivoltios?)$/, 1e-3, "mV"], [/^([uµμ]v|microvolts?|microvoltios?)$/, 1e-6, "µV"]],
    I: [[/^(a|amps?|amperes?|amperios?)$/, 1, "A"], [/^(ma|mamps?|miliamps?|miliamperes?|miliamperios?)$/, 1e-3, "mA"], [/^([uµμ]a|microamps?|microamperios?)$/, 1e-6, "µA"]],
    L: [[/^(m|metros?|mts?)$/, 1, "m"], [/^(ft|feet|foot|pies?|')$/, 0.3048, "ft"], [/^(cm|centimetros?)$/, 0.01, "cm"], [/^(km|kilometros?)$/, 1000, "km"]],
    R: [[/^(ω|ohms?|ohmios?)$/, 1, "Ω"], [/^(mω|mohms?|miliohms?|miliohmios?)$/, 1e-3, "mΩ"], [/^(kω|kohms?|kiloohms?|kiloohmios?)$/, 1e3, "kΩ"]]
  };
  /* Para las distancias la unidad solo vale entre paréntesis: «a» o «m» sueltas son nombres de columna. */
  function entreParentesis(t) { var m = /[(\[]([^)\]]*)[)\]]/.exec(String(t)); return m ? m[1] : ""; }
  function unidadDe(encabezado, tipo) {
    var m = /[(\[]([^)\]]*)[)\]]/.exec(String(encabezado)), t = (m ? m[1] : String(encabezado)).trim();
    if (!m && /^v$/i.test(t)) return null;                  // «V» sola es el nombre de la columna, no la unidad
    if (/^M(\u03a9|\u2126|ohm)/.test(t)) return { factor: 1e6, nombre: "MΩ" };
    t = t.toLowerCase().replace(/\s+/g, "");
    for (var k = 0; k < UNIDADES[tipo].length; k++) if (UNIDADES[tipo][k][0].test(t)) return { factor: UNIDADES[tipo][k][1], nombre: UNIDADES[tipo][k][2] };
    return null;
  }

  /* «1.200» puede ser mil doscientos o 1,2. Se avisa solo si leerlo como 1,2 rompe la serie (menos de 1/50 del
     valor anterior o siguiente) y como 1200 encaja (dentro de un factor 10). */
  function pareceMiles(celda, vecinos) {
    var t = String(celda === undefined ? "" : celda).trim();
    if (!/^[1-9]\d{0,2}[.,]\d{3}$/.test(t)) return false;
    var v = numero(t);
    return vecinos.some(function (x) { return x > 0 && v < x / 50 && v * 1000 >= x / 10 && v * 1000 <= x * 10; });
  }

  /* texto: CSV o tabla pegada. arreglo: "S" o "W". errDefecto: error relativo en % para filas sin error.
     Devuelve {medidas, obs, err, usar, avisos, columnas}. */
  function leer(texto, arreglo, errDefecto) {
    return analizar(texto, arreglo, errDefecto, false);
  }

  // Los estados anteriores solo guardaban índices después de ordenar. Reconstruir aquel orden
  // para identificar las filas originales. Ninguna magnitud antigua se entrega a la inversión.
  function filasAnteriores(texto, arreglo, errDefecto) {
    return analizar(texto, arreglo, errDefecto, true).filas;
  }

  function numeroAnterior(t) {
    var v = String(t == null ? "" : t).replace(/\s/g, "").replace(/^[−–]/, "-");
    return /^[+-]?(\d+([.,]\d*)?|[.,]\d+)(e[+-]?\d+)?$/i.test(v) ? Number(v.replace(",", ".")) : NaN;
  }

  function analizar(texto, arreglo, errDefecto, anterior) {
    var convertir = anterior ? numeroAnterior : numero;
    var avisos = [], lineas = [], filas = [];
    var out = { medidas: [], obs: [], err: [], usar: [], avisos: avisos, filas: [] };
    String(texto || "").split(/\r\n?|\n/).forEach(function (l, i) {
      var t = l.replace(/#.*$/, "");
      if (!t.trim()) return;
      lineas.push(anterior ? t.trim() : t.replace(/^[^\S\t]+|[^\S\t]+$/g, ""));
      filas.push(i + 1);
    });
    if (!lineas.length) { avisos.push("No hay datos."); return out; }
    var l0 = lineas[0], sep;
    if (/;/.test(l0)) sep = ";";
    else if (/\t/.test(l0)) sep = "\t";
    else if (/,/.test(l0) && !l0.trim().split(/\s+/).every(function (t) { return /^-?\d+(,\d+)?$/.test(t); })) sep = ",";
    else sep = /\s+/;
    var partir = function (l) { return l.split(sep).map(function (x) { return x.trim(); }); };
    var primera = partir(lineas[0]), cols = {};
    var noNumerica = primera.some(function (c) { return isNaN(convertir(c)); });
    // Un dato inválido no convierte toda la primera fila en un encabezado.
    var cabecera = noNumerica && (anterior || primera.every(function (c) {
      return !/^[+−–-]?(?:\d|[.,]\d)/.test(c);
    }));
    if (cabecera) {
      primera.forEach(function (c, i) {
        var n = normalizarNombre(c);
        for (var k = 0; k < NOMBRES.length; k++) if (NOMBRES[k][1].test(n) && cols[NOMBRES[k][0]] === undefined) { cols[NOMBRES[k][0]] = i; break; }
      });
      lineas = lineas.slice(1); filas.shift();
    } else {
      var nc = primera.length;
      if (arreglo === "W") { cols.a = 0; cols.obs = 1; if (nc >= 3) cols.err = 2; }
      else if (nc === 2) { cols.s = 0; cols.obs = 1; }
      else { cols.s = 0; cols.b = 1; cols.obs = 2; if (nc >= 4) cols.err = 3; }
    }
    if (arreglo === "W" && cols.a === undefined && cols.s !== undefined) cols.a = cols.s;
    out.columnas = cols;
    var distancia = arreglo === "W" ? cols.a : (cols.s !== undefined ? cols.s : cols.ab);
    if (distancia === undefined) { avisos.push(arreglo === "W" ? "Falta la columna de la separación a." : "Falta la columna AB/2."); return out; }
    var tieneRho = cols.obs !== undefined, tieneVI = cols.V !== undefined && cols.I !== undefined, tieneR = cols.R !== undefined;
    if (!tieneRho && !tieneVI && !tieneR) { avisos.push("Falta la resistividad aparente, o V e I, o R = V/I."); return out; }
    // V/I en ohmios: se convierte con las unidades del encabezado. Con una sola de las dos no se sabe la escala.
    var factorR = 1, falta = null;
    if (tieneR) { var uR = unidadDe(primera[cols.R], "R"); if (uR) factorR = uR.factor; }
    else if (tieneVI) {
      var uV = unidadDe(primera[cols.V], "V"), uI = unidadDe(primera[cols.I], "I");
      if (uV && uI) {
        factorR = uV.factor / uI.factor;
        if (Math.abs(factorR - 1) > 1e-9 && !tieneRho) avisos.push("V está en " + uV.nombre + " e I en " + uI.nombre + ": se convirtieron para calcular ρa = K·V/I.");
      } else if (uV || uI) falta = "El encabezado dice la unidad de " + (uV ? "V (" + uV.nombre + ") pero no la de I" : "I (" + uI.nombre + ") pero no la de V") + ". Escribe las dos, por ejemplo «V (mV)» e «I (mA)».";
      else if (!tieneRho) avisos.push("V e I no dicen sus unidades: se supone que son coherentes (mV y mA, o V y A). Para asegurarlo, escribe «V (mV)» e «I (mA)» en el encabezado.");
      if (falta && !tieneRho) { avisos.push(falta); return out; }
    }
    // Distancias en pies, centímetros o kilómetros si el encabezado lo dice: «AB/2 (ft)». El modelo trabaja en metros.
    var uS = cabecera ? unidadDe(entreParentesis(primera[distancia]), "L") : null, fS = uS ? uS.factor : 1;
    var colB = arreglo === "W" ? undefined : (cols.b !== undefined ? cols.b : cols.mn), uB = cabecera && colB !== undefined ? unidadDe(entreParentesis(primera[colB]), "L") : null;
    var fB = uB ? uB.factor : fS;
    if (fS !== 1 || fB !== 1) avisos.push("Las distancias están en " + (uS ? uS.nombre : uB.nombre) + (uS && uB && uS.nombre !== uB.nombre ? " y " + uB.nombre : "") + ": se convirtieron a metros.");
    if (!anterior) [distancia, cols.obs].forEach(function (k) {
      if (k === undefined) return;
      var celdas = lineas.map(function (l) { return partir(l)[k]; }), val = celdas.map(numero);
      celdas.forEach(function (c, i) {
        if (pareceMiles(c, [val[i - 1], val[i + 1]])) avisos.push("Fila " + filas[i] + ": «" + c + "» se leyó como " + val[i] + ". Si es " + Math.round(val[i] * 1000) + ", escríbelo sin separador de miles.");
      });
    });
    var sinMN = 0, descartadas = 0;
    function omitir(k, motivo) {
      if (!anterior && descartadas < 5) avisos.push("Fila " + filas[k] + " omitida. " + motivo);
      descartadas++;
    }
    lineas.forEach(function (l, k) {
      var c = partir(l), s = convertir(c[distancia]) * fS;
      if (arreglo !== "W" && cols.s === undefined && cols.ab !== undefined) s = s / 2;
      var b = arreglo === "W" ? 0 : (cols.b !== undefined ? convertir(c[cols.b]) : (cols.mn !== undefined ? convertir(c[cols.mn]) / 2 : NaN)) * fB;
      if (!(s > 0) || (!anterior && !isFinite(s))) { omitir(k, "Revisa la separación de los electrodos."); return; }
      if (!anterior && colB !== undefined && c[colB] && !isFinite(b)) { omitir(k, "Revisa MN/2."); return; }
      var med = arreglo === "W" ? { arreglo: "W", s: s } : { arreglo: "S", s: s, b: b > 0 ? b : 0 };
      if (med.b >= med.s) { omitir(k, "MN/2 no puede ser mayor o igual que AB/2."); return; }
      var rho = tieneRho ? convertir(c[cols.obs]) : NaN;
      if (!(rho > 0)) {
        var corriente = tieneVI ? convertir(c[cols.I]) : NaN;
        if (!anterior && !tieneR && corriente === 0) { omitir(k, "La corriente no puede ser cero."); return; }
        var R = tieneR ? convertir(c[cols.R]) : (tieneVI ? convertir(c[cols.V]) / corriente : NaN);
        R = falta ? NaN : R * factorR;
        var K = arreglo === "W" ? D.factorWenner(s) : (b > 0 ? D.factorSchlumberger(s, b) : NaN);
        if (!(K > 0) && R > 0) { omitir(k, "Para calcular rho_a desde V e I hace falta MN/2."); return; }
        rho = K * R;
      }
      if (!(rho > 0) || (!anterior && !isFinite(rho))) { omitir(k, "Revisa la resistividad o las medidas de tensión y corriente."); return; }
      if (arreglo !== "W" && !(b > 0)) sinMN++;
      var e = cols.err !== undefined ? convertir(c[cols.err]) : NaN;
      out.filas.push(filas[k]);
      out.medidas.push(med); out.obs.push(rho); out.err.push((e > 0 ? e : errDefecto) / 100); out.usar.push(true);
    });
    if (descartadas > 5) avisos.push("Se omitieron otras " + (descartadas - 5) + " filas inválidas.");
    if (sinMN && arreglo !== "W") avisos.push("Sin MN/2 en " + sinMN + " filas: se modelan como Schlumberger ideal (MN muy pequeño frente a AB).");
    if (out.medidas.length && out.medidas.length < 6) avisos.push("Con menos de 6 puntos la inversión queda muy poco restringida.");
    // Orden por distancia (estable dentro de cada MN).
    var idx = out.medidas.map(function (_, i) { return i; }).sort(function (i, j) { return out.medidas[i].s - out.medidas[j].s || (out.medidas[i].b || 0) - (out.medidas[j].b || 0); });
    ["medidas", "obs", "err", "usar", "filas"].forEach(function (k) { out[k] = idx.map(function (i) { return out[k][i]; }); });
    return out;
  }

  /* Texto CSV de unos datos (para guardar o exportar). */
  function aTexto(d) {
    var W = d.medidas.length && d.medidas[0].arreglo === "W";
    var l = [W ? "a;rho_a;error_%" : "AB/2;MN/2;rho_a;error_%"];
    d.medidas.forEach(function (m, i) {
      var e = +(d.err[i] * 100).toFixed(2), r = +d.obs[i].toPrecision(5);
      l.push(W ? [m.s, r, e].join(";") : [m.s, m.b || 0, r, e].join(";"));
    });
    return l.join("\n");
  }

  /* Segmentos de un Schlumberger: grupos de mediciones con el mismo MN/2. */
  function segmentos(d) {
    var mapa = {}, lista = [];
    d.medidas.forEach(function (m, i) { var k = m.arreglo === "W" ? "W" : String(m.b || 0); if (!(k in mapa)) { mapa[k] = lista.length; lista.push({ b: m.b || 0, idx: [] }); } lista[mapa[k]].idx.push(i); });
    return lista;
  }

  // ---------------------------------------------------------------- ejemplos sintéticos
  function azar(semilla) { var a = semilla >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(r) { var u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
  /* Distancias AB/2 usuales en campo: 6 por década, con MN/2 que cambia y empalmes repetidos. */
  function distanciasCampo(smax) {
    var base = [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500];
    var out = [];
    base.filter(function (s) { return s <= smax; }).forEach(function (s) {
      if (s <= 10) out.push({ arreglo: "S", s: s, b: 0.25 });
      if (s >= 8 && s <= 60) out.push({ arreglo: "S", s: s, b: 2 });
      if (s >= 50) out.push({ arreglo: "S", s: s, b: 10 });
    });
    return out;
  }
  var EJEMPLOS = {
    aluvial: { nombre: "Sintético: arcilla, acuífero aluvial y roca (tipo HA)", arreglo: "S", rho: [80, 12, 150, 2000], h: [2, 6, 25], smax: 300, ruido: 0.03, semilla: 3 },
    saprolito: { nombre: "Sintético: suelo, roca meteorizada y roca fresca (tipo H)", arreglo: "S", rho: [400, 45, 3000], h: [3, 18], smax: 200, ruido: 0.03, semilla: 5 },
    salino: { nombre: "Sintético: duna, agua dulce y agua salada (tipo KQ)", arreglo: "S", rho: [600, 900, 40, 1.5], h: [1.5, 6, 12], smax: 300, ruido: 0.03, semilla: 9 },
    wenner: { nombre: "Sintético Wenner: suelo, grava y arcilla (tipo K)", arreglo: "W", rho: [60, 450, 25], h: [1.5, 5], smax: 80, ruido: 0.025, semilla: 13 },
    // Lecturas de campo, de dominio público: Bisdorf (2002), sondeo ADRS 101. AB/2 en m y resistividad aparente en Ω·m; el informe no dice el MN/2 de cada lectura.
    usgs: { nombre: "Medido: ADRS 101, desierto de Amargosa, Nevada (USGS)", arreglo: "S", medido: true, error: 0.05,
      campo: "0.91 860,1.22 1060,1.83 950,2.44 870,3.05 798,3.05 702,4.27 375,6.1 170,9.14 75,12.19 67,18.29 67,24.38 72,30.48 77,30.48 72,42.67 77,60.96 67,91.44 60,121.92 51,91.44 54,121.92 51,182.88 49,243.84 46.5,304.8 45,304.8 46,426.72 46,609.6 49,914.4 54,914.4 54,1219.2 58,1828.8 65,2438.4 89" }
  };
  function ejemplo(clave) {
    var e = EJEMPLOS[clave], r = azar(e.semilla), med;
    if (e.medido) {
      var l = e.campo.split(",").map(function (x) { return x.split(" ").map(Number); });
      return { medidas: l.map(function (x) { return { arreglo: "S", s: x[0], b: 0 }; }), obs: l.map(function (x) { return x[1]; }),
        err: l.map(function () { return e.error; }), usar: l.map(function () { return true; }), nombre: e.nombre, arreglo: e.arreglo };
    }
    if (e.arreglo === "W") { med = []; [0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80].forEach(function (a) { if (a <= e.smax) med.push({ arreglo: "W", s: a }); }); }
    else med = distanciasCampo(e.smax);
    var lim = D.curva(med, e.rho, e.h);
    return { medidas: med, obs: lim.map(function (v) { return +(v * Math.exp(e.ruido * gauss(r))).toPrecision(4); }),
      err: med.map(function () { return e.ruido; }), usar: med.map(function () { return true; }), verdadero: { rho: e.rho, h: e.h }, nombre: e.nombre, arreglo: e.arreglo };
  }

  // ---------------------------------------------------------------- interpretación orientativa
  /* Rangos de Loke (2015, p. 5), quien resume a Keller y Frischknecht (1966), Daniels y Alberty (1966) y Telford et al. (1990). */
  var RANGOS = [
    { nombre: "agua de mar", min: 0.15, max: 0.3 },
    { nombre: "agua subterránea (como fluido)", min: 10, max: 100, nota: "resistividad del agua, no de la formación" },
    { nombre: "sedimentos no consolidados", min: 10, max: 1000 },
    { nombre: "rocas sedimentarias", min: 10, max: 10000 },
    { nombre: "rocas ígneas y metamórficas", min: 1000, max: 1e7 }
  ];
  /* Ley de Archie (1942) para un sedimento limpio y saturado: rho = rho_w φ^(−m).
     m ≈ 1.3 en arenas no consolidadas y 1.8 a 2.0 en areniscas consolidadas (Archie, 1942). */
  function archie(rhow, phi, m) { return rhow * Math.pow(phi, -m); }
  function ventanaAcuifero(rhow, phiMin, phiMax) {
    return { min: archie(rhow, phiMax, 1.3), max: archie(rhow, phiMin, 2.0) };
  }
  var DELGADA = "Muy delgada para su profundidad: el sondeo no fija su resistividad, así que no se puede leer su material.";
  function interpretarCapa(rho, rhow, phiMin, phiMax) {
    var v = ventanaAcuifero(rhow, phiMin, phiMax), compatibles = RANGOS.filter(function (r) { return rho >= r.min && rho <= r.max && !r.nota; }).map(function (r) { return r.nombre; });
    var lectura;
    if (rho < 1) lectura = "Muy conductora: agua salada, arcilla con agua salobre o minerales metálicos.";
    else if (rho < v.min) lectura = "Más conductora que un acuífero limpio con esa agua: arcilla, limo, sedimento con arcilla o agua más salina.";
    else if (rho <= v.max) lectura = "Dentro del rango de un sedimento limpio saturado con esa agua (posible acuífero de arena o grava), o de roca muy fracturada.";
    else if (rho < 1000) lectura = "Más resistiva que un acuífero saturado con esa agua: sedimento seco o poco saturado, grava gruesa o roca meteorizada.";
    else lectura = "Muy resistiva: roca poco fracturada, grava seca o sedimento seco.";
    return { compatibles: compatibles, lectura: lectura, ventana: v };
  }

  var X = { leer: leer, filasAnteriores: filasAnteriores, aTexto: aTexto, segmentos: segmentos, ejemplo: ejemplo, EJEMPLOS: EJEMPLOS, distanciasCampo: distanciasCampo,
    RANGOS: RANGOS, archie: archie, ventanaAcuifero: ventanaAcuifero, interpretarCapa: interpretarCapa, DELGADA: DELGADA, numero: numero, listaNumeros: listaNumeros };
  if (typeof module !== "undefined" && module.exports) module.exports = X; else root.Datos = X;
})(this);
