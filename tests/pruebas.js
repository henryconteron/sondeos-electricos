/* Pruebas de la herramienta de sondeos eléctricos verticales. Uso: node tests/pruebas.js */
"use strict";
var path = require("path");
var D = require(path.join(__dirname, "../js/directo.js"));
var I = require(path.join(__dirname, "../js/inversion.js"));
var X = require(path.join(__dirname, "../js/datos.js"));
var R = require(path.join(__dirname, "referencias.json"));

var total = 0, fallas = 0, seccion = "";
function ok(cond, msg) { total++; if (!cond) { fallas++; console.log("FALLA [" + seccion + "]: " + msg); } }
function rel(a, b) { return Math.abs(a / b - 1); }
function cerca(a, b, tol, msg) { ok(rel(a, b) <= tol, msg + " (" + a + " vs " + b + ", dif. rel. " + rel(a, b).toExponential(2) + ")"); }
function maxRel(f, g, lista) { var m = 0; lista.forEach(function (x) { m = Math.max(m, rel(f(x), g(x))); }); return m; }
function logspace(a, b, n) { var o = []; for (var k = 0; k < n; k++) o.push(Math.pow(10, a + (b - a) * k / (n - 1))); return o; }
function informe(nombre, valor) { console.log("  " + nombre + (valor ? ": " + valor : "")); }

// ---------------------------------------------------------------- 1. Semiespacio homogéneo
seccion = "semiespacio";
logspace(-1, 4, 11).forEach(function (s) {
  cerca(D.schlumbergerIdeal(s, [137], []), 137, 1e-12, "Schlumberger ideal s=" + s);
  cerca(D.schlumberger(s, s / 10, [137, 137], [5]), 137, 1e-9, "Schlumberger MN finito, dos capas iguales, s=" + s);
  cerca(D.wenner(s, [137, 137, 137], [2, 30]), 137, 1e-9, "Wenner, tres capas iguales, a=" + s);
});

// ---------------------------------------------------------------- 2. Dos capas: solución exacta por imágenes
seccion = "dos capas exactas";
var peorS = 0, peorW = 0, peorF = 0;
function Gimg(r, r1, r2, h) { var k = (r2 - r1) / (r2 + r1), s = 0, kn = 1; for (var n = 1; n < 5e6; n++) { kn *= k; s += kn / Math.sqrt(r * r + 4 * n * n * h * h); if (Math.abs(kn) < 1e-18) break; } return r1 * (1 / r + 2 * s); }
[-0.99, -0.95, -0.8, -0.5, -0.2, 0.2, 0.5, 0.8, 0.95, 0.99].forEach(function (k) {
  var r1 = 50, r2 = r1 * (1 + k) / (1 - k);
  logspace(-2, 3, 41).forEach(function (s) {
    peorS = Math.max(peorS, rel(D.schlumbergerIdeal(s, [r1, r2], [1]), D.dosCapasSchlumberger(s, r1, r2, 1)));
    peorW = Math.max(peorW, rel(D.wenner(s, [r1, r2], [1]), D.dosCapasWenner(s, r1, r2, 1)));
    var b = s / 5, ex = 2 * (Gimg(s - b, r1, r2, 1) - Gimg(s + b, r1, r2, 1)) / (2 / (s - b) - 2 / (s + b));
    peorF = Math.max(peorF, rel(D.schlumberger(s, b, [r1, r2], [1]), ex));
  });
});
ok(peorS < 1e-10, "Schlumberger ideal contra la serie de imágenes: " + peorS);
ok(peorW < 1e-6, "Wenner contra la serie de imágenes: " + peorW);
ok(peorF < 1e-6, "Schlumberger con MN/2 = AB/10 contra la serie de imágenes: " + peorF);
informe("dos capas, k de −0.99 a 0.99, AB/2/h de 0.01 a 1000: Schlumberger ideal " + peorS.toExponential(1) + ", Wenner " + peorW.toExponential(1) + ", Schlumberger MN finito " + peorF.toExponential(1), "");

// ---------------------------------------------------------------- 3. Cuadratura de alta precisión (mpmath, 25 cifras)
seccion = "cuadratura";
var pq = { S: 0, W: 0, P: 0 };
Object.keys(R.modelos).forEach(function (nom) {
  var M = R.modelos[nom];
  R.S.forEach(function (s, i) {
    pq.S = Math.max(pq.S, rel(D.schlumbergerIdeal(s, M.rho, M.h), M.schlumberger_ideal[i]));
    pq.W = Math.max(pq.W, rel(D.wenner(s, M.rho, M.h), M.wenner[i]));
  });
  var med = R.pygimli.ab2.map(function (a, i) { return { arreglo: "S", s: a, b: R.pygimli.mn2[i] }; });
  D.curva(med, M.rho, M.h).forEach(function (v, i) { pq.P = Math.max(pq.P, rel(v, M.pygimli_mn10[i])); });
});
ok(pq.S < 1e-10, "Schlumberger ideal contra cuadratura: " + pq.S);
ok(pq.W < 1e-5, "Wenner contra cuadratura: " + pq.W);
ok(pq.P < 1e-9, "Schlumberger MN/2 = AB/20 contra pyGIMLi: " + pq.P);
informe("6 modelos de 3 a 5 capas, AB/2 de 1 a 1000 m: Schlumberger ideal " + pq.S.toExponential(1) + ", Wenner " + pq.W.toExponential(1) + " (cuadratura); MN finito " + pq.P.toExponential(1) + " (pyGIMLi " + R.pygimli.version + ")", "");

