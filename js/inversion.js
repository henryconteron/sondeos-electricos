/* Inversión de sondeos eléctricos verticales.
   - Por capas: Levenberg–Marquardt (Levenberg, 1944; Marquardt, 1963) en ln(rho) y ln(h), con arranques múltiples.
   - Suave: Occam (Constable, Parker y Constable, 1987) con muchas capas de espesor fijo.
   - Equivalencia: muestreo de Metropolis–Hastings (Metropolis et al., 1953; Hastings, 1970) del conjunto de modelos
     que explican los datos, con la covarianza de la propuesta ajustada en el calentamiento (Haario et al., 2001).
   El desajuste es chi² = Σ [(ln rho_obs − ln rho_mod) / σ]², con σ = ln(1 + error relativo). */
(function (root) {
  "use strict";
  var D = (typeof module !== "undefined" && module.exports) ? require("./directo.js") : root.Directo;

  // ---------------------------------------------------------------- utilidades
  function azar(semilla) { // mulberry32
    var a = semilla >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normal(rnd) { var u = 0, v = 0; while (u === 0) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function ceros(n, m) { var A = []; for (var i = 0; i < n; i++) { A.push(new Float64Array(m)); } return A; }

  /* Solución de A x = b (A simétrica) por eliminación gaussiana con pivoteo parcial. */
  function resolver(A, b) {
    var n = b.length, M = A.map(function (f) { return Array.prototype.slice.call(f); }), x = b.slice();
    for (var k = 0; k < n; k++) {
      var p = k; for (var i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
      if (Math.abs(M[p][k]) < 1e-300) return null;
      if (p !== k) { var t = M[p]; M[p] = M[k]; M[k] = t; var tb = x[p]; x[p] = x[k]; x[k] = tb; }
      for (i = k + 1; i < n; i++) {
        var f = M[i][k] / M[k][k]; if (f === 0) continue;
        for (var j = k; j < n; j++) M[i][j] -= f * M[k][j];
        x[i] -= f * x[k];
      }
    }
    for (k = n - 1; k >= 0; k--) { var s = x[k]; for (j = k + 1; j < n; j++) s -= M[k][j] * x[j]; x[k] = s / M[k][k]; }
    return x;
  }
  /* Valores y vectores propios de una matriz simétrica (método de Jacobi). */
  function propios(A) {
    var n = A.length, a = A.map(function (f) { return Array.prototype.slice.call(f); }), V = [];
    for (var i = 0; i < n; i++) { V.push(new Array(n).fill(0)); V[i][i] = 1; }
    for (var barrido = 0; barrido < 100; barrido++) {
      var off = 0;
      for (var p = 0; p < n; p++) for (var q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
      if (off < 1e-30) break;
      for (p = 0; p < n; p++) for (q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        var th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        var t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (var k = 0; k < n; k++) { var akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
        for (k = 0; k < n; k++) { var apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
        for (k = 0; k < n; k++) { var vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
      }
    }
    return { valores: a.map(function (f, i) { return f[i]; }), vectores: V };
  }
  /* Seudoinversa de una matriz simétrica semidefinida, descartando valores propios < tol·máximo. */
  function seudoinversa(A, tol) {
    var e = propios(A), n = A.length, mx = Math.max.apply(null, e.valores.map(Math.abs)), C = ceros(n, n);
    for (var k = 0; k < n; k++) {
      var l = e.valores[k]; if (!(l > (tol || 1e-12) * mx)) continue;
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) C[i][j] += e.vectores[i][k] * e.vectores[j][k] / l;
    }
    return C;
  }

  // ---------------------------------------------------------------- datos y modelo
  /* datos: {medidas: [{arreglo, s, b}], obs: [rho_a], err: [relativo], usar: [bool]} */
  function preparar(datos) {
    var med = [], d = [], sig = [];
    for (var i = 0; i < datos.medidas.length; i++) {
      if (datos.usar && datos.usar[i] === false) continue;
      if (!(datos.obs[i] > 0)) continue;
      med.push(datos.medidas[i]); d.push(Math.log(datos.obs[i]));
      sig.push(Math.log(1 + (datos.err && datos.err[i] > 0 ? datos.err[i] : 0.03)));
    }
    var smin = Infinity, smax = 0;
    med.forEach(function (m) { smin = Math.min(smin, m.s); smax = Math.max(smax, m.s); });
    return { med: med, d: d, sig: sig, N: d.length, smin: smin, smax: smax };
  }
  /* Parámetros p = [ln rho1..ln rhon, ln h1..ln h(n-1)]. */
  function aModelo(p, n) {
    var rho = [], h = [];
    for (var i = 0; i < n; i++) rho.push(Math.exp(p[i]));
    for (i = 0; i < n - 1; i++) h.push(Math.exp(p[n + i]));
    return { rho: rho, h: h };
  }
  function aParametros(rho, h) { return rho.map(Math.log).concat(h.map(Math.log)); }
  function limites(P, n) {
    var lo = [], hi = [];
    for (var i = 0; i < n; i++) { lo.push(Math.log(0.1)); hi.push(Math.log(1e5)); }
    for (i = 0; i < n - 1; i++) { lo.push(Math.log(Math.min(0.05, P.smin / 20))); hi.push(Math.log(5 * P.smax)); }
    return { lo: lo, hi: hi };
  }
  function respuestaLn(P, p, n) {
    var m = aModelo(p, n), c = D.curva(P.med, m.rho, m.h, true);
    return c.map(Math.log);
  }
  function chi2De(P, f) { var s = 0; for (var i = 0; i < P.N; i++) { var r = (P.d[i] - f[i]) / P.sig[i]; s += r * r; } return isFinite(s) ? s : Infinity; }
  /* Jacobiano escalado: J_ij = ∂(ln rho_a,i)/∂p_j / σ_i, por diferencias hacia adelante. */
  function jacobiano(P, p, n, f0) {
    var M = p.length, J = ceros(P.N, M), dp = 1e-4;
    for (var j = 0; j < M; j++) {
      var q = p.slice(); q[j] += dp;
      var f = respuestaLn(P, q, n);
      for (var i = 0; i < P.N; i++) J[i][j] = (f[i] - f0[i]) / dp / P.sig[i];
    }
    return J;
  }

  // ---------------------------------------------------------------- Levenberg–Marquardt
  /* Con opciones.ancla = { k, lnz } el fondo de la capa k queda sujeto a la profundidad e^lnz (al 0.3 %) y lo demás
     se ajusta. El chi² que se devuelve es solo el de los datos. */
  function lm(P, p0, n, opciones) {
    opciones = opciones || {};
    var L = limites(P, n), M = p0.length, ancla = opciones.ancla, EPS = 0.003;
    var fondo = function (q) { var z = 0; for (var j = 0; j <= ancla.k; j++) z += Math.exp(q[n + j]); return z; };
    var pena = function (q) { if (!ancla) return 0; var v = (ancla.lnz - Math.log(fondo(q))) / EPS; return v * v; };
    var acotar = function (q) { return q.map(function (v, j) { return Math.min(L.hi[j], Math.max(L.lo[j], v)); }); };
    var p = acotar(p0), f = respuestaLn(P, p, n), chi = chi2De(P, f) + pena(p), lam = 1e-2, it, quieto = 0;
    for (it = 0; it < (opciones.maxIter || 50); it++) {
      var J = jacobiano(P, p, n, f), A = ceros(M, M), g = new Array(M).fill(0);
      for (var i = 0; i < P.N; i++) {
        var r = (P.d[i] - f[i]) / P.sig[i];
        for (var a = 0; a < M; a++) { g[a] += J[i][a] * r; for (var b = a; b < M; b++) A[a][b] += J[i][a] * J[i][b]; }
      }
      if (ancla) {
        var zf = fondo(p), rz = (ancla.lnz - Math.log(zf)) / EPS, jz = p.map(function (v, j) { return j >= n && j <= n + ancla.k ? Math.exp(v) / zf / EPS : 0; });
        for (a = 0; a < M; a++) { g[a] += jz[a] * rz; for (b = a; b < M; b++) A[a][b] += jz[a] * jz[b]; }
      }
      for (a = 0; a < M; a++) for (b = 0; b < a; b++) A[a][b] = A[b][a];
      var mejoro = false;
      while (lam < (opciones.lamMax || 1e12)) {
        var B = A.map(function (fila, k) { var c = Array.prototype.slice.call(fila); c[k] += lam * fila[k] + 1e-10; return c; });
        var dlt = resolver(B, g);
        if (!dlt) { lam *= 10; continue; }
        var q = acotar(p.map(function (v, k) { return v + Math.max(-2, Math.min(2, dlt[k])); }));
        var fq = respuestaLn(P, q, n), cq = chi2De(P, fq) + pena(q);
        if (cq < chi) {
          var rel = (chi - cq) / Math.max(chi, 1e-30);
          p = q; f = fq; chi = cq; lam = Math.max(lam / 5, 1e-9); mejoro = true;
          quieto = rel < (opciones.tol || 1e-7) ? quieto + 1 : 0;
          break;
        }
        lam *= 5;
      }
      if (!mejoro || quieto >= 2) break;
    }
    return { p: p, chi2: ancla ? chi2De(P, f) : chi, f: f, iteraciones: it, n: n };
  }

  /* Modelos de arranque: uno desde la curva (cada capa toma rho_a a la profundidad ~ AB/2) y varios al azar. */
  function arranques(P, n, cuantos, semilla, suave) {
    var rnd = azar(semilla || 1), lista = [];
    var lmin = Math.log(P.smin), lmax = Math.log(P.smax);
    var ordenado = P.med.map(function (m, i) { return [m.s, P.d[i]]; }).sort(function (x, y) { return x[0] - y[0]; });
    function rhoEn(s) { // ln rho_a observada interpolada en ln s
      var ls = Math.log(s);
      if (ls <= Math.log(ordenado[0][0])) return ordenado[0][1];
      for (var k = 1; k < ordenado.length; k++) if (ls <= Math.log(ordenado[k][0])) {
        var t = (ls - Math.log(ordenado[k - 1][0])) / (Math.log(ordenado[k][0]) - Math.log(ordenado[k - 1][0]));
        return ordenado[k - 1][1] + t * (ordenado[k][1] - ordenado[k - 1][1]);
      }
      return ordenado[ordenado.length - 1][1];
    }
    function desdeProfundidades(z, lrho) {
      var p = lrho.slice(), prev = 0;
      for (var k = 0; k < z.length; k++) { p.push(Math.log(z[k] - prev)); prev = z[k]; }
      return p;
    }
    if (n === 1) { var md = 0; P.d.forEach(function (v) { md += v; }); return [[md / P.N]]; }
    // 1) Profundidades repartidas en escala logarítmica entre AB/2 mínimo/2 y AB/2 máximo/3.
    var z = [], lr = [];
    for (var k = 1; k < n; k++) z.push(Math.exp(Math.log(P.smin / 2) + (Math.log(P.smax / 3) - Math.log(P.smin / 2)) * k / n));
    for (k = 0; k < n; k++) { var zc = k === 0 ? z[0] / 2 : (k === n - 1 ? z[n - 2] * 2 : Math.sqrt(z[k - 1] * z[k])); lr.push(rhoEn(Math.min(P.smax, Math.max(P.smin, zc * 2)))); }
    lista.push(desdeProfundidades(z, lr));
    // 2) Desde el modelo suave, si existe: cada capa toma la mediana del suave en su intervalo.
    if (suave) {
      var ls = [];
      for (k = 0; k < n; k++) {
        var z0 = k === 0 ? 0 : z[k - 1], z1 = k === n - 1 ? Infinity : z[k], vals = [];
        for (var c = 0; c < suave.rho.length; c++) { var zt = suave.techo[c]; if (zt >= z0 && zt < z1) vals.push(Math.log(suave.rho[c])); }
        if (!vals.length) vals.push(lr[k]);
        vals.sort(function (x, y) { return x - y; }); ls.push(vals[Math.floor(vals.length / 2)]);
      }
      lista.push(desdeProfundidades(z, ls));
    }
    // 3) Al azar: profundidades log-uniformes ordenadas y resistividades alrededor del rango de los datos.
    var dmin = Math.min.apply(null, P.d) - Math.log(5), dmax = Math.max.apply(null, P.d) + Math.log(5);
    for (var a = 0; a < cuantos; a++) {
      var zz = [];
      for (k = 1; k < n; k++) zz.push(Math.exp(Math.log(P.smin / 4) + rnd() * (Math.log(P.smax) - Math.log(P.smin / 4))));
      zz.sort(function (x, y) { return x - y; });
      for (k = 1; k < zz.length; k++) if (zz[k] < zz[k - 1] * 1.2) zz[k] = zz[k - 1] * 1.2;
      var rr = []; for (k = 0; k < n; k++) rr.push(dmin + rnd() * (dmax - dmin));
      lista.push(desdeProfundidades(zz, rr));
    }
    return lista;
  }

  /* Inversión por capas con n fijo. Devuelve el mejor de varios arranques y cuántos llegaron al mismo desajuste. */
  function invertirCapas(datos, n, opciones) {
    opciones = opciones || {};
    var P = datos.N !== undefined ? datos : preparar(datos);
    var lista = arranques(P, n, opciones.arranques === undefined ? 10 : opciones.arranques, opciones.semilla || 7, opciones.suave);
    if (opciones.inicial) lista.unshift(aParametros(opciones.inicial.rho, opciones.inicial.h));
    var mejor = null, todos = [];
    lista.forEach(function (p0, k) {
      var r = lm(P, p0, n);
      todos.push(r.chi2);
      if (!mejor || r.chi2 < mejor.chi2) mejor = r;
      if (opciones.progreso) opciones.progreso((k + 1) / lista.length);
    });
    var iguales = todos.filter(function (c) { return c <= mejor.chi2 * 1.01 + 1e-9; }).length;
    var m = aModelo(mejor.p, n);
    // Ordenar no hace falta: los espesores son positivos y las capas quedan en orden de profundidad.
    return resumen(P, mejor.p, n, { chi2: mejor.chi2, arranques: lista.length, coinciden: iguales, rho: m.rho, h: m.h });
  }

  /* Incertidumbre linealizada: C = (JᵀJ)⁻¹ (J escalado por σ); si chi²/(N−M) > 1 se multiplica por ese factor. */
  /* Capas intermedias con menos de un décimo de la profundidad de su techo: la curva solo fija su
     conductancia S = h/ρ (si conduce más que las vecinas) o su resistencia T = h·ρ (si conduce menos),
     no su espesor ni su resistividad por separado (Maillet, 1947). El décimo es un criterio propio. */
  function delgadas(rho, h) {
    var techo = 0, lista = [];
    h.forEach(function (e, i) {
      if (i > 0 && e < 0.1 * techo) {
        var conduce = rho[i] < Math.sqrt(rho[i - 1] * rho[i + 1]);
        lista.push({ i: i, techo: techo, h: e, rho: rho[i], que: conduce ? "S" : "T", valor: conduce ? e / rho[i] : e * rho[i] });
      }
      techo += e;
    });
    return lista;
  }
  function textoDelgada(q, sig) {
    var h = 0.1 * q.techo, otra = q.que === "S" ? h / q.valor : q.valor / h;
    return "La capa " + (q.i + 1) + " sale muy delgada para su profundidad (" + sig(q.h) + " m a " + sig(q.techo) + " m). El sondeo solo fija su " +
      (q.que === "S" ? "conductancia, espesor entre resistividad (" + sig(q.valor) + " S)" : "resistencia, espesor por resistividad (" + sig(q.valor) + " Ω·m²)") +
      ": " + sig(h) + " m de " + sig(otra) + " Ω·m darían casi la misma curva. No leas su resistividad como la de un material.";
  }
  function resumen(P, p, n, r) {
    var f = respuestaLn(P, p, n), J = jacobiano(P, p, n, f), M = p.length, A = ceros(M, M);
    for (var i = 0; i < P.N; i++) for (var a = 0; a < M; a++) for (var b = 0; b < M; b++) A[a][b] += J[i][a] * J[i][b];
    var C = seudoinversa(A, 1e-12), gl = Math.max(1, P.N - M), esc = Math.max(1, r.chi2 / gl);
    var sd = [], cor = ceros(M, M);
    for (a = 0; a < M; a++) sd.push(Math.sqrt(Math.max(0, C[a][a] * esc)));
    for (a = 0; a < M; a++) for (b = 0; b < M; b++) cor[a][b] = (C[a][a] > 0 && C[b][b] > 0) ? C[a][b] / Math.sqrt(C[a][a] * C[b][b]) : 0;
    var e = propios(A);
    r.p = p; r.n = n; r.N = P.N; r.M = M; r.gl = gl; r.chi2N = r.chi2 / P.N;
    r.rms = Math.sqrt(r.chi2 / P.N);
    r.errorRelativo = Math.sqrt(f.reduce(function (s, v, k) { var x = P.d[k] - v; return s + x * x; }, 0) / P.N);
    r.bic = r.chi2 + M * Math.log(P.N);
    r.cov = C.map(function (fila) { return Array.prototype.slice.call(fila).map(function (v) { return v * esc; }); });
    r.sdLn = sd; r.correlacion = cor; r.escala = esc;
    r.condicion = Math.max.apply(null, e.valores) / Math.max(1e-300, Math.min.apply(null, e.valores));
    r.dz = D.darZarrouk(r.rho || aModelo(p, n).rho, r.h || aModelo(p, n).h);
    r.tipo = D.tipoCurva(r.rho || aModelo(p, n).rho);
    r.delgadas = delgadas(r.rho || aModelo(p, n).rho, r.h || aModelo(p, n).h);
    return r;
  }

  /* Número de capas: inversión con n = 1..nMax y criterio de información bayesiano (Schwarz, 1978):
     BIC = chi² + M ln N, con M = 2n − 1 parámetros. */
  function elegirCapas(datos, nMax, opciones) {
    var P = preparar(datos), out = [];
    for (var n = 1; n <= (nMax || 6); n++) {
      if (2 * n - 1 >= P.N) break;
      var r = invertirCapas(P, n, opciones);
      out.push(r);
      if (opciones && opciones.progreso) opciones.progreso(n / (nMax || 6));
    }
    var mejor = out.reduce(function (a, b) { return b.bic < a.bic ? b : a; });
    return { resultados: out, sugerido: mejor.n };
  }

  // ---------------------------------------------------------------- Occam
  /* Modelo suave: nc capas con techos repartidos en escala log entre AB/2 mínimo/3 y AB/2 máximo, rho libre.
     Minimiza ||∂m||² sujeto a chi² = objetivo (Constable et al., 1987). */
  function occam(datos, opciones) {
    opciones = opciones || {};
    var P = datos.N !== undefined ? datos : preparar(datos);
    var nc = opciones.capas || 25, objetivo = opciones.objetivo || P.N;
    var z0 = P.smin / 3, z1 = P.smax, techo = [0], h = [];
    for (var k = 0; k < nc - 1; k++) {
      var z = Math.exp(Math.log(z0) + (Math.log(z1) - Math.log(z0)) * k / (nc - 2));
      h.push(z - techo[techo.length - 1]); techo.push(z);
    }
    var lnh = h.map(Math.log);
    var fwd = function (m) { return D.curva(P.med, m.map(Math.exp), h, true).map(Math.log); };
    var media = P.d.reduce(function (s, v) { return s + v; }, 0) / P.N;
    var m = new Array(nc).fill(media), f = fwd(m), chi = chi2De(P, f), hist = [];
    var R = ceros(nc - 1, nc);
    for (k = 0; k < nc - 1; k++) { R[k][k] = -1; R[k][k + 1] = 1; }
    var RtR = ceros(nc, nc);
    for (k = 0; k < nc - 1; k++) for (var a = 0; a < nc; a++) for (var b = 0; b < nc; b++) RtR[a][b] += R[k][a] * R[k][b];
    var rugosidad = function (q) { var s = 0; for (var i = 0; i < nc - 1; i++) { var x = q[i + 1] - q[i]; s += x * x; } return s; };
    var mu = 1;
    for (var it = 0; it < (opciones.maxIter || 30); it++) {
      // Jacobiano respecto de ln rho de cada capa.
      var J = ceros(P.N, nc), dp = 1e-4;
      for (var j = 0; j < nc; j++) { var q = m.slice(); q[j] += dp; var fq = fwd(q); for (var i = 0; i < P.N; i++) J[i][j] = (fq[i] - f[i]) / dp / P.sig[i]; }
      var JtJ = ceros(nc, nc), rhs = new Array(nc).fill(0);
      for (i = 0; i < P.N; i++) {
        var dh = (P.d[i] - f[i]) / P.sig[i];
        for (a = 0; a < nc; a++) dh += J[i][a] * m[a];
        for (a = 0; a < nc; a++) { rhs[a] += J[i][a] * dh; for (b = 0; b < nc; b++) JtJ[a][b] += J[i][a] * J[i][b]; }
      }
      var prueba = function (lmu) {
        var mu_ = Math.exp(lmu), A = JtJ.map(function (fila, x) { return Array.prototype.map.call(fila, function (v, y) { return v + mu_ * RtR[x][y] + (x === y ? 1e-8 : 0); }); });
        var mm = resolver(A, rhs);
        if (!mm) return null;
        mm = mm.map(function (v) { return Math.min(Math.log(1e5), Math.max(Math.log(0.1), v)); });
        var ff = fwd(mm);
        return { lmu: lmu, m: mm, f: ff, chi2: chi2De(P, ff) };
      };
      var cands = [];
      for (var e = -6; e <= 8; e += 0.5) { var c = prueba(e * Math.LN10); if (c) cands.push(c); }
      var buenos = cands.filter(function (c) { return c.chi2 <= objetivo; }), elegido;
      if (buenos.length) {
        // Fase 2: el mu más grande (modelo más suave) que cumple el objetivo, afinado por bisección.
        elegido = buenos.reduce(function (x, y) { return y.lmu > x.lmu ? y : x; });
        var arriba = cands.filter(function (c) { return c.lmu > elegido.lmu; })[0];
        if (arriba) {
          var lo = elegido.lmu, hi = arriba.lmu;
          for (var bi = 0; bi < 12; bi++) {
            var mid = prueba((lo + hi) / 2);
            if (mid && mid.chi2 <= objetivo) { lo = mid.lmu; elegido = mid; } else hi = (lo + hi) / 2;
          }
        }
      } else {
        // Fase 1: el que más baja el desajuste.
        elegido = cands.reduce(function (x, y) { return y.chi2 < x.chi2 ? y : x; });
      }
      var rugAnt = rugosidad(m), chiAnt = chi;
      m = elegido.m; f = elegido.f; chi = elegido.chi2; mu = Math.exp(elegido.lmu);
      hist.push({ chi2: chi, mu: mu, rugosidad: rugosidad(m) });
      if (chi <= objetivo * 1.0001 && chiAnt <= objetivo * 1.0001 && Math.abs(rugosidad(m) - rugAnt) < 0.01 * Math.max(rugAnt, 1e-6)) break;
      if (chi > objetivo && Math.abs(chiAnt - chi) < 1e-4 * chiAnt) break;
    }
    if (opciones.progreso) opciones.progreso(1);
    return { rho: m.map(Math.exp), h: h, techo: techo, chi2: chi, chi2N: chi / P.N, rms: Math.sqrt(chi / P.N), mu: mu,
      alcanzoObjetivo: chi <= objetivo * 1.001, objetivo: objetivo, iteraciones: hist.length, historia: hist, lnh: lnh };
  }

  // ---------------------------------------------------------------- Metropolis–Hastings
  /* Muestreador genérico. logPost(p) devuelve el logaritmo de la densidad (−Infinity fuera del soporte). */
  function metropolis(logPost, p0, cov0, opciones) {
    var M = p0.length, rnd = azar(opciones.semilla || 11), nCal = opciones.calentamiento, nMue = opciones.muestras;
    var cada = opciones.cada || 10, esc = 2.38 * 2.38 / M;
    var Lc = cholesky(cov0.map(function (f) { return Array.prototype.map.call(f, function (v) { return v * esc; }); }));
    var p = p0.slice(), lp = logPost(p), guard = [], acept = 0, total = 0, hist = [];
    var paso = function () {
      var z = []; for (var i = 0; i < M; i++) z.push(normal(rnd));
      var q = p.slice();
      for (i = 0; i < M; i++) for (var j = 0; j <= i; j++) q[i] += Lc[i][j] * z[j] * factor;
      var lq = logPost(q);
      total++;
      if (Math.log(rnd()) < lq - lp) { p = q; lp = lq; acept++; return true; }
      return false;
    };
    var factor = 1, k;
    // Calentamiento en dos mitades: la primera con la covarianza linealizada; luego se reemplaza por la empírica.
    for (k = 0; k < nCal; k++) {
      paso();
      if (k >= nCal / 2) hist.push(p.slice());
      if ((k + 1) % 200 === 0) { var tasa = acept / total; factor *= tasa > 0.3 ? 1.2 : (tasa < 0.15 ? 0.8 : 1); acept = 0; total = 0; }
      if (opciones.progreso && k % 500 === 0) opciones.progreso(k / (nCal + nMue));
    }
    if (hist.length > 10 * M) {
      var media = new Array(M).fill(0), C = ceros(M, M);
      hist.forEach(function (x) { for (var i = 0; i < M; i++) media[i] += x[i] / hist.length; });
      hist.forEach(function (x) { for (var i = 0; i < M; i++) for (var j = 0; j < M; j++) C[i][j] += (x[i] - media[i]) * (x[j] - media[j]) / (hist.length - 1); });
      for (var i2 = 0; i2 < M; i2++) C[i2][i2] += 1e-8;
      var Ln = cholesky(C.map(function (f) { return Array.prototype.map.call(f, function (v) { return v * esc; }); }));
      if (Ln) { Lc = Ln; factor = 1; }
      // Ajuste corto de la escala con la covarianza nueva (sigue siendo calentamiento).
      acept = 0; total = 0;
      for (k = 0; k < 3000; k++) {
        paso();
        if ((k + 1) % 250 === 0) { var tasa2 = acept / total; factor *= tasa2 > 0.35 ? 1.25 : (tasa2 < 0.18 ? 0.8 : 1); acept = 0; total = 0; }
      }
    }
    acept = 0; total = 0;
    var lps = [];
    for (k = 0; k < nMue; k++) {
      paso();
      if (k % cada === 0) { guard.push(p.slice()); lps.push(lp); }
      if (opciones.progreso && k % 500 === 0) opciones.progreso((nCal + k) / (nCal + nMue));
    }
    return { muestras: guard, logPost: lps, aceptacion: acept / Math.max(1, total) };
  }
  function cholesky(A) {
    var n = A.length, L = ceros(n, n);
    for (var i = 0; i < n; i++) for (var j = 0; j <= i; j++) {
      var s = A[i][j];
      for (var k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) { if (s <= 0) s = 1e-12; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
    }
    return L;
  }
  function percentil(v, q) {
    var s = v.slice().sort(function (a, b) { return a - b; }), x = q * (s.length - 1), i = Math.floor(x), t = x - i;
    return i + 1 < s.length ? s[i] * (1 - t) + s[i + 1] * t : s[i];
  }

  /* Hasta dónde puede moverse el fondo de la capa k sin que la curva se explique peor: se fija a otra profundidad,
     se reajusta todo lo demás y se sigue mientras chi² no pase de `techo`. Cada paso parte del modelo anterior de dos
     maneras: estirando todo lo de encima, o solo la capa k con su resistencia T = h·ρ fija. */
  function perfilFondo(P, p0, n, k, techo) {
    var L = limites(P, n), paso = Math.log(1.25), z0 = 0, out = { modelos: [], chi2: Infinity };
    for (var j = 0; j <= k; j++) z0 += Math.exp(p0[n + j]);
    out.lo = out.hi = z0;
    var op = { ancla: { k: k, lnz: 0 }, maxIter: 40, tol: 1e-5, lamMax: 1e5 };
    function mover(p, lz, d) { // reajusta desde p, cuyo fondo k está en lz, con ese fondo en lz + d
      op.ancla.lnz = lz + d;
      var q = p.slice(), hk = Math.exp(p[n + k]) + Math.exp(lz + d) - Math.exp(lz);
      for (var j = 0; j <= k; j++) q[n + j] += d;
      var r = lm(P, q, n, op);
      if (hk > 0) {
        q = p.slice(); q[n + k] = Math.log(hk); q[k] = Math.max(L.lo[k], Math.min(L.hi[k], p[k] + p[n + k] - q[n + k]));
        var r2 = lm(P, q, n, op); if (r2.chi2 < r.chi2) r = r2;
      }
      out.chi2 = Math.min(out.chi2, r.chi2);
      return r;
    }
    [-1, 1].forEach(function (s) {
      var lz = Math.log(z0), p = p0, malos = 0, bueno = { p: p0, lz: lz }, abierto = false;
      var guardar = function (r, l) { bueno = { p: r.p, lz: l }; out.modelos.push(r.p); };
      while (malos < 2) {
        if (s < 0 ? lz - paso < Math.log(P.smin / 3) : lz + paso > Math.log(3 * P.smax)) { abierto = true; break; }
        var r = mover(p, lz, s * paso); lz += s * paso; p = r.p;
        if (r.chi2 <= techo) { guardar(r, lz); malos = 0; } else malos++;
      }
      if (malos) for (var d = paso / 2; d > paso / 5; d /= 2) { var c = mover(bueno.p, bueno.lz, s * d); if (c.chi2 <= techo) guardar(c, bueno.lz + s * d); }
      out[s < 0 ? "lo" : "hi"] = Math.exp(bueno.lz);
      if (abierto && !malos) out[s < 0 ? "abiertoArriba" : "abiertoAbajo"] = true;
    });
    return out;
  }

  /* Equivalencia: muestras de modelos de n capas con densidad ∝ exp(−chi²/2) dentro de límites amplios
     (previa uniforme en ln rho y ln h). Arranca en el mejor modelo por capas. Una cadena sola puede no llegar a
     modelos lejanos que explican igual la curva, así que además se mueve el fondo de cada capa con perfilFondo.
     p05 y p95 son de las muestras; lo y hi, los extremos de las dos cosas, son lo que muestra la página. */
  function equivalencia(datos, capas, opciones) {
    opciones = opciones || {};
    var P = datos.N !== undefined ? datos : preparar(datos), n = capas.n, L = limites(P, n);
    // Si el mejor modelo no explica los datos con el error declarado, el error real es mayor: se agranda igual
    // que en la covarianza linealizada, con chi²/(N − M). Sin esto el rango sale más estrecho de lo que es.
    var chiMin = chi2De(P, respuestaLn(P, capas.p, n)), escala = Math.max(1, chiMin / Math.max(1, P.N - capas.p.length));
    var logPost = function (q) {
      for (var j = 0; j < q.length; j++) if (q[j] < L.lo[j] || q[j] > L.hi[j]) return -Infinity;
      return -0.5 * chi2De(P, respuestaLn(P, q, n)) / escala;
    };
    // Covarianza de partida: la linealizada, con varianzas acotadas al ancho de los límites.
    var cov = capas.cov.map(function (f, i) {
      return f.map(function (v, j) {
        var wi = (L.hi[i] - L.lo[i]) / 4, wj = (L.hi[j] - L.lo[j]) / 4;
        var si = Math.min(Math.sqrt(Math.max(f[i] || 0, 0)), wi), sj = Math.min(Math.sqrt(Math.max(capas.cov[j][j], 0)), wj);
        var r = (capas.cov[i][i] > 0 && capas.cov[j][j] > 0) ? v / Math.sqrt(capas.cov[i][i] * capas.cov[j][j]) : 0;
        return (i === j ? Math.max(si * si, 1e-6) : r * si * sj);
      });
    });
    var res = metropolis(logPost, capas.p.slice(), cov, { calentamiento: opciones.calentamiento || 6000, muestras: opciones.muestras || 20000,
      cada: opciones.cada || 10, semilla: opciones.semilla || 11, progreso: opciones.progreso ? function (f) { opciones.progreso(0.5 * f); } : null });
    var S = res.muestras, M = n * 2 - 1, perfiles = [], otros = [], techo = chiMin + 2.71 * escala; // 90 % para un parámetro
    for (var c = 0; c < n - 1; c++) {
      var pf = perfilFondo(P, capas.p, n, c, techo);
      perfiles.push(pf); otros = otros.concat(pf.modelos);
      if (opciones.progreso) opciones.progreso(0.5 + 0.5 * (c + 1) / (n - 1));
    }
    var stats = function (vals) { return { p05: percentil(vals, 0.05), p50: percentil(vals, 0.5), p95: percentil(vals, 0.95) }; };
    // El valor de `de` en las muestras, con los extremos ampliados por los modelos del perfil.
    var rango = function (de) {
      var o = stats(S.map(de)), v = otros.map(de);
      o.lo = Math.min.apply(null, [o.p05].concat(v)); o.hi = Math.max.apply(null, [o.p95].concat(v));
      return o;
    };
    var capasOut = [];
    var todos = S.concat(otros);
    [].concat(capas.p.slice(0, n)).forEach(function (_, k) {
      var o = { rho: rango(function (q) { return Math.exp(q[k]); }) };
      if (k < n - 1) {
        o.h = rango(function (q) { return Math.exp(q[n + k]); });
        o.base = rango(function (q) { var z = 0; for (var j = 0; j <= k; j++) z += Math.exp(q[n + j]); return z; });
        o.S = rango(function (q) { return Math.exp(q[n + k] - q[k]); });
        o.T = rango(function (q) { return Math.exp(q[n + k] + q[k]); });
        o.sinFondo = !!perfiles[k].abiertoAbajo;
        // ¿Toca los límites? Algún modelo llega a menos de 5 % del ancho del límite.
        var tol = 0.05 * (L.hi[n + k] - L.lo[n + k]);
        o.hLibre = todos.some(function (q) { return q[n + k] < L.lo[n + k] + tol || q[n + k] > L.hi[n + k] - tol; });
      }
      var tolr = 0.05 * (L.hi[k] - L.lo[k]);
      o.rhoLibre = todos.some(function (q) { return q[k] < L.lo[k] + tolr || q[k] > L.hi[k] - tolr; });
      o.razon = o.rho.hi / o.rho.lo;
      capasOut.push(o);
    });
    // Banda de resistividad contra profundidad.
    var zmax = opciones.zmax || P.smax, nz = 120, banda = [];
    for (var iz = 0; iz < nz; iz++) {
      var zq = Math.exp(Math.log(P.smin / 10) + (Math.log(zmax) - Math.log(P.smin / 10)) * iz / (nz - 1));
      var v = rango(function (q) { var z = 0; for (var j = 0; j < n - 1; j++) { z += Math.exp(q[n + j]); if (zq < z) return Math.exp(q[j]); } return Math.exp(q[n - 1]); });
      v.z = zq; banda.push(v);
    }
    var chis = res.logPost.map(function (v) { return -2 * v * escala; });
    return { capas: capasOut, banda: banda, aceptacion: res.aceptacion, nMuestras: S.length,
      escala: escala, techo: techo, chi2: stats(chis), nPerfil: otros.length, ejemplos: S.filter(function (_, i) { return i % Math.max(1, Math.floor(S.length / 60)) === 0; }).concat(otros.filter(function (_, i) { return i % Math.max(1, Math.floor(otros.length / 30)) === 0; })).map(function (q) { return aModelo(q, n); }),
      M: M };
  }


  /* Punto de entrada común para el trabajador y para la página (si el trabajador no está disponible).
     m.tipo: "invertir" (Occam + capas, n fijo o automático), "ajustar" (LM desde un modelo dado) o "equivalencia". */
  function ejecutar(m, avance) {
    avance = avance || function () {};
    var P = preparar(m.datos);
    if (P.N < 3) throw new Error("Hacen falta al menos 3 puntos para invertir.");
    if (m.tipo === "equivalencia") return equivalencia(P, m.capas, { muestras: m.muestras, calentamiento: m.calentamiento, semilla: m.semilla, progreso: avance });
    if (m.tipo === "ajustar") return { capas: invertirCapas(P, m.inicial.rho.length, { inicial: m.inicial, arranques: 0 }) };
    var suave = occam(P, { capas: m.capasSuave || 25 });
    avance(0.08);
    var tabla = null, capas;
    if (m.n > 0) {
      capas = invertirCapas(P, m.n, { suave: suave, progreso: function (f) { avance(0.08 + 0.92 * f); } });
    } else {
      var nMax = Math.min(m.nMax || 6, Math.floor((P.N + 1) / 2) - 1), lista = [];
      for (var n = 1; n <= nMax; n++) {
        lista.push(invertirCapas(P, n, { suave: suave, progreso: (function (k) { return function (f) { avance(0.08 + 0.92 * ((k - 1) + f) / nMax); }; })(n) }));
      }
      capas = lista.reduce(function (a, b) { return b.bic < a.bic ? b : a; });
      tabla = lista.map(function (r) { return { n: r.n, chi2: r.chi2, chi2N: r.chi2N, bic: r.bic, coinciden: r.coinciden, arranques: r.arranques }; });
    }
    return { suave: suave, capas: capas, tabla: tabla };
  }

  var I = { ejecutar: ejecutar, preparar: preparar, aModelo: aModelo, aParametros: aParametros, limites: limites, lm: lm,
    invertirCapas: invertirCapas, delgadas: delgadas, textoDelgada: textoDelgada, elegirCapas: elegirCapas, occam: occam, metropolis: metropolis, equivalencia: equivalencia, perfilFondo: perfilFondo,
    resolver: resolver, propios: propios, seudoinversa: seudoinversa, percentil: percentil, azar: azar, normal: normal, chi2De: chi2De };
  if (typeof module !== "undefined" && module.exports) module.exports = I; else root.Inversion = I;
})(this);
