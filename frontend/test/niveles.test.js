// Pruebas de los niveles: cada solución de referencia pasa y las trampas no.
// Correr desde frontend/:  node --test "test/*.test.js"
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

await import("./skulpt.js"); // Skulpt como global Sk

const { ejecutar, contarLineas } = await import("../src/interprete/ejecutar.js");

const nivel = (n) =>
  JSON.parse(readFileSync(new URL(`../src/niveles/nivel-${String(n).padStart(2, "0")}.json`, import.meta.url)));

// Una solución de referencia por nivel: todas deben pasar.
const SOLUCIONES = {
  1: `mover("este")
mover("este")
mover("este")
sembrar()`,
  2: `quintales = 0
mover("este")
cosechar()
quintales = quintales + 1
mover("este")
cosechar()
quintales = quintales + 1
mover("este")
cosechar()
quintales = quintales + 1
mover("este")
cosechar()
quintales = quintales + 1`,
  3: `for i in range(5):
    mover("este")
    if grano_maduro():
        cosechar()`,
  4: `for i in range(5):
    sembrar()
    mover("este")
sembrar()`,
  5: `def cosechar_hilera(direccion):
    cosechar()
    for i in range(3):
        mover(direccion)
        cosechar()

cosechar_hilera("este")
mover("sur")
cosechar_hilera("oeste")
mover("sur")
cosechar_hilera("este")`,
  6: `inventario = []
for i in range(6):
    inventario.append(grano_maduro())
    if i < 5:
        mover("este")`,
  7: `cuadrilla = [Trabajador(0), Trabajador(1)]
for t in cuadrilla:
    t.cosechar()
    for i in range(4):
        t.mover("este")
        t.cosechar()`,
  8: `class Sembrador(Trabajador):
    def jornada(self):
        for i in range(5):
            self.sembrar()
            self.regar()
            if i < 4:
                self.mover("este")

class Cortador(Trabajador):
    def jornada(self):
        for i in range(5):
            self.cosechar()
            if i < 4:
                self.mover("este")

Sembrador(0).jornada()
Cortador(1).jornada()`,
};

for (const [n, codigo] of Object.entries(SOLUCIONES)) {
  test(`nivel ${n}: la solución de referencia pasa`, async () => {
    const r = await ejecutar(codigo, nivel(n));
    assert.equal(r.error, null, JSON.stringify(r.error));
    assert.equal(r.exito, true, r.motivo);
  });
}

test("nivel 4: la solución produce 11 acciones con la línea de cada una", async () => {
  const r = await ejecutar(SOLUCIONES[4], nivel(4));
  assert.equal(r.acciones.length, 11);
  assert.deepEqual(r.acciones.slice(0, 2), [
    { tipo: "sembrar", linea: 2, quien: 0 },
    { tipo: "mover", dir: "este", linea: 3, quien: 0 },
  ]);
  assert.deepEqual(r.acciones.at(-1), { tipo: "sembrar", linea: 4, quien: 0 });
});

test("nivel 1: sembrar fuera de la casilla marcada no pasa", async () => {
  const r = await ejecutar(`mover("este")\nsembrar()`, nivel(1));
  assert.equal(r.error, null);
  assert.equal(r.exito, false);
  assert.match(r.motivo, /casilla marcada/);
});

test("nivel 2: la variable tiene que coincidir con lo cosechado", async () => {
  const r = await ejecutar(SOLUCIONES[2].replace("quintales = 0", "quintales = 1"), nivel(2));
  assert.equal(r.exito, false);
  assert.match(r.motivo, /quintales vale 5/);
});

test("nivel 3: posiciones escritas de memoria fallan en la variante", async () => {
  const deMemoria = `mover("este")
cosechar()
mover("este")
mover("este")
cosechar()
mover("este")
cosechar()`;
  const r = await ejecutar(deMemoria, nivel(3));
  assert.equal(r.error, null);
  assert.equal(r.exito, false);
  assert.match(r.motivo, /otra parecida/);
});

test("nivel 4: resolverlo sin ciclo se pasa del máximo de líneas", async () => {
  const largo = Array(5).fill(`sembrar()\nmover("este")`).join("\n") + "\nsembrar()";
  const r = await ejecutar(largo, nivel(4));
  assert.equal(r.error, null);
  assert.equal(r.exito, false);
  assert.match(r.motivo, /11 líneas y el máximo es 4/);
});

test("nivel 4: la trampa del borde choca con la cerca", async () => {
  const r = await ejecutar(`for i in range(6):\n    sembrar()\n    mover("este")`, nivel(4));
  assert.equal(r.error.tipo, "MovimientoInvalido");
  assert.equal(r.acciones.length, 11);
});

