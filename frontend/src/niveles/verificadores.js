// Verificadores: deciden si el estudiante superó el nivel.
//
// Cada uno recibe:
//   estado — estadoFinal (formato de docs/contrato.md)
//   ctx    — herramientas para revisar el programa del estudiante:
//              ctx.valor(nombre)                  valor de una variable global, ya en JS
//              ctx.funcionesDefinidas()           nombres de las funciones hechas con def
//              ctx.esSubclaseDeTrabajador(nombre) ¿la clase hereda de Trabajador?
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

  // Nivel 5 — funciones
  jornada_completa(estado, ctx) {
    const pendientes = quedanMaduros(estado);
    if (pendientes > 0) return falla(`Todavía quedan ${pendientes} cafetos maduros sin cosechar.`);
    if (ctx.funcionesDefinidas().length === 0) {
      return falla("Cosechaste todo, pero este nivel pide definir una función con def.");
    }
    return ok();
  },

  // Nivel 6 — listas (con variantes). Nadie cosecha aquí, así que el estado final
  // tiene la misma madurez que el inicial.
  inventario(estado, ctx, nivel) {
    const inv = ctx.valor("inventario");
    if (!Array.isArray(inv)) return falla("No encontré la lista inventario.");
    const c = celdas(estado);
    const esperado = [];
    for (let x = 0; x < nivel.ancho; x++) esperado.push(Boolean(c.en(x, 0).maduro));
    if (inv.length !== esperado.length) {
      return falla(`inventario tiene ${inv.length} elementos y la hilera tiene ${esperado.length} cafetos.`);
    }
    const i = inv.findIndex((v, k) => v !== esperado[k]);
    if (i !== -1) return falla(`El elemento ${i} de inventario no coincide con el cafeto de esa casilla.`);
    return ok();
  },

  // Nivel 7 — clases y objetos
  cuadrilla(estado, ctx, nivel) {
    const pendientes = quedanMaduros(estado);
    if (pendientes > 0) return falla(`Todavía quedan ${pendientes} cafetos maduros sin cosechar.`);
    const flojo = estado.trabajadores.findIndex((t) => t.canasto !== nivel.ancho);
    if (flojo !== -1) return falla(`Cada trabajador tiene que cosechar su propia hilera; revisa al trabajador ${flojo}.`);
    return ok();
  },

  // Nivel 8 — herencia
  especialistas(estado, ctx, nivel) {
    for (const nombre of ["Sembrador", "Cortador"]) {
      if (!ctx.esSubclaseDeTrabajador(nombre)) return falla(`Falta la clase ${nombre}, que debe heredar de Trabajador.`);
    }
    if (!hileraCompleta(estado, nivel, 0, (c) => c.planta && !c.seca)) {
      return falla("La hilera 0 tiene que quedar sembrada y regada.");
    }
    if (!hileraCompleta(estado, nivel, 1, (c) => c.planta && !c.maduro)) {
      return falla("La hilera 1 tiene que quedar cosechada.");
    }
    return ok();
  },
};
