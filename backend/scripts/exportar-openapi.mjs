// Genera docs/openapi.yaml a partir de la especificación que sirve Swagger (src/openapi.js).
//   node backend/scripts/exportar-openapi.mjs
import { writeFile } from "node:fs/promises";
import { openapi } from "../src/openapi.js";

const SIMPLE = /^[A-Za-z_][A-Za-z0-9_/.-]*$/;
const esc = (s) => (SIMPLE.test(s) && !/^(true|false|null|yes|no|on|off)$/i.test(s) ? s : JSON.stringify(s));

function yaml(v, sangria = 0) {
  const pad = "  ".repeat(sangria);
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    return v.map((x) => {
      const t = yaml(x, sangria + 1);
      return typeof x === "object" && x !== null && !(Array.isArray(x) && !x.length) && !(Object.keys(x).length === 0)
        ? `${pad}- ${t.trimStart()}` : `${pad}- ${t}`;
    }).join("\n");
  }
  if (v && typeof v === "object") {
    const claves = Object.keys(v);
    if (!claves.length) return "{}";
    return claves.map((k) => {
      const x = v[k];
      const clave = esc(String(k));
      if (x && typeof x === "object" && Object.keys(x).length) return `${pad}${clave}:\n${yaml(x, sangria + 1)}`;
      return `${pad}${clave}: ${yaml(x, sangria + 1)}`;
    }).join("\n");
  }
  if (typeof v === "string") return v.includes("\n") ? JSON.stringify(v) : esc(v);
  return String(v);
}

const salida = new URL("../../docs/openapi.yaml", import.meta.url);
await writeFile(salida, `# Generado con backend/scripts/exportar-openapi.mjs; no editar a mano.\n${yaml(openapi)}\n`);
console.log("Escrito docs/openapi.yaml");