// ---------------------------------------------------------------- 4. Curva rápida (convolución desfasada) contra exacta
seccion = "curva rápida";
var rnd = I.azar(12345), peorR = 0;
for (var t = 0; t < 150; t++) {
  var n = 2 + Math.floor(rnd() * 5), rho = [], h = [];
  for (var i = 0; i < n; i++) rho.push(Math.pow(10, 4 * rnd()));
  for (i = 0; i < n - 1; i++) h.push(Math.pow(10, -1 + 3.5 * rnd()));
  var med = [];
  logspace(0, 3, 19).forEach(function (L) { med.push({ arreglo: "S", s: L, b: 0 }, { arreglo: "S", s: L, b: L * 0.05 }, { arreglo: "S", s: L, b: L * 0.01 }, { arreglo: "W", s: L }); });
  var ex = D.curva(med, rho, h, false), ra = D.curva(med, rho, h, true);
  for (i = 0; i < ex.length; i++) peorR = Math.max(peorR, rel(ra[i], ex[i]));
}
ok(peorR < 2e-5, "curva rápida contra exacta en 150 modelos al azar de 2 a 6 capas con contrastes hasta 10⁴: " + peorR);
informe("curva rápida (solo dentro de las inversiones) contra exacta", peorR.toExponential(1));

// ---------------------------------------------------------------- 5. Propiedades físicas
seccion = "propiedades";
[[[30, 300], [5]], [[500, 20, 2000], [3, 10]], [[10, 100, 1, 1000], [2, 5, 3]]].forEach(function (m) {
  cerca(D.schlumbergerIdeal(1e-3 * m[1][0], m[0], m[1]), m[0][0], 1e-3, "asíntota superficial " + m[0]);
  cerca(D.schlumbergerIdeal(1e5 * m[1].reduce(function (a, b) { return a + b; }), m[0], m[1]), m[0][m[0].length - 1], 1e-3, "asíntota profunda " + m[0]);
});
// MN finito tiende al ideal
cerca(D.schlumberger(40, 0.2, [100, 10, 1000], [5, 15]), D.schlumbergerIdeal(40, [100, 10, 1000], [5, 15]), 1e-4, "MN/2 = AB/200 cerca del ideal");
ok(rel(D.schlumberger(40, 8, [100, 10, 1000], [5, 15]), D.schlumbergerIdeal(40, [100, 10, 1000], [5, 15])) > 1e-3, "MN/2 = AB/10 ya se aparta del ideal");
// Equivalencia de Dar Zarrouk: misma S de la capa conductora delgada da casi la misma curva.
(function () {
  var a = [100, 10, 1000], ha = [10, 2], b = [100, 5, 1000], hb = [10, 1], c = [100, 10, 1000], hc = [10, 1], dEq = 0, dDist = 0;
  logspace(0, 3, 31).forEach(function (s) { dEq = Math.max(dEq, rel(D.schlumbergerIdeal(s, b, hb), D.schlumbergerIdeal(s, a, ha))); dDist = Math.max(dDist, rel(D.schlumbergerIdeal(s, c, hc), D.schlumbergerIdeal(s, a, ha))); });
  ok(dEq < 0.02 && dDist > 3 * dEq, "equivalencia S: misma h/ρ cambia la curva " + (100 * dEq).toFixed(2) + " %, la mitad de h con la misma ρ la cambia " + (100 * dDist).toFixed(1) + " %");
})();
ok(D.tipoCurva([100, 10, 1000]) === "H" && D.tipoCurva([10, 100, 1]) === "K" && D.tipoCurva([1, 10, 100]) === "A" && D.tipoCurva([100, 10, 1]) === "Q" && D.tipoCurva([80, 12, 150, 2000]) === "HA", "tipos de curva");
(function () { var z = D.darZarrouk([10, 100, 5], [2, 3]); cerca(z.Stotal, 0.2 + 0.03, 1e-12, "S total"); cerca(z.Ttotal, 20 + 300, 1e-12, "T total"); })();
cerca(D.factorSchlumberger(10, 1), Math.PI * 99 / 2, 1e-12, "K Schlumberger");
cerca(D.factorWenner(5), 10 * Math.PI, 1e-12, "K Wenner");
cerca(D.factorGeometrico(9, 11, 11, 9), D.factorSchlumberger(10, 1), 1e-12, "K general = K Schlumberger");

// ---------------------------------------------------------------- 6. Álgebra lineal
seccion = "álgebra";
(function () {
  var A = [[4, 1, 2], [1, 3, 0.5], [2, 0.5, 5]], x = I.resolver(A, [1, 2, 3]);
  [0, 1, 2].forEach(function (k) { cerca(A[k][0] * x[0] + A[k][1] * x[1] + A[k][2] * x[2], [1, 2, 3][k], 1e-12, "resolver fila " + k); });
  var e = I.propios(A), traza = e.valores.reduce(function (a, b) { return a + b; });
  cerca(traza, 12, 1e-12, "traza = suma de valores propios");
  var P = I.seudoinversa(A), Ax = 0;
  for (var k = 0; k < 3; k++) Ax = Math.max(Ax, Math.abs(P[0][k] * A[k][0] + P[0][k] * 0) >= 0 ? 0 : 1);
  var prod = [0, 1, 2].map(function (i) { return [0, 1, 2].map(function (j) { var s = 0; for (var k = 0; k < 3; k++) s += P[i][k] * A[k][j]; return s; }); });
  ok(prod.every(function (f, i) { return f.every(function (v, j) { return Math.abs(v - (i === j ? 1 : 0)) < 1e-10; }); }), "seudoinversa de una matriz regular es la inversa");
})();

