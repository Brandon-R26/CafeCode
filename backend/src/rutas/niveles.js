import express from "express";
import { asincrono, ErrorHttp, idDeRuta } from "../util/http.js";
import { pistasDesbloqueadas } from "../progreso.js";

export function rutasNiveles({ db, auth }) {
  const r = express.Router();

  // Lista para el mapa de niveles. Con token incluye bloqueado/completado.
  r.get("/", auth.autenticarOpcional, asincrono(async (req, res) => {
    const { rows } = await db.query(
      `SELECT n.id, n.titulo, n.concepto, n.granos, jsonb_array_length(n.pistas) AS "totalPistas",
              COALESCE(p.completado, false) AS completado
         FROM niveles n
         LEFT JOIN progreso p ON p.nivel_id = n.id AND p.usuario_id = $1
        ORDER BY n.id`, [req.usuarioId ?? null]);
    let anteriorCompletado = true; // el primer nivel siempre está abierto
    const niveles = rows.map((n) => {
      const desbloqueado = anteriorCompletado;
      anteriorCompletado = n.completado;
      return { ...n, completado: Boolean(req.usuarioId) && n.completado, desbloqueado: req.usuarioId ? desbloqueado : n.id === rows[0].id };
    });
    res.json(niveles);
  }));

  // Un nivel en el formato del contrato. `pistas` trae solo las que el usuario ya desbloqueó.
  r.get("/:id", auth.autenticarOpcional, asincrono(async (req, res) => {
    const id = idDeRuta(req.params.id);
    const { rows } = await db.query("SELECT * FROM niveles WHERE id=$1", [id]);
    if (!rows[0]) throw new ErrorHttp(404, "Ese nivel no existe.");
    const pistas = req.usuarioId ? await pistasDesbloqueadas(db, req.usuarioId, id, rows[0].pistas) : [];
    res.json({ ...rows[0].definicion, pistas, totalPistas: rows[0].pistas.length });
  }));

  return r;
}
