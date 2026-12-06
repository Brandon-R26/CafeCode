import express from "express";
import { asincrono, ErrorHttp, limitador, entero, idDeRuta } from "../util/http.js";
import { registrarResultado } from "../progreso.js";
import { hashPassword, verificarPassword, crearToken } from "../util/auth.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publico = (u) => ({ id: u.id, nombre: u.nombre, email: u.email, granos: u.granos, creadoEn: u.creado_en });

export function rutasUsuarios({ db, config, auth }) {
  const r = express.Router();
  const limiteAuth = limitador({ max: 10, ventanaMs: 60_000, clave: (req) => req.ip });
  const emitir = (u) => crearToken({ sub: u.id }, config.jwtSecret);

  r.post("/", limiteAuth, asincrono(async (req, res) => {
    const { nombre, email, password } = req.body ?? {};
    if (typeof nombre !== "string" || nombre.trim().length < 2 || nombre.trim().length > 40) {
      throw new ErrorHttp(400, "El nombre debe tener entre 2 y 40 caracteres.");
    }
    if (typeof email !== "string" || !EMAIL.test(email) || email.length > 120) throw new ErrorHttp(400, "El correo no es válido.");
    if (typeof password !== "string" || password.length < 6 || password.length > 100) {
      throw new ErrorHttp(400, "La contraseña debe tener entre 6 y 100 caracteres.");
    }
    try {
      const { rows } = await db.query(
        "INSERT INTO usuarios (nombre, email, password_hash) VALUES ($1,$2,$3) RETURNING *",
        [nombre.trim(), email.trim(), hashPassword(password)],
      );
      res.status(201).json({ usuario: publico(rows[0]), token: emitir(rows[0]) });
    } catch (e) {
      if (e.code === "23505") throw new ErrorHttp(409, "Ya existe un usuario con ese nombre o correo.");
      throw e;
    }
  }));

  r.post("/login", limiteAuth, asincrono(async (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== "string" || typeof password !== "string") throw new ErrorHttp(400, "Faltan el correo o la contraseña.");
    const { rows } = await db.query("SELECT * FROM usuarios WHERE lower(email) = lower($1)", [email.trim()]);
    // Mismo mensaje exista o no el correo, para no revelar qué cuentas hay.
    if (!rows[0] || !verificarPassword(password, rows[0].password_hash)) throw new ErrorHttp(401, "Correo o contraseña incorrectos.");
    res.json({ usuario: publico(rows[0]), token: emitir(rows[0]) });
  }));

  r.get("/me", auth.autenticar, asincrono(async (req, res) => {
    const { rows } = await db.query("SELECT * FROM usuarios WHERE id=$1", [req.usuarioId]);
    if (!rows[0]) throw new ErrorHttp(401, "El usuario ya no existe.");
    const ins = await db.query(
      `SELECT i.codigo, i.nombre, i.descripcion, ui.obtenida_en AS "obtenidaEn"
         FROM usuario_insignias ui JOIN insignias i USING (codigo)
        WHERE ui.usuario_id=$1 ORDER BY ui.obtenida_en`, [req.usuarioId]);
    res.json({ ...publico(rows[0]), insignias: ins.rows });
  }));

  // Perfil de un estudiante y sus granos. El correo solo lo ve el dueño de la cuenta.
  r.get("/:id", auth.autenticar, asincrono(async (req, res) => {
    const id = idDeRuta(req.params.id);
    const { rows } = await db.query("SELECT * FROM usuarios WHERE id=$1", [id]);
    if (!rows[0]) throw new ErrorHttp(404, "Ese usuario no existe.");
    const u = publico(rows[0]);
    if (id !== req.usuarioId) delete u.email;
    res.json(u);
  }));

  // Solo el dueño de la cuenta ve o cambia su progreso.
  const propio = (req) => {
    const id = idDeRuta(req.params.id);
    if (id !== req.usuarioId) throw new ErrorHttp(403, "Solo puedes ver o cambiar tu propio progreso.");
    return id;
  };

  r.get("/:id/progreso", auth.autenticar, asincrono(async (req, res) => {
    const id = propio(req);
    const { rows } = await db.query(
      `SELECT nivel_id AS "nivelId", completado, intentos, mejor_acciones AS "mejorAcciones",
              mejor_lineas AS "mejorLineas", completado_en AS "completadoEn"
         FROM progreso WHERE usuario_id=$1 ORDER BY nivel_id`, [id]);
    res.json(rows);
  }));

  // Registra que el estudiante superó (o intentó) un nivel; suma los granos la primera vez.
  r.post("/:id/progreso", auth.autenticar, asincrono(async (req, res) => {
    const id = propio(req);
    const { nivelId, exito = true, acciones, lineas, codigo } = req.body ?? {};
    if (!Number.isInteger(nivelId) || nivelId < 1) throw new ErrorHttp(400, "`nivelId` debe ser un entero positivo.");
    if (typeof exito !== "boolean") throw new ErrorHttp(400, "`exito` debe ser true o false.");
    const datos = {
      exito,
      acciones: entero(acciones ?? 0, { min: 0, max: 1000, nombre: "acciones" }),
      lineas: entero(lineas ?? 0, { min: 0, max: 1000, nombre: "lineas" }),
      codigo: typeof codigo === "string" ? codigo.slice(0, 4000) : null,
    };
    res.json(await registrarResultado(db, id, nivelId, datos, { totalNiveles: config.totalNiveles }));
  }));

  return r;
}