// ---------------------------------------------------------------- 7. Inversión: datos sin ruido
seccion = "inversión sin ruido";
(function () {
  var rho = [250, 30, 1200], h = [4, 15], med = X.distanciasCampo(300), obs = D.curva(med, rho, h);
  var r = I.invertirCapas({ medidas: med, obs: obs, err: obs.map(function () { return 0.02; }) }, 3, { arranques: 8 });
  ok(r.chi2N < 1e-6, "χ²/N casi cero sin ruido: " + r.chi2N);
  rho.forEach(function (v, i) { cerca(r.rho[i], v, 2e-3, "ρ" + (i + 1) + " recuperada"); });
  h.forEach(function (v, i) { cerca(r.h[i], v, 2e-3, "h" + (i + 1) + " recuperado"); });
})();

// ---------------------------------------------------------------- 8. Inversión del conjunto con ruido de pyGIMLi
seccion = "inversión con ruido";
var Q = R.inversion, datosQ = { medidas: Q.ab2.map(function (a, i) { return { arreglo: "S", s: a, b: Q.mn2[i] }; }), obs: Q.observado, err: Q.observado.map(function () { return Q.error; }) };
var suaveQ = I.occam(datosQ, {}), capasQ;
ok(suaveQ.alcanzoObjetivo && Math.abs(suaveQ.chi2N - 1) < 0.01, "Occam llega a χ²/N = 1: " + suaveQ.chi2N);
(function () {
  var el = I.elegirCapas(datosQ, 6, { suave: suaveQ });
  ok(el.sugerido === 4, "BIC elige 4 capas (el modelo verdadero tiene 4): " + el.sugerido);
  capasQ = el.resultados[3];
  // pyGIMLi mide el error como σ = 0.03 en ln ρa; aquí σ = ln(1.03). Se corrige el χ² por ese factor.
  var chiPg = Q.pygimli.cercano.chi2 * Math.pow(0.03 / Math.log(1.03), 2);
  cerca(capasQ.chi2N, chiPg, 0.01, "mismo χ²/N que pyGIMLi desde un arranque cercano");
  ok(capasQ.chi2N < Q.pygimli.defecto.chi2 / 5, "mejor que pyGIMLi con su arranque por defecto (" + Q.pygimli.defecto.chi2.toFixed(2) + "): " + capasQ.chi2N.toFixed(3));
  [0, 1, 3].forEach(function (k) { cerca(capasQ.rho[k], Q.pygimli.cercano.rho[k], 0.005, "ρ" + (k + 1) + " igual a pyGIMLi"); });
  [0, 1].forEach(function (k) { cerca(capasQ.h[k], Q.pygimli.cercano.h[k], 0.005, "h" + (k + 1) + " igual a pyGIMLi"); });
  cerca(capasQ.h[2] * capasQ.rho[2], Q.pygimli.cercano.h[2] * Q.pygimli.cercano.rho[2], 0.005, "T de la capa 3 igual a pyGIMLi");
  informe("conjunto con 3 % de ruido: χ²/N " + capasQ.chi2N.toFixed(3) + " (pyGIMLi " + chiPg.toFixed(3) + "); ρ = " + capasQ.rho.map(function (v) { return v.toPrecision(4); }).join(", ") + "; h = " + capasQ.h.map(function (v) { return v.toPrecision(4); }).join(", "), "");
})();

