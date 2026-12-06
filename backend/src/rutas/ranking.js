import express from "express";
import { asincrono } from "../util/http.js";

export function rutasRanking({ db }) {
  const r = express.Router();
  r.get("/", asincrono(async (req, res) => {
    const limite = Math.min(Math.max(parseInt(req.query.limite, 10) || 20, 1), 100);
    const { rows } = await db.query(
      `SELECT usuario_id AS "usuarioId", nombre,
              niveles_completados::int AS "nivelesCompletados",
              acciones_totales AS "accionesTotales", granos_ganados AS "granosGanados"
         FROM vista_ranking
        WHERE niveles_completados > 0
        ORDER BY niveles_completados DESC, acciones_totales ASC, granos_ganados DESC, usuario_id ASC
        LIMIT $1`, [limite]);
    res.json(rows.map((f, i) => ({ puesto: i + 1, ...f })));
  }));
  return r;
}
