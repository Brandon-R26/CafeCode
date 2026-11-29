// Ejecuta el código Python del estudiante con Skulpt sobre la simulación de la finca
// y devuelve el resultado en el formato de docs/contrato.md.
//
// Requiere Skulpt cargado como global `Sk` (skulpt.min.js + skulpt-stdlib.js).

import * as F from "./finca.js";

export const LIMITE_MS = 2000;
export const MAX_ACCIONES = 1000;

const ARCHIVO_ESTUDIANTE = "estudiante";

// Todo lo que la finca puede poner a disposición del estudiante.
const NOMBRES_FINCA = [
  "mover", "sembrar", "regar", "cosechar",
  "tierra_seca", "grano_maduro", "posicion", "canasto",
];

function sk() {
  const S = globalThis.Sk;
  if (!S) throw new Error("Skulpt no está cargado: falta skulpt.min.js");
  return S;
}

function aEntero(Sk, valor, nombre) {
  if (valor === undefined) return 0;
  const n = Sk.ffi.remapToJs(valor);
  if (!Number.isInteger(n)) throw new Sk.builtin.TypeError(`${nombre} debe ser un número entero`);
  return n;
}

// Registra en Sk.builtins las funciones de la finca que el nivel permite.
function instalarFunciones(Sk, corrida, permitidas) {
  for (const n of NOMBRES_FINCA) delete Sk.builtins[n];

  const { finca, acciones } = corrida;

  // Envuelve una regla de la finca: convierte ErrorFinca en error de Python.
  const conRegla = (fn) => {
    try {
      return fn();
    } catch (e) {
      if (e instanceof F.ErrorFinca) {
        corrida.errorPropio = { tipo: "MovimientoInvalido", mensaje: e.message };
        throw new Sk.builtin.RuntimeError(e.message);
      }
      throw e;
    }
  };

  const registrar = (tipo, extra, quien) => {
    acciones.push({ tipo, ...extra, linea: corrida.linea, quien });
    if (acciones.length > MAX_ACCIONES) {
      corrida.errorPropio = {
        tipo: "LimiteDeTiempo",
        mensaje: `el programa hizo más de ${MAX_ACCIONES} acciones; ¿hay un ciclo que nunca termina?`,
      };
      throw new Sk.builtin.RuntimeError(corrida.errorPropio.mensaje);
    }
  };

  const funciones = {
    mover: new Sk.builtin.func(function (direccion, quien) {
      const dir = direccion === undefined ? undefined : Sk.ffi.remapToJs(direccion);
      const q = aEntero(Sk, quien, "el número de trabajador");
      conRegla(() => F.mover(finca, dir, q));
      registrar("mover", { dir }, q);
      return Sk.builtin.none.none$;
    }),
    sembrar: new Sk.builtin.func(function (quien) {
      const q = aEntero(Sk, quien, "el número de trabajador");
      conRegla(() => F.sembrar(finca, q));
      registrar("sembrar", {}, q);
      return Sk.builtin.none.none$;
    }),
    regar: new Sk.builtin.func(function (quien) {
      const q = aEntero(Sk, quien, "el número de trabajador");
      conRegla(() => F.regar(finca, q));
      registrar("regar", {}, q);
      return Sk.builtin.none.none$;
    }),
    cosechar: new Sk.builtin.func(function (quien) {
      const q = aEntero(Sk, quien, "el número de trabajador");
      conRegla(() => F.cosechar(finca, q));
      registrar("cosechar", {}, q);
      return Sk.builtin.none.none$;
    }),
    tierra_seca: new Sk.builtin.func(function (quien) {
      const q = aEntero(Sk, quien, "el número de trabajador");
      return conRegla(() => (F.tierraSeca(finca, q) ? Sk.builtin.bool.true$ : Sk.builtin.bool.false$));
    }),
    grano_maduro: new Sk.builtin.func(function (quien) {
      const q = aEntero(Sk, quien, "el número de trabajador");
      return conRegla(() => (F.granoMaduro(finca, q) ? Sk.builtin.bool.true$ : Sk.builtin.bool.false$));
    }),
    posicion: new Sk.builtin.func(function (quien) {
      const q = aEntero(Sk, quien, "el número de trabajador");
      const [x, y] = conRegla(() => F.posicion(finca, q));
      return new Sk.builtin.tuple([new Sk.builtin.int_(x), new Sk.builtin.int_(y)]);
    }),
    canasto: new Sk.builtin.func(function (quien) {
      const q = aEntero(Sk, quien, "el número de trabajador");
      return new Sk.builtin.int_(conRegla(() => F.canasto(finca, q)));
    }),
  };

  for (const [nombre, fn] of Object.entries(funciones)) {
    if (permitidas.includes(nombre)) Sk.builtins[nombre] = fn;
  }
}

function configurar(Sk, corrida) {
  Sk.configure({
    output: (texto) => {
      corrida.salida += texto;
    },
    read: (archivo) => {
      const f = Sk.builtinFiles?.files?.[archivo];
      if (f === undefined) throw new Error(`No existe el módulo: ${archivo}`);
      return f;
    },
    __future__: Sk.python3,
    execLimit: LIMITE_MS,
    yieldLimit: 100,
    // El modo debugging hace que Skulpt llame a breakpoints() antes de cada
    // sentencia: así sabemos qué línea del estudiante generó cada acción.
    debugging: true,
    breakpoints: (archivo, linea) => {
      if (archivo.startsWith(ARCHIVO_ESTUDIANTE)) corrida.linea = linea;
      return false; // nunca detenerse
    },
  });
}

function traducirError(Sk, e, corrida) {
  const tb = Array.isArray(e?.traceback) ? e.traceback : [];
  const delEstudiante = tb.find((t) => String(t.filename ?? "").startsWith(ARCHIVO_ESTUDIANTE));
  const linea = delEstudiante?.lineno ?? tb[0]?.lineno ?? corrida.linea ?? null;

  if (corrida.errorPropio) return { ...corrida.errorPropio, linea };

  if (e instanceof Sk.builtin.BaseException) {
    const tipo = e.tp$name;
    if (tipo === "TimeLimitError") {
      return {
        tipo: "LimiteDeTiempo",
        linea,
        mensaje: `el programa tardó más de ${LIMITE_MS / 1000} s; ¿hay un ciclo que nunca termina?`,
      };
    }
    let mensaje;
    try {
      mensaje = Sk.ffi.remapToJs(e.args).join(", ");
    } catch {
      mensaje = String(e);
    }
    return { tipo, linea, mensaje };
  }
  return { tipo: "ErrorInterno", linea, mensaje: String(e?.message ?? e) };
}

/**
 * Ejecuta el código del estudiante en un nivel y devuelve las acciones que generó.
 * Todavía no decide si el nivel se superó: eso llega con los verificadores.
 */
export async function ejecutar(codigo, nivel) {
  const Sk = sk();
  const corrida = {
    finca: F.crearFinca(nivel.ancho, nivel.alto, nivel.estadoInicial),
    acciones: [],
    linea: null,
    salida: "",
    errorPropio: null,
  };
  configurar(Sk, corrida);
  instalarFunciones(Sk, corrida, nivel.funciones ?? []);

  let error = null;
  try {
    await Sk.misceval.asyncToPromise(() =>
      Sk.importMainWithBody(ARCHIVO_ESTUDIANTE, false, codigo, true),
    );
  } catch (e) {
    error = traducirError(Sk, e, corrida);
  }

  return {
    acciones: corrida.acciones,
    estadoFinal: F.exportarEstado(corrida.finca),
    salida: corrida.salida,
    error,
  };
}