// ---------------------------------------------------------------- 9. Metropolis–Hastings
seccion = "muestreo";
(function () {
  // Gaussiana 2D correlacionada: media (1, −2), σ = (0.5, 2), r = 0.8.
  var mu = [1, -2], s = [0.5, 2], r = 0.8, det = 1 - r * r;
  var lp = function (x) { var a = (x[0] - mu[0]) / s[0], b = (x[1] - mu[1]) / s[1]; return -0.5 * (a * a - 2 * r * a * b + b * b) / det; };
  var res = I.metropolis(lp, [0, 0], [[1, 0], [0, 1]], { calentamiento: 20000, muestras: 200000, cada: 5, semilla: 3 });
  var m0 = 0, m1 = 0, v0 = 0, v1 = 0, c = 0, N = res.muestras.length;
  res.muestras.forEach(function (x) { m0 += x[0] / N; m1 += x[1] / N; });
  res.muestras.forEach(function (x) { v0 += (x[0] - m0) * (x[0] - m0) / N; v1 += (x[1] - m1) * (x[1] - m1) / N; c += (x[0] - m0) * (x[1] - m1) / N; });
  ok(Math.abs(m0 - 1) < 0.05 && Math.abs(m1 + 2) < 0.2, "media de una gaussiana conocida: " + m0.toFixed(3) + ", " + m1.toFixed(3));
  cerca(Math.sqrt(v0), 0.5, 0.05, "desviación 1"); cerca(Math.sqrt(v1), 2, 0.05, "desviación 2");
  ok(Math.abs(c / Math.sqrt(v0 * v1) - 0.8) < 0.03, "correlación 0.8: " + (c / Math.sqrt(v0 * v1)).toFixed(3));
  var q = res.muestras.map(function (x) { return x[0]; });
  ok(Math.abs(I.percentil(q, 0.05) - (1 - 1.645 * 0.5)) < 0.06 && Math.abs(I.percentil(q, 0.95) - (1 + 1.645 * 0.5)) < 0.06, "percentiles 5 y 95");
})();
(function () {
  var eq = I.equivalencia(datosQ, capasQ, { muestras: 30000, calentamiento: 8000, semilla: 11 });
  var eq2 = I.equivalencia(datosQ, capasQ, { muestras: 30000, calentamiento: 8000, semilla: 11 });
  ok(eq.capas[1].rho.p50 === eq2.capas[1].rho.p50, "misma semilla, mismo resultado");
  var dentro = function (q, v) { return q.p05 <= v && v <= q.p95; }, rv = Q.rho_verdadero, hv = Q.h_verdadero;
  ok(dentro(eq.capas[0].rho, rv[0]) && dentro(eq.capas[0].h, hv[0]), "capa 1 verdadera dentro del 90 %");
  ok(dentro(eq.capas[1].S, hv[1] / rv[1]), "S verdadera de la capa 2 dentro del 90 %");
  ok(dentro(eq.capas[2].T, hv[2] * rv[2]), "T verdadera de la capa 3 dentro del 90 %");
  ok(dentro(eq.capas[3].rho, rv[3]), "semiespacio verdadero dentro del 90 %");
  ok(eq.capas[2].rho.p95 / eq.capas[2].rho.p05 > 5 * eq.capas[2].T.p95 / eq.capas[2].T.p05, "capa 3 resistiva: T mucho mejor definida que ρ (equivalencia T)");
  ok(eq.capas.every(function (k) { return k.rho.lo <= k.rho.p05 && k.rho.hi >= k.rho.p95 && (!k.base || (k.base.lo <= k.base.p05 && k.base.hi >= k.base.p95)); }) && eq.nPerfil > 0, "el rango que se muestra nunca es más estrecho que el de las muestras");
  ok(eq.escala === 1 && I.equivalencia(Object.assign({}, datosQ, { err: datosQ.err.map(function (v) { return v * 0.4; }) }), capasQ, { muestras: 2000, calentamiento: 500, semilla: 3 }).escala > 1.2, "si la curva calza peor que el error, los rangos se ensanchan");
  ok(eq.aceptacion > 0.1 && eq.aceptacion < 0.6, "tasa de aceptación razonable: " + eq.aceptacion.toFixed(2));
  informe("equivalencia, capa 3: ρ de " + eq.capas[2].rho.p05.toPrecision(3) + " a " + eq.capas[2].rho.p95.toPrecision(3) + " Ω·m, T de " + eq.capas[2].T.p05.toPrecision(4) + " a " + eq.capas[2].T.p95.toPrecision(4) + " Ω·m² (verdadero 12 000)", "");
})();

