/*
 * Prueba de humo de la interfaz con jsdom (sin navegador ni trabajador: la página cae al cálculo local).
 * Uso: npm i jsdom@24 en otra carpeta, NODE_PATH apuntando a su node_modules, y
 *   node tests/interfaz.js .
 */

const { JSDOM, VirtualConsole } = require("jsdom");
const fs = require("fs"), path = require("path");
const dir = process.argv[2];
const vc = new VirtualConsole(); const errores = [];
vc.on("jsdomError", e => errores.push("jsdomError: " + e.message));
vc.on("error", e => errores.push("console.error: " + e));
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const dom = new JSDOM(html, { url: "https://ejemplo.test/sondeos-electricos/", runScripts: "outside-only", pretendToBeVisual: true, virtualConsole: vc });
const w = dom.window;
w.Worker = undefined; w.scrollTo = () => {}; w.print = () => { w.__impreso = true; };
w.URL.createObjectURL = () => "blob:x"; w.URL.revokeObjectURL = () => {};
w.HTMLElement.prototype.click = function(){};
["vendor/katex/katex.min.js","vendor/nucleo/nucleo.js","js/filtro.js","js/directo.js","js/inversion.js","js/datos.js","js/graficos.js","js/metodologia.js","js/marco.js","js/app.js","js/fichas.js"].forEach(f => {
  try { w.eval(fs.readFileSync(path.join(dir, f), "utf8")); } catch (e) { errores.push(f + ": " + e.stack); }
});
const $ = id => w.document.getElementById(id);
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  w.dispatchEvent(new w.Event("DOMContentLoaded"));
  const hacer = (q) => w.document.querySelector(q).dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  hacer("[data-hacer=ejemplo]");
  await espera(15000);
  const ok = (c, m) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) process.exitCode = 1; };
  ok($("g-curva").querySelector("svg"), "curva dibujada");
  ok($("g-modelo").querySelector("svg"), "modelo dibujado");
  ok($("r-cifras").textContent.includes("Capas"), "cifras: " + $("r-cifras").textContent.replace(/\s+/g," ").slice(0,160));
  ok($("m-tabla").querySelectorAll("input").length >= 3, "tabla del modelo editable");
  ok($("i-tabla-bic").querySelectorAll("tr").length > 3, "tabla BIC");
  // excluir un punto
  const p = $("g-curva").querySelector("circle[data-i='3']"); p.dispatchEvent(new w.MouseEvent("click", {bubbles:true}));
  await espera(9000);
  ok($("d-resumen").textContent.includes("excluida"), "punto excluido: " + $("d-resumen").textContent);
  // equivalencia
  $("e-muestras").value = "20000"; $("e-calcular").click ? null : null;
  $("e-calcular").dispatchEvent(new w.MouseEvent("click", {bubbles:true}));
  await espera(20000);
  ok($("e-tabla").querySelectorAll("tr").length >= 3, "tabla de equivalencia: " + $("e-estado").textContent);
  ok($("g-equiv").querySelector("svg path.banda"), "banda de equivalencia");
  // interpretación
  w.document.querySelector("[data-panel='interpretacion']").dispatchEvent(new w.MouseEvent("click", {bubbles:true}));
  ok($("t-tabla").querySelectorAll("tr").length >= 3, "tabla de interpretación");
  ok($("t-resumen").textContent.length > 20, "resumen: " + $("t-resumen").textContent.slice(0,200));
  // metodología
  w.document.querySelector("[data-panel='metodologia']").dispatchEvent(new w.MouseEvent("click", {bubbles:true}));
  ok($("metodologia-texto").querySelectorAll(".katex").length > 20, "ecuaciones renderizadas: " + $("metodologia-texto").querySelectorAll(".katex").length);
  ok(!$("metodologia-texto").innerHTML.includes("katex-error"), "sin errores de KaTeX");
  // modelo directo y usar como datos
  w.document.querySelector("[data-panel='directo']").dispatchEvent(new w.MouseEvent("click", {bubbles:true}));
  $("f-rho").value = "80, 12, 150, 2000"; $("f-h").value = "2, 6, 25"; $("f-calcular").dispatchEvent(new w.MouseEvent("click", {bubbles:true}));
  ok($("g-directo").querySelector("svg") && /AB\/2 = /.test($("f-alcance").textContent), "curva del modelo directo: " + $("f-alcance").textContent);
  $("f-usar").dispatchEvent(new w.MouseEvent("click", {bubbles:true}));
  await espera(12000);
  ok($("d-texto").value.split("\n").length > 10 && $("r-cifras").textContent.includes("Capas"), "datos de práctica invertidos");
  // Wenner
  $("d-ejemplo").value = "wenner"; $("d-ejemplo").dispatchEvent(new w.Event("change"));
  await espera(12000);
  ok($("d-arreglo").value === "W" && $("r-cifras").textContent.includes("Capas"), "ejemplo Wenner: " + $("r-cifras").textContent.replace(/\s+/g," ").slice(0,120));
  // probar valores y ajustar
  $("m-probar").dispatchEvent(new w.MouseEvent("click", {bubbles:true}));
  ok($("r-cifras").textContent.includes("tus valores"), "probar valores");
  // exportes
  $("x-modelo-csv").dispatchEvent(new w.MouseEvent("click", {bubbles:true}));
  $("x-ajuste-csv").dispatchEvent(new w.MouseEvent("click", {bubbles:true}));
  hacer("[data-hacer=pdf]");
  await espera(300); ok($("m-hoja").textContent.includes("Las capas"), "informe con las capas");
  ok(w.__impreso, "informe llama a imprimir");
  // enlace
  const guardado = JSON.parse(w.localStorage.getItem("sondeos-electricos-v1"));
  ok(guardado && guardado.texto.length > 50, "guardado local");
  console.log(errores.length ? "ERRORES:\n" + errores.join("\n") : "Sin errores de JavaScript.");
  process.exit(errores.length ? 1 : (process.exitCode||0));
})();
