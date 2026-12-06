import express from "express";
import { asincrono } from "../util/http.js";

export function rutasGranos({ db, auth }) {
  const r = express.Router();
  r.get("/", auth.autenticar, asincrono(async (req, res) => {
    const u = await db.query("SELECT granos FROM usuarios WHERE id=$1", [req.usuarioId]);
    const m = await db.query(
      `SELECT cantidad, motivo, nivel_id AS "nivelId", creado_en AS "creadoEn"
         FROM movimientos_granos WHERE usuario_id=$1 ORDER BY creado_en DESC, id DESC LIMIT 50`, [req.usuarioId]);
    res.json({ granos: u.rows[0]?.granos ?? 0, movimientos: m.rows });
  }));
  return r;
}