test("modo libre: un nivel sin verificador devuelve exito null", async () => {
  const libre = { ...nivel(4), verificador: undefined, maxLineas: null };
  const r = await ejecutar(`sembrar()`, libre);
  assert.equal(r.error, null);
  assert.equal(r.exito, null);
  assert.equal(r.acciones.length, 1);
});

// --- Contenido para enseñar (contrato v0.3): se revisa en todos los niveles que existan ---
const TODOS = readdirSync(new URL("../src/niveles/", import.meta.url))
  .filter((f) => /^nivel-\d+\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(new URL(`../src/niveles/${f}`, import.meta.url))));
const FICHAS = JSON.parse(readFileSync(new URL("../src/niveles/funciones.json", import.meta.url)));
const ROTO = new Set(["SyntaxError", "IndentationError", "ErrorInterno"]);

test("cada nivel trae lección, código inicial y resumen", () => {
  for (const n of TODOS) {
    assert.ok(n.leccion?.length >= 2, `nivel ${n.id}: la lección necesita al menos 2 pantallas`);
    for (const p of n.leccion) assert.ok(p.titulo && p.texto, `nivel ${n.id}: pantalla incompleta`);
    assert.equal(typeof n.codigoInicial, "string", `nivel ${n.id}: falta codigoInicial`);
    assert.ok(n.aprendiste, `nivel ${n.id}: falta aprendiste`);
  }
});

test("cada función de cada nivel tiene su ficha", () => {
  for (const n of TODOS) {
    for (const f of n.funciones) assert.ok(FICHAS[f]?.firma && FICHAS[f]?.ejemplo, `falta la ficha de ${f}`);
  }
});

test("los botones que escriben código solo están en los niveles 1 a 3", () => {
  for (const n of TODOS) {
    if (n.id <= 3) assert.ok(n.fragmentos.length > 0, `nivel ${n.id}: faltan botones`);
    else assert.deepEqual(n.fragmentos, [], `nivel ${n.id}: no debería tener botones`);
  }
});

test("el código inicial, los botones y los ejemplos de las lecciones son Python válido", async () => {
  for (const n of TODOS) {
    const libre = { ...n, verificador: undefined, maxLineas: null };
    const trozos = [n.codigoInicial, ...n.fragmentos.map((f) => f.codigo)];
    for (const codigo of trozos) {
      const r = await ejecutar(codigo, libre);
      assert.ok(!ROTO.has(r.error?.tipo), `nivel ${n.id}: ${JSON.stringify(codigo)} → ${r.error?.tipo}`);
    }
    // Los ejemplos de la lección solo se compilan: pueden usar variables de otro contexto.
    for (const p of n.leccion.filter((p) => p.codigo)) {
      const r = await ejecutar(`if False:\n${p.codigo.replace(/^/gm, "    ")}`, libre);
      assert.ok(!ROTO.has(r.error?.tipo), `nivel ${n.id}, lección "${p.titulo}": ${r.error?.mensaje}`);
    }
  }
});

test("contarLineas ignora vacías y comentarios", () => {
  assert.equal(contarLineas("# hola\n\nmover('este')\n   \n  sembrar()  # x\n"), 2);
});

test("nivel 5: cosechar todo sin def no basta", async () => {
  const sinDef = `for y in range(3):
    cosechar()
    for i in range(3):
        mover("este" if y % 2 == 0 else "oeste")
        cosechar()
    if y < 2:
        mover("sur")`;
  const r = await ejecutar(sinDef, nivel(5));
  assert.equal(r.exito, false);
  assert.match(r.motivo, /def/);
});

test("nivel 6: un inventario con otro orden no pasa", async () => {
  const r = await ejecutar(SOLUCIONES[6] + "\ninventario.reverse()", nivel(6));
  assert.equal(r.exito, false);
});

test("en POO, cada acción dice qué trabajador la hizo y la línea del estudiante", async () => {
  const r = await ejecutar(SOLUCIONES[7], nivel(7));
  assert.deepEqual(new Set(r.acciones.map((a) => a.quien)), new Set([0, 1]));
  assert.equal(r.acciones[0].linea, 3); // t.cosechar(), no una línea de la clase Trabajador
  assert.deepEqual(r.estadoFinal.trabajadores.map((t) => t.canasto), [5, 5]);
});

test("nivel 8: sin herencia no pasa", async () => {
  const r = await ejecutar(SOLUCIONES[8].replace("class Cortador(Trabajador):", "class Cortador:"), nivel(8));
  assert.equal(r.exito, false);
});
