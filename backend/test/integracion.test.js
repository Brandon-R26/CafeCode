// Prueba de integración contra una base real y el servidor HTTP real.
// Se salta sola si no hay base de datos de prueba:
//   TEST_DATABASE_URL=postgres://usuario:clave@localhost:5432/cafecode_test npm test
// ¡Vacía las tablas de esa base! Usa una base de pruebas, no la de verdad.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const URL_DB = process.env.TEST_DATABASE_URL;
const saltar = URL_DB ? false : "define TEST_DATABASE_URL para correr la integración";

let db, servidor, base;
const config = {
  puerto: 0, jwtSecret: "secreto-de-pruebas-1234567890", corsOrigin: "http://localhost:5173", totalNiveles: 8,
  nivelesDir: new URL("../../frontend/src/niveles", import.meta.url).pathname,
};

async function api(metodo, ruta, { cuerpo, token } = {}) {
  const r = await fetch(`${base}/api${ruta}`, {
    method: metodo,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return { estado: r.status, datos: await r.json().catch(() => null) };
}

before(async () => {
  if (saltar) return;
  // Import dinámico: sin base de pruebas no hace falta tener instaladas las dependencias.
  const { crearApp } = await import("../src/app.js");
  const { crearDb, migrar } = await import("../src/db.js");
  const { sembrarNiveles } = await import("../src/seed.js");
  db = crearDb(URL_DB);
  await migrar(db);
  await db.query("TRUNCATE usuarios, niveles, progreso, movimientos_granos, pistas_usadas, usuario_insignias RESTART IDENTITY CASCADE");
  await sembrarNiveles(db, config.nivelesDir, { log() {}, warn() {} });
  servidor = crearApp({ db, config, llmConfig: null }).listen(0);
  await new Promise((r) => servidor.once("listening", r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  if (saltar) return;
  await new Promise((r) => servidor.close(r));
  await db.cerrar();
});

test("flujo completo de un estudiante", { skip: saltar }, async () => {
  // registro y login
  let r = await api("POST", "/usuarios", { cuerpo: { nombre: "ana", email: "ana@correo.com", password: "secreto123" } });
  assert.equal(r.estado, 201);
  const token = r.datos.token;
  assert.equal((await api("POST", "/usuarios", { cuerpo: { nombre: "ANA", email: "otro@correo.com", password: "secreto123" } })).estado, 409);
  assert.equal((await api("POST", "/usuarios", { cuerpo: { nombre: "x", email: "mal", password: "1" } })).estado, 400);
  assert.equal((await api("POST", "/usuarios/login", { cuerpo: { email: "ana@correo.com", password: "mala" } })).estado, 401);
  r = await api("POST", "/usuarios/login", { cuerpo: { email: "ANA@correo.com", password: "secreto123" } });
  assert.equal(r.estado, 200);

  // rutas protegidas
  assert.equal((await api("GET", "/usuarios/1/progreso")).estado, 401);
  assert.equal((await api("GET", "/usuarios/me", { token })).datos.granos, 0);
  const miId = r.datos.usuario.id;
  assert.equal((await api("GET", `/usuarios/${miId}`, { token })).datos.email, "ana@correo.com");
  assert.equal((await api("GET", "/usuarios/9999", { token })).estado, 404);
  assert.equal((await api("GET", `/usuarios/${miId + 1}/progreso`, { token })).estado, 403);

  // niveles: lista y detalle en el formato del contrato
  r = await api("GET", "/niveles", { token });
  assert.equal(r.datos.length, 8);
  assert.deepEqual(r.datos.map((n) => n.desbloqueado), [true, false, false, false, false, false, false, false]);
  r = await api("GET", "/niveles/1", { token });
  assert.equal(r.datos.id, 1);
  assert.equal(r.datos.totalPistas, 4);
  assert.deepEqual(r.datos.pistas, []);
  assert.equal((await api("GET", "/niveles/99")).estado, 404);

  // el nivel 2 está bloqueado
  const resultado = (n, c) => api("POST", `/usuarios/${miId}/progreso`, { token, cuerpo: { nivelId: n, ...c } });
  assert.equal((await resultado(2, { exito: true, acciones: 8, lineas: 8 })).estado, 403);
  assert.equal((await resultado(1, { exito: "si" })).estado, 400);

  // un intento fallido no da granos; el exitoso sí, y solo una vez
  r = await resultado(1, { exito: false, acciones: 2, lineas: 2 });
  assert.equal(r.datos.granosGanados, 0);
  r = await resultado(1, { exito: true, acciones: 4, lineas: 4, codigo: "mover('este')" });
  assert.equal(r.estado, 200);
  assert.equal(r.datos.primeraVez, true);
  assert.equal(r.datos.granosGanados, 10);
  assert.equal(r.datos.granos, 10);
  assert.ok(r.datos.insigniasNuevas.includes("primer_cafeto"));
  assert.ok(r.datos.insigniasNuevas.includes("sin_pistas"));
  r = await resultado(1, { exito: true, acciones: 3, lineas: 3 });
  assert.equal(r.datos.primeraVez, false);
  assert.equal(r.datos.granosGanados, 0);
  assert.equal(r.datos.mejoroMarca, true);
  assert.equal(r.datos.granos, 10);

  r = await api("GET", `/usuarios/${miId}/progreso`, { token });
  assert.equal(r.datos.length, 1);
  assert.equal(r.datos[0].nivelId, 1);
  assert.equal(r.datos[0].mejorAcciones, 3);

  // el nivel 2 se desbloquea
  r = await api("GET", "/niveles", { token });
  assert.equal(r.datos[0].completado, true);
  assert.equal(r.datos[1].desbloqueado, true);

  // pistas: la primera es gratis, la segunda cuesta granos
  r = await api("POST", "/tutor/pista", { token, cuerpo: { nivelId: 2 } });
  assert.equal(r.estado, 200);
  assert.equal(r.datos.costo, 0);
  assert.equal(r.datos.granos, 10);
  r = await api("POST", "/tutor/pista", { token, cuerpo: { nivelId: 2 } });
  assert.equal(r.datos.costo, 2);
  assert.equal(r.datos.granos, 8);
  assert.equal((await api("GET", "/niveles/2", { token })).datos.pistas.length, 2);
  assert.equal((await api("POST", "/tutor/pista", { token, cuerpo: { nivelId: 3 } })).estado, 403);
  assert.equal((await api("POST", "/tutor/pista", { token, cuerpo: { nivelId: "2" } })).estado, 400);

  // tutor sin LLM: respaldo con el diccionario de errores
  r = await api("POST", "/tutor/consulta", { token, cuerpo: {
    nivelId: 1, codigo: "sembar()", error: { tipo: "NameError", linea: 1, mensaje: "name 'sembar' is not defined" } } });
  assert.equal(r.estado, 200);
  assert.equal(r.datos.fuente, "respaldo");
  assert.match(r.datos.mensaje, /sembrar/);

  // granos y ranking
  r = await api("GET", "/granos", { token });
  assert.equal(r.datos.granos, 8);
  assert.deepEqual(r.datos.movimientos.map((m) => m.cantidad).sort((a, b) => a - b), [-2, 10]);
  r = await api("GET", "/ranking");
  assert.equal(r.datos[0].nombre, "ana");
  assert.equal(r.datos[0].puesto, 1);
  assert.equal(r.datos[0].nivelesCompletados, 1);
  assert.equal(r.datos[0].accionesTotales, 3);

  // salud y docs
  assert.equal((await api("GET", "/salud")).estado, 200);
  assert.equal((await api("GET", "/docs.json")).datos.openapi, "3.0.3");
});