// ---------------------------------------------------------------- 10. Lectura de datos
seccion = "datos";
(function () {
  var d = X.leer("AB/2;MN/2;rho_a\n1;0,25;100\n2;0,25;90\n3;0,5;80\n5;0,5;70\n8;1;60\n10;1;55", "S", 3);
  ok(d.medidas.length === 6 && d.obs[2] === 80 && d.medidas[2].b === 0.5 && d.err[0] === 0.03, "punto y coma con coma decimal");
  d = X.leer("ab2,mn2,V,I\n10,1,50,100", "S", 3);
  cerca(d.obs[0], D.factorSchlumberger(10, 1) * 0.5, 1e-12, "rho_a = K·V/I");
  d = X.leer("AB\tMN\trho\n20\t2\t40", "S", 3);
  ok(d.medidas[0].s === 10 && d.medidas[0].b === 1, "columnas AB y MN completas se dividen entre 2");
  d = X.leer("1,5 120\n2,5 100\n4 90", "W", 3);
  ok(d.medidas.length === 3 && d.medidas[0].s === 1.5 && d.medidas[0].arreglo === "W", "Wenner con espacios y coma decimal");
  d = X.leer("1 0.5 100 2\n3 0.5 50 4", "S", 3);
  ok(d.err[1] === 0.04, "cuarta columna = error en %");
  d = X.leer("5;0.25;100\n1;0.25;120", "S", 3);
  ok(d.medidas[0].s === 1, "ordena por AB/2");
  d = X.leer("2;3;100", "S", 3);
  ok(d.medidas.length === 0 && d.avisos.length, "rechaza MN/2 ≥ AB/2");
  // unidades de V, I y R escritas en el encabezado
  var K10 = D.factorSchlumberger(10, 1), f = function (cab, fila, arr) { return X.leer(cab + "\n" + fila, arr || "S", 3); };
  [["AB/2;MN/2;V (mV);I (mA)", "10;1;100;200"], ["AB/2;MN/2;V (mV);I (A)", "10;1;100;0,2"], ["AB/2;MN/2;V (V);I (mA)", "10;1;0,1;200"], ["AB/2;MN/2;V [V];I [A]", "10;1;0,1;0,2"],
   ["AB/2;MN/2;mV;mA", "10;1;100;200"], ["AB/2;MN/2;mV;I (A)", "10;1;100;0,2"], ["AB/2;MN/2;ΔV (µV);I (mA)", "10;1;100000;200"], ["AB/2;MN/2;R (mΩ)", "10;1;500"], ["AB/2;MN/2;R (ohm)", "10;1;0,5"]].forEach(function (q) {
    d = f(q[0], q[1]); ok(d.obs.length === 1 && rel(d.obs[0], K10 * 0.5) < 1e-12, "unidades «" + q[0] + "»: " + d.obs[0]);
  });
  d = f("a;V (mV);I (A)", "10;100;0,2", "W"); cerca(d.obs[0], D.factorWenner(10) * 0.5, 1e-12, "Wenner con mV y A");
  d = f("AB/2;MN/2;V (mV);I (A)", "10;1;100;0,2"); ok(d.avisos.some(function (t) { return /mV/.test(t) && /convirti/.test(t); }), "avisa que convirtió mV y A");
  d = f("AB/2;MN/2;V (mV);I (mA)", "10;1;100;200"); ok(!d.avisos.some(function (t) { return /unidad|convirti/.test(t); }), "mV y mA no necesitan aviso");
  d = f("AB/2;MN/2;V;I", "10;1;100;200"); ok(d.obs.length === 1 && d.avisos.some(function (t) { return /unidades/.test(t); }), "sin unidades: calcula y dice qué supuso");
  ["AB/2;MN/2;V (mV);I", "AB/2;MN/2;V;I (A)", "AB/2;MN/2;V;mA"].forEach(function (c) {
    d = f(c, "10;1;100;200"); ok(d.obs.length === 0 && d.avisos.some(function (t) { return /unidad/.test(t); }), "«" + c + "»: falta una unidad, no calcula");
  });
  d = f("AB/2;MN/2;rho_a;V (mV);I", "10;1;77;100;200"); ok(d.obs[0] === 77, "con rho_a en la tabla no hacen falta las unidades de V e I");
  // distancias en pies y separadores de miles
  d = f("AB/2 (ft);MN/2 (ft);rho_a", "100;10;50"); ok(rel(d.medidas[0].s, 30.48) < 1e-12 && rel(d.medidas[0].b, 3.048) < 1e-12 && d.avisos.some(function (t) { return /convirtieron a metros/.test(t); }), "pies a metros, con aviso");
  d = f("AB/2 (ft);MN/2;rho_a", "100;10;50"); ok(rel(d.medidas[0].b, 3.048) < 1e-12, "si MN/2 no dice unidad usa la de AB/2");
  d = f("AB (m);MN (m);rho_a", "200;20;50"); ok(d.medidas[0].s === 100 && d.medidas[0].b === 10 && !d.avisos.some(function (t) { return /metros/.test(t); }), "en metros no cambia nada");
  d = f("a (ft);V (mV);I (mA)", "10;100;200", "W"); ok(rel(d.obs[0], D.factorWenner(3.048) * 0.5) < 1e-12, "Wenner en pies: K con metros");
  d = f("AB/2;MN/2;rho_a", "500;10;40\n1.200;50;42"); ok(d.avisos.some(function (t) { return /1\.200/.test(t) && /1200/.test(t); }), "avisa de 1.200 después de 500");
  d = f("AB/2;MN/2;rho_a", "1;0,2;980\n1,5;0,2;1.150\n2;0,2;1.310"); ok(d.avisos.filter(function (t) { return /separador de miles/.test(t); }).length === 1, "avisa en la resistividad");
  d = f("AB/2;MN/2;rho_a", "1.000;0.250;123.456\n1.500;0.250;98.765\n2.000;0.250;80.123"); ok(!d.avisos.some(function (t) { return /miles/.test(t); }), "tres decimales normales no dan aviso");
  var e = X.ejemplo("aluvial"), txt = X.aTexto(e), d2 = X.leer(txt, "S", 3);
  ok(d2.medidas.length === e.medidas.length && Math.abs(d2.obs[5] - e.obs[5]) < 1e-9, "ida y vuelta por texto");
})();

// ---------------------------------------------------------------- 11. Interpretación
seccion = "interpretación";
cerca(X.archie(25, 0.3, 2), 25 / 0.09, 1e-12, "Archie");
(function () {
  var v = X.ventanaAcuifero(25, 0.2, 0.4);
  cerca(v.min, 25 * Math.pow(0.4, -1.3), 1e-12, "ventana mínima"); cerca(v.max, 25 / 0.04, 1e-12, "ventana máxima");
  ok(/acuífero/.test(X.interpretarCapa(150, 25, 0.2, 0.4).lectura), "150 Ω·m con agua de 25 Ω·m: posible acuífero");
  ok(/arcilla/.test(X.interpretarCapa(8, 25, 0.2, 0.4).lectura), "8 Ω·m: más conductora que un acuífero limpio");
  ok(/roca/.test(X.interpretarCapa(5000, 25, 0.2, 0.4).lectura), "5000 Ω·m: roca");
})();

// ---------------------------------------------------------------- Hasta dónde abrir
seccion = "alcance";
[["S", 0], ["S", 0.1], ["W", 0]].forEach(function (z) {
  var rho = [80, 12, 600], h = [2, 9], a = D.alcance(rho, h, z[0], z[1]), m = [z[0] === "W" ? { arreglo: "W", s: a } : { arreglo: "S", s: a, b: z[1] * a }];
  cerca(Math.abs(Math.log(D.curva(m, rho, h)[0] / D.curva(m, [80, 12], [2])[0])), Math.log(1.1), 1e-6, "en esa distancia la curva cambia 10 %, " + z.join(" "));
});
cerca(D.alcance([100, 1000], [20], "S", 0), 10 * D.alcance([100, 1000], [2], "S", 0), 1e-6, "crece igual que la profundidad");
ok(D.alcance([100, 105], [5], "S", 0) === null, "sin contraste no hay distancia que alcance"); ok(D.alcance([100], [], "S", 0) === null, "una sola capa");

