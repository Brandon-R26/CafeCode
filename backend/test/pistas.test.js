import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { PISTAS, pistasDe, costoDePista } from "../src/tutor/pistas.js";

test("los 8 niveles tienen 4 pistas no vacías", () => {
  for (let id = 1; id <= 8; id++) {
    assert.equal(pistasDe(id).length, 4, `nivel ${id}`);
    for (const p of pistasDe(id)) assert.ok(p.trim().length > 30);
  }
});

test("las pistas no regalan bloques de código", () => {
  for (const [id, lista] of Object.entries(PISTAS)) {
    for (const p of lista) assert.ok(!p.includes("```"), `nivel ${id}`);
  }
});

test("la primera pista es gratis y las demás cuestan", () => {
  assert.equal(costoDePista(0), 0);
  assert.ok(costoDePista(1) > 0);
  assert.ok(costoDePista(3) >= costoDePista(1));
  assert.equal(costoDePista(99), costoDePista(3));
});

test("hay pistas para cada nivel que existe en frontend/src/niveles", () => {
  const dir = new URL("../../frontend/src/niveles/", import.meta.url);
  const ids = readdirSync(dir).filter((f) => /^nivel-\d+\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")).id);
  assert.equal(ids.length, 8);
  for (const id of ids) assert.ok(pistasDe(id).length > 0, `nivel ${id}`);
});
