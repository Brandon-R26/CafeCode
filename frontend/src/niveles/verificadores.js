// Verificadores: deciden si el estudiante superó el nivel.
//
// Cada uno recibe:
//   estado — estadoFinal (formato de docs/contrato.md)
//   ctx    — herramientas para revisar el programa del estudiante:
//              ctx.valor(nombre)                  valor de una variable global, ya en JS
//   nivel  — la definición del nivel
// y devuelve { exito, motivo }. `motivo` explica por qué no se superó (o null).

function celdas(estado) {
  const m = new Map();
  for (const c of estado.casillas) m.set(`${c.x},${c.y}`, c);
  return {
    en: (x, y) => m.get(`${x},${y}`) ?? { planta: null, maduro: false, seca: false },
    todas: estado.casillas,
  };
}

const ok = () => ({ exito: true, motivo: null });
const falla = (motivo) => ({ exito: false, motivo });

function quedanMaduros(estado) {
  return estado.casillas.filter((c) => c.planta && c.maduro).length;
}

function hileraCompleta(estado, nivel, y, condicion) {
  const c = celdas(estado);
  for (let x = 0; x < nivel.ancho; x++) if (!condicion(c.en(x, y))) return false;
  return true;
}

export const verificadores = {
  // Nivel 1 — secuencia
  primer_cafeto(estado, ctx, nivel) {
    const [m] = nivel.marcas;
    const plantas = estado.casillas.filter((c) => c.planta);
    if (!celdas(estado).en(m.x, m.y).planta) return falla("El cafeto tiene que quedar en la casilla marcada.");
    if (plantas.length > 1) return falla("Sembraste de más: solo va un cafeto, en la casilla marcada.");
    return ok();
  },

  // Nivel 2 — variables
  cuenta_cosecha(estado, ctx) {
    const pendientes = quedanMaduros(estado);
    if (pendientes > 0) return falla(`Todavía quedan ${pendientes} cafetos maduros sin cosechar.`);
    const q = ctx.valor("quintales");
    if (q === undefined) return falla("No encontré la variable quintales.");
    const real = estado.trabajadores[0].canasto;
    if (q !== real) return falla(`quintales vale ${q}, pero cosechaste ${real}.`);
    return ok();
  },

  // Nivel 3 — condicionales (con variantes)
  solo_lo_maduro(estado) {
    const pendientes = quedanMaduros(estado);
    if (pendientes > 0) return falla(`Te faltaron ${pendientes} cafetos maduros.`);
    return ok();
  },

  // Nivel 4 — ciclos (con maxLineas)
  primera_hilera(estado, ctx, nivel) {
    if (!hileraCompleta(estado, nivel, 0, (c) => c.planta)) {
      return falla("Hay casillas de la hilera sin cafeto.");
    }
    return ok();
  },
};
