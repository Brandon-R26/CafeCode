import { cargarConfig } from "./config.js";
import { crearDb, migrar } from "./db.js";
import { sembrarNiveles } from "./seed.js";
import { configuracionDesdeEntorno } from "./tutor/llm.js";
import { crearApp } from "./app.js";

const config = cargarConfig();
const db = crearDb(config.databaseUrl);
await migrar(db);
await sembrarNiveles(db, config.nivelesDir);

const llmConfig = configuracionDesdeEntorno();
console.log(llmConfig ? `Tutor de IA: ${llmConfig.proveedor} (${llmConfig.modelo})` : "Tutor de IA: sin proveedor, usando solo pistas y diccionario de errores.");

const servidor = crearApp({ db, config, llmConfig }).listen(config.puerto, () =>
  console.log(`CafeCode API en http://localhost:${config.puerto}  ·  Swagger: /api/docs`));

for (const senal of ["SIGINT", "SIGTERM"]) {
  process.on(senal, () => servidor.close(async () => { await db.cerrar(); process.exit(0); }));
}
