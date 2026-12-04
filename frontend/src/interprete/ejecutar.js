// Ejecuta el código Python del estudiante con Skulpt sobre la simulación de la finca
// y devuelve el resultado en el formato de docs/contrato.md.
//
// Requiere Skulpt cargado como global `Sk` (skulpt.min.js + skulpt-stdlib.js).

import * as F from "./finca.js";
import { verificadores } from "../niveles/verificadores.js";

export const LIMITE_MS = 2000;
export const MAX_ACCIONES = 1000;

const ARCHIVO_ESTUDIANTE = "estudiante";
const ARCHIVO_PRELUDIO = "finca_base";

// Todo lo que la finca puede poner a disposición del estudiante.
const NOMBRES_FINCA = [
  "mover", "sembrar", "regar", "cosechar",
  "tierra_seca", "grano_maduro", "posicion", "canasto", "Trabajador",
];

// Clase base para los niveles de POO. Cada método llama a la función de la finca
// pasando el número de trabajador, así cada objeto controla a su propio trabajador.
const PRELUDIO = `class Trabajador:
    def __init__(self, numero=0):
        self.numero = numero
    def mover(self, direccion):
        mover(direccion, self.numero)
    def sembrar(self):
        sembrar(self.numero)
    def regar(self):
        regar(self.numero)
    def cosechar(self):
        cosechar(self.numero)
    def tierra_seca(self):
        return tierra_seca(self.numero)
    def grano_maduro(self):
        return grano_maduro(self.numero)
    def posicion(self):
        return posicion(self.numero)
    def canasto(self):
        return canasto(self.numero)
`;

// Cuenta las líneas que cuentan para maxLineas: ni vacías ni solo comentario.
export function contarLineas(codigo) {
  return codigo
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "" && !l.trim().startsWith("#")).length;
}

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

  // Trabajador necesita las funciones internas aunque el nivel no las muestre.
  const usaClase = permitidas.includes("Trabajador");
  for (const [nombre, fn] of Object.entries(funciones)) {
    if (usaClase || permitidas.includes(nombre)) Sk.builtins[nombre] = fn;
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

// Herramientas para que los verificadores revisen variables, funciones y clases
// del estudiante sin tocar Skulpt.
function contexto(Sk, globales, claseTrabajador) {
  const obtener = (n) => (globales && n in globales ? globales[n] : undefined);
  return {
    valor(nombre) {
      const v = obtener(nombre);
      if (v === undefined) return undefined;
      try {
        return Sk.ffi.remapToJs(v);
      } catch {
        return undefined;
      }
    },
    funcionesDefinidas() {
      return Object.keys(globales ?? {}).filter(
        (n) => !n.startsWith("__") && globales[n] instanceof Sk.builtin.func,
      );
    },
    esSubclaseDeTrabajador(nombre) {
      const c = obtener(nombre);
      if (!claseTrabajador || !(c instanceof Sk.builtin.type) || c === claseTrabajador) return false;
      return Sk.misceval.isTrue(Sk.builtin.issubclass(c, claseTrabajador));
    },
  };
}

// Corre el código una vez sobre un estado inicial.
async function correrUna(Sk, codigo, nivel, estadoInicial) {
  const corrida = {
    finca: F.crearFinca(nivel.ancho, nivel.alto, estadoInicial),
    acciones: [],
    linea: null,
    salida: "",
    errorPropio: null,
  };
  configurar(Sk, corrida);
  instalarFunciones(Sk, corrida, nivel.funciones ?? []);

  let claseTrabajador = null;
  if ((nivel.funciones ?? []).includes("Trabajador")) {
    const base = await Sk.misceval.asyncToPromise(() =>
      Sk.importMainWithBody(ARCHIVO_PRELUDIO, false, PRELUDIO, true),
    );
    claseTrabajador = base.$d.Trabajador;
    Sk.builtins.Trabajador = claseTrabajador;
  }

  let globales = null;
  let error = null;
  try {
    const mod = await Sk.misceval.asyncToPromise(() =>
      Sk.importMainWithBody(ARCHIVO_ESTUDIANTE, false, codigo, true),
    );
    globales = mod.$d;
  } catch (e) {
    error = traducirError(Sk, e, corrida);
  }

  // Sin verificador (modo libre) no se decide nada: exito queda en null.
  let veredicto = { exito: nivel.verificador ? false : null, motivo: null };
  if (!error && nivel.verificador) {
    const verificar = verificadores[nivel.verificador];
    if (!verificar) throw new Error(`El nivel ${nivel.id} usa un verificador que no existe: ${nivel.verificador}`);
    veredicto = verificar(F.exportarEstado(corrida.finca), contexto(Sk, globales, claseTrabajador), nivel);
  }

  return {
    acciones: corrida.acciones,
    estadoFinal: F.exportarEstado(corrida.finca),
    salida: corrida.salida,
    error,
    ...veredicto,
  };
}

/**
 * Ejecuta el código del estudiante en un nivel.
 * Si el nivel trae `variantes`, el código se corre también sobre cada una: así no
 * se puede pasar el nivel escribiendo las posiciones de memoria.
 * Lo que se anima (acciones, estadoFinal) es siempre la finca principal.
 */
export async function ejecutar(codigo, nivel) {
  const Sk = sk();
  const lineas = contarLineas(codigo);
  const principal = await correrUna(Sk, codigo, nivel, nivel.estadoInicial);

  let { exito, motivo } = principal;

  if (exito) {
    for (const variante of nivel.variantes ?? []) {
      const r = await correrUna(Sk, codigo, nivel, variante);
      if (!r.exito) {
        exito = false;
        motivo =
          "Tu código funcionó en esta finca, pero no en otra parecida. " +
          "Revisa que no dependa de dónde están las matas: usa las consultas.";
        break;
      }
    }
  }

  if (exito && nivel.maxLineas && lineas > nivel.maxLineas) {
    exito = false;
    motivo = `Lo lograste, pero usaste ${lineas} líneas y el máximo es ${nivel.maxLineas}.`;
  }

  return {
    acciones: principal.acciones,
    estadoFinal: principal.estadoFinal,
    salida: principal.salida,
    exito,
    motivo,
    lineas,
    error: principal.error,
  };
}
