/* Preguntas, dibujos e informe de un sondeo eléctrico. Las piezas comunes (vistas, controles, informe) están en js/marco.js. */
/* global Marco, Sondeos, Directo, Datos, Metodologia */
(function () {
  "use strict";
  var B = Sondeos, M = Marco, D = M.D, sig = M.sig, esc = M.esc;
  var COLOR = { medidas: "#ffd166", capas: "#8fd4f5", certeza: "#cbb4f2", material: "#8be0b4", planear: "#ffa98f" };
  function S() { return B.estado(); }
  function W() { return S().arreglo === "W"; }
  function eje() { return W() ? "a" : "AB/2"; }
  function medidas() { var d = S().datos; return d ? d.medidas.map(function (m, i) { return { s: m.s, b: m.b || 0, v: d.obs[i], usar: d.usar[i], i: i }; }) : []; }
  function usadas() { return medidas().filter(function (m) { return m.usar; }); }
  // Mientras se recalcula no hay capas: las anteriores salen de otros datos.
  function capas() { return S().res && B.vigente() ? S().res.capas : null; }
  function tramos(c) { var z = 0; return c.rho.map(function (r, i) { var a = z; z = i < c.rho.length - 1 ? z + c.h[i] : Infinity; return { i: i, a: a, b: z, rho: r, h: c.h[i] }; }); }
  function equiv() { return capas() ? S().eq : null; }
  function factor(c, k) { return isFinite(c.sdLn[k]) ? Math.exp(c.sdLn[k]) : NaN; }
  function esEj() { return !!S().ej; }
  function textoEj() { return S().ej === "usgs" ? "Son lecturas reales de un sondeo que publicó el USGS en Nevada (Bisdorf, 2002), puestas para probar la página." : "Son datos de ejemplo, calculados con un modelo y ruido. No son medidas reales."; }

  // Color por resistividad, siempre en la misma escala: azul lo que conduce, rojo lo que resiste.
  var ESCALA = [[0, "#2b6fb0"], [1, "#6fbde6"], [1.7, "#a8dcc0"], [2.3, "#ffd980"], [3, "#ee9a55"], [4, "#c0513a"]];
  function tono(rho) {
    var x = Math.max(0, Math.min(4, Math.log10(rho))), k = 0; while (k < ESCALA.length - 2 && x > ESCALA[k + 1][0]) k++;
    var a = ESCALA[k], b = ESCALA[k + 1], f = (x - a[0]) / (b[0] - a[0]), h = "#"; for (var j = 1; j < 7; j += 2) h += ("0" + Math.round(parseInt(a[1].substr(j, 2), 16) * (1 - f) + parseInt(b[1].substr(j, 2), 16) * f).toString(16)).slice(-2); return h;
  }
  // La misma lectura de Datos.interpretarCapa, en dos o tres palabras.
  function corto(rho) { var v = ventana(); return rho < 1 ? "agua salada o arcilla" : rho < v.min ? "arcilla o limo" : rho <= v.max ? "posible acuífero" : rho < 1000 ? "suelo seco o roca alterada" : "roca firme o grava seca"; }
  function ventana() { return Datos.ventanaAcuifero(S().rhow, S().phimin / 100, S().phimax / 100); }
  function fina(t) { var c = capas(); return !!c && c.delgadas.some(function (q) { return q.i === t.i; }); }
  function acuiferos() { var c = capas(), v = ventana(); return c ? tramos(c).filter(function (t) { return isFinite(t.b) && !fina(t) && t.rho >= v.min && t.rho <= v.max; }) : []; }

  // ---------------------------------------------------------------- dibujos
  /* Terreno con sus capas. La profundidad va comprimida para que las capas delgadas se vean.
     o: w, h, letra, capas [{a, b, rho, texto}], bandas [{i, z0, z1}], ab (medio tendido, en m), sinTexto */
  function terreno(o) {
    var u = o.letra, g = o.h * 0.24, l = o.capas, fondo = l.length > 1 ? l[l.length - 1].a : 10, zmax = Math.max(fondo * 1.7, o.hasta || 0), pie = o.h, h = D.rect(0, 0, o.w, o.h, "#d6effb");
    var Y = function (z) { return g + Math.pow(Math.min(1, z / zmax), 0.55) * (pie - g); };
    l.forEach(function (c) { var y0 = Y(c.a), y1 = isFinite(c.b) ? Y(c.b) : pie; h += D.rect(0, y0, o.w, y1 - y0 + 1, c.rho ? tono(c.rho) : c.color); trama(c, y0, y1); });
    function trama(c, y0, y1) {
      var x, y, n = 0, r = c.rho || 100; if (o.liso) return;
      for (y = y0 + u * 0.9; y < y1 - u * 0.3; y += u * 1.5) for (x = (n++ % 2) * u * 1.6 + u; x < o.w; x += u * 3.2)
        h += r < 30 ? D.trazo([[x, y], [x + u * 1.3, y]], "#1c1a3a", u * 0.12, "opacity='.28'") : r < 1000 ? D.circ(x, y, u * 0.17, "#1c1a3a", "opacity='.3'") : D.trazo([[x - u * 0.4, y - u * 0.4], [x + u * 0.4, y + u * 0.4]], "#1c1a3a", u * 0.12, "opacity='.28'") + D.trazo([[x + u * 0.4, y - u * 0.4], [x - u * 0.4, y + u * 0.4]], "#1c1a3a", u * 0.12, "opacity='.28'");
    }
    l.forEach(function (c) { if (c.a > 0) h += D.trazo([[0, Y(c.a)], [o.w, Y(c.a)]], D.tinta, u * 0.18); });
    (o.bandas || []).forEach(function (b) { h += D.rect(0, Y(b.z0), o.w, Math.max(u * 0.3, Y(b.z1) - Y(b.z0)), "#fff", "opacity='.55'") + D.trazo([[0, Y(b.z0)], [o.w, Y(b.z0)]], D.tinta, u * 0.13, "stroke-dasharray='" + D.n(u * 0.5) + " " + D.n(u * 0.4) + "'") + D.trazo([[0, Y(b.z1)], [o.w, Y(b.z1)]], D.tinta, u * 0.13, "stroke-dasharray='" + D.n(u * 0.5) + " " + D.n(u * 0.4) + "'"); });
    h += D.rect(0, g - u * 0.35, o.w, u * 0.5, "#5fae4b"); if (o.antes) h += o.antes(Y, g);
    // Electrodos: A y B meten la corriente, M y N miden.
    var cx = o.w / 2, A = o.w * (o.abre || 0.38), m = o.w * 0.09;
    h += D.trazo([[cx - A, g - u * 1.5], [cx - A * 0.5, g - u * 1], [cx - m, g - u * 1.5]], "#e0452f", u * 0.16) + D.trazo([[cx + A, g - u * 1.5], [cx + A * 0.5, g - u * 1], [cx + m, g - u * 1.5]], "#e0452f", u * 0.16);
    [[cx - A, "A", "#e0452f"], [cx + A, "B", "#e0452f"], [cx - m, "M", "#2b6fd6"], [cx + m, "N", "#2b6fd6"]].forEach(function (e) { h += D.rect(e[0] - u * 0.17, g - u * 1.5, u * 0.34, u * 2.1, "#e9e6f2", D.borde(u * 0.12)) + D.circ(e[0], g - u * 1.6, u * 0.42, e[2], D.borde(u * 0.13)); if (!o.sinTexto) h += D.letra(e[0], g - u * 2.4, u * 0.9, e[1], { halo: "#d6effb" }); });
    if (!o.sinTexto) {
      var ult = -1e9; l.forEach(function (c) {
        var y0 = Y(c.a), y1 = isFinite(c.b) ? Y(c.b) : pie, y = Math.max((y0 + y1) / 2 + u * 0.32, ult + u * 1.75); if (c.a === 0) y = Math.max(y, g + u * 1.55); ult = y;
        if (c.texto && y < o.h - u * 0.3) h += D.placa(o.w * (o.xTexto || 0.5), y, u * 0.9, c.texto, o);
      });
      ult = -1e9; (o.cotas || []).forEach(function (z) { var y = Y(z.z) + u * 0.3; if (y - ult < u * 1.05) return; ult = y; h += D.letra(o.w - u * 0.6, y, u * 0.82, z.t, { a: "end", halo: "#fff" }); });
    }
    return D.svg(o, h, o.dice || "Corte del terreno con sus capas y los cuatro electrodos");
  }
  // Curva de campo en papel log-log, con las medidas y el modelo.
  function limites(l, curvas) {
    var x = l.map(function (m) { return m.s; }), y = l.map(function (m) { return m.v; }); (curvas || []).forEach(function (c) { y = y.concat(c.rho); });
    var f = function (v, mas) { var a = Math.min.apply(null, v), b = Math.max.apply(null, v), k = Math.max(0.06, mas - Math.log10(b / a)) / 2 + 0.05; return [Math.log10(a) - k, Math.log10(b) + k]; }; return { x: f(x, 1), y: f(y, 1) };
  }
  function ejesCurva(o, L) { var u = o.letra, x0 = u * (o.sinTexto ? 0.8 : 3.6), x1 = o.w - u * 0.9, y0 = u * 0.9, y1 = o.h - u * (o.sinTexto ? 0.8 : 2.5); return { x0: x0, x1: x1, y0: y0, y1: y1, X: function (v) { return x0 + (Math.log10(v) - L.x[0]) / (L.x[1] - L.x[0]) * (x1 - x0); }, Y: function (v) { return y1 - (Math.log10(v) - L.y[0]) / (L.y[1] - L.y[0]) * (y1 - y0); } }; }
  function curva(o, l, curvas) {
    var u = o.letra, L = limites(l, curvas), E = ejesCurva(o, L), h = D.rect(0, 0, o.w, o.h, "#fff"), C = ["#2b6fd6", "#e0452f", "#23803a", "#7d3fc4", "#c07a00"], bs = [], e, k, v, ux = -1e9, uy = 1e9;
    for (e = Math.floor(L.x[0]); e <= L.x[1]; e++) for (k = 1; k < 10; k++) { v = k * Math.pow(10, e); var p = Math.log10(v); if (p < L.x[0] || p > L.x[1]) continue; h += D.trazo([[E.X(v), E.y0], [E.X(v), E.y1]], k === 1 ? "#b9c9d3" : "#e6ecf0", u * (k === 1 ? 0.12 : 0.07)); if (!o.sinTexto && (k === 1 || k === 3) && E.X(v) - ux > u * 2.2 && E.X(v) < E.x1 - u * 0.4) { ux = E.X(v); h += D.letra(ux, E.y1 + u * 1, u * 0.82, sig(v, 1), { halo: false, peso: 600 }); } }
    for (e = Math.floor(L.y[0]); e <= L.y[1]; e++) for (k = 1; k < 10; k++) { v = k * Math.pow(10, e); p = Math.log10(v); if (p < L.y[0] || p > L.y[1]) continue; h += D.trazo([[E.x0, E.Y(v)], [E.x1, E.Y(v)]], k === 1 ? "#b9c9d3" : "#e6ecf0", u * (k === 1 ? 0.12 : 0.07)); if (!o.sinTexto && (k === 1 || k === 3) && uy - E.Y(v) > u * 1.1) { uy = E.Y(v); h += D.letra(E.x0 - u * 0.35, uy + u * 0.3, u * 0.82, sig(v, 1), { a: "end", halo: false, peso: 600 }); } }
    h += D.trazo([[E.x0, E.y0], [E.x0, E.y1], [E.x1, E.y1]], D.tinta, u * 0.2);
    (curvas || []).forEach(function (c) { var q = c.s.map(function (s, i) { return [Math.max(E.x0, Math.min(E.x1, E.X(s))), Math.max(E.y0, Math.min(E.y1, E.Y(c.rho[i])))]; }); h += D.trazo(q, "#1c1a3a", u * 0.24); });
    l.forEach(function (m) { k = bs.indexOf(m.b); if (k < 0) k = bs.push(m.b) - 1; h += D.circ(E.X(m.s), E.Y(m.v), u * 0.42, m.usar === false ? "#fff" : C[k % 5], D.borde(u * 0.14) + (m.usar === false ? " stroke-dasharray='" + D.n(u * 0.2) + " " + D.n(u * 0.25) + "'" : "")); });
    if (!o.sinTexto) h += D.letra((E.x0 + E.x1) / 2, o.h - u * 0.45, u * 0.88, "distancia " + eje() + " (m)", { halo: false, peso: 600 }) + "<g transform='translate(" + D.n(u * 0.95) + " " + D.n((E.y0 + E.y1) / 2) + ") rotate(-90)'>" + D.letra(0, 0, u * 0.88, "resistividad (Ω·m)", { halo: false, peso: 600 }) + "</g>";
    return D.svg(o, h, "Resistividad aparente contra distancia, con la curva del modelo");
  }
  function modelo() { var c = capas(); return c ? B.curva(c) : []; }
  function bases(c) { return tramos(c).filter(function (t) { return isFinite(t.b); }).map(function (t) { return { z: t.b, t: sig(t.b, 2) + " m" }; }); }
  function corte(o, texto, mas) {
    var c = capas(); if (!c) { o.capas = [{ a: 0, b: 3, color: "#dcd6c8" }, { a: 3, b: 12, color: "#cdc6b6" }, { a: 12, b: Infinity, color: "#bdb5a4" }]; o.liso = true; return terreno(o); }
    o.capas = tramos(c).map(function (t) { return { a: t.a, b: t.b, rho: t.rho, texto: texto(t) }; }); o.cotas = bases(c); if (mas) mas(o); return terreno(o);
  }
  var MUESTRA = [{ a: 0, b: 2, rho: 80 }, { a: 2, b: 8, rho: 12 }, { a: 8, b: 33, rho: 150 }, { a: 33, b: Infinity, rho: 2000 }];
  function muestra(o, mas) { o.capas = MUESTRA; if (mas) for (var k in mas) o[k] = mas[k]; return terreno(o); }

  function falta() { var n = usadas().length; return n ? "Hacen falta 3 lecturas" : "Falta la curva"; }
  function espera(t) { return usadas().length < 3 ? { tit: t, vacio: falta(), nota: "Pon tus lecturas en Las medidas." } : B.calculando() ? { tit: t, vacio: "Calculando…", nota: "Prueba con 1 a 6 capas y se queda con las que hacen falta." } : { tit: t, vacio: "No se pudo calcular", aviso: B.error() }; }
  function plan() { return S().plan || {}; }
  function planListo() { var p = plan(); return p.z > 0 && p.r1 > 0 && p.r2 > 0; }
  function llega() { var p = plan(); return Directo.alcance([p.r1, p.r2], [p.z], S().arreglo, 0.1); }

  var F = {
    medidas: {
      nombre: "Las medidas", da: "La resistividad a cada distancia", panel: "datos", banda: "Tus lecturas, su error y la curva de campo.",
      pregunta: function () { return "¿Qué mediste en el campo?"; },
      estado: function () { var n = usadas().length; return { hay: n > 2, parcial: n > 0, texto: n ? M.plural(n, "lectura", "lecturas") + ", hasta " + sig(usadas()[n - 1].s) + " m" : "", falta: "Pegar datos" }; },
      datos: function () {
        return M.chips("arreglo", [["S", "Schlumberger"], ["W", "Wenner"]], S().arreglo, "Arreglo") + M.et(W() ? "Pega dos columnas: a, y resistividad aparente." : "Pega tres columnas: AB/2, MN/2 y resistividad aparente. También vale V e I, con sus unidades en el título.") +
          M.pega("texto", S().texto, W() ? "a (m);rho_a\n1;62\n2;95\n…" : "AB/2;MN/2;rho_a\n1;0.25;81\n1.5;0.25;74\n…", 6, "Lecturas de campo") + "<div class='f-chips'>" + M.archivo("d-archivo") + "</div>" +
          M.dos(M.campo("error", "Error de cada lectura", S().error, "%")) + (usadas().length ? M.pista("Toca un punto de la curva para dejarlo fuera, o para volver a usarlo.") : "");
      },
      escena: function (o) { var l = medidas(); return l.length ? curva(o, l, modelo()) : muestra(o, { capas: [{ a: 0, b: 3, color: "#dcd6c8" }, { a: 3, b: 12, color: "#cdc6b6" }, { a: 12, b: Infinity, color: "#bdb5a4" }], liso: true }); }, ejemplo: esEj, ejArriba: true,
      toque: function (x, y, w, h) {
        var l = medidas(); if (!l.length) return false; var caja = M.$("m-ficha").querySelector(".f-corte"), o = { w: w, h: h, letra: ((caja.clientHeight || 330) < 250 ? 13.5 : 17) * 330 / (caja.clientHeight || 330) }, E = ejesCurva(o, limites(l, modelo())), m = null, d = o.letra * 2;
        l.forEach(function (q) { var r = Math.hypot(E.X(q.s) - x, E.Y(q.v) - y); if (r < d) { d = r; m = q; } }); if (!m) return false; B.excluir(m.i);
      },
      resultado: function () {
        var l = usadas(), d = S().datos, av = d ? d.avisos.slice(0, 3).join(" ") : ""; if (!l.length) return { tit: "Tu sondeo", vacio: S().texto.trim() ? "No entiendo los datos" : "Sin lecturas", nota: S().texto.trim() ? "" : "Copia la tabla desde una hoja de cálculo o abre el archivo.", aviso: av };
        var n = medidas().length - l.length; return { tit: "Tu sondeo tiene", valor: String(l.length), u: l.length === 1 ? "lectura" : "lecturas", nota: "De " + sig(l[0].s) + " a " + sig(l[l.length - 1].s) + " m de " + eje() + (n ? ". " + M.plural(n, "punto quedó fuera", "puntos quedaron fuera") : "") + ".", aviso: av };
      },
      acciones: { arreglo: function (v) { B.cambiar(function (s) { s.arreglo = v; s.excluidos = []; }); }, texto: function (t) { if (t !== S().texto) B.cambiar(function (s) { s.texto = t; s.excluidos = []; s.ej = ""; }); }, error: function (t) { var x = M.leer(t); if (!(x >= 0.5 && x <= 50)) return "Escribe un error entre 0.5 y 50 %."; B.cambiar(function (s) { s.error = x; }); } },
      arte: function (o) { return curva(o, [[1, 80], [2, 62], [4, 32], [7, 20], [12, 19], [20, 30], [35, 52], [60, 85], [110, 150], [200, 260]].map(function (z, i) { return { s: z[0], v: z[1], b: i < 5 ? 0 : 1 }; })); }
    },
    capas: {
      nombre: "Las capas", da: "Cuántas hay y a qué profundidad", panel: "inversion", banda: "El modelo de capas, cuántas hacen falta y cómo ajusta.",
      pregunta: function () { return "¿Qué capas hay abajo?"; },
      estado: function () { var c = capas(); return { hay: !!c, texto: c ? M.plural(c.n, "capa", "capas") + (c.n > 1 ? ", la última desde " + sig(tramos(c)[c.n - 1].a, 2) + " m" : "") : "" }; },
      datos: function () {
        var c = capas(); return M.et("Se prueban modelos de 1 a 6 capas y se queda el más sencillo que explica la curva.") + M.chips("n", [["0", "Que elija"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]], S().capas, "Número de capas") +
          (c ? "<div class='f-lista'>" + tramos(c).map(function (t) { return "<div class='f-dato'><b><i class='muestra' style='background:" + tono(t.rho) + "'></i>" + sig(t.rho) + " Ω·m</b><span>" + (isFinite(t.b) ? "de " + sig(t.a, 2) + " a " + sig(t.b, 2) + " m" : "desde " + sig(t.a, 2) + " m") + "</span></div>"; }).join("") + "</div>" : "");
      },
      escena: function (o) { return corte(o, function (t) { return sig(t.rho) + " Ω·m"; }); }, ejemplo: esEj,
      resultado: function () {
        var c = capas(), r = S().res; if (!c) return espera("Las capas"); var av = [];
        if (c.chi2N > 3) av.push("El ajuste es peor que el error de tus datos: revisa puntos sueltos."); if (c.coinciden < 3 && c.arranques > 3) av.push("Pocos intentos llegaron a este resultado: puede haber otro igual de bueno."); if (c.delgadas.length) av.push("La capa " + (c.delgadas[0].i + 1) + " es muy delgada para su profundidad: su espesor y su resistividad no se conocen por separado.");
        return { tit: r.tabla ? "Con tus datos salen" : "Con el número que pediste", valor: String(c.n), u: c.n === 1 ? "capa" : "capas", nota: "El modelo se aparta " + (100 * (Math.exp(c.errorRelativo) - 1)).toFixed(1) + " % de lo medido. El dibujo comprime la profundidad.", aviso: av.join(" ") };
      },
      acciones: { n: function (v) { B.cambiar(function (s) { s.capas = +v; }); } },
      arte: function (o) { return muestra(o); }
    },
    certeza: {
      nombre: "La certeza", da: "Cuánto pueden variar las capas", panel: "equivalencia", banda: "Miles de modelos que explican los datos casi igual de bien.",
      alAbrir: function () { var c = capas(); if (c && c.n > 1 && !equiv() && !B.muestreando()) B.muestrear(); },
      pregunta: function () { return "¿Qué tan seguro es?"; },
      estado: function () { var q = equiv(), c = capas(); if (!q || !c) return { hay: false }; var k = q.capas[c.n - 2]; return { hay: true, texto: k.sinFondo ? "Fondo a más de " + sig(k.base.lo, 2) + " m" : "Fondo entre " + sig(k.base.lo, 2) + " y " + sig(k.base.hi, 2) + " m" }; },
      datos: function () {
        var q = equiv(); return M.et("Capas distintas pueden dar la misma curva. Se prueban miles de modelos y se mira entre qué valores se mueven los que también sirven.") +
          (q ? "<div class='f-lista'>" + q.capas.slice(0, -1).map(function (k, i) { return "<div class='f-dato'><b>" + (k.sinFondo ? "más de " + sig(k.base.lo, 2) : sig(k.base.lo, 2) + " a " + sig(k.base.hi, 2)) + " m</b><span>fondo de la capa " + (i + 1) + ", " + define(k.base) + "</span></div>"; }).join("") + "</div>" : "");
      },
      escena: function (o) { var q = equiv(); return corte(o, function (t) { return q ? sig(q.capas[t.i].rho.lo, 2) + " a " + sig(q.capas[t.i].rho.hi, 2) + " Ω·m" : sig(t.rho) + " Ω·m"; }, function (p) { if (q) { p.bandas = q.capas.slice(0, -1).map(function (k) { return { z0: k.base.lo, z1: k.base.hi }; }); p.hasta = q.capas[q.capas.length - 2].base.hi * 1.25; } }); }, ejemplo: esEj,
      resultado: function () {
        var c = capas(), q = equiv(); if (!c) return espera("La certeza"); if (c.n < 2) return { tit: "La certeza", vacio: "Una sola capa", nota: "No hay fondos que comparar." };
        if (!q) return { tit: "La certeza", vacio: B.muestreando() ? "Probando modelos…" : "Sin calcular", nota: "Tarda unos segundos." };
        var fin = q.capas[c.n - 2], k = fin.base, mal = q.capas.slice(0, -1).filter(function (z) { return z.base.hi / z.base.lo >= 3; }).length;
        return { tit: fin.sinFondo ? "La última capa empieza a más de" : "La última capa empieza entre", valor: fin.sinFondo ? sig(k.lo, 2) : sig(k.lo, 2) + " y " + sig(k.hi, 2), u: "m", clase: "largo", nota: "Entre los modelos que explican tus datos.", aviso: mal ? "Algún fondo puede variar más del triple: los datos casi no lo fijan." : "" };
      },
      arte: function (o) { return muestra(o, { bandas: [{ z0: 1.6, z1: 2.5 }, { z0: 6.5, z1: 10 }, { z0: 24, z1: 44 }] }); }
    },
    material: {
      nombre: "El material", da: "Qué puede ser cada capa", panel: "interpretacion", banda: "Lectura orientativa con rangos publicados y la ley de Archie.",
      pregunta: function () { return "¿Qué puede ser cada capa?"; },
      estado: function () { var a = acuiferos(); return { hay: !!capas(), texto: a.length ? "Posible acuífero, " + sig(a[0].a, 2) + " a " + sig(a[0].b, 2) + " m" : "Sin acuífero claro" }; },
      datos: function () { return M.control("agua") + M.et("Porosidad del suelo") + M.dos(M.campo("p0", "Desde", S().phimin, "%"), M.campo("p1", "Hasta", S().phimax, "%")) + M.pista(S().agua ? "Con esto, una arena limpia llena de agua mediría de " + sig(ventana().min, 2) + " a " + sig(ventana().max, 2) + " Ω·m." : "Son valores supuestos. Mide la conductividad del agua en un pozo cercano y divide 10 000 para lo que marque en µS/cm."); },
      escena: function (o) { return corte(o, function (t) { return fina(t) ? "Muy delgada" : corto(t.rho); }); }, ejemplo: esEj,
      resultado: function () {
        var c = capas(), a = acuiferos(), v = ventana(); if (!c) return { tit: "Una arena llena de esa agua mediría", valor: sig(v.min, 2) + " a " + sig(v.max, 2), u: "Ω·m", clase: "largo", nota: "Con tus lecturas se busca qué capa cae ahí." };
        if (!a.length) return { tit: "El material", vacio: "Sin acuífero claro", nota: "Ninguna capa intermedia cae entre " + sig(v.min, 2) + " y " + sig(v.max, 2) + " Ω·m.", aviso: "Una arcilla y una arena con agua salobre pueden medir igual. Confírmalo con una perforación." };
        return { tit: "Posible acuífero", valor: sig(a[0].a, 2) + " a " + sig(a[0].b, 2), u: "m", clase: "largo", nota: "Esa capa mide " + sig(a[0].rho) + " Ω·m" + (a.length > 1 ? ". Hay " + (a.length === 2 ? "otra" : "otras " + (a.length - 1)) + " en el mismo rango" : "") + ".", aviso: "La resistividad no identifica el material por sí sola. Confírmalo con una perforación o la geología." };
      },
      acciones: { p0: function (t) { return poro("phimin", t); }, p1: function (t) { return poro("phimax", t); } },
      arte: function (o) { return muestra(o, { sinTexto: true, antes: function (Y, g) { var u = o.letra, x = o.w * 0.72, y = (Y(8) + Y(33)) / 2; return "<path d='M" + D.n(x) + " " + D.n(y - u * 1.5) + "C" + D.n(x + u * 1.6) + " " + D.n(y + u * 0.2) + " " + D.n(x + u * 1.1) + " " + D.n(y + u * 1.4) + " " + D.n(x) + " " + D.n(y + u * 1.4) + "C" + D.n(x - u * 1.1) + " " + D.n(y + u * 1.4) + " " + D.n(x - u * 1.6) + " " + D.n(y + u * 0.2) + " " + D.n(x) + " " + D.n(y - u * 1.5) + "Z' fill='#3aa7d8' " + D.borde(u * 0.2) + "/>"; } }); }
    },
    planear: {
      nombre: "Planear", da: "Hasta dónde abrir los electrodos", panel: "directo", banda: "La curva que daría un modelo, para preparar la salida.",
      pregunta: function () { return "¿Hasta dónde abro los electrodos?"; },
      estado: function () { var a = planListo() && llega(); return { hay: !!a, parcial: planListo() && !a, texto: a ? eje() + " de " + sig(a, 2) + " m o más" : planListo() ? "No se notaría" : "" }; },
      datos: function () { return M.et("Di qué capa quieres encontrar.") + M.control("z") + M.control("r1") + M.control("r2") + M.chips("arreglo", [["S", "Schlumberger"], ["W", "Wenner"]], S().arreglo, "Arreglo"); },
      escena: function (o) {
        var p = plan(), ok = planListo(), a = ok ? llega() : null; o.capas = p.z > 0 ? [{ a: 0, b: p.z, rho: p.r1 || null, color: "#dcd6c8", texto: p.r1 ? sig(p.r1) + " Ω·m" : "" }, { a: p.z, b: Infinity, rho: p.r2 || null, color: "#bdb5a4", texto: p.r2 ? sig(p.r2) + " Ω·m" : "" }] : [{ a: 0, b: 8, color: "#dcd6c8" }, { a: 8, b: Infinity, color: "#bdb5a4" }];
        if (!(p.r1 && p.r2)) o.liso = true; if (p.z > 0) o.cotas = [{ z: p.z, t: sig(p.z) + " m" }]; o.abre = 0.42; o.xTexto = 0.3;
        if (a) o.antes = function (Y, g) { return W() ? "" : D.placa(o.w * 0.72, g + o.letra * 1.5, o.letra * 0.9, "AB/2 = " + sig(a, 2) + " m", o); }; return terreno(o);
      },
      resultado: function () {
        if (!planListo()) return { tit: "Planear", vacio: "Pon los tres valores", nota: "Las resistividades salen de un sondeo vecino o de rangos publicados. La vista completa acepta más capas." };
        var a = llega(); if (!a) return { tit: "Planear", vacio: "No se notaría", nota: "Las dos capas miden casi lo mismo y la curva no cambia." };
        return { tit: "La capa se nota desde", valor: sig(a, 2), u: "m de " + eje(), nota: "Ahí la curva cambia 10 %. Sigue con varias lecturas más allá para fijarla bien." + (W() ? " El tendido total es 3a = " + sig(3 * a, 2) + " m." : " El cable total es AB = " + sig(2 * a, 2) + " m.") };
      },
      acciones: { arreglo: function (v) { if (usadas().length) return "El arreglo sale de tus lecturas. Cámbialo en Las medidas."; B.cambiar(function (s) { s.arreglo = v; }); } },
      arte: function (o) { return muestra(o, { capas: [{ a: 0, b: 10, rho: 60 }, { a: 10, b: Infinity, rho: 900 }], abre: 0.44, antes: function (Y, g) { var u = o.letra, x = o.w / 2; return "<path d='M" + D.n(x - o.w * 0.44) + " " + D.n(g) + "C" + D.n(x - o.w * 0.4) + " " + D.n(o.h * 0.95) + " " + D.n(x + o.w * 0.4) + " " + D.n(o.h * 0.95) + " " + D.n(x + o.w * 0.44) + " " + D.n(g) + "' fill='none' stroke='#e0452f' stroke-width='" + D.n(u * 0.24) + "' stroke-dasharray='" + D.n(u * 0.7) + " " + D.n(u * 0.5) + "'/>"; } }); }
    }
  };
  function define(q) { var r = q.hi / q.lo; return r < 1.5 ? "bien definido" : r < 3 ? "más o menos definido" : "poco definido"; }
  function poro(k, t) { var x = M.leer(t); if (!(x >= 1 && x <= 60)) return "Escribe una porosidad entre 1 y 60 %."; B.agua(function (s) { s[k] = x; }); }

  // ---------------------------------------------------------------- informe
  function informe(ancho) {
    var c = capas(), q = equiv(), l = medidas(), u = usadas(), cif = [], sec = [], sup = [], fal = [], rev = [], bien = [], refs = [], t, a = acuiferos();
    if (c && c.n > 1 && !q && !B.muestreando() && !B.calculando()) setTimeout(B.muestrear, 0);
    if (u.length) cif.push(["medidas", "Lecturas", String(u.length), ""]);
    if (c) { cif.push(["capas", "Capas", String(c.n), ""]); if (c.n > 1) cif.push(["capas", "Última capa desde", sig(tramos(c)[c.n - 1].a, 2), "m"]); if (a.length) cif.push(["material", "Posible acuífero", sig(a[0].a, 2) + " a " + sig(a[0].b, 2), "m"]); }
    if (l.length) {
      var seg = B.segmentos(); t = M.tabla(W() ? [["Tramo"], ["Lecturas", 1], ["a (m)", 1]] : [["MN/2 (m)"], ["Lecturas", 1], ["AB/2 (m)", 1]], seg.segs.map(function (g) { return [W() ? "Wenner" : g.b > 0 ? sig(g.b) : "sin dato", g.idx.length, sig(l[g.idx[0]].s) + " a " + sig(l[g.idx[g.idx.length - 1]].s)]; }));
      sec.push({ t: "Las medidas", html: M.figura(curva(M.caja(ancho, 380), l, modelo()), "Puntos: lecturas" + (seg.segs.length > 1 ? ", un color por cada MN/2" : "") + (c ? ". Línea: modelo de " + M.plural(c.n, "capa", "capas") : "") + (l.length > u.length ? ". Los puntos huecos no se usaron" : "") + ".") + t.html, txt: t.txt });
      if (l.length > u.length) rev.push(M.plural(l.length - u.length, "lectura quedó", "lecturas quedaron") + " fuera del cálculo."); S().datos.avisos.forEach(function (x) { rev.push(x); });
    }
    if (c) {
      t = M.tabla([["Capa"], ["Profundidad (m)"], ["Resistividad (Ω·m)", 1], ["Factor 1σ", 1], ["Espesor (m)", 1], ["Factor 1σ", 1]], tramos(c).map(function (z) { var ult = !isFinite(z.b); return [z.i + 1, ult ? "desde " + sig(z.a) : sig(z.a) + " a " + sig(z.b), sig(z.rho), "×÷ " + sig(factor(c, z.i)), ult ? "—" : sig(z.h), ult ? "—" : "×÷ " + sig(factor(c, c.n + z.i))]; }));
      sec.push({ t: "Las capas", html: M.figura(corte(M.caja(ancho, 360), function (z) { return sig(z.rho) + " Ω·m"; }), "Azul: conduce la corriente. Rojo: se resiste. La profundidad va comprimida y los electrodos no están a escala.") + t.html + "<p class='nota'>Ajuste: χ²/N = " + c.chi2N.toFixed(2) + ", desajuste medio de " + (100 * (Math.exp(c.errorRelativo) - 1)).toFixed(1) + " %" + (c.tipo ? ", curva tipo " + esc(c.tipo) : "") + ".</p>", txt: t.txt.concat(["Ajuste: χ²/N = " + c.chi2N.toFixed(2)]) });
      refs.push("Marquardt", "Pekeris", "Koefoed", "Key"); if (S().res.tabla) refs.push("Schwarz");
      c.delgadas.forEach(function (q) { rev.push(Inversion.textoDelgada(q, sig)); });
      if (c.chi2N <= 2) bien.push("El modelo explica las lecturas dentro de su error (χ²/N = " + c.chi2N.toFixed(2) + ")."); else rev.push("El ajuste es peor que el error de las lecturas (χ²/N = " + c.chi2N.toFixed(2) + "): puede haber lecturas malas o efectos laterales.");
      if (c.coinciden < 3 && c.arranques > 3) rev.push("Solo " + c.coinciden + " de " + c.arranques + " intentos llegaron a este resultado."); if (!S().res.suave.alcanzoObjetivo) rev.push("El modelo suave no llegó a explicar los datos con el error de " + sig(S().error) + " %.");
      sup.push("Las capas son planas, parejas y se extienden mucho hacia los lados.", "Cada lectura tiene un error de " + sig(S().error) + " %, salvo las que traen el suyo."); fal.push("Una perforación o un pozo cercano para saber qué material es cada capa.", "Otro sondeo en otra dirección, para ver si las capas son planas.");
    } else if (u.length) fal.push(u.length < 3 ? "Al menos 3 lecturas para calcular las capas." : B.calculando() ? "El cálculo todavía está en marcha." : B.error() || "Las capas.");
    if (q && c) {
      t = M.tabla([["Capa"], ["Resistividad (Ω·m)", 1], ["Espesor (m)", 1], ["Fondo (m)", 1], ["Fondo"]], q.capas.map(function (k, i) { var f = function (z) { return sig(z.lo) + " a " + sig(z.hi); }, ult = i === c.n - 1; return [i + 1, f(k.rho), ult ? "—" : f(k.h), ult ? "—" : k.sinFondo ? "más de " + sig(k.base.lo) : f(k.base), ult ? "—" : define(k.base)]; }));
      sec.push({ t: "La certeza", html: "<p>Entre estos valores se mueven los modelos que explican igual de bien las lecturas.</p>" + t.html, txt: t.txt }); refs.push("Maillet", "Metropolis", "Hastings", "Haario");
      if (q.capas.some(function (k) { return k.rhoLibre || k.hLibre; })) rev.push("Algún intervalo llega al límite de búsqueda: ahí el valor no lo fijan los datos.");
    } else if (c && c.n > 1) fal.push("Los intervalos de La certeza todavía se están calculando.");
    if (c) {
      t = M.tabla([["Capa"], ["Resistividad (Ω·m)", 1], ["Lectura orientativa"]], tramos(c).map(function (z) { return [z.i + 1, sig(z.rho), fina(z) ? Datos.DELGADA : Datos.interpretarCapa(z.rho, S().rhow, S().phimin / 100, S().phimax / 100).lectura]; }));
      sec.push({ t: "El material", html: "<p>Una arena limpia y llena de agua de " + sig(S().rhow) + " Ω·m mediría de " + sig(ventana().min, 2) + " a " + sig(ventana().max, 2) + " Ω·m.</p>" + t.html, txt: t.txt }); refs.push("Archie", "Loke");
      sup.push((S().agua ? "El agua del sitio mide " : "El agua del sitio mide, sin haberla medido, ") + sig(S().rhow) + " Ω·m y la porosidad va de " + sig(S().phimin) + " a " + sig(S().phimax) + " %."); if (!S().agua) fal.push("La resistividad del agua, medida en un pozo o vertiente.");
    }
    if (planListo()) {
      var p = plan(), z = llega(), dl = M.dl([["Capa buscada", "a " + sig(p.z) + " m"], ["Resistividad encima", sig(p.r1) + " Ω·m"], ["Resistividad de la capa", sig(p.r2) + " Ω·m"], [eje() + " mínimo", z ? sig(z, 2) + " m" : "no se notaría"]]); if (z) cif.push(["planear", "Abrir " + eje() + " hasta", sig(z, 2), "m o más"]);
      sec.push({ t: "Para planear", html: dl.html + "<p class='nota'>Distancia desde la que la capa cambia la curva 10 %. Es un criterio propio y conviene seguir con varias lecturas más allá.</p>", txt: dl.txt }); sup.push("Para planear se supone una sola capa encima de la buscada."); refs.push("Koefoed");
    }
    var ej = S().ej; return { nombre: "Sondeo eléctrico", tipo: "Informe de sondeo eléctrico vertical", ejemplo: ej ? ej === "practica" ? "Son datos de práctica, calculados con un modelo y ruido." : textoEj() : "", cifras: cif, secciones: sec, bien: bien, revisar: rev, supuesto: sup, falta: fal, refs: M.referencias(Metodologia.HTML, refs), pie: "Hecho con Sondeos eléctricos. Es una interpretación con capas planas; no reemplaza una perforación." };
  }

  function cp(k) { return function (x) { B.planear(function (p) { p[k] = x; }); }; }
  M.iniciar({
    clave: "sondeos-electricos-v1", color: COLOR, orden: ["medidas", "capas", "certeza", "material", "planear"], datos: ["medidas", "planear"], fichas: F, paneles: ["datos", "inversion", "equivalencia", "interpretacion", "directo", "metodologia"], metodo: "metodologia", abrirPanel: B.abrirPanel,
    tuEstudio: "Tu sondeo", ejNombre: "Por ejemplo, SEV 1", ejSitio: "Por ejemplo, Archidona", pregunta: "¿Qué hay bajo el suelo?", sub: "Con las lecturas del sondeo se calculan las capas y dónde puede haber agua.", conQue: "Pega tus lecturas, o di qué capa quieres encontrar.",
    controles: {
      agua: { et: "Resistividad del agua", ayuda: "agua subterránea dulce: 10 a 100", u: "Ω·m", min: 0.2, max: 200, base: 25, log: true, tope: [0.05, 1000], leer: function () { return S().rhow; }, poner: function (x) { B.agua(function (s) { s.rhow = x; }); } },
      z: { et: "Profundidad de la capa", u: "m", min: 0.5, max: 200, base: 15, log: true, tope: [0.1, 2000], leer: function () { return plan().z; }, poner: cp("z") },
      r1: { et: "Resistividad de lo que hay encima", u: "Ω·m", min: 1, max: 10000, base: 80, log: true, tope: [0.1, 1e6], leer: function () { return plan().r1; }, poner: cp("r1") },
      r2: { et: "Resistividad de esa capa", u: "Ω·m", min: 1, max: 10000, base: 400, log: true, tope: [0.1, 1e6], leer: function () { return plan().r2; }, poner: cp("r2") }
    },
    hayDatos: function () { return usadas().length > 0 || planListo(); }, ejemplo: { es: esEj, abrir: B.ejemplo, get texto() { return textoEj(); } }, informe: informe
  });
})();
