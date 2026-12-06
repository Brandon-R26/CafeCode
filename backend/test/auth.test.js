import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verificarPassword, crearToken, verificarToken } from "../src/util/auth.js";
import { cargarConfig } from "../src/config.js";
import { limitador } from "../src/util/http.js";
import { openapi } from "../src/openapi.js";

test("contraseñas: correcta pasa, incorrecta no, y la sal cambia el hash", () => {
  const h = hashPassword("secreto123");
  assert.ok(verificarPassword("secreto123", h));
  assert.ok(!verificarPassword("otra", h));
  assert.notEqual(h, hashPassword("secreto123"));
  assert.ok(!verificarPassword("x", "basura"));
});

test("tokens: válido, manipulado, vencido y con otro secreto", () => {
  const t = crearToken({ sub: 7 }, "secreto-de-prueba-1234");
  assert.equal(verificarToken(t, "secreto-de-prueba-1234").sub, 7);
  assert.equal(verificarToken(t, "otro-secreto-123456789"), null);
  const [h, , f] = t.split(".");
  const falso = Buffer.from(JSON.stringify({ sub: 1, exp: 9999999999 })).toString("base64url");
  assert.equal(verificarToken(`${h}.${falso}.${f}`, "secreto-de-prueba-1234"), null);
  const viejo = crearToken({ sub: 7 }, "secreto-de-prueba-1234", { ahora: 0, duracionSeg: 10 });
  assert.equal(verificarToken(viejo, "secreto-de-prueba-1234"), null);
  assert.equal(verificarToken("a.b", "x"), null);
  const sinAlg = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${falso}.`;
  assert.equal(verificarToken(sinAlg, "secreto-de-prueba-1234"), null);
});

test("config exige JWT_SECRET", () => {
  assert.throws(() => cargarConfig({}), /JWT_SECRET/);
  assert.equal(cargarConfig({ JWT_SECRET: "x".repeat(16) }).puerto, 3000);
});

test("limitador corta después del máximo", () => {
  const l = limitador({ max: 2, ventanaMs: 1000, clave: () => "a" });
  const res = () => { const r = { codigo: 200, set() {}, status(c) { r.codigo = c; return r; }, json() {} }; return r; };
  let pasadas = 0;
  const siguiente = () => pasadas++;
  const rs = [res(), res(), res()];
  rs.forEach((r) => l({}, r, siguiente));
  assert.equal(pasadas, 2);
  assert.equal(rs[2].codigo, 429);
});

test("OpenAPI: estructura válida y cubre todos los endpoints", () => {
  assert.equal(openapi.openapi, "3.0.3");
  const rutas = Object.keys(openapi.paths);
  for (const r of ["/usuarios", "/usuarios/login", "/usuarios/me", "/usuarios/{id}", "/usuarios/{id}/progreso", "/niveles", "/niveles/{id}", "/granos", "/ranking", "/tutor/consulta", "/tutor/pista", "/salud"]) {
    assert.ok(rutas.includes(r), r);
  }
  // Toda referencia $ref apunta a un esquema que existe.
  const texto = JSON.stringify(openapi);
  for (const [, nombre] of texto.matchAll(/#\/components\/schemas\/(\w+)/g)) {
    assert.ok(openapi.components.schemas[nombre], `falta esquema ${nombre}`);
  }
  // Todo parámetro de ruta {x} está declarado.
  for (const [ruta, ops] of Object.entries(openapi.paths)) {
    for (const [, nombre] of ruta.matchAll(/\{(\w+)\}/g)) {
      assert.ok(Object.values(ops).every((op) => op.parameters?.some((p) => p.name === nombre && p.in === "path")), `${ruta}: ${nombre}`);
    }
  }
});
