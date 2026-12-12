// Utilidades pequeñas para las rutas.
export const asincrono = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export class ErrorHttp extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

export function entero(valor, { min = 0, max = Number.MAX_SAFE_INTEGER, nombre = "valor" } = {}) {
  if (!Number.isInteger(valor) || valor < min || valor > max) {
    throw new ErrorHttp(400, `${nombre} debe ser un entero entre ${min} y ${max}.`);
  }
  return valor;
}

/** Valida un `nivelId` recibido en el cuerpo de una petición. */
export const nivelIdDe = (valor) => entero(valor, { min: 1, nombre: "nivelId" });

export function idDeRuta(texto, nombre = "id") {
  const n = Number(texto);
  if (!Number.isInteger(n) || n < 1) throw new ErrorHttp(400, `${nombre} no es válido.`);
  return n;
}

// Limitador en memoria: suficiente para una sola instancia de la API.
export function limitador({ max, ventanaMs, clave = (req) => req.usuarioId ?? req.ip }) {
  const usos = new Map();
  return (req, res, next) => {
    const ahora = Date.now();
    const k = String(clave(req));
    const recientes = (usos.get(k) ?? []).filter((t) => ahora - t < ventanaMs);
    if (recientes.length >= max) {
      res.set("Retry-After", String(Math.ceil((ventanaMs - (ahora - recientes[0])) / 1000)));
      return res.status(429).json({ error: "Demasiadas solicitudes. Espera un momento." });
    }
    recientes.push(ahora);
    usos.set(k, recientes);
    next();
  };
}