// ---------------------------------------------------------------- 12. Ejemplos sintéticos de la página
seccion = "ejemplos";
Object.keys(X.EJEMPLOS).filter(function (k) { return !X.EJEMPLOS[k].medido; }).forEach(function (k) {
  var e = X.ejemplo(k), n = e.verdadero.rho.length;
  var r = I.invertirCapas(e, n, { arranques: 10 });
  ok(r.chi2N < 2, k + ": χ²/N " + r.chi2N.toFixed(2));
  cerca(r.rho[0], e.verdadero.rho[0], 0.15, k + ": ρ1");
  cerca(r.rho[n - 1], e.verdadero.rho[n - 1], 0.25, k + ": semiespacio");
});

// ---------------------------------------------------------------- 13. Sondeos de campo publicados (Bisdorf, 2002, USGS OFR 02-0140)
seccion = "sondeos del USGS";
var CAMPO = require(path.join(__dirname, "usgs_adrs.json")).sondeos;
// Conductancia longitudinal desde la superficie hasta zf: es lo que un sondeo fija mejor en una serie conductora.
function conductancia(rho, h, zf) { var s = 0, z = 0; for (var i = 0; i <= h.length; i++) { var e = i < h.length ? Math.min(h[i], zf - z) : zf - z; if (e <= 0) break; s += e / rho[i]; z += e; } return s; }
ok(X.aTexto(X.leer(X.aTexto(X.ejemplo("usgs")), "S", 5)) === X.aTexto(X.leer("AB/2;rho_a\n" + CAMPO["ADRS 101"].campo.map(function (f) { return f.join(";"); }).join("\n"), "S", 5)), "el ejemplo de la página es ADRS 101");
Object.keys(CAMPO).forEach(function (k) {
  var c = CAMPO[k], d = X.leer("AB/2;rho_a\n" + c.campo.map(function (f) { return f.join(";"); }).join("\n"), "S", 5);
  ok(d.medidas.length === c.campo.length && !d.usar.includes(false), k + ": se leen todas las filas");
  var zf = c.campo[c.campo.length - 1][0] / 4, rho = c.usgs.map(function (f) { return f[1]; }), h = c.usgs.slice(0, -1).map(function (f, i) { return f[0] - (i ? c.usgs[i - 1][0] : 0); });
  var usgs = conductancia(rho, h, zf), f = D.curva(d.medidas, rho, h), rms = Math.sqrt(f.reduce(function (s, v, i) { var e = Math.log(v / d.obs[i]); return s + e * e; }, 0) / f.length);
  var o = I.occam(d, {}), propia = conductancia(o.rho, o.h, zf);
  ok(propia / usgs > 0.75 && propia / usgs < 1.25, k + ": conductancia hasta " + zf.toFixed(0) + " m, " + propia.toFixed(2) + " S contra " + usgs.toFixed(2) + " S del USGS");
  ok(o.rms * 0.05 < rms + 0.012, k + ": el modelo suave ajusta las lecturas al menos como el del USGS (" + (o.rms * 5).toFixed(1) + " contra " + (100 * rms).toFixed(1) + " %)");
  informe(k, "S hasta " + zf.toFixed(0) + " m " + propia.toFixed(3) + " S, USGS " + usgs.toFixed(3) + " S; desajuste " + (o.rms * 5).toFixed(1) + " %, USGS " + (100 * rms).toFixed(1) + " %");
});
// ADRS 108: el mejor modelo de 6 capas lleva una capa de centímetros a 250 m. Es equivalencia, no un material.
(function () {
  var c = CAMPO["ADRS 108"], d = X.leer("AB/2;rho_a\n" + c.campo.map(function (f) { return f.join(";"); }).join("\n"), "S", 5), r = I.invertirCapas(d, 6, {});
  ok(r.delgadas.length === 1 && r.delgadas[0].que === "S" && r.delgadas[0].h < 0.1 * r.delgadas[0].techo, "capa delgada señalada");
  var q = r.delgadas[0], h2 = r.h.slice(), rho2 = r.rho.slice(); h2[q.i] = 0.1 * q.techo; rho2[q.i] = h2[q.i] / q.valor;
  var a = D.curva(d.medidas, r.rho, r.h), b = D.curva(d.medidas, rho2, h2);
  ok(Math.max.apply(null, a.map(function (v, i) { return Math.abs(b[i] / v - 1); })) < 0.03, "la capa equivalente que dice el aviso da casi la misma curva");
  ok(I.delgadas([100, 10, 100], [10, 1.1]).length === 0 && I.delgadas([100, 1000, 100], [10, 0.9])[0].que === "T", "límite del décimo y capa resistiva");
})();

