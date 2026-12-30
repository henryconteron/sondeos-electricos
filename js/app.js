/* Interfaz de la herramienta de sondeos eléctricos verticales. Cálculos en directo.js, inversion.js y datos.js. */
(function () {
  "use strict";
  var D = window.Directo, I = window.Inversion, X = window.Datos, G = window.Graficos;
  var N = window.Nucleo, esc = N.esc, descargar = N.descargar, codificar = N.codificar, decodificar = N.decodificar;
  var CLAVE = "sondeos-electricos-v1";

  // ---------------------------------------------------------------- utilidades
  function $(id) { return document.getElementById(id); }
  function num(id) { return N.numero($(id).value); }
  function sig(v, n) {
    if (v === null || v === undefined || !isFinite(v)) return "—";
    var a = Math.abs(v);
    if (a >= 1e5) return v.toExponential(1).replace("e+", "·10^");
    if (a >= 100) return String(Math.round(v));
    return String(+v.toPrecision(n || 3));
  }
  function nota(txt) {
    var n = $("nota-estado");
    n.textContent = txt; n.classList.toggle("oculta", !txt);
    if (txt) setTimeout(function () { if (n.textContent === txt) { n.textContent = ""; n.classList.add("oculta"); } }, 4500);
  }
  function avisos(cont, lista) { $(cont).innerHTML = (lista || []).map(function (t) { return "<p class='aviso'>" + esc(t) + "</p>"; }).join(""); }

  // ---------------------------------------------------------------- estado
  var estado = { arreglo: "S", error: 3, texto: "", excluidos: [], capas: 0, rhow: 25, phimin: 20, phimax: 40, agua: false, ej: "", plan: null,
    datos: null, res: null, modelo: null, prueba: null, eq: null };
  // Las exclusiones se refieren a las líneas del texto, no a las posiciones tras filtrar y ordenar.
  var avisoExclusiones = "";
  function filasExcluidas() {
    var d = estado.datos;
    return d && d.filas ? estado.excluidos.map(function (i) { return d.filas[i]; }).filter(Number.isInteger) : [];
  }
  function restaurarExclusiones(d, guardadas) {
    var anteriores = Array.isArray(estado.excluidos) ? estado.excluidos : [];
    if (!Array.isArray(guardadas)) {
      var orden = anteriores.length ? X.filasAnteriores(estado.texto, estado.arreglo, estado.error) : [];
      guardadas = anteriores.map(function (i) { return Number.isInteger(i) ? orden[i] : null; });
    }
    var buscadas = new Set(guardadas);
    estado.excluidos = [];
    (d.filas || []).forEach(function (fila, i) {
      if (buscadas.delete(fila)) estado.excluidos.push(i);
    });
    if (buscadas.size) avisoExclusiones = "Una o más filas excluidas ya no son válidas. No se excluyeron otras en su lugar. Revisa las medidas.";
  }
  function guardar() {
    Marco.guardarEn(CLAVE, JSON.stringify({ arreglo: estado.arreglo, error: estado.error, texto: estado.texto, excluidos: estado.excluidos, filasExcluidas: filasExcluidas(), v: 2, agua: estado.agua, ej: estado.ej, plan: estado.plan,
      capas: estado.capas, rhow: estado.rhow, phimin: estado.phimin, phimax: estado.phimax }));
  }
  function cargarEjemplo(clave) {
    avisoExclusiones = "";
    var e = X.ejemplo(clave);
    estado.arreglo = e.arreglo; estado.texto = X.aTexto(e); estado.excluidos = []; estado.ej = clave;
    estado.error = e.arreglo === "W" ? 2.5 : 3;
    volcarFormulario();
  }
  function volcarFormulario() {
    $("d-arreglo").value = estado.arreglo; $("d-error").value = estado.error; $("d-texto").value = estado.texto;
    $("d-ejemplo").value = estado.ej; $("i-capas").value = String(estado.capas); $("t-rhow").value = estado.rhow; $("t-phimin").value = estado.phimin; $("t-phimax").value = estado.phimax;
  }

  // ---------------------------------------------------------------- pestañas
  function abrir(panel, sinPaso) {
    document.querySelectorAll(".pestanas button").forEach(function (x) {
      var activo = x.dataset.panel === panel;
      x.classList.toggle("activa", activo); x.setAttribute("aria-selected", activo ? "true" : "false");
    });
    document.querySelectorAll(".panel").forEach(function (x) { x.classList.toggle("activo", x.id === panel); });
    Marco.detalle(panel, sinPaso);
    if (panel === "metodologia") window.Metodologia.mostrar($("metodologia-texto"));
    if (panel === "interpretacion") interpretar();
    if (panel === "directo") { ponerPlan(); if ($("f-rho").value) calcularDirecto(); }
  }
  document.querySelectorAll(".pestanas button").forEach(function (b) { b.addEventListener("click", function () { abrir(b.dataset.panel); }); });

  // ---------------------------------------------------------------- trabajador
  // Un encargo a la vez. El que llega retira al anterior, y ese suelta sus botones y su barra.
  var trabajador = null, pendiente = null, cuenta = 0, HUELLA = (/\?.*$/.exec((document.currentScript || {}).src || "") || [""])[0];
  function nuevoTrabajador() {
    try { trabajador = new Worker("js/trabajador.js" + HUELLA); } catch (e) { trabajador = null; return; }
    trabajador.onmessage = function (ev) {
      var m = ev.data;
      if (!pendiente || m.id !== pendiente.id) return;
      if (m.progreso !== undefined) { pendiente.avance(m.progreso); return; }
      var p = pendiente; pendiente = null;
      if (m.error) p.fallo(m.error); else p.listo(m.resultado);
    };
    trabajador.onerror = function () { trabajador = null; if (pendiente) correrLocal(pendiente); };
  }
  function correrLocal(p) {
    setTimeout(function () {
      if (pendiente !== p) return;
      var r, mal = ""; try { r = I.ejecutar(p.msg, function () {}); } catch (e) { mal = String(e && e.message || e); }
      pendiente = null; if (mal) p.fallo(mal); else p.listo(r);
    }, 30);
  }
  function retirar() {
    if (!pendiente) return; var p = pendiente; pendiente = null;
    if (trabajador) { trabajador.terminate(); trabajador = null; }
    p.retirado();
  }
  function calcular(msg, avance, listo, fallo, retirado) {
    retirar(); msg.id = ++cuenta;
    pendiente = { id: msg.id, msg: msg, avance: avance, listo: listo, fallo: fallo, retirado: retirado };
    if (!trabajador) nuevoTrabajador();
    if (trabajador) trabajador.postMessage(msg); else correrLocal(pendiente);
  }

  // ---------------------------------------------------------------- datos
  function leerDatos(restaurar, guardadas) {
    estado.arreglo = $("d-arreglo").value; estado.error = num("d-error") > 0 ? num("d-error") : 3;
    var nuevoTexto = $("d-texto").value;
    if (nuevoTexto !== estado.texto) { estado.excluidos = []; estado.ej = ""; avisoExclusiones = ""; }
    estado.texto = nuevoTexto;
    var d = estado.texto.trim() ? X.leer(estado.texto, estado.arreglo, estado.error) : { medidas: [], obs: [], err: [], usar: [], avisos: [] };
    if (restaurar === true) restaurarExclusiones(d, guardadas);
    if (avisoExclusiones) d.avisos.push(avisoExclusiones);
    d.usar = d.usar.map(function (_, i) { return estado.excluidos.indexOf(i) < 0; });
    estado.datos = d;
    avisos("d-avisos", d.avisos);
    var segs = X.segmentos(d), n = d.medidas.length, usados = d.usar.filter(Boolean).length;
    $("d-resumen").textContent = n ? (n + " mediciones" + (usados < n ? " (" + (n - usados) + " excluidas)" : "") + (estado.arreglo === "S" ? ", " + segs.length + (segs.length === 1 ? " tramo de MN/2" : " tramos de MN/2") : "") + ", de " + sig(d.medidas[0].s) + " a " + sig(d.medidas[n - 1].s) + " m.") : "";
    guardar();
    return d;
  }
  function datosParaInvertir() {
    var d = estado.datos;
    return { medidas: d.medidas, obs: d.obs, err: d.err, usar: d.usar };
  }

  // ---------------------------------------------------------------- inversión
  // «vigente»: el modelo en pantalla sale de los datos y opciones de ahora. Si no, ni se exporta ni entra en el informe.
  var temporizador = null, error = "", vigente = false;
  function programarInversion(retardo) { vigente = false; clearTimeout(temporizador); temporizador = setTimeout(invertir, retardo === undefined ? 400 : retardo); }
  function invertir() {
    clearTimeout(temporizador); temporizador = null; vigente = false; retirar();
    var d = leerDatos();
    if (d.usar.filter(Boolean).length < 3) { $("i-progreso").classList.add("oculto"); $("i-invertir").disabled = false; estado.res = estado.modelo = estado.prueba = estado.eq = null; error = ""; sinCerteza(); dibujar(); interpretar(); Marco.refrescar(); return; }
    estado.capas = +$("i-capas").value; guardar();
    $("i-progreso").classList.remove("oculto"); $("i-progreso").value = 0; $("i-invertir").disabled = true; error = ""; Marco.refrescar();
    calcular({ tipo: "invertir", datos: datosParaInvertir(), n: estado.capas, nMax: 6 },
      function (f) { $("i-progreso").value = f; },
      function (r) {
        $("i-progreso").classList.add("oculto"); $("i-invertir").disabled = false; vigente = true;
        estado.res = r; estado.modelo = { rho: r.capas.rho.slice(), h: r.capas.h.slice() }; estado.prueba = null; estado.eq = null;
        sinCerteza();
        $("e-estado").textContent = "Listo para muestrear el modelo de " + r.capas.n + (r.capas.n === 1 ? " capa." : " capas.");
        dibujar(); interpretar(); Marco.refrescar();
      },
      // Si falla no queda el modelo de los datos anteriores.
      function (err) { $("i-progreso").classList.add("oculto"); $("i-invertir").disabled = false; error = String(err); estado.res = estado.modelo = estado.prueba = estado.eq = null; sinCerteza(); dibujar(); interpretar(); nota("No se pudo invertir: " + err); Marco.refrescar(); },
      function () { $("i-progreso").classList.add("oculto"); $("i-invertir").disabled = false; });
  }
  function sinCerteza() { $("e-tarjeta").classList.add("oculto"); $("g-equiv").innerHTML = ""; $("e-vacio").classList.remove("oculto"); $("e-estado").textContent = ""; }
  function listoPara(que) {
    if (vigente && estado.res) return true;
    if (temporizador) invertir();
    nota($("i-invertir").disabled ? "La inversión está en marcha. Prueba otra vez en un momento." : que || "Primero haz la inversión."); return false;
  }

  // ---------------------------------------------------------------- dibujo de resultados
  function segmentosDe(d) {
    var segs = X.segmentos(d), seg = new Array(d.medidas.length), etq = [];
    segs.forEach(function (sg, k) {
      sg.idx.forEach(function (i) { seg[i] = k; });
      etq.push(estado.arreglo === "W" ? "Datos Wenner" : (sg.b > 0 ? "MN/2 = " + sig(sg.b) + " m" : "Datos"));
    });
    return { segs: segs, seg: seg, etq: etq };
  }
  function curvaModelo(m, sg) {
    // Curva densa para cada tramo de MN/2 dentro de su rango de AB/2.
    var out = [];
    sg.segs.forEach(function (s) {
      var a = estado.datos.medidas[s.idx[0]].s, b = estado.datos.medidas[s.idx[s.idx.length - 1]].s, xs = [], med = [];
      a = Math.max(a / 1.15, s.b > 0 ? s.b * 1.05 : 0); b = b * 1.15;
      for (var k = 0; k <= 40; k++) { var x = a * Math.pow(b / a, k / 40); xs.push(x); med.push(estado.arreglo === "W" ? { arreglo: "W", s: x } : { arreglo: "S", s: x, b: s.b }); }
      out.push({ s: xs, rho: D.curva(med, m.rho, m.h) });
    });
    return out;
  }
  function dibujar() {
    var d = estado.datos;
    var hay = !!(d && d.medidas.length); $("c-cont").classList.toggle("oculto", !hay); $("c-vacio").classList.toggle("oculto", hay);
    $("r-cont").classList.toggle("oculto", !hay || !estado.res); $("r-vacio").classList.toggle("oculto", hay && !!estado.res);
    if (!hay || !estado.res) { tablaModelo(); tablaBIC(); } if (!hay) return;
    var sg = segmentosDe(d), curvas = [], r = estado.res;
    if (r) {
      curvaModelo(r.suave, sg).forEach(function (c, k) { curvas.push({ s: c.s, rho: c.rho, clase: "s-ini discontinua", texto: k ? "" : "Modelo suave (Occam)" }); });
      curvaModelo(r.capas, sg).forEach(function (c, k) { curvas.push({ s: c.s, rho: c.rho, clase: "s-mod", texto: k ? "" : "Modelo de " + r.capas.n + (r.capas.n === 1 ? " capa" : " capas") }); });
    }
    if (estado.prueba) curvaModelo(estado.prueba, sg).forEach(function (c, k) { curvas.push({ s: c.s, rho: c.rho, clase: "s-p2", texto: k ? "" : "Tus valores" }); });
    G.curvaCampo($("g-curva"), { s: d.medidas.map(function (m) { return m.s; }), obs: d.obs, usar: d.usar, seg: sg.seg, etqSeg: sg.etq }, curvas,
      { etqX: estado.arreglo === "W" ? "a (m)" : "AB/2 (m)", alAlternar: alternarPunto });
    var cifras = [];
    if (r) {
      var c = r.capas, modRef = estado.prueba || c;
      var mod = D.curva(d.medidas, modRef.rho, modRef.h);
      var res = d.medidas.map(function (_, i) { return (Math.log(d.obs[i]) - Math.log(mod[i])) / Math.log(1 + d.err[i]); });
      G.residuos($("g-residuos"), d.medidas.map(function (m) { return m.s; }), res, d.usar, { etqX: estado.arreglo === "W" ? "a (m)" : "AB/2 (m)" });
      var zmax = Math.max(d.medidas[d.medidas.length - 1].s, c.h.reduce(function (a, b) { return a + b; }, 0) * 2.5);
      var zmin = Math.min(d.medidas[0].s / 4, c.h.length ? c.h[0] / 3 : Infinity);
      var mods = [{ rho: r.suave.rho, h: r.suave.h, clase: "s-ini discontinua", texto: "Modelo suave (Occam)" },
        { rho: c.rho, h: c.h, clase: "s-mod", texto: "Modelo de " + c.n + (c.n === 1 ? " capa" : " capas") }];
      if (estado.prueba) mods.push({ rho: estado.prueba.rho, h: estado.prueba.h, clase: "s-p2", texto: "Tus valores" });
      G.modelo($("g-modelo"), mods, { zmin: zmin, zmax: zmax });
      var chiTxt = c.chi2N.toFixed(2);
      cifras.push(["Capas", String(c.n) + (r.tabla ? " <small>(elegidas por BIC)</small>" : ""), true]);
      cifras.push(["Tipo de curva", c.tipo || "—"]);
      cifras.push(["χ²/N del ajuste", chiTxt + " <small>" + (c.chi2N < 0.5 ? "(error quizá sobrestimado)" : c.chi2N <= 2 ? "(ajuste acorde al error)" : "(peor que el error)") + "</small>"]);
      cifras.push(["Desajuste medio", (100 * (Math.exp(c.errorRelativo) - 1)).toFixed(1) + " %"]);
      if (c.n > 1) cifras.push(["Techo del semiespacio", sig(c.h.reduce(function (a, b) { return a + b; }, 0)) + " m"]);
      if (estado.prueba) cifras.push(["χ²/N de tus valores", estado.prueba.chi2N.toFixed(2)]);
      var av = [];
      if (c.coinciden < 3 && c.arranques > 3) av.push("Solo " + c.coinciden + " de " + c.arranques + " arranques llegaron al mejor ajuste: puede haber otros mínimos. Prueba con otro número de capas o revisa los datos.");
      if (!r.suave.alcanzoObjetivo) av.push("El modelo suave no llegó a χ²/N = 1 (quedó en " + r.suave.chi2N.toFixed(2) + "): los datos tienen saltos o ruido mayor que el error que pusiste, o el subsuelo no es 1D.");
      c.delgadas.forEach(function (q) { av.push(I.textoDelgada(q, sig)); });
      if (c.chi2N > 3) av.push("El ajuste es bastante peor que el error de los datos. Mira los residuos: saltos entre tramos de MN/2 o puntos sueltos suelen indicar efectos laterales o lecturas malas.");
      avisos("r-avisos", av);
      tablaModelo(); tablaBIC(); tablaCorrelacion();
    } else {
      $("g-residuos").innerHTML = ""; $("g-modelo").innerHTML = ""; avisos("r-avisos", []);
    }
    $("r-cifras").innerHTML = cifras.map(function (c) { return "<div class='cifra" + (c[2] ? " destacada" : "") + "'><span>" + c[0] + "</span><b>" + c[1] + "</b></div>"; }).join("");
  }
  function alternarPunto(i) {
    avisoExclusiones = "";
    var k = estado.excluidos.indexOf(i);
    if (k >= 0) estado.excluidos.splice(k, 1); else estado.excluidos.push(i);
    estado.datos.usar[i] = estado.excluidos.indexOf(i) < 0;
    guardar(); dibujar(); programarInversion(250);
  }

  function factor(sd) { return isFinite(sd) ? Math.exp(sd) : NaN; }
  function tablaModelo() {
    var r = estado.res, c = r ? r.capas : null, m = estado.modelo;
    if (!m) { $("m-tabla").innerHTML = ""; return; }
    var n = m.rho.length, L = c && c.n === n ? I.limites(I.preparar(datosParaInvertir()), n) : null;
    var h = "<thead><tr><th>Capa</th><th class='num'>ρ (Ω·m)</th><th class='num'>×÷</th><th class='num'>Espesor (m)</th><th class='num'>×÷</th><th class='num'>Base (m)</th><th class='num'>S = h/ρ (S)</th><th class='num'>T = h·ρ (Ω·m²)</th></tr></thead><tbody>";
    var z = 0;
    for (var i = 0; i < n; i++) {
      var ult = i === n - 1, fr = c && c.n === n ? factor(c.sdLn[i]) : NaN, fh = c && c.n === n && !ult ? factor(c.sdLn[n + i]) : NaN;
      if (!ult) z += m.h[i];
      var limite = L && c && (Math.abs(c.p[i] - L.lo[i]) < 1e-6 || Math.abs(c.p[i] - L.hi[i]) < 1e-6 || (!ult && (Math.abs(c.p[n + i] - L.lo[n + i]) < 1e-6 || Math.abs(c.p[n + i] - L.hi[n + i]) < 1e-6)));
      h += "<tr><td>" + (i + 1) + (limite ? " <span class='aviso-txt' title='Un parámetro quedó en el límite de búsqueda'>(en el límite)</span>" : "") + "</td>" +
        "<td class='num'><input type='number' step='any' min='0.01' data-rho='" + i + "' value='" + +m.rho[i].toPrecision(4) + "' aria-label='Resistividad de la capa " + (i + 1) + "'></td>" +
        "<td class='num" + (fr > 2 ? " aviso-txt" : "") + "'>" + (isFinite(fr) ? fr.toFixed(2) : "—") + "</td>" +
        "<td class='num'>" + (ult ? "∞" : "<input type='number' step='any' min='0.01' data-h='" + i + "' value='" + +m.h[i].toPrecision(4) + "' aria-label='Espesor de la capa " + (i + 1) + "'>") + "</td>" +
        "<td class='num" + (fh > 2 ? " aviso-txt" : "") + "'>" + (isFinite(fh) ? fh.toFixed(2) : "—") + "</td>" +
        "<td class='num'>" + (ult ? "—" : sig(z)) + "</td>" +
        "<td class='num'>" + (ult ? "—" : sig(m.h[i] / m.rho[i])) + "</td>" +
        "<td class='num'>" + (ult ? "—" : sig(m.h[i] * m.rho[i])) + "</td></tr>";
    }
    $("m-tabla").innerHTML = h + "</tbody>";
    $("m-nota").textContent = c ? "×÷ es el factor de incertidumbre linealizada (1σ): el valor real estaría entre el valor dividido y multiplicado por ese factor. Un factor mayor que 2 (en naranja) indica un parámetro mal definido por los datos; mira La certeza." : "";
  }
  function leerTablaModelo() {
    var rho = [], h = [];
    $("m-tabla").querySelectorAll("input[data-rho]").forEach(function (x) { rho[+x.dataset.rho] = parseFloat(x.value); });
    $("m-tabla").querySelectorAll("input[data-h]").forEach(function (x) { h[+x.dataset.h] = parseFloat(x.value); });
    if (!rho.length) { nota("Todavía no hay un modelo: carga los datos y espera a que termine la inversión."); return null; }
    if (rho.some(function (v) { return !(v > 0); }) || h.some(function (v) { return !(v > 0); })) { nota("Revisa la tabla: hay valores vacíos o no positivos."); return null; }
    return { rho: rho, h: h };
  }
  function tablaBIC() {
    var t = estado.res && estado.res.tabla;
    if (!t) { $("i-tabla-bic").innerHTML = ""; return; }
    var mejor = estado.res.capas.n;
    $("i-tabla-bic").innerHTML = "<div class='tabla'><table><caption>Ajuste según el número de capas. Se elige el BIC más bajo: mejora del ajuste que compensa los parámetros añadidos.</caption><thead><tr><th class='num'>Capas</th><th class='num'>χ²/N</th><th class='num'>BIC</th><th class='num'>Arranques que coinciden</th></tr></thead><tbody>" +
      t.map(function (f) { return "<tr" + (f.n === mejor ? " class='destacada'" : "") + "><td class='num'>" + f.n + (f.n === mejor ? " ✓" : "") + "</td><td class='num'>" + f.chi2N.toFixed(2) + "</td><td class='num'>" + f.bic.toFixed(1) + "</td><td class='num'>" + f.coinciden + " de " + f.arranques + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }
  function tablaCorrelacion() {
    var c = estado.res.capas, n = c.n, M = c.M, nom = [];
    for (var i = 0; i < n; i++) nom.push("ρ" + (i + 1));
    for (i = 0; i < n - 1; i++) nom.push("h" + (i + 1));
    var h = "<table><thead><tr><th></th>" + nom.map(function (x) { return "<th class='num'>" + x + "</th>"; }).join("") + "</tr></thead><tbody>";
    for (i = 0; i < M; i++) {
      h += "<tr><th>" + nom[i] + "</th>";
      for (var j = 0; j < M; j++) { var v = c.correlacion[i][j]; h += "<td class='num" + (i !== j && Math.abs(v) > 0.95 ? " aviso-txt" : "") + "'>" + (i === j ? "1" : v.toFixed(2)) + "</td>"; }
      h += "</tr>";
    }
    $("r-correl").innerHTML = h + "</tbody></table><p class='nota pie'>Número de condición de JᵀJ: " + c.condicion.toExponential(1) + ". En naranja, pares con |r| &gt; 0.95.</p>";
  }

  // ---------------------------------------------------------------- probar y ajustar desde la tabla
  $("m-probar").addEventListener("click", function () {
    if (!listoPara()) return; var m = leerTablaModelo(); if (!m) return;
    var P = I.preparar(datosParaInvertir()), f = D.curva(P.med, m.rho, m.h).map(Math.log);
    m.chi2N = I.chi2De(P, f) / P.N; estado.prueba = m; dibujar();
  });
  $("m-ajustar").addEventListener("click", function () {
    if (!listoPara()) return; var m = leerTablaModelo(); if (!m) return;
    $("i-progreso").classList.remove("oculto"); $("i-progreso").value = 0.5;
    calcular({ tipo: "ajustar", datos: datosParaInvertir(), inicial: m }, function () {}, function (r) {
      $("i-progreso").classList.add("oculto");
      if (!estado.res) return;
      var antes = estado.res.capas.chi2;
      estado.res.capas = r.capas; estado.res.tabla = null; estado.modelo = { rho: r.capas.rho.slice(), h: r.capas.h.slice() }; estado.prueba = null; estado.eq = null; sinCerteza();
      nota(r.capas.chi2 < antes - 1e-6 ? "Encontré un ajuste mejor que el anterior." : "Ajustado desde tus valores (χ²/N " + r.capas.chi2N.toFixed(2) + ").");
      $("e-estado").textContent = "Listo para muestrear el modelo de " + r.capas.n + (r.capas.n === 1 ? " capa." : " capas.");
      dibujar(); interpretar(); Marco.refrescar();
    }, function (e) { $("i-progreso").classList.add("oculto"); nota("No se pudo ajustar: " + e); }, function () { $("i-progreso").classList.add("oculto"); });
  });
  $("m-agregar").addEventListener("click", function () {
    var m = leerTablaModelo(); if (!m) return;
    var zt = m.h.reduce(function (a, b) { return a + b; }, 0);
    m.h.push(Math.max(1, zt || (estado.datos ? estado.datos.medidas[0].s : 1))); m.rho.push(m.rho[m.rho.length - 1]);
    estado.modelo = m; tablaModelo();
  });
  $("m-quitar").addEventListener("click", function () {
    var m = leerTablaModelo(); if (!m || m.rho.length < 2) return;
    m.rho.pop(); m.h.pop(); estado.modelo = m; tablaModelo();
  });

  // ---------------------------------------------------------------- equivalencia
  $("e-calcular").addEventListener("click", muestrear);
  function muestrear() {
    if (!listoPara()) return;
    var c = estado.res.capas;
    if (c.n < 2) { $("e-estado").textContent = "Con una sola capa no hay equivalencia que estudiar."; return; }
    $("e-progreso").classList.remove("oculto"); $("e-progreso").value = 0; $("e-calcular").disabled = true;
    $("e-estado").textContent = "Muestreando…";
    var nm = +$("e-muestras").value;
    calcular({ tipo: "equivalencia", datos: datosParaInvertir(), capas: { n: c.n, p: c.p, cov: c.cov }, muestras: nm, calentamiento: Math.max(6000, nm / 5), semilla: 11 },
      function (f) { $("e-progreso").value = f; },
      function (r) { $("e-progreso").classList.add("oculto"); $("e-calcular").disabled = false; estado.eq = r; dibujarEquivalencia(); interpretar(); Marco.refrescar(); },
      function (e) { $("e-progreso").classList.add("oculto"); $("e-calcular").disabled = false; $("e-estado").textContent = "No se pudo muestrear: " + e; Marco.refrescar(); },
      function () { $("e-progreso").classList.add("oculto"); $("e-calcular").disabled = false; $("e-estado").textContent = ""; });
  }
  function definicion(q) { var r = q.hi / q.lo; return r < 1.5 ? "bien" : r < 3 ? "moderada" : "poco"; }
  function intervalo(q) { return sig(q.lo) + " – " + sig(q.hi); }
  function dibujarEquivalencia() {
    var r = estado.eq, c = estado.res.capas, n = c.n;
    $("e-vacio").classList.add("oculto"); $("e-tarjeta").classList.remove("oculto");
    $("e-estado").textContent = r.nMuestras + " modelos guardados (uno de cada 10 pasos). Aceptación " + Math.round(100 * r.aceptacion) + " %. χ² de las muestras entre " + r.chi2.p05.toFixed(1) + " y " + r.chi2.p95.toFixed(1) + " (mejor ajuste " + c.chi2.toFixed(1) + "). Además, " + r.nPerfil + " modelos reajustados con el fondo de cada capa en otro sitio." + (r.escala > 1.5 ? " El mejor modelo se aparta de las lecturas más que su error, así que los rangos se ensancharon " + sig(Math.sqrt(r.escala), 2) + " veces." : "");
    var h = "<table><thead><tr><th>Capa</th><th class='num'>ρ (Ω·m)</th><th class='num'>Espesor (m)</th><th class='num'>Base (m)</th><th class='num'>S (S)</th><th class='num'>T (Ω·m²)</th><th>Lo que fijan los datos</th></tr></thead><tbody>";
    r.capas.forEach(function (q, i) {
      var ult = i === n - 1, cand = [["ρ", q.rho]];
      if (!ult) cand.push(["el espesor", q.h], ["S", q.S], ["T", q.T]);
      var mejor = cand.reduce(function (a, b) { return (b[1].hi / b[1].lo) < (a[1].hi / a[1].lo) ? b : a; });
      var txt = mejor[0] === "S" ? "Sobre todo S = h/ρ (capa conductora delgada: equivalencia S)" : mejor[0] === "T" ? "Sobre todo T = h·ρ (capa resistiva delgada: equivalencia T)" : "Bien " + mejor[0];
      if (definicion(mejor[1]) === "poco") txt = "Poco definida: los datos casi no la ven";
      if (q.rhoLibre || q.hLibre) txt += ". Llega al límite de búsqueda";
      h += "<tr><td>" + (i + 1) + "</td><td class='num'>" + intervalo(q.rho) + "</td><td class='num'>" + (ult ? "∞" : intervalo(q.h)) + "</td><td class='num'>" + (ult ? "—" : q.sinFondo ? "más de " + sig(q.base.lo) : intervalo(q.base)) + "</td><td class='num'>" + (ult ? "—" : intervalo(q.S)) + "</td><td class='num'>" + (ult ? "—" : intervalo(q.T)) + "</td><td>" + txt + "</td></tr>";
    });
    $("e-tabla").innerHTML = h + "</tbody></table>";
    $("e-nota").textContent = "Cada rango reúne el 90 % de las muestras y los modelos en que el fondo de una capa se movió y el resto se volvió a ajustar sin explicar peor la curva (χ² hasta 2.71 por encima del mejor, por la escala del desajuste). Las muestras salen de una previa uniforme en ln ρ (0.1 a 100 000 Ω·m) y ln h, y de una verosimilitud gaussiana en ln ρa con el error de cada dato. Si un intervalo llega a esos límites, el valor depende de la previa y no de los datos.";
    var d = estado.datos, zmax = Math.max(d.medidas[d.medidas.length - 1].s, r.banda[r.banda.length - 1].z);
    G.modelo($("g-equiv"), [{ rho: c.rho, h: c.h, clase: "s-mod", texto: "Mejor ajuste" }], { zmin: r.banda[0].z, zmax: zmax, banda: r.banda, ejemplos: r.ejemplos.slice(0, 40) });
  }

  // ---------------------------------------------------------------- interpretación
  function entre(v, a, b, base) { return v >= a && v <= b ? v : base; }
  function interpretar() {
    var ce = num("t-ce");
    if (ce > 0) $("t-rhow").value = +(10000 / ce).toPrecision(3);
    estado.rhow = entre(num("t-rhow"), 0.05, 1e4, 25); estado.phimin = entre(num("t-phimin"), 1, 60, 20); estado.phimax = entre(num("t-phimax"), 1, 60, 40);
    if (estado.phimax < estado.phimin) { var t = estado.phimin; estado.phimin = estado.phimax; estado.phimax = t; }
    guardar();
    var v = X.ventanaAcuifero(estado.rhow, estado.phimin / 100, estado.phimax / 100);
    $("t-ventana").textContent = "Con agua de " + sig(estado.rhow) + " Ω·m y porosidad de " + estado.phimin + " a " + estado.phimax + " %, un sedimento limpio y saturado tendría entre " + sig(v.min) + " y " + sig(v.max) + " Ω·m (ley de Archie con m de 1.3 a 2.0). Si no conoces el agua, 10 a 100 Ω·m es el rango usual del agua subterránea dulce (Loke, 2015).";
    if (!estado.res) { $("t-tabla").innerHTML = "<p class='nota'>Primero haz la inversión.</p>"; $("t-resumen").innerHTML = ""; return; }
    var c = estado.res.capas, z = 0, filas = "", acuiferos = [];
    c.rho.forEach(function (rho, i) {
      var ult = i === c.n - 1, techo = z, base = ult ? Infinity : z + c.h[i]; z = base;
      var it = X.interpretarCapa(rho, estado.rhow, estado.phimin / 100, estado.phimax / 100), rango = "";
      var fina = c.delgadas.some(function (q) { return q.i === i; }); if (fina) it = { ventana: it.ventana, compatibles: [], lectura: X.DELGADA };
      if (estado.eq) { var q = estado.eq.capas[i].rho; rango = "<br><small>rango: " + intervalo(q) + "</small>"; }
      if (rho >= it.ventana.min && rho <= it.ventana.max && !ult && !fina) acuiferos.push({ i: i + 1, techo: techo, base: base, h: c.h[i] });
      filas += "<tr><td>" + (i + 1) + "</td><td class='num'>" + sig(techo) + " – " + (ult ? "…" : sig(base)) + "</td><td class='num'>" + sig(rho) + rango + "</td><td>" + (it.compatibles.join(", ") || "—") + "</td><td>" + it.lectura + "</td></tr>";
    });
    $("t-tabla").innerHTML = "<table><thead><tr><th>Capa</th><th class='num'>Profundidad (m)</th><th class='num'>ρ (Ω·m)</th><th>Compatible con (Loke, 2015)</th><th>Lectura orientativa</th></tr></thead><tbody>" + filas + "</tbody></table>";
    var txt = acuiferos.length ? "<p>Posibles acuíferos (capas en el rango de un sedimento limpio saturado): " + acuiferos.map(function (a) { return "capa " + a.i + ", de " + sig(a.techo) + " a " + sig(a.base) + " m"; }).join("; ") + ". Antes de perforar, revisa en La certeza cuánto puede variar su espesor.</p>"
      : "<p>Ninguna capa intermedia cae en el rango de un sedimento limpio saturado con esa agua.</p>";
    if (c.n > 1 && c.rho[c.n - 1] > 1000) txt += "<p>El semiespacio (" + sig(c.rho[c.n - 1]) + " Ω·m, desde " + sig(c.h.reduce(function (a, b) { return a + b; }, 0)) + " m) es compatible con roca poco fracturada.</p>";
    $("t-resumen").innerHTML = txt;
  }
  ["t-rhow", "t-phimin", "t-phimax"].forEach(function (id) { $(id).addEventListener("change", function () { if (id === "t-rhow") $("t-ce").value = ""; alAgua(); }); });
  $("t-ce").addEventListener("change", alAgua);
  // Los campos quedan con los valores que se usan: si uno está fuera de rango, se ve que no se tomó.
  function alAgua() { estado.agua = true; interpretar(); $("t-rhow").value = estado.rhow; $("t-phimin").value = estado.phimin; $("t-phimax").value = estado.phimax; }

  // ---------------------------------------------------------------- modelo directo
  var directo = null;
  function limpiarDirecto() {
    directo = null;
    ["g-directo", "g-directo-modelo", "f-dz", "f-alcance"].forEach(function (id) { $(id).textContent = ""; });
    $("f-vacio").classList.remove("oculto");
  }
  function calcularDirecto() {
    var rho = X.listaNumeros($("f-rho").value), h = X.listaNumeros($("f-h").value), av = [];
    if (!rho.length || rho.some(function (v) { return !(v > 0); })) av.push("Las resistividades deben ser números positivos. Con coma decimal, sepáralas con punto y coma: 80,5; 12.");
    if (h.length !== rho.length - 1) av.push("Debe haber un espesor menos que resistividades (la última capa no tiene espesor): leí " + rho.length + " resistividades y " + h.length + " espesores. Si un solo valor lleva decimales, escríbelo con punto: 2.5.");
    if (h.some(function (v) { return !(v > 0); })) av.push("Los espesores deben ser números positivos. Con coma decimal, sepáralos con punto y coma: 2,5; 6.");
    var smin = num("f-smin"), smax = num("f-smax");
    if (!(smin > 0 && smax > smin)) av.push("Revisa el rango de distancias.");
    avisos("f-avisos", av);
    if (av.length) { limpiarDirecto(); return; }
    $("f-vacio").classList.add("oculto");
    var arr = $("f-arreglo").value, q = +$("f-mn").value, med = [], nd = Math.ceil(Math.log10(smax / smin) * 8);
    for (var k = 0; k <= nd; k++) { var s = smin * Math.pow(smax / smin, k / nd); s = +s.toPrecision(3); med.push(arr === "W" ? { arreglo: "W", s: s } : { arreglo: "S", s: s, b: q > 0 ? +(q * s).toPrecision(3) : 0 }); }
    var rhoa = D.curva(med, rho, h), llega = D.alcance(rho, h, arr, q);
    $("f-alcance").textContent = rho.length < 2 ? "" : llega ? "La última capa empieza a notarse desde " + (arr === "W" ? "a" : "AB/2") + " = " + sig(llega, 2) + " m: ahí cambia la curva en 10 %." + (llega > smax ? " Tu máximo no alcanza." : "") : "La última capa casi no cambia la curva: no se distinguiría de la de encima.";
    directo = { rho: rho, h: h, med: med, rhoa: rhoa, arreglo: arr };
    var c = { s: med.map(function (m) { return m.s; }), obs: rhoa, usar: med.map(function () { return true; }), seg: med.map(function () { return 0; }), etqSeg: ["Curva calculada"] };
    G.curvaCampo($("g-directo"), c, [{ s: c.s, rho: rhoa, clase: "s-mod", texto: "" }], { etqX: arr === "W" ? "a (m)" : "AB/2 (m)" });
    var H = h.reduce(function (a, b) { return a + b; }, 0);
    G.modelo($("g-directo-modelo"), [{ rho: rho, h: h, clase: "s-mod", texto: "Modelo" }], { zmin: Math.min(smin / 4, h.length ? h[0] / 3 : smin), zmax: Math.max(smax, H * 2) });
    if (h.length) {
      var dz = D.darZarrouk(rho, h), z = 0;
      $("f-dz").innerHTML = "<table><caption>Parámetros de Dar Zarrouk. Tipo de curva: " + (D.tipoCurva(rho) || "dos capas") + ".</caption><thead><tr><th>Capa</th><th class='num'>Base (m)</th><th class='num'>S (S)</th><th class='num'>T (Ω·m²)</th></tr></thead><tbody>" +
        h.map(function (hh, i) { z += hh; return "<tr><td>" + (i + 1) + "</td><td class='num'>" + sig(z) + "</td><td class='num'>" + sig(dz.S[i]) + "</td><td class='num'>" + sig(dz.T[i]) + "</td></tr>"; }).join("") +
        "<tr><td>Total</td><td class='num'>" + sig(dz.espesor) + "</td><td class='num'>" + sig(dz.Stotal) + "</td><td class='num'>" + sig(dz.Ttotal) + "</td></tr></tbody></table>";
    } else $("f-dz").innerHTML = "";
  }
  $("f-calcular").addEventListener("click", calcularDirecto);
  $("f-usar").addEventListener("click", function () {
    calcularDirecto(); if (!directo) return;
    var ruido = Math.max(0, num("f-ruido") || 0) / 100, semilla = Math.floor(Math.random() * 1e9), rnd = I.azar(semilla);
    var d = { medidas: directo.med, obs: directo.rhoa.map(function (v) { return +(v * Math.exp(ruido * I.normal(rnd))).toPrecision(4); }), err: directo.med.map(function () { return Math.max(ruido, 0.01); }) };
    avisoExclusiones = "";
    estado.arreglo = directo.arreglo; estado.texto = X.aTexto(d); estado.excluidos = []; estado.error = Math.max(1, ruido * 100);
    estado.ej = "practica"; volcarFormulario(); abrir("datos"); programarInversion(50);
    nota("Datos sintéticos con " + (ruido * 100) + " % de ruido. El modelo verdadero sigue en Planear para comparar.");
  });
  $("f-csv").addEventListener("click", function () {
    calcularDirecto(); if (!directo) return;
    descargar("curva-modelo.csv", X.aTexto({ medidas: directo.med, obs: directo.rhoa, err: directo.med.map(function () { return 0; }) }).replace(";error_%", "").replace(/;0$/gm, ""), "text/csv");
  });

  // ---------------------------------------------------------------- exportar
  function svgDe(id) { if (!listoPara()) return null; var s = $(id).querySelector("svg"); if (!s) nota("Primero haz la inversión."); return s; }
  $("x-curva-png").addEventListener("click", function () { var s = svgDe("g-curva"); if (s) G.aPNG(s, 3, function (b) { descargar("curva-sev.png", b); }); });
  $("x-curva-svg").addEventListener("click", function () { var s = svgDe("g-curva"); if (s) descargar("curva-sev.svg", G.svgTexto(s), "image/svg+xml"); });
  $("x-modelo-png").addEventListener("click", function () { var s = svgDe("g-modelo"); if (s) G.aPNG(s, 3, function (b) { descargar("modelo-sev.png", b); }); });
  $("x-modelo-svg").addEventListener("click", function () { var s = svgDe("g-modelo"); if (s) descargar("modelo-sev.svg", G.svgTexto(s), "image/svg+xml"); });
  $("x-modelo-csv").addEventListener("click", function () {
    if (!listoPara()) return;
    var c = estado.res.capas, z = 0, l = ["capa;rho_ohm_m;factor_rho_1sigma;espesor_m;factor_h_1sigma;base_m;S_siemens;T_ohm_m2" + (estado.eq ? ";rho_min;rho_max;h_min;h_max;base_min;base_max" : "")];
    c.rho.forEach(function (rho, i) {
      var ult = i === c.n - 1; if (!ult) z += c.h[i];
      var f = [i + 1, +rho.toPrecision(5), factor(c.sdLn[i]).toFixed(3), ult ? "" : +c.h[i].toPrecision(5), ult ? "" : factor(c.sdLn[c.n + i]).toFixed(3), ult ? "" : +z.toPrecision(5), ult ? "" : +(c.h[i] / rho).toPrecision(4), ult ? "" : +(c.h[i] * rho).toPrecision(4)];
      if (estado.eq) { var q = estado.eq.capas[i]; [q.rho, q.h, q.base].forEach(function (w) { f.push(w ? +w.lo.toPrecision(4) : "", w ? +w.hi.toPrecision(4) : ""); }); }
      l.push(f.join(";"));
    });
    l.push("# chi2/N = " + c.chi2N.toFixed(3) + "; N = " + c.N + "; tipo " + c.tipo);
    descargar("modelo-sev.csv", l.join("\n"), "text/csv");
  });
  $("x-ajuste-csv").addEventListener("click", function () {
    if (!listoPara()) return;
    var d = estado.datos, c = estado.res.capas, s = estado.res.suave, mc = D.curva(d.medidas, c.rho, c.h), ms = D.curva(d.medidas, s.rho, s.h);
    var l = [(estado.arreglo === "W" ? "a" : "AB/2;MN/2") + ";rho_a_obs;error_%;usado;rho_a_capas;rho_a_suave;residuo_normalizado"];
    d.medidas.forEach(function (m, i) {
      l.push((estado.arreglo === "W" ? [m.s] : [m.s, m.b]).concat([d.obs[i], +(100 * d.err[i]).toFixed(2), d.usar[i] ? 1 : 0, +mc[i].toPrecision(5), +ms[i].toPrecision(5), ((Math.log(d.obs[i]) - Math.log(mc[i])) / Math.log(1 + d.err[i])).toFixed(3)]).join(";"));
    });
    descargar("ajuste-sev.csv", l.join("\n"), "text/csv");
  });
  $("x-enlace").addEventListener("click", function () {
    var xf = filasExcluidas(), x = [];
    if (xf.length) {
      var orden = X.filasAnteriores(estado.texto, estado.arreglo, estado.error);
      var seleccion = new Set(xf);
      orden.forEach(function (fila, i) { if (seleccion.has(fila)) x.push(i); });
    }
    var url = location.origin + location.pathname + "#d=" + codificar({ a: estado.arreglo, e: estado.error, t: estado.texto, x: x, xf: xf, n: estado.capas });
    var hecho = function () { nota("Enlace copiado."); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(hecho, function () { prompt("Copia el enlace:", url); });
    else prompt("Copia el enlace:", url);
  });
  $("x-borrar").addEventListener("click", function () {
    vaciar(); Marco.guardarEn(CLAVE, null); Marco.borrar(); nota("Datos borrados.");
  });
  function vaciar() {
    avisoExclusiones = "";
    estado.arreglo = "S"; estado.error = 3; estado.texto = ""; estado.excluidos = []; estado.capas = 0; estado.rhow = 25; estado.phimin = 20; estado.phimax = 40; estado.agua = false; estado.ej = ""; estado.plan = null;
    ["t-ce", "f-rho", "f-h"].forEach(function (id) { $(id).value = ""; }); limpiarDirecto();
    volcarFormulario(); invertir();
  }

  // ---------------------------------------------------------------- eventos de datos
  $("d-ejemplo").addEventListener("change", function () { if (!this.value) return; cargarEjemplo(this.value); programarInversion(0); });
  $("d-arreglo").addEventListener("change", function () { estado.excluidos = []; avisoExclusiones = ""; programarInversion(0); });
  $("d-error").addEventListener("change", function () {
    // El error global reemplaza el de las filas que no traen el suyo: se vuelve a leer.
    programarInversion(0);
  });
  $("d-texto").addEventListener("input", function () { $("d-ejemplo").value = ""; estado.ej = ""; programarInversion(1200); });
  $("d-archivo").addEventListener("change", function () {
    var f = this.files && this.files[0]; if (!f) return;
    var lector = new FileReader();
    lector.onload = function () { $("d-texto").value = String(lector.result); $("d-ejemplo").value = ""; programarInversion(0); };
    lector.readAsText(f);
    this.value = "";
  });
  $("i-invertir").addEventListener("click", function () { invertir(); });
  $("i-capas").addEventListener("change", function () { invertir(); });

  // Lo que se preguntó en la ficha «Planear» pasa a la sección completa, y al revés si el modelo es de dos capas.
  function ponerPlan() { var p = estado.plan; if (p && p.z > 0 && p.r1 > 0 && p.r2 > 0) { $("f-rho").value = p.r1 + "; " + p.r2; $("f-h").value = String(p.z); $("f-smax").value = Math.max(100, Math.ceil(p.z * 10)); } }
  ["f-rho", "f-h"].forEach(function (id) {
    $(id).addEventListener("input", function () { limpiarDirecto(); avisos("f-avisos", []); });
    $(id).addEventListener("change", function () {
      var r = X.listaNumeros($("f-rho").value), h = X.listaNumeros($("f-h").value);
      estado.plan = r.length === 2 && h.length === 1 && r[0] > 0 && r[1] > 0 && h[0] > 0 ?
        { z: h[0], r1: r[0], r2: r[1] } : null;
      guardar();
    });
  });

  // ---------------------------------------------------------------- lo que usan las fichas y el informe
  window.Sondeos = {
    estado: function () { return estado; }, abrirPanel: abrir, vigente: function () { return vigente; }, calculando: function () { return $("i-invertir").disabled || !!temporizador; }, muestreando: function () { return $("e-calcular").disabled; }, error: function () { return error; },
    muestrear: function () { if (!$("e-calcular").disabled && !/No se pudo/.test($("e-estado").textContent)) { $("e-muestras").value = "20000"; muestrear(); } }, excluir: alternarPunto, segmentos: function () { return segmentosDe(estado.datos); }, curva: function (m) { return curvaModelo(m, segmentosDe(estado.datos)); },
    cambiar: function (hacer) { avisoExclusiones = ""; hacer(estado); volcarFormulario(); clearTimeout(temporizador); invertir(); },
    agua: function (hacer) { hacer(estado); estado.agua = true; $("t-ce").value = ""; volcarFormulario(); interpretar(); },
    planear: function (hacer) { estado.plan = estado.plan || {}; hacer(estado.plan); guardar(); },
    ejemplo: function () { cargarEjemplo("aluvial"); estado.capas = 0; volcarFormulario(); invertir(); }
  };

  // ---------------------------------------------------------------- arranque
  // Lo guardado o lo que trae un enlace, con cada valor de su tipo y en su rango. Lo que no sirve queda en el valor de partida.
  function poner(g) {
    estado.arreglo = g.arreglo === "W" ? "W" : "S"; estado.error = +g.error > 0 && +g.error <= 100 ? +g.error : 3; estado.texto = String(g.texto || "");
    estado.excluidos = Array.isArray(g.excluidos) ? g.excluidos.filter(function (v) { return typeof v === "number"; }) : []; estado.capas = Number.isInteger(+g.capas) && +g.capas >= 0 && +g.capas <= 7 ? +g.capas : 0;
    estado.rhow = entre(+g.rhow, 0.05, 1e4, 25); estado.phimin = entre(+g.phimin, 1, 60, 20); estado.phimax = entre(+g.phimax, 1, 60, 40); estado.agua = !!g.agua;
    estado.ej = g.ej === "practica" || typeof g.ej === "string" && Object.hasOwn(X.EJEMPLOS, g.ej) ? g.ej : ""; estado.plan = g.plan && typeof g.plan === "object" ? g.plan : null;
  }
  // La versión anterior guardaba sola el ejemplo: se reconoce por el texto. El inicial, si no se tocó, no cuenta.
  function migrar(g) {
    if (!g || typeof g !== "object") return null; g.texto = String(g.texto || ""); if (g.v === 2) return g;
    Object.keys(X.EJEMPLOS).forEach(function (c) { if (X.aTexto(X.ejemplo(c)) === g.texto) g.ej = c; }); if (g.ej === "aluvial") { g.texto = ""; g.ej = ""; } g.agua = +g.rhow > 0 && +g.rhow !== 25; return g;
  }
  (function iniciar() {
    var enlace = Marco.sesion({
      clave: CLAVE, ancla: "datos", leer: function (t) { var o = decodificar(t); return o && typeof o === "object" && typeof o.t === "string" ? o : null; },
      propio: function (t) { var g = migrar(JSON.parse(t)); return !!g && (!g.ej && !!g.texto.trim() || !!g.plan); }
    }), o = enlace.datos, guardado = null;
    if (enlace.malo) nota("El enlace no se pudo leer.");
    if (o) poner({ arreglo: o.a, error: o.e, texto: o.t, excluidos: o.x, capas: o.n });
    else {
      try { guardado = migrar(JSON.parse(Marco.guardado(CLAVE) || "null")); } catch (e) { guardado = null; }
      if (guardado) {
        poner(guardado);
      }
    }
    volcarFormulario();
    leerDatos(true, o ? o.xf : guardado && guardado.filasExcluidas);
    dibujar();
    // Las fichas se cargan después de este archivo y ellas abren la vista que toque.
    window.addEventListener("DOMContentLoaded", invertir);
  })();
})();
