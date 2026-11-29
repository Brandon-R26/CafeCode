// Carga Skulpt en Node como lo hace el navegador: como script clásico, no como módulo.
// Con require() se rompe en cuanto frontend/package.json tiene "type": "module"
// (Node lo trata como módulo ES y Skulpt no encuentra `window`).
import { readFileSync } from "node:fs";
import vm from "node:vm";

for (const archivo of ["skulpt.min.js", "skulpt-stdlib.js"]) {
  const codigo = readFileSync(new URL(`../public/vendor/skulpt/${archivo}`, import.meta.url), "utf-8");
  vm.runInThisContext(codigo, { filename: archivo });
}