// ---------------------------------------------------------------- 14. El sondeo con que se publicó el método de Occam (Constable et al., 1987)
seccion = "Constable et al. (1987)";
(function () {
  var C = require(path.join(__dirname, "constable.json")), P = C.publicado, n = C.filas.length;
  var d = X.leer("AB/2;rho_a;error\n" + C.filas.map(function (f) { return [f[0], Math.pow(10, f[1]).toPrecision(8), (f[2] * Math.LN10 * 100).toFixed(5)].join(";"); }).join("\n"), "S", 10);
  ok(d.medidas.length === 28 && !d.usar.includes(false), "28 lecturas, de 5 m a 95 km");
  var seis = I.invertirCapas(d, 6, {});
  ok(Math.abs(seis.rms - P.rms_seis_capas) < 0.01, "seis capas: desajuste " + seis.rms.toFixed(3) + ", publicado 0.81");
  // Ningún modelo de capas puede bajar del mínimo teórico de Parker. Bajar sería un error del problema directo.
  var minimo = Math.min.apply(null, [3, 4, 5, 7, 8].map(function (k) { return I.invertirCapas(d, k, {}).rms; }).concat(seis.rms));
  ok(minimo >= P.rms_minimo_1D && minimo < 0.82, "de 3 a 8 capas el menor es " + minimo.toFixed(3) + ", por encima del mínimo posible 0.75");
  // Con 25 capas, las de la página, y con 40.
  function suave(rms, capas) { return I.occam(d, { objetivo: n * rms * rms, capas: capas }); }
  P.rms_modelos_suaves.forEach(function (r) { var o = suave(r, 40); ok(o.alcanzoObjetivo && Math.abs(o.rms - r) < 0.002, "modelo suave con desajuste " + r); });
  // Lo que el artículo da por exigido por los datos: la resistividad baja en profundidad, desde unos 2 km.
  function caida(o) { var k = o.rho.indexOf(Math.max.apply(null, o.rho)); return { z: o.techo[k], veces: o.rho[k] / o.rho[o.rho.length - 1] }; }
  var c1 = caida(suave(1, 25)), c15 = caida(suave(1.5, 25));
  ok(c1.z > 1000 && c1.z < 5000 && c1.veces > 4, "la resistividad cae " + c1.veces.toFixed(1) + " veces desde " + c1.z.toFixed(0) + " m");
  ok(c15.veces < 0.5 * c1.veces, "y casi desaparece con desajuste 1.5 (" + c15.veces.toFixed(1) + " veces)");
  informe("seis capas " + seis.rms.toFixed(3) + " (publicado 0.81), mínimo de 3 a 8 capas " + minimo.toFixed(3) + " (límite 1D 0.75)", "caída profunda × " + c1.veces.toFixed(1) + " desde " + c1.z.toFixed(0) + " m");
})();

// ---------------------------------------------------------------- 15. Un sondeo junto a un pozo con registro eléctrico (Zohdy et al., 1994)
seccion = "Beaver Dam 44 y el pozo Jackson Wash";
(function () {
  var W = require(path.join(__dirname, "pozo.json")), s = W.ab2_m, v = W.rho_a, d = X.leer("AB/2;rho_a\n" + s.map(function (a, k) { return a + ";" + v[k]; }).join("\n"), "S", 5);
  function desajuste(rho, h) { return Math.sqrt(s.reduce(function (a, L, k) { return a + Math.pow(Math.log(D.schlumbergerIdeal(L, rho, h) / v[k]) / 0.05, 2); }, 0) / s.length); }
  function espesores(l) { return l.map(function (z, k) { return z - (k ? l[k - 1] : 0); }); }
  ok(s.length === 20 && v.length === 20 && d.medidas.length === 20, "20 lecturas");
  // El modelo que publica el informe reproduce las lecturas: confirma cómo se emparejaron con sus distancias.
  var U = W.modelo_usgs, hU = espesores(U.base_m);
  ok(s.every(function (L, k) { return k === 0 || Math.abs(D.schlumbergerIdeal(L, U.rho, hU) / v[k] - 1) < 0.14; }), "el modelo del informe reproduce las lecturas desde 4 m");
  // Sin mirar el pozo: cinco capas. La cuarta es el relleno y la quinta la base resistiva.
  var e = I.elegirCapas(d, 6, {}), c = e.resultados.filter(function (r) { return r.n === 5; })[0], q = I.equivalencia(d, c, { muestras: 12000, semilla: 3 });
  var relleno = q.capas[3].rho, base = q.capas[3].base;
  ok(e.sugerido === 5 && c.rms < 0.4, "la página propone cinco capas");
  ok(relleno.p05 < W.pozo.relleno_ohm_m[1] && relleno.p95 < 18, "relleno de " + relleno.p05.toFixed(0) + " a " + relleno.p95.toFixed(0) + " Ω·m; el registro del pozo, 10 a 15 en la mayor parte");
  ok(base.p50 > W.pozo.fondo_m && base.hi > 1.3 * W.pozo.fondo_m, "la base resistiva puede quedar más honda que el pozo, que no la tocó (" + base.lo.toFixed(0) + " a " + base.hi.toFixed(0) + " m)");
  // Con las capas del pozo puestas a mano, el sondeo se explica igual: dos capas de 17 y 5 m a 250 m de hondura no se ven.
  var h3 = c.h.slice(0, 3), z3 = h3.reduce(function (a, b) { return a + b; }, 0), conPozo = desajuste(c.rho.slice(0, 3).concat([15.3, 80, 7, 90, 15, 1e4]), h3.concat([250 - z3, 17, 19, 5, 92]));
  ok(conPozo < 0.5, "con las capas que cortó el pozo el desajuste es " + conPozo.toFixed(2) + ", el del modelo libre " + c.rms.toFixed(2));
  // Y la base honda hace falta: sin ella la rama final no sube.
  ok(desajuste(c.rho.slice(0, 3).concat([15.3, 80, 7, 90, 15]), h3.concat([250 - z3, 17, 19, 5])) > 3, "sin una base resistiva bajo el pozo no se explica la curva");
  informe("relleno " + relleno.p50.toFixed(1) + " Ω·m (pozo 10 a 15), base a " + base.lo.toFixed(0) + "–" + base.hi.toFixed(0) + " m (el pozo llegó a 298)", "desajuste con las capas del pozo " + conPozo.toFixed(2) + ", libre " + c.rms.toFixed(2));
})();

