// Carga los niveles (JSON que escribe la parte 2) y las pistas (parte 3) en la base.
// Idempotente: se corre en cada arranque.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pistasDe } from "./tutor/pistas.js";

export async function sembrarNiveles(db, dir, log = console) {
  let archivos;
  try {
    archivos = (await readdir(dir)).filter((f) => /^nivel-\d+\.json$/.test(f)).sort();
  } catch {
    log.warn(`No pude leer los niveles en ${dir}; /niveles quedará con lo que ya haya en la base.`);
    return 0;
  }
  let cargados = 0;
  for (const archivo of archivos) {
    const nivel = JSON.parse(await readFile(join(dir, archivo), "utf8"));
    const { pistas: _ignoradas, ...definicion } = nivel; // las pistas las sirve la parte 3
    await db.query(
      `INSERT INTO niveles (id, titulo, concepto, granos, definicion, pistas)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO UPDATE SET titulo = EXCLUDED.titulo, concepto = EXCLUDED.concepto,
         granos = EXCLUDED.granos, definicion = EXCLUDED.definicion, pistas = EXCLUDED.pistas`,
      [nivel.id, nivel.titulo, nivel.concepto, nivel.granos ?? 0, JSON.stringify(definicion), JSON.stringify(pistasDe(nivel.id))],
    );
    cargados++;
  }
  log.log(`Niveles cargados: ${cargados} (de ${dir})`);
  return cargados;
}
