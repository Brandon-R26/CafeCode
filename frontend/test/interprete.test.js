// Pruebas del intérprete: Skulpt + finca.
// Correr desde frontend/:  node --test "test/*.test.js"
import { test } from "node:test";
import assert from "node:assert/strict";

await import("./skulpt.js"); // Skulpt como global Sk

const { ejecutar } = await import("../src/interprete/ejecutar.js");

// Finca de prueba: una hilera de 6, con dos cafetos (uno maduro y uno verde).
const TODAS = ["mover", "sembrar", "regar", "cosechar", "tierra_seca", "grano_maduro", "posicion", "canasto"];
const finca = (funciones = TODAS) => ({
  ancho: 6,
  alto: 1,
  estadoInicial: {
    trabajadores: [{ x: 0, y: 0 }],
    casillas: [
      { x: 1, y: 0, planta: "cafeto", maduro: true },
      { x: 2, y: 0, planta: "cafeto", maduro: false },
    ],
  },
  funciones,
});

test("el for produce una acción por vuelta, con la línea que la generó", async () => {
  const r = await ejecutar(`for i in range(3):\n    mover("este")\nregar()`, finca());
  assert.equal(r.error, null);
  assert.deepEqual(r.acciones, [
    { tipo: "mover", dir: "este", linea: 2, quien: 0 },
    { tipo: "mover", dir: "este", linea: 2, quien: 0 },
    { tipo: "mover", dir: "este", linea: 2, quien: 0 },
    { tipo: "regar", linea: 3, quien: 0 },
  ]);
  assert.deepEqual(r.estadoFinal.trabajadores, [{ x: 3, y: 0, canasto: 0 }]);
});

test("dentro de una función, la línea es la de la sentencia dentro del def", async () => {
  const r = await ejecutar(`def ir():\n    mover("este")\n\nir()`, finca());
  assert.equal(r.acciones[0].linea, 2);
});

test("las consultas responden según la finca en ese momento", async () => {
  const r = await ejecutar(
    `mover("este")\nif grano_maduro():\n    cosechar()\nprint(canasto(), posicion())`,
    finca(),
  );
  assert.equal(r.error, null);
  assert.equal(r.salida, "1 (1, 0)\n");
});

test("NameError: tipo, línea y las acciones hechas antes del error", async () => {
  const r = await ejecutar(`mover("este")\nsembar()`, finca());
  assert.equal(r.error.tipo, "NameError");
  assert.equal(r.error.linea, 2);
  assert.match(r.error.mensaje, /sembar/);
  assert.equal(r.acciones.length, 1);
});

test("chocar con la cerca es MovimientoInvalido en la línea correcta", async () => {
  const r = await ejecutar(`for i in range(6):\n    mover("este")`, finca());
  assert.equal(r.error.tipo, "MovimientoInvalido");
  assert.equal(r.error.linea, 2);
  assert.match(r.error.mensaje, /cerca/);
  assert.equal(r.acciones.length, 5);
});

test("cosechar un grano verde es MovimientoInvalido", async () => {
  const r = await ejecutar(`mover("este")\nmover("este")\ncosechar()`, finca());
  assert.equal(r.error.tipo, "MovimientoInvalido");
  assert.match(r.error.mensaje, /verde/);
});

test("una función que el nivel no permite no existe", async () => {
  const r = await ejecutar(`cosechar()`, finca(["mover"]));
  assert.equal(r.error.tipo, "NameError");
});

test("SyntaxError con su línea", async () => {
  const r = await ejecutar(`mover("este")\nfor i in range(3)\n    mover("este")`, finca());
  assert.equal(r.error.tipo, "SyntaxError");
  assert.equal(r.error.linea, 2);
});

test("ciclo infinito sin acciones: LimiteDeTiempo", async () => {
  const r = await ejecutar(`while True:\n    pass`, finca());
  assert.equal(r.error.tipo, "LimiteDeTiempo");
  assert.match(r.error.mensaje, /ciclo/);
});

test("ciclo infinito con acciones: se corta en el límite de acciones", async () => {
  const r = await ejecutar(`while True:\n    mover("este")\n    mover("oeste")`, finca());
  assert.equal(r.error.tipo, "LimiteDeTiempo");
  assert.equal(r.acciones.length, 1001);
});

test("print va a salida", async () => {
  const r = await ejecutar(`n = 3\nprint(f"voy a sembrar {n}")`, finca());
  assert.equal(r.salida, "voy a sembrar 3\n");
});
