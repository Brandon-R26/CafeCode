import { test } from "node:test";
import assert from "node:assert/strict";
import { explicarError, sugerirNombre, distancia } from "../src/tutor/errores.js";

test("distancia de edición", () => {
  assert.equal(distancia("sembar", "sembrar"), 1);
  assert.equal(distancia("", "abc"), 3);
});

test("NameError con errata sugiere la función correcta", () => {
  const r = explicarError({ tipo: "NameError", linea: 5, mensaje: "name 'sembar' is not defined" });
  assert.match(r.explicacion, /sembrar/);
  assert.match(r.explicacion, /línea 5/);
  assert.equal(r.linea, 5);
});

test("NameError sin parecido no inventa sugerencias", () => {
  const r = explicarError({ tipo: "NameError", linea: 1, mensaje: "name 'zzzzzzzz' is not defined" });
  assert.doesNotMatch(r.explicacion, /¿Quisiste/);
});

test("Mover con mayúscula se sugiere como mover", () => {
  assert.equal(sugerirNombre("Mover"), "mover");
});

test("errores de la finca", () => {
  const caso = (mensaje) => explicarError({ tipo: "MovimientoInvalido", linea: 3, mensaje }).titulo;
  assert.match(caso("el trabajador chocó con la cerca al moverse al este"), /cerca/);
  assert.match(caso("el grano de este cafeto todavía está verde"), /verde/);
  assert.match(caso("ya hay un cafeto en esta casilla"), /ya hay un cafeto/i);
  assert.match(caso("aquí no hay ningún cafeto para cosechar"), /nada que cosechar/);
  assert.match(caso("este cafeto ya lo cosechaste"), /ya lo cosechaste/);
  assert.match(caso('"arriba" no es una dirección; usa "norte"'), /Dirección/);
});

test("límite de tiempo, sangría, sintaxis", () => {
  assert.match(explicarError({ tipo: "LimiteDeTiempo", linea: 2, mensaje: "x" }).explicacion, /ciclo/);
  assert.match(explicarError({ tipo: "IndentationError", linea: 2, mensaje: "x" }).titulo, /sangría/);
  assert.match(explicarError({ tipo: "SyntaxError", linea: 2, mensaje: "bad input" }).explicacion, /paréntesis|comilla|:/);
});

test("TypeError: cantidad de argumentos", () => {
  const r = explicarError({ tipo: "TypeError", linea: 4, mensaje: "mover() takes exactly 1 argument (0 given)" });
  assert.match(r.explicacion, /mover\(\)/);
});

test("tipo desconocido y entrada nula", () => {
  assert.match(explicarError({ tipo: "RaroError", mensaje: "?" }).titulo, /salió mal/);
  assert.equal(explicarError(null), null);
});

test("el diccionario cubre los tipos de error del intérprete", () => {
  for (const tipo of ["NameError", "SyntaxError", "IndentationError", "TypeError", "ValueError", "IndexError",
    "KeyError", "AttributeError", "ZeroDivisionError", "MovimientoInvalido", "LimiteDeTiempo"]) {
    const r = explicarError({ tipo, linea: 1, mensaje: "" });
    assert.ok(r.titulo && r.explicacion, tipo);
  }
});
