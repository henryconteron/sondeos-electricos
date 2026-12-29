// node --test tests/regresiones.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const X = require("../js/datos.js");
const leer = (t, a = "W") => X.leer(t, a, 3);

for (const c of ["1 2", "1\u00a02", "1\u202f2", "1e309", "1e-400"]) {
  test("Rechazo de celda " + JSON.stringify(c) + " con aviso", () => {
    const d = leer("a;rho_a\n1;80\n2;" + c + "\n3;90");
    assert.deepEqual(d.obs, [80,90]);
    assert.match(d.avisos.join(" "), /fila.*3/i);
    assert.ok(Number.isNaN(X.listaNumeros("2; " + c)[1]));
  });
}
test("El primer dato fuera del intervalo no es un encabezado", () => {
  const d = leer("1;1e-400\n2;100\n3;100\n4;100\n5;100\n6;100\n7;100");
  assert.equal(d.obs.length, 6);
  assert.match(d.avisos.join(" "), /fila.*1/i);
});
test("Primeras celdas vacías en tabla tabulada", () => {
  const d = leer("a\trho_a\n\t2\t30\n1\t40");
  assert.deepEqual(d.obs, [40]);
  assert.match(d.avisos.join(" "), /fila.*2/i);
  assert.deepEqual(leer("\t2\t30\n1\t40").obs, [40]);
});
test("Corriente cero identificada sin perder las otras medidas", () => {
  const d = leer("a (cm);V (mV);I (A)\n200;100;0\n200;100;0,2");
  assert.deepEqual(d.obs, [2*Math.PI]);
  assert.match(d.avisos.join(" "), /corriente.*cero|corriente.*0/i);
});
test("Cociente o producto no representable", () => {
  assert.deepEqual(leer("a;V;I\n1;1e308;1e-308").obs, []);
  assert.deepEqual(leer("a;R\n1e308;10").obs, []);
});
test("La misma posición antigua conserva su fila después de ordenar y descartar", () => {
  const t = "# dos grupos\na;rho_a\n3;12\n2;1e309\n1;100\n3;70";
  const d = leer(t);
  assert.deepEqual(d.filas, [5,3,6]);
  assert.deepEqual(X.filasAnteriores(t, "W", 3), [5,4,3,6]);
});
test("Una lectura partida y un tiempo en blanco no desplazan una exclusión antigua", () => {
  const t = "a\trho_a\n3\t10\n\t2\t50\n1\t1 2\n4\t90";
  assert.deepEqual(leer(t).filas, [2,5]);
  assert.deepEqual(X.filasAnteriores(t, "W", 3), [4,3,2,5]);
});
test("Un encabezado desconocido no se sustituye por columnas supuestas", () => {
  assert.equal(leer("identificador;valor\n1;2").obs.length, 0);
});
test("Orden, avisos de miles, unidades y celdas opcionales", () => {
  const d = leer("a;rho_a\n1;500\n2;1.200");
  assert.ok(d.avisos.some(a => a.includes("1200")));
  assert.deepEqual(leer("AB/2;MN/2;rho_a\n12;;80", "S").obs, [80]);
  assert.deepEqual(X.listaNumeros("80,5; 12,3"), [80.5,12.3]);
});
test("El modelo directo conserva los huecos para poder avisar", () => {
  assert.deepEqual(X.listaNumeros("80;;12"), [80, NaN, 12]);
  assert.deepEqual(X.listaNumeros("1\t\t2"), [1, NaN, 2]);
});
test("Un espesor sin cero inicial sigue siendo decimal", () => {
  assert.deepEqual(X.listaNumeros(",5"), [0.5]);
});
test("Una lista ambigua no se convierte en dos resistividades", () => {
  assert.deepEqual(X.listaNumeros("1.200,5"), [NaN]);
  assert.deepEqual(X.listaNumeros("1200; 5"), [1200, 5]);
});
