/* Gráficos SVG sin dependencias: curva de resistividad aparente (log-log) y modelo de capas (resistividad contra
   profundidad). Los colores vienen de clases CSS (modo claro y oscuro); al exportar se copian como estilos. */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, padre, texto) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (texto !== undefined) e.textContent = texto;
    if (padre) padre.appendChild(e);
    return e;
  }
  function fmt(v) {
    var a = Math.abs(v);
    if (a === 0) return "0";
    if (a >= 1e5 || a < 1e-2) return v.toExponential(0).replace("e+", "e");
    if (a >= 1) return String(+v.toPrecision(3));
    return String(+v.toPrecision(2));
  }
  function marcasLog(d0, d1) {
    var out = [], e0 = Math.floor(Math.log10(d0)), e1 = Math.ceil(Math.log10(d1)), dec = e1 - e0;
    var mult = dec <= 1 ? [1, 2, 3, 5] : dec <= 3 ? [1, 2, 5] : dec <= 5 ? [1, 3] : [1];
    for (var e = e0; e <= e1; e++) mult.forEach(function (m) { var v = m * Math.pow(10, e); if (v >= d0 * 0.999 && v <= d1 * 1.001) out.push(v); });
    return out;
  }
  function menores(d0, d1) {
    var out = [];
    for (var e = Math.floor(Math.log10(d0)); e <= Math.ceil(Math.log10(d1)); e++) for (var m = 1; m < 10; m++) { var v = m * Math.pow(10, e); if (v > d0 && v < d1) out.push(v); }
    return out;
  }
  function rango(vals, pad) {
    var v = vals.filter(function (x) { return x > 0 && isFinite(x); });
    if (!v.length) return [1, 10];
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    if (hi / lo < 3) { var c = Math.sqrt(hi * lo); lo = c / 1.8; hi = c * 1.8; }
    var f = Math.pow(hi / lo, pad === undefined ? 0.06 : pad);
    lo /= f; hi *= f;
    // redondear a 1-2-5
    var r = function (x, abajo) { var e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e, c = abajo ? (m < 2 ? 1 : m < 5 ? 2 : 5) : (m > 5 ? 10 : m > 2 ? 5 : 2); return c * e; };
    return [r(lo, true), r(hi, false)];
  }

  /* Ejes log-log. opc: {ancho, alto, limX, limY, etqX, etqY, invertirY, titulo, margenes} */
  function lienzo(cont, opc) {
    cont.innerHTML = "";
    var W = opc.ancho || 640, H = opc.alto || 420, M = opc.margenes || { izq: 64, der: 16, arr: 16, aba: 48 };
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", class: "grafico", preserveAspectRatio: "xMidYMid meet", xmlns: NS }, cont);
    if (opc.titulo) el("title", {}, svg, opc.titulo);
    var L = { x0: M.izq, x1: W - M.der, y0: H - M.aba, y1: M.arr };
    var lx0 = Math.log10(opc.limX[0]), lx1 = Math.log10(opc.limX[1]), ly0 = Math.log10(opc.limY[0]), ly1 = Math.log10(opc.limY[1]);
    var sx = function (v) { return L.x0 + (Math.log10(v) - lx0) / (lx1 - lx0) * (L.x1 - L.x0); };
    var sy = opc.invertirY ? function (v) { return L.y1 + (Math.log10(v) - ly0) / (ly1 - ly0) * (L.y0 - L.y1); }
      : function (v) { return L.y0 + (Math.log10(v) - ly0) / (ly1 - ly0) * (L.y1 - L.y0); };
    var g = el("g", {}, svg);
    menores(opc.limX[0], opc.limX[1]).forEach(function (v) { el("line", { x1: sx(v), x2: sx(v), y1: L.y0, y2: L.y1, class: "rejilla tenue" }, g); });
    menores(opc.limY[0], opc.limY[1]).forEach(function (v) { el("line", { x1: L.x0, x2: L.x1, y1: sy(v), y2: sy(v), class: "rejilla tenue" }, g); });
    marcasLog(opc.limX[0], opc.limX[1]).forEach(function (v) {
      el("line", { x1: sx(v), x2: sx(v), y1: L.y0, y2: L.y1, class: "rejilla" }, g);
      el("text", { x: sx(v), y: L.y0 + 16, "text-anchor": "middle", class: "etiqueta" }, g, fmt(v));
    });
    marcasLog(opc.limY[0], opc.limY[1]).forEach(function (v) {
      el("line", { x1: L.x0, x2: L.x1, y1: sy(v), y2: sy(v), class: "rejilla" }, g);
      el("text", { x: L.x0 - 6, y: sy(v) + 4, "text-anchor": "end", class: "etiqueta" }, g, fmt(v));
    });
    if (opc.etqX) el("text", { x: (L.x0 + L.x1) / 2, y: H - 10, "text-anchor": "middle", class: "etiqueta" }, g, opc.etqX);
    if (opc.etqY) el("text", { x: 14, y: (L.y0 + L.y1) / 2, transform: "rotate(-90 14 " + (L.y0 + L.y1) / 2 + ")", "text-anchor": "middle", class: "etiqueta" }, g, opc.etqY);
    var clip = "c" + Math.random().toString(36).slice(2);
    el("rect", { x: L.x0, y: L.y1, width: L.x1 - L.x0, height: L.y0 - L.y1 }, el("clipPath", { id: clip }, el("defs", {}, svg)));
    var area = el("g", { "clip-path": "url(#" + clip + ")" }, svg);
    return { svg: svg, area: area, sx: sx, sy: sy, L: L, W: W, H: H };
  }
  function marco(c) { el("rect", { x: c.L.x0, y: c.L.y1, width: c.L.x1 - c.L.x0, height: c.L.y0 - c.L.y1, class: "marco", fill: "none" }, c.svg); }
  function trazo(c, xs, ys, clase) {
    var d = "";
    for (var i = 0; i < xs.length; i++) if (xs[i] > 0 && ys[i] > 0 && isFinite(ys[i])) d += (d ? "L" : "M") + c.sx(xs[i]).toFixed(1) + "," + c.sy(ys[i]).toFixed(1);
    if (d) el("path", { d: d, class: "linea " + (clase || ""), fill: "none" }, c.area);
  }
  function leyenda(c, items, pos) {
    if (!items.length) return;
    var ancho = Math.max.apply(null, items.map(function (it) { return it.texto.length; })) * 6.4 + 44, alto = items.length * 18 + 8;
    var x = pos === "der" ? c.L.x1 - ancho - 6 : c.L.x0 + 8, y = c.L.y1 + 8;
    if (pos === "abajo-der") { x = c.L.x1 - ancho - 6; y = c.L.y0 - alto - 6; }
    if (pos === "abajo-izq") { y = c.L.y0 - alto - 6; }
    var g = el("g", {}, c.svg);
    el("rect", { x: x - 4, y: y - 2, width: ancho, height: alto, rx: 6, class: "fondo-leyenda" }, g);
    items.forEach(function (it, i) {
      var yy = y + 12 + i * 18;
      if (it.tipo === "punto") el("circle", { cx: x + 14, cy: yy - 4, r: 3.6, class: "punto " + it.clase }, g);
      else if (it.tipo === "banda") el("rect", { x: x + 4, y: yy - 10, width: 20, height: 11, class: "banda " + it.clase }, g);
      else el("line", { x1: x + 2, x2: x + 26, y1: yy - 4, y2: yy - 4, class: "linea " + it.clase }, g);
      el("text", { x: x + 32, y: yy, class: "etiqueta" }, g, it.texto);
    });
  }

  /* Curva de campo y ajuste.
     d: {s, obs, usar, seg (índice del segmento), etqSeg}, curvas: [{s, rho, clase, texto}], alAlternar(i) */
  function curvaCampo(cont, d, curvas, opc) {
    opc = opc || {};
    var xs = d.s.slice(), ys = d.obs.slice();
    curvas.forEach(function (c) { ys = ys.concat(c.rho); });
    var c = lienzo(cont, { limX: rango(xs, 0.04), limY: rango(ys, 0.08), etqX: opc.etqX || "AB/2 (m)", etqY: "Resistividad aparente (Ω·m)",
      titulo: "Curva de resistividad aparente", ancho: 640, alto: 430 });
    curvas.forEach(function (cv) { trazo(c, cv.s, cv.rho, cv.clase); });
    var items = [];
    var vistos = {};
    for (var i = 0; i < d.s.length; i++) {
      var k = d.seg[i] % 6, x = c.sx(d.s[i]), y = c.sy(d.obs[i]);
      var p = el("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 4.6, class: "punto s-p" + k + (d.usar[i] ? "" : " hueco excluido"), tabindex: opc.alAlternar ? 0 : null, "data-i": i }, c.area);
      if (opc.alAlternar) {
        p.style.cursor = "pointer";
        el("title", {}, p, "AB/2 = " + fmt(d.s[i]) + " m, ρa = " + fmt(d.obs[i]) + " Ω·m. " + (d.usar[i] ? "Toca para excluir." : "Excluido: toca para volver a usarlo."));
        (function (j) {
          p.addEventListener("click", function () { opc.alAlternar(j); });
          p.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); opc.alAlternar(j); } });
        })(i);
      }
      if (!vistos[d.seg[i]]) { vistos[d.seg[i]] = true; items.push({ tipo: "punto", clase: "s-p" + k, texto: d.etqSeg[d.seg[i]] }); }
    }
    curvas.forEach(function (cv) { if (cv.texto) items.push({ tipo: "linea", clase: cv.clase, texto: cv.texto }); });
    marco(c);
    leyenda(c, items, opc.leyenda || "abajo-der");
    return c;
  }

  /* Modelo: resistividad (x, log) contra profundidad (y, log, hacia abajo).
     modelos: [{rho, h, clase, texto}], banda: [{z, p05, p95}], ejemplos: [{rho, h}] */
  function modelo(cont, modelos, opc) {
    opc = opc || {};
    var zmax = opc.zmax, zmin = opc.zmin, rs = [];
    modelos.forEach(function (m) { rs = rs.concat(m.rho); });
    if (opc.banda) opc.banda.forEach(function (b) { rs.push(b.p05, b.p95); });
    var limX = rango(rs, 0.08);
    var c = lienzo(cont, { limX: limX, limY: [zmin, zmax], invertirY: true, etqX: "Resistividad (Ω·m)", etqY: "Profundidad (m)",
      titulo: "Modelo de capas", ancho: 640, alto: 430 });
    function escalones(m) {
      var xs = [], ys = [], z = zmin;
      for (var i = 0; i < m.rho.length; i++) {
        var zb = i < m.h.length ? m.h.slice(0, i + 1).reduce(function (a, b) { return a + b; }, 0) : zmax * 10;
        xs.push(m.rho[i], m.rho[i]); ys.push(Math.max(z, zmin), Math.max(zb, zmin)); z = zb;
      }
      return { xs: xs, ys: ys };
    }
    if (opc.banda && opc.banda.length) {
      var arriba = "", abajo = "";
      opc.banda.forEach(function (b, i) { arriba += (i ? "L" : "M") + c.sx(b.p05).toFixed(1) + "," + c.sy(b.z).toFixed(1); });
      for (var i = opc.banda.length - 1; i >= 0; i--) abajo += "L" + c.sx(opc.banda[i].p95).toFixed(1) + "," + c.sy(opc.banda[i].z).toFixed(1);
      el("path", { d: arriba + abajo + "Z", class: "banda s-mod" }, c.area);
    }
    (opc.ejemplos || []).forEach(function (m) { var e = escalones(m); trazo(c, e.xs, e.ys, "s-ejemplo"); });
    var items = [];
    if (opc.banda && opc.banda.length) items.push({ tipo: "banda", clase: "s-mod", texto: "90 % de los modelos equivalentes" });
    modelos.forEach(function (m) { var e = escalones(m); trazo(c, e.xs, e.ys, m.clase); if (m.texto) items.push({ tipo: "linea", clase: m.clase, texto: m.texto }); });
    if (opc.profInvestigacion) {
      var y = c.sy(opc.profInvestigacion);
      el("line", { x1: c.L.x0, x2: c.L.x1, y1: y, y2: y, class: "guia" }, c.area);
      el("text", { x: c.L.x1 - 4, y: y - 4, "text-anchor": "end", class: "etiqueta chica" }, c.area, opc.textoProf || "");
    }
    marco(c);
    leyenda(c, items, opc.leyenda || "abajo-izq");
    return c;
  }

  /* Residuos normalizados (obs − mod)/σ contra AB/2. */
  function residuos(cont, s, r, usar, opc) {
    cont.innerHTML = "";
    var W = 640, H = 170, M = { izq: 64, der: 16, arr: 10, aba: 40 };
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", class: "grafico", xmlns: NS }, cont);
    el("title", {}, svg, "Residuos normalizados");
    var L = { x0: M.izq, x1: W - M.der, y0: H - M.aba, y1: M.arr }, lim = rango(s, 0.04);
    var mx = Math.max(3, Math.ceil(Math.max.apply(null, r.map(function (v) { return Math.abs(v) || 0; }))));
    var sx = function (v) { return L.x0 + (Math.log10(v) - Math.log10(lim[0])) / (Math.log10(lim[1]) - Math.log10(lim[0])) * (L.x1 - L.x0); };
    var sy = function (v) { return L.y0 + (v + mx) / (2 * mx) * (L.y1 - L.y0); };
    var g = el("g", {}, svg);
    marcasLog(lim[0], lim[1]).forEach(function (v) { el("line", { x1: sx(v), x2: sx(v), y1: L.y0, y2: L.y1, class: "rejilla" }, g); el("text", { x: sx(v), y: L.y0 + 15, "text-anchor": "middle", class: "etiqueta" }, g, fmt(v)); });
    [-mx, -2, 0, 2, mx].filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (v) {
      el("line", { x1: L.x0, x2: L.x1, y1: sy(v), y2: sy(v), class: v === 0 ? "guia" : "rejilla" }, g);
      el("text", { x: L.x0 - 6, y: sy(v) + 4, "text-anchor": "end", class: "etiqueta" }, g, String(v));
    });
    el("rect", { x: L.x0, y: sy(1), width: L.x1 - L.x0, height: sy(-1) - sy(1), class: "franja" }, g);
    el("text", { x: (L.x0 + L.x1) / 2, y: H - 6, "text-anchor": "middle", class: "etiqueta" }, g, (opc && opc.etqX) || "AB/2 (m)");
    el("text", { x: 14, y: (L.y0 + L.y1) / 2, transform: "rotate(-90 14 " + (L.y0 + L.y1) / 2 + ")", "text-anchor": "middle", class: "etiqueta chica" }, g, "(obs − mod)/σ");
    for (var i = 0; i < s.length; i++) if (isFinite(r[i])) el("circle", { cx: sx(s[i]), cy: sy(Math.max(-mx, Math.min(mx, r[i]))), r: 3.6, class: "punto s-p0" + (usar[i] ? "" : " hueco") }, svg);
    el("rect", { x: L.x0, y: L.y1, width: L.x1 - L.x0, height: L.y0 - L.y1, class: "marco", fill: "none" }, svg);
  }

  // ---- exportación: copia los estilos calculados como atributos para que el archivo se vea igual
  var PROPS = ["fill", "stroke", "stroke-width", "stroke-dasharray", "opacity", "fill-opacity", "stroke-opacity", "font-size", "font-family", "font-weight"];
  function conEstilos(svg) {
    var copia = svg.cloneNode(true), orig = svg.querySelectorAll("*"), dest = copia.querySelectorAll("*");
    for (var i = 0; i < orig.length; i++) {
      var cs = getComputedStyle(orig[i]), st = "";
      PROPS.forEach(function (p) { var v = cs.getPropertyValue(p); if (v) st += p + ":" + v + ";"; });
      dest[i].setAttribute("style", st);
    }
    var fondo = getComputedStyle(document.body).getPropertyValue("--panel") || "#fff";
    var r = document.createElementNS(NS, "rect");
    r.setAttribute("width", "100%"); r.setAttribute("height", "100%"); r.setAttribute("fill", fondo.trim() || "#fff");
    copia.insertBefore(r, copia.firstChild);
    copia.setAttribute("xmlns", NS);
    return copia;
  }
  function svgTexto(svg) { return new XMLSerializer().serializeToString(conEstilos(svg)); }
  function aPNG(svg, escala, listo) {
    var vb = svg.viewBox.baseVal, w = vb.width * escala, h = vb.height * escala;
    var img = new Image(), url = URL.createObjectURL(new Blob([svgTexto(svg)], { type: "image/svg+xml" }));
    img.onload = function () {
      var c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      c.toBlob(listo, "image/png");
    };
    img.src = url;
  }

  root.Graficos = { curvaCampo: curvaCampo, modelo: modelo, residuos: residuos, svgTexto: svgTexto, aPNG: aPNG, fmt: fmt, rango: rango };
})(this);
