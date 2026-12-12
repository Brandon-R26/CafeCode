import express from "express";
import { asincrono, ErrorHttp, limitador, nivelIdDe } from "../util/http.js";
import { consultarTutor, MAX_CODIGO, MAX_PREGUNTA } from "../tutor/tutor.js";
import { comprarPista, pistasDesbloqueadas } from "../progreso.js";

export function rutasTutor({ db, auth, llmConfig, fetchImpl }) {
  const r = express.Router();
  r.use(auth.autenticar);
  // Protege la cuota gratuita del proveedor: 10 consultas por minuto por usuario.
  const limite = limitador({ max: 10, ventanaMs: 60_000 });

  r.post("/consulta", limite, asincrono(async (req, res) => {
    const { codigo, error, pregunta } = req.body ?? {};
    const nivelId = nivelIdDe(req.body?.nivelId);
    if (codigo !== undefined && (typeof codigo !== "string" || codigo.length > MAX_CODIGO)) {
      throw new ErrorHttp(400, `\`codigo\` debe ser texto de máximo ${MAX_CODIGO} caracteres.`);
    }
    if (pregunta !== undefined && (typeof pregunta !== "string" || pregunta.length > MAX_PREGUNTA)) {
      throw new ErrorHttp(400, `\`pregunta\` debe ser texto de máximo ${MAX_PREGUNTA} caracteres.`);
    }
    if (error != null && typeof error !== "object") throw new ErrorHttp(400, "`error` debe tener el formato del contrato.");

    const { rows } = await db.query("SELECT id, titulo, concepto, definicion, pistas FROM niveles WHERE id=$1", [nivelId]);
    if (!rows[0]) throw new ErrorHttp(404, "Ese nivel no existe.");
    const desbloqueadas = await pistasDesbloqueadas(db, req.usuarioId, nivelId, rows[0].pistas);

    res.json(await consultarTutor(
      { nivel: rows[0], codigo, error: error ?? null, pregunta, pistasDesbloqueadas: desbloqueadas },
      { config: llmConfig, fetchImpl },
    ));
  }));

  r.post("/pista", asincrono(async (req, res) => {
    res.json(await comprarPista(db, req.usuarioId, nivelIdDe(req.body?.nivelId)));
  }));

  return r;
}
