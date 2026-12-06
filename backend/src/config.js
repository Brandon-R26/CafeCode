// Toda la configuración sale de variables de entorno (ver .env.example).
export function cargarConfig(env = process.env) {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 16) {
    throw new Error("Falta JWT_SECRET en el .env (mínimo 16 caracteres).");
  }
  return {
    puerto: Number(env.PORT ?? 3000),
    databaseUrl: env.DATABASE_URL ?? "postgres://cafecode:cafecode@localhost:5432/cafecode",
    jwtSecret,
    corsOrigin: env.CORS_ORIGIN ?? "http://localhost:5173",
    nivelesDir: env.NIVELES_DIR ?? new URL("../../frontend/src/niveles", import.meta.url).pathname,
    totalNiveles: Number(env.TOTAL_NIVELES ?? 8),
  };
}
