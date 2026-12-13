// Cliente de la API (backend/, parte 3). En desarrollo Vite redirige /api al backend (vite.config.js).
const BASE = import.meta.env.VITE_API_URL ?? "/api";
const CLAVE = "cafecode.sesion";

export const sesionGuardada = () => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE));
  } catch {
    return null;
  }
};
export const guardarSesion = (s) => (s ? localStorage.setItem(CLAVE, JSON.stringify(s)) : localStorage.removeItem(CLAVE));

export class ErrorApi extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

async function pedir(ruta, { metodo = "GET", cuerpo } = {}) {
  const token = sesionGuardada()?.token;
  let res;
  try {
    res = await fetch(BASE + ruta, {
      method: metodo,
      headers: { ...(cuerpo && { "Content-Type": "application/json" }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: cuerpo && JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorApi(0, "No se pudo conectar con el servidor. ¿Está corriendo el backend?");
  }
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new ErrorApi(res.status, datos.error ?? `Error ${res.status}`);
  return datos;
}

export const registrar = (nombre, email, password) => pedir("/usuarios", { metodo: "POST", cuerpo: { nombre, email, password } });
export const entrar = (email, password) => pedir("/usuarios/login", { metodo: "POST", cuerpo: { email, password } });
export const yo = () => pedir("/usuarios/me");
export const progreso = (id) => pedir(`/usuarios/${id}/progreso`);
export const reportar = (id, datos) => pedir(`/usuarios/${id}/progreso`, { metodo: "POST", cuerpo: datos });
export const nivel = (id) => pedir(`/niveles/${id}`);
export const pista = (nivelId) => pedir("/tutor/pista", { metodo: "POST", cuerpo: { nivelId } });
export const tutor = (datos) => pedir("/tutor/consulta", { metodo: "POST", cuerpo: datos });
export const ranking = () => pedir("/ranking?limite=10");
