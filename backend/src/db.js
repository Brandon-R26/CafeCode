import pg from "pg";
import { readFile } from "node:fs/promises";

export function crearDb(databaseUrl) {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  return {
    query: (texto, params) => pool.query(texto, params),
    async transaccion(fn) {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        const r = await fn(c);
        await c.query("COMMIT");
        return r;
      } catch (e) {
        await c.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
    cerrar: () => pool.end(),
  };
}

// Crea las tablas (idempotente). La base puede tardar en estar lista: se reintenta.
export async function migrar(db, { intentos = 20, esperaMs = 1500 } = {}) {
  const sql = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
  for (let i = 1; ; i++) {
    try {
      await db.query(sql);
      return;
    } catch (e) {
      if (i >= intentos) throw e;
      console.log(`Base de datos no lista (${e.code ?? e.message}), reintento ${i}/${intentos}…`);
      await new Promise((r) => setTimeout(r, esperaMs));
    }
  }
}
