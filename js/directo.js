/* Modelo directo de sondeos eléctricos verticales sobre una Tierra de capas horizontales e isótropas.
   Transformada de resistividad con la recurrencia de Pekeris (1940) (Koefoed, 1979) y transformada de
   Hankel con filtros digitales lineales: Key (2012), 201 puntos, para J1 y Anderson (1982), 801 puntos, para J0.
   Modelo: rho = [rho1, ..., rhon] en ohm·m; h = [h1, ..., h(n-1)] espesores en m (la última capa es un semiespacio). */
(function (root) {
  "use strict";
  var F = (typeof module !== "undefined" && module.exports) ? require("./filtro.js") : root.FiltrosHankel;
  var K1 = F.key201, A0 = F.anderson801;
  var PESOS_J1 = K1.j1.map(function (w, i) { return w * K1.base[i]; }), PSUB = 4;

  /* Transformada de resistividad T(lambda):
     T_n = rho_n;  T_i = (T_{i+1} + rho_i tanh(lambda h_i)) / (1 + T_{i+1} tanh(lambda h_i) / rho_i). */
  function transformada(lam, rho, h) {
    var n = rho.length, T = rho[n - 1];
    for (var i = n - 2; i >= 0; i--) {
      var t = Math.tanh(lam * h[i]);
      T = (T + rho[i] * t) / (1 + T * t / rho[i]);
    }
    return T;
  }

  function nucleo(rho, h) {
    if (rho.length === 1) { var c = rho[0]; return function () { return c; }; }
    return function (lam) { return transformada(lam, rho, h); };
  }

  /* Schlumberger ideal (MN -> 0), s = AB/2:
     rho_a(s) = rho1 + s^2 ∫ [T(l) - rho1] J1(l s) l dl  =  rho1 + Σ [T(b_i/s) - rho1] b_i w1_i. */
  function idealCon(Tf, r1, s) {
    var suma = 0, b = K1.base, w = K1.j1;
    for (var i = 0; i < b.length; i++) suma += (Tf(b[i] / s) - r1) * b[i] * w[i];
    return r1 + suma;
  }
  /* Función de potencial: G(r) = ∫ T(l) J0(l r) dl = rho1/r + (1/r) Σ [T(b_i/r) - rho1] w0_i.
     El potencial de un electrodo puntual de corriente I en la superficie es V(r) = I G(r) / (2π). */
  function GCon(Tf, r1, r) {
    var suma = 0, b = A0.base, w = A0.j0;
    for (var i = 0; i < b.length; i++) suma += (Tf(b[i] / r) - r1) * w[i];
    return (r1 + suma) / r;
  }
  /* Arreglo colineal general: rho_a = K ΔV / I con ΔV/I = [G(AM) - G(AN) - G(BM) + G(BN)] / (2π)
     y K = 2π / (1/AM - 1/AN - 1/BM + 1/BN). */
  function generalCon(Tf, r1, AM, AN, BM, BN) {
    var dv = GCon(Tf, r1, AM) - GCon(Tf, r1, AN) - GCon(Tf, r1, BM) + GCon(Tf, r1, BN);
    return dv / (1 / AM - 1 / AN - 1 / BM + 1 / BN);
  }
  /* Una medición: {arreglo: "S" (Schlumberger, s = AB/2, b = MN/2) o "W" (Wenner, s = a)}.
     Schlumberger con MN/2 = b > 0: AM = BN = L - b, AN = BM = L + b (exacto, sin suponer MN pequeño). */
  function medicionCon(Tf, r1, med) {
    if (med.arreglo === "W") return generalCon(Tf, r1, med.s, 2 * med.s, 2 * med.s, med.s);
    var L = med.s, b = med.b || 0;
    if (!(b > 0)) return idealCon(Tf, r1, L);
    if (b >= L) return NaN;
    return generalCon(Tf, r1, L - b, L + b, L + b, L - b);
  }

  function schlumbergerIdeal(s, rho, h) { return idealCon(nucleo(rho, h), rho[0], s); }
  function schlumberger(L, b, rho, h) { return medicionCon(nucleo(rho, h), rho[0], { arreglo: "S", s: L, b: b }); }
  function wenner(a, rho, h) { return medicionCon(nucleo(rho, h), rho[0], { arreglo: "W", s: a }); }
  function potencial(r, rho, h) { return GCon(nucleo(rho, h), rho[0], r); }
  function arregloGeneral(AM, AN, BM, BN, rho, h) { return generalCon(nucleo(rho, h), rho[0], AM, AN, BM, BN); }

  /* Curva exacta: cada filtro se evalúa en cada distancia. */
  function curvaExacta(medidas, rho, h) {
    var Tf = nucleo(rho, h), out = new Array(medidas.length);
    for (var j = 0; j < medidas.length; j++) out[j] = medicionCon(Tf, rho[0], medidas[j]);
    return out;
  }

  /* Convolución desfasada (Anderson, 1982): si las distancias forman una malla con el mismo paso logarítmico
     que el filtro, todas comparten las abscisas lambda y T se calcula una sola vez. Se evalúan rho_a (J1) y
     r·G(r) (J0) en esas mallas y se interpolan en ln r con un trazador cúbico natural. Se usa dentro de las
     inversiones, donde el modelo se evalúa miles de veces; las pruebas fijan su diferencia con la curva exacta. */
  function malla(filtro, pesos, rmin, rmax, rho, h, P) {
    var b = filtro.base, nb = b.length, d = Math.log(b[1] / b[0]);
    var j0 = Math.floor(Math.log(rmin) / d) - 2, j1 = Math.ceil(Math.log(rmax) / d) + 2, nr = j1 - j0 + 1;
    var r1 = rho[0], rN = rho[rho.length - 1], H = 0, h1 = h[0];
    for (var q = 0; q < h.length; q++) H += h[q];
    var nT = nb + nr - 1, dT = new Float64Array(nT), u = new Float64Array(nr * P), y = new Float64Array(nr * P);
    // P mallas desplazadas d/P entre sí; en cada una r_k = exp((j0 + k + p/P) d) y
    // lambda = b_i / r_k = b_0 exp((m - (nr-1) - j0 - p/P) d) con m = i - k + nr - 1.
    for (var p = 0; p < P; p++) {
      var f = p / P;
      for (var m = 0; m < nT; m++) {
        var lam = b[0] * Math.exp((m - (nr - 1) - j0 - f) * d);
        if (lam * h1 > 40) dT[m] = 0;                 // T - rho1 ~ exp(-2 lambda h1) < 1e-34
        else if (lam * H < 1e-15) dT[m] = rN - r1;   // T = rho_n en doble precisión
        else dT[m] = transformada(lam, rho, h) - r1;
      }
      for (var k = 0; k < nr; k++) {
        var s = 0, base = nr - 1 - k;
        for (var i = 0; i < nb; i++) { var t = dT[i + base]; if (t !== 0) s += t * pesos[i]; }
        u[k * P + p] = (j0 + k + f) * d;
        y[k * P + p] = Math.log(r1 + s);  // rho_a (J1) o r·G(r) (J0)
      }
    }
    return trazador(u, y);
  }
  function trazador(u, y) {
    var m = u.length, du = u[1] - u[0], M = new Float64Array(m), cp = new Float64Array(m), dp = new Float64Array(m);
    for (var j = 1; j < m - 1; j++) {
      var dd = 6 * (y[j + 1] - 2 * y[j] + y[j - 1]) / (du * du), den = 4 - cp[j - 1];
      cp[j] = 1 / den; dp[j] = (dd - dp[j - 1]) / den;
    }
    for (j = m - 2; j >= 1; j--) M[j] = dp[j] - cp[j] * M[j + 1];
    var c6 = du * du / 6;
    return function (r) {
      var x = (Math.log(r) - u[0]) / du, k = Math.floor(x);
      if (k < 0) k = 0; if (k > m - 2) k = m - 2;
      var t = x - k, s = 1 - t;
      return Math.exp(s * y[k] + t * y[k + 1] + c6 * ((s * s * s - s) * M[k] + (t * t * t - t) * M[k + 1]));
    };
  }
  function curvaRapida(medidas, rho, h) {
    var out = new Array(medidas.length);
    if (rho.length === 1) { for (var q = 0; q < out.length; q++) out[q] = rho[0]; return out; }
    var s0 = Infinity, s1 = 0, g0 = Infinity, g1 = 0, j, m;
    for (j = 0; j < medidas.length; j++) {
      m = medidas[j];
      if (m.arreglo === "W") { g0 = Math.min(g0, m.s); g1 = Math.max(g1, 2 * m.s); }
      else if (m.b > 0) { g0 = Math.min(g0, m.s - m.b); g1 = Math.max(g1, m.s + m.b); }
      else { s0 = Math.min(s0, m.s); s1 = Math.max(s1, m.s); }
    }
    var fS = s1 > 0 ? malla(K1, PESOS_J1, s0, s1, rho, h, PSUB) : null;
    var fG = g1 > 0 ? malla(A0, A0.j0, g0, g1, rho, h, PSUB) : null;
    var G = function (r) { return fG(r) / r; };
    for (j = 0; j < medidas.length; j++) {
      m = medidas[j];
      if (m.arreglo === "W") out[j] = (G(m.s) - G(2 * m.s)) * 2 / (2 / m.s - 1 / m.s);
      else if (m.b > 0) {
        if (m.b >= m.s) { out[j] = NaN; continue; }
        var a = m.s - m.b, c = m.s + m.b;
        out[j] = 2 * (G(a) - G(c)) / (2 / a - 2 / c);
      } else out[j] = fS(m.s);
    }
    return out;
  }
  function curva(medidas, rho, h, rapido) { return rapido ? curvaRapida(medidas, rho, h) : curvaExacta(medidas, rho, h); }

  function factorGeometrico(AM, AN, BM, BN) { return 2 * Math.PI / (1 / AM - 1 / AN - 1 / BM + 1 / BN); }
  /* K de Schlumberger: π (L² − b²) / (2b), con L = AB/2 y b = MN/2.  K de Wenner: 2π a. */
  function factorSchlumberger(L, b) { return Math.PI * (L * L - b * b) / (2 * b); }
  function factorWenner(a) { return 2 * Math.PI * a; }

  /* Soluciones exactas de dos capas por el método de imágenes (Keller y Frischknecht, 1966; Telford et al., 1990).
     k = (rho2 − rho1) / (rho2 + rho1). */
  function dosCapasSchlumberger(s, rho1, rho2, h1) {
    var k = (rho2 - rho1) / (rho2 + rho1), suma = 0, kn = 1;
    for (var n = 1; n < 5000000; n++) {
      kn *= k;
      var q = 2 * n * h1 / s;
      suma += kn / Math.pow(1 + q * q, 1.5);
      if (Math.abs(kn) < 1e-18) break;
    }
    return rho1 * (1 + 2 * suma);
  }
  function dosCapasWenner(a, rho1, rho2, h1) {
    var k = (rho2 - rho1) / (rho2 + rho1), suma = 0, kn = 1;
    for (var n = 1; n < 5000000; n++) {
      kn *= k;
      var q = 2 * n * h1 / a;
      suma += kn * (1 / Math.sqrt(1 + q * q) - 1 / Math.sqrt(4 + q * q));
      if (Math.abs(kn) < 1e-18) break;
    }
    return rho1 * (1 + 4 * suma);
  }

  /* Parámetros de Dar Zarrouk (Maillet, 1947): conductancia longitudinal S = h/rho y resistencia transversal T = h·rho. */
  function darZarrouk(rho, h) {
    var S = [], T = [], St = 0, Tt = 0, H = 0;
    for (var i = 0; i < h.length; i++) { S.push(h[i] / rho[i]); T.push(h[i] * rho[i]); St += S[i]; Tt += T[i]; H += h[i]; }
    return { S: S, T: T, Stotal: St, Ttotal: Tt, espesor: H,
      rhoLongitudinal: H > 0 ? H / St : NaN, rhoTransversal: H > 0 ? Tt / H : NaN,
      coefAnisotropia: H > 0 ? Math.sqrt((Tt / H) / (H / St)) : NaN };
  }

  /* Distancia (AB/2, o a en Wenner) desde la que la última capa cambia la curva en al menos «umbral» (10 %) frente a que la
     penúltima siguiera hacia abajo. Orienta el largo del tendido. null si no lo cambia hasta 200 veces su profundidad. */
  function alcance(rho, h, arreglo, q, umbral) {
    var n = rho.length; if (n < 2) return null;
    var H = h.reduce(function (a, b) { return a + b; }, 0), sin = rho.slice(0, n - 1), hs = h.slice(0, n - 2), u = umbral || 0.1;
    function dif(s) { var m = [arreglo === "W" ? { arreglo: "W", s: s } : { arreglo: "S", s: s, b: q > 0 ? q * s : 0 }]; return Math.abs(Math.log(curva(m, rho, h)[0] / curva(m, sin, hs)[0])); }
    var meta = Math.log(1 + u), a = H / 20, b;
    for (b = a; dif(b) < meta; b *= 1.1) { a = b; if (b > H * 200) return null; }
    for (var i = 0; i < 40; i++) { var c = Math.sqrt(a * b); if (dif(c) < meta) a = c; else b = c; }
    return b;
  }
  /* Tipo de curva por cada trío de capas consecutivas: H (mínimo), K (máximo), A (ascendente), Q (descendente). */
  function tipoCurva(rho) {
    var t = "";
    for (var i = 0; i + 2 < rho.length; i++) {
      var a = rho[i], b = rho[i + 1], c = rho[i + 2];
      t += (b < a && b < c) ? "H" : (b > a && b > c) ? "K" : (a < b && b < c) ? "A" : "Q";
    }
    return t;
  }

  var D = { transformada: transformada, nucleo: nucleo, schlumbergerIdeal: schlumbergerIdeal, schlumberger: schlumberger,
    wenner: wenner, potencial: potencial, arregloGeneral: arregloGeneral, curva: curva,
    factorGeometrico: factorGeometrico, factorSchlumberger: factorSchlumberger, factorWenner: factorWenner,
    dosCapasSchlumberger: dosCapasSchlumberger, dosCapasWenner: dosCapasWenner,
    darZarrouk: darZarrouk, alcance: alcance, tipoCurva: tipoCurva };
  if (typeof module !== "undefined" && module.exports) module.exports = D; else root.Directo = D;
})(this);
