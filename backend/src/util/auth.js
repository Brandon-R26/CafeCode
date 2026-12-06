// Contraseñas con scrypt y tokens HS256 (formato JWT) usando solo `node:crypto`.
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from "node:crypto";

export function hashPassword(password) {
  const sal = randomBytes(16);
  const hash = scryptSync(password, sal, 64);
  return `scrypt$${sal.toString("hex")}$${hash.toString("hex")}`;
}

export function verificarPassword(password, guardado) {
  const [alg, salHex, hashHex] = String(guardado).split("$");
  if (alg !== "scrypt" || !salHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, "hex");
  const real = scryptSync(password, Buffer.from(salHex, "hex"), esperado.length);
  return timingSafeEqual(real, esperado);
}

const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const firmar = (datos, secreto) => createHmac("sha256", secreto).update(datos).digest("base64url");

export function crearToken(payload, secreto, { duracionSeg = 7 * 24 * 3600, ahora = Date.now() } = {}) {
  const cuerpo = { ...payload, iat: Math.floor(ahora / 1000), exp: Math.floor(ahora / 1000) + duracionSeg };
  const datos = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(cuerpo)}`;
  return `${datos}.${firmar(datos, secreto)}`;
}

/** Devuelve el payload si el token es válido y no ha vencido; si no, null. */
export function verificarToken(token, secreto, { ahora = Date.now() } = {}) {
  const partes = String(token ?? "").split(".");
  if (partes.length !== 3) return null;
  const [h, p, firma] = partes;
  const esperada = Buffer.from(firmar(`${h}.${p}`, secreto));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
  try {
    if (JSON.parse(Buffer.from(h, "base64url")).alg !== "HS256") return null;
    const payload = JSON.parse(Buffer.from(p, "base64url"));
    if (typeof payload.exp !== "number" || payload.exp * 1000 < ahora) return null;
    return payload;
  } catch {
    return null;
  }
}

// Middlewares de Express. `autenticar` exige token; `autenticarOpcional` lo lee si viene.
export function crearMiddlewaresAuth(secreto) {
  const leer = (req) => {
    const m = /^Bearer (.+)$/.exec(req.get("authorization") ?? "");
    return m ? verificarToken(m[1], secreto) : null;
  };
  return {
    autenticar(req, res, next) {
      const payload = leer(req);
      if (!payload) return res.status(401).json({ error: "No autenticado: falta el token o venció." });
      req.usuarioId = payload.sub;
      next();
    },
    autenticarOpcional(req, _res, next) {
      const payload = leer(req);
      if (payload) req.usuarioId = payload.sub;
      next();
    },
  };
}
