// Reglas de progreso y granos. Recibe un cliente de transacción de `pg`.
import { ErrorHttp } from "./util/http.js";
import { costoDePista } from "./tutor/pistas.js";

/** El nivel 1 siempre está abierto; los demás requieren completar el anterior. */
export async function nivelDesbloqueado(c, usuarioId, nivelId) {
  const prev = await c.query("SELECT MAX(id) AS id FROM niveles WHERE id < $1", [nivelId]);
  const previoId = prev.rows[0].id;
  if (previoId === null) return true;
  const r = await c.query(
    "SELECT 1 FROM progreso WHERE usuario_id=$1 AND nivel_id=$2 AND completado",
    [usuarioId, previoId],
  );
  return r.rowCount > 0;
}

/** Suma (o resta, si es negativa) granos y deja el movimiento en la bitácora. */
async function ajustarGranos(c, usuarioId, cantidad, motivo, nivelId) {
  if (!cantidad) return;
  await c.query(
    "INSERT INTO movimientos_granos (usuario_id, cantidad, motivo, nivel_id) VALUES ($1,$2,$3,$4)",
    [usuarioId, cantidad, motivo, nivelId],
  );
  await c.query("UPDATE usuarios SET granos = granos + $2 WHERE id=$1", [usuarioId, cantidad]);
}

/** Textos de las pistas que el usuario ya desbloqueó en un nivel, en orden. */
export async function pistasDesbloqueadas(db, usuarioId, nivelId, pistasDelNivel) {
  const { rows } = await db.query(
    "SELECT indice FROM pistas_usadas WHERE usuario_id=$1 AND nivel_id=$2 ORDER BY indice", [usuarioId, nivelId]);
  return rows.map((r) => pistasDelNivel[r.indice]).filter(Boolean);
}

async function otorgarInsignias(c, usuarioId, codigos) {
  const nuevas = [];
  for (const codigo of codigos) {
    const r = await c.query(
      "INSERT INTO usuario_insignias (usuario_id, codigo) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING codigo",
      [usuarioId, codigo],
    );
    if (r.rowCount) nuevas.push(codigo);
  }
  return nuevas;
}

/**
 * Guarda el resultado de una ejecución. El verificador corre en el navegador (parte 2),
 * así que el backend confía en `exito` que reporta el cliente.
 */
export async function registrarResultado(db, usuarioId, nivelId, { exito, acciones, lineas, codigo }, { totalNiveles = 8 } = {}) {
  return db.transaccion(async (c) => {
    const nivel = (await c.query("SELECT id, granos FROM niveles WHERE id=$1", [nivelId])).rows[0];
    if (!nivel) throw new ErrorHttp(404, "Ese nivel no existe.");
    if (!(await nivelDesbloqueado(c, usuarioId, nivelId))) {
      throw new ErrorHttp(403, "Ese nivel todavía está bloqueado: completa el anterior.");
    }

    await c.query(
      "INSERT INTO progreso (usuario_id, nivel_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [usuarioId, nivelId],
    );
    const p = (await c.query(
      "SELECT * FROM progreso WHERE usuario_id=$1 AND nivel_id=$2 FOR UPDATE",
      [usuarioId, nivelId],
    )).rows[0];

    const primeraVez = exito && !p.completado;
    const mejora = exito && (p.mejor_acciones === null || acciones < p.mejor_acciones);

    await c.query(
      `UPDATE progreso SET intentos = intentos + 1,
         completado = completado OR $3,
         completado_en = CASE WHEN $4 THEN now() ELSE completado_en END,
         mejor_acciones = CASE WHEN $5 THEN $6 ELSE mejor_acciones END,
         mejor_lineas   = CASE WHEN $5 THEN $7 ELSE mejor_lineas END,
         mejor_codigo   = CASE WHEN $5 THEN $8 ELSE mejor_codigo END
       WHERE usuario_id=$1 AND nivel_id=$2`,
      [usuarioId, nivelId, exito, primeraVez, mejora, acciones, lineas, codigo],
    );

    let granosGanados = 0;
    let insigniasNuevas = [];
    if (primeraVez) {
      granosGanados = nivel.granos;
      await ajustarGranos(c, usuarioId, granosGanados, "nivel", nivelId);
      const completados = Number((await c.query(
        "SELECT COUNT(*) AS n FROM progreso WHERE usuario_id=$1 AND completado", [usuarioId])).rows[0].n);
      const sinPistas = (await c.query(
        "SELECT 1 FROM pistas_usadas WHERE usuario_id=$1 AND nivel_id=$2", [usuarioId, nivelId])).rowCount === 0;
      const ganadas = ["primer_cafeto"];
      if (sinPistas) ganadas.push("sin_pistas");
      if (completados >= 4) ganadas.push("mitad_camino");
      if (completados >= totalNiveles) ganadas.push("maestro_finca");
      insigniasNuevas = await otorgarInsignias(c, usuarioId, ganadas);
    }

    const saldo = (await c.query("SELECT granos FROM usuarios WHERE id=$1", [usuarioId])).rows[0].granos;
    return { completado: exito || p.completado, primeraVez, granosGanados, granos: saldo, mejoroMarca: mejora, insigniasNuevas };
  });
}

/** Desbloquea la siguiente pista del nivel (la primera es gratis). */
export async function comprarPista(db, usuarioId, nivelId) {
  return db.transaccion(async (c) => {
    const fila = (await c.query("SELECT pistas FROM niveles WHERE id=$1", [nivelId])).rows[0];
    if (!fila) throw new ErrorHttp(404, "Ese nivel no existe.");
    if (!(await nivelDesbloqueado(c, usuarioId, nivelId))) throw new ErrorHttp(403, "Ese nivel todavía está bloqueado.");

    // Bloquea al usuario para que dos peticiones simultáneas no compren la misma pista.
    const saldo = (await c.query("SELECT granos FROM usuarios WHERE id=$1 FOR UPDATE", [usuarioId])).rows[0].granos;
    const indice = (await c.query(
      "SELECT COUNT(*)::int AS n FROM pistas_usadas WHERE usuario_id=$1 AND nivel_id=$2", [usuarioId, nivelId])).rows[0].n;
    const pistas = fila.pistas;
    if (indice >= pistas.length) throw new ErrorHttp(409, "Ya desbloqueaste todas las pistas de este nivel.");

    const costo = costoDePista(indice);
    if (saldo < costo) throw new ErrorHttp(402, `Necesitas ${costo} granos para esta pista y tienes ${saldo}.`);

    await c.query("INSERT INTO pistas_usadas (usuario_id, nivel_id, indice, costo) VALUES ($1,$2,$3,$4)", [usuarioId, nivelId, indice, costo]);
    await ajustarGranos(c, usuarioId, -costo, "pista", nivelId);
    return { indice, pista: pistas[indice], costo, granos: saldo - costo, quedan: pistas.length - indice - 1 };
  });
}