// ---------------------------------------------------------------- 16. Ocho sondeos con la hondura de la base conocida por pozos (Ellis y Hiergesell, 1985)
seccion = "Nebraska, ocho pozos";
(function () {
  var W = require(path.join(__dirname, "pozos.json")), PIE = 0.3048, capasDe = { "11-B-83": 5, "1-CH-82": 5, "2-B-70": 4, "LLG-1": 6, "LLG-2": 6, "LLG-3": 6, "LLG-4": 5, "LLG-5": 5 }, dentro = [], errores = [];
  function sondeo(s, fuera) {
    var f = s.lecturas.filter(function (l) { return !l[4] && !(fuera && fuera(l)); });
    return X.leer("AB/2 (m);MN/2 (m);V (mV);I (mA)\n" + f.map(function (l) { return [l[0], l[1] / 2, l[2], l[3]].join(";"); }).join("\n"), "S", 5);
  }
  function base(d, n) { // el último paso a una capa más conductora, sin mirar el pozo
    var P = I.preparar(d), c = I.ejecutar({ tipo: "invertir", datos: d, n: n }).capas, k = n - 2;
    while (k > 0 && c.rho[k + 1] >= c.rho[k]) k--;
    var q = I.perfilFondo(P, c.p, n, k, c.chi2 + 2.71 * c.escala);
    q.mejor = c.h.slice(0, k + 1).reduce(function (a, b) { return a + b; }, 0);
    return q;
  }
  var rL = sondeo(W.sitios[0]).obs;
  ok(W.sitios.length === 8 && Math.abs(rL[0] - Math.PI * (1 - 0.15 * 0.15) / 0.3 * 11550 / 900) < 0.1, "ocho sitios; ρa = K·V/I con las lecturas de campo");
  W.sitios.forEach(function (s) {
    var z = (s.pozo_pies + (s.desnivel_pies || 0)) * PIE, q = base(sondeo(s), capasDe[s.sitio]);
    var si = q.lo <= z && (q.abiertoAbajo || z <= q.hi); if (si) dentro.push(s.sitio);
    errores.push(Math.abs(q.mejor / z - 1));
    ok(si, s.sitio + ": pozo " + z.toFixed(0) + " m, rango " + q.lo.toFixed(0) + (q.abiertoAbajo ? " o más" : "–" + q.hi.toFixed(0)) + ", mejor modelo " + q.mejor.toFixed(0));
    ok(s.sitio === "LLG-1" ? q.abiertoAbajo : !q.abiertoAbajo, s.sitio + (s.sitio === "LLG-1" ? ": una lectura fuera de la curva deja el rango sin tope" : ": el rango tiene tope"));
  });
  ok(Math.max.apply(null, errores) > 0.7 && Math.min.apply(null, errores) < 0.05, "el mejor modelo solo no basta: falla entre " + (100 * Math.min.apply(null, errores)).toFixed(0) + " y " + (100 * Math.max.apply(null, errores)).toFixed(0) + " %");
  // Sin esa lectura el rango se cierra y se queda corto. Está escrito como límite en «Cómo se calcula».
  var corto = base(sondeo(W.sitios[3], function (l) { return l[0] === 316 && l[1] === 30; }), 5);
  ok(W.sitios[3].sitio === "LLG-1" && corto.hi > 150 && corto.hi < 177, "LLG-1 sin la lectura de 316/30: hasta " + corto.hi.toFixed(0) + " m, a " + (177 - corto.hi).toFixed(0) + " m del pozo");
  informe("rango con el pozo dentro en " + dentro.length + " de 8", "error del mejor modelo de " + (100 * Math.min.apply(null, errores)).toFixed(0) + " a " + (100 * Math.max.apply(null, errores)).toFixed(0) + " %");
})();

seccion = "listas escritas a mano";
[["80, 12, 150", [80, 12, 150]], ["80 12 150", [80, 12, 150]], ["80,12,150", [80, 12, 150]], ["80;12", [80, 12]], ["80,5; 12,3", [80.5, 12.3]], ["80,5 12,3", [80.5, 12.3]], ["80.5, 12.3", [80.5, 12.3]], ["", []]]
  .forEach(function (c) { ok(JSON.stringify(X.listaNumeros(c[0])) === JSON.stringify(c[1]), "«" + c[0] + "»: " + X.listaNumeros(c[0])); });
["80,5, 12,3", "80; 12x", "80; 1.200,5"].forEach(function (t) { ok(X.listaNumeros(t).some(isNaN), "«" + t + "» no se adivina"); });

console.log("\n" + (total - fallas) + " de " + total + " pruebas pasaron." + (fallas ? " " + fallas + " fallaron." : ""));
process.exit(fallas ? 1 : 0);
