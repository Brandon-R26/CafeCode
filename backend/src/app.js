import express from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";
import { openapi } from "./openapi.js";
import { crearMiddlewaresAuth } from "./util/auth.js";
import { ErrorHttp } from "./util/http.js";
import { rutasUsuarios } from "./rutas/usuarios.js";
import { rutasNiveles } from "./rutas/niveles.js";
import { rutasGranos } from "./rutas/granos.js";
import { rutasRanking } from "./rutas/ranking.js";
import { rutasTutor } from "./rutas/tutor.js";

export function crearApp({ db, config, llmConfig = null, fetchImpl }) {
  const app = express();
  const auth = crearMiddlewaresAuth(config.jwtSecret);
  const deps = { db, config, auth, llmConfig, fetchImpl };

  app.use(cors({ origin: config.corsOrigin.split(",").map((o) => o.trim()) }));
  app.use(express.json({ limit: "50kb" }));

  const api = express.Router();
  api.get("/salud", async (_req, res) => {
    try {
      await db.query("SELECT 1");
      res.json({ estado: "ok" });
    } catch {
      res.status(503).json({ error: "Base de datos no disponible." });
    }
  });
  api.use("/usuarios", rutasUsuarios(deps));
  api.use("/niveles", rutasNiveles(deps));
  api.use("/granos", rutasGranos(deps));
  api.use("/ranking", rutasRanking(deps));
  api.use("/tutor", rutasTutor(deps));
  api.get("/docs.json", (_req, res) => res.json(openapi));
  api.use("/docs", swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: "CafeCode API" }));
  app.use("/api", api);
  app.get("/", (_req, res) => res.redirect("/api/docs"));

  app.use("/api", (_req, res) => res.status(404).json({ error: "Ruta no encontrada." }));
  // eslint-disable-next-line no-unused-vars
  app.use((e, _req, res, _next) => {
    if (e instanceof ErrorHttp) return res.status(e.estado).json({ error: e.message });
    if (e?.type === "entity.parse.failed") return res.status(400).json({ error: "El cuerpo no es JSON válido." });
    if (e?.type === "entity.too.large") return res.status(413).json({ error: "El cuerpo es demasiado grande." });
    console.error(e);
    res.status(500).json({ error: "Error interno del servidor." });
  });
  return app;
}
