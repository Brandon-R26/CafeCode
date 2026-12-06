// Capa 1 del tutor (parte A): diccionario que traduce los errores de Python/la finca al español.
// Recibe el objeto `error` del contrato ({ tipo, linea, mensaje }) y devuelve una explicación
// para un principiante. Funciona sin red y sin LLM.

export const NOMBRES_CONOCIDOS = [
  "mover", "sembrar", "regar", "cosechar", "tierra_seca", "grano_maduro", "posicion", "canasto",
  "Trabajador", "Sembrador", "Cortador",
  "print", "range", "len", "int", "str", "float", "list", "True", "False", "None",
];

// Distancia de edición (Levenshtein) para sugerir "¿quisiste decir…?".
export function distancia(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return d[m][n];
}

export function sugerirNombre(nombre, candidatos = NOMBRES_CONOCIDOS) {
  const n = String(nombre).toLowerCase();
  let mejor = null;
  let mejorD = Infinity;
  for (const c of candidatos) {
    const dist = distancia(n, c.toLowerCase());
    if (dist < mejorD) { mejorD = dist; mejor = c; }
  }
  const tolerancia = n.length <= 4 ? 1 : 2;
  return mejorD <= tolerancia ? mejor : null;
}

const enLinea = (linea) => (Number.isInteger(linea) ? ` (línea ${linea})` : "");

// Cada regla: { tipo, prueba(mensaje) -> match|null, explicar(match, error, ctx) }.
const REGLAS = [
  {
    tipo: "LimiteDeTiempo",
    explicar: (_m, e) => ({
      titulo: "Tu programa no termina",
      explicacion:
        `Tu programa se quedó corriendo demasiado tiempo${enLinea(e.linea)}. Casi siempre es un ciclo ` +
        "que nunca se detiene: un `while` cuya condición siempre es verdadera, o un `for` con un " +
        "rango enorme. Revisa qué hace que el ciclo termine.",
      sugerencia: "Si usas `while`, asegúrate de que algo dentro del ciclo cambie la condición.",
    }),
  },
  {
    tipo: "MovimientoInvalido",
    casos: [
      [/cerca/i, () => ({
        titulo: "El trabajador chocó con la cerca",
        explicacion: "Tu trabajador intentó salir de la finca. Cuenta las casillas: cada `mover` avanza solo una, y la finca tiene un tamaño fijo.",
        sugerencia: "Revisa cuántos `mover` hiciste o cuántas veces se repite tu ciclo.",
      })],
      [/verde/i, () => ({
        titulo: "El grano todavía está verde",
        explicacion: "Intentaste cosechar un cafeto cuyo grano aún no está maduro. Cortar café verde estropea la cosecha.",
        sugerencia: "Pregunta antes con `grano_maduro()` y cosecha solo si responde `True`.",
      })],
      [/ya hay un cafeto/i, () => ({
        titulo: "Ahí ya hay un cafeto",
        explicacion: "Solo cabe un cafeto por casilla. Estás sembrando dos veces en el mismo lugar.",
        sugerencia: "Muévete a otra casilla antes de volver a `sembrar()`.",
      })],
      [/no hay ning[uú]n cafeto/i, () => ({
        titulo: "No hay nada que cosechar aquí",
        explicacion: "Intentaste cosechar en una casilla sin cafeto. Seguramente tu trabajador no está donde crees.",
        sugerencia: "Revisa en qué casilla está tu trabajador cuando llamas a `cosechar()`.",
      })],
      [/ya lo cosechaste/i, () => ({
        titulo: "Ese cafeto ya lo cosechaste",
        explicacion: "Cada cafeto se cosecha una sola vez. Tu programa vuelve a pasar por una casilla que ya cortaste.",
        sugerencia: "Revisa que tu ciclo no repita casillas.",
      })],
      [/no es una direcci[oó]n/i, (m, e) => ({
        titulo: "Dirección desconocida",
        explicacion: `Las únicas direcciones son "norte", "sur", "este" y "oeste", escritas entre comillas y en minúscula${enLinea(e.linea)}.`,
        sugerencia: 'Por ejemplo: mover("este")',
      })],
    ],
    explicar: () => ({
      titulo: "Movimiento no permitido",
      explicacion: "La finca no permite esa orden en este momento. Lee el mensaje de la finca y revisa dónde está tu trabajador.",
    }),
  },
  {
    tipo: "NameError",
    prueba: (msg) => msg.match(/name '([^']+)' is not defined/i),
    explicar: (m, e, ctx) => {
      const nombre = m?.[1] ?? "?";
      const parecido = sugerirNombre(nombre, ctx.nombres);
      const base =
        `Python no conoce el nombre \`${nombre}\`${enLinea(e.linea)}. Puede ser una errata, ` +
        "una variable que usas antes de crearla, o una función que este nivel todavía no te da.";
      return {
        titulo: "Nombre desconocido",
        explicacion: parecido ? `${base} ¿Quisiste escribir \`${parecido}\`?` : base,
        sugerencia: parecido
          ? `Cambia \`${nombre}\` por \`${parecido}\`.`
          : "Revisa mayúsculas y minúsculas: Python distingue `Mover` de `mover`. Las variables se crean con `=` antes de usarlas.",
      };
    },
  },
  {
    tipo: "IndentationError",
    explicar: (_m, e) => ({
      titulo: "Problema de sangría",
      explicacion:
        `La sangría (los espacios al inicio de la línea) no está bien${enLinea(e.linea)}. ` +
        "Después de una línea que termina en `:` (if, for, while, def, class) el bloque lleva sangría, " +
        "y todas las líneas del bloque deben tener la misma.",
      sugerencia: "Usa 4 espacios para cada nivel y no mezcles tabulador con espacios.",
    }),
  },
  {
    tipo: "SyntaxError",
    explicar: (_m, e) => ({
      titulo: "Error de escritura",
      explicacion:
        `Python no pudo entender la línea${enLinea(e.linea)}. Lo más común: falta un paréntesis o una comilla ` +
        "de cierre, falta el `:` al final de un `if`/`for`/`while`/`def`, o hay un `=` donde va `==`.",
      sugerencia: "Mira la línea marcada y la anterior: a veces el olvido está en la línea de arriba.",
    }),
  },
  {
    tipo: "TypeError",
    explicar: (_m, e, ctx) => {
      const msg = ctx.mensaje;
      let m;
      if ((m = msg.match(/(\w+)\(\) takes (?:exactly |at most |at least )?(\d+) arguments? \((\d+) given\)/i))) {
        const [, fn, pide, dio] = m;
        return {
          titulo: "Cantidad de datos incorrecta",
          explicacion: `\`${fn}()\` espera ${pide} dato(s) entre los paréntesis y le diste ${dio}${enLinea(e.linea)}.`,
          sugerencia: "Revisa la firma de la función en el panel de ayuda del nivel.",
        };
      }
      if (/not callable/i.test(msg)) {
        return {
          titulo: "Estás llamando algo que no es una función",
          explicacion: `Pusiste paréntesis después de algo que no es una función${enLinea(e.linea)}. ` +
            "Suele pasar cuando una variable tiene el mismo nombre que una función.",
          sugerencia: "Cambia el nombre de la variable para que no choque con una función.",
        };
      }
      if (/unsupported operand|cannot concatenate|can't convert|must be str|must be int/i.test(msg)) {
        return {
          titulo: "Mezclaste tipos de datos",
          explicacion: `Intentaste operar con tipos distintos, por ejemplo sumar un número con un texto${enLinea(e.linea)}.`,
          sugerencia: "Revisa que los dos lados de la operación sean del mismo tipo (números con números).",
        };
      }
      if (/not iterable/i.test(msg)) {
        return {
          titulo: "Eso no se puede recorrer",
          explicacion: `Un \`for\` necesita algo que recorrer, como \`range(5)\` o una lista${enLinea(e.linea)}. Un número solo no sirve.`,
          sugerencia: "Para repetir N veces usa `for i in range(N):`.",
        };
      }
      return {
        titulo: "Tipo de dato incorrecto",
        explicacion: `Estás usando un dato donde Python esperaba otro tipo${enLinea(e.linea)}.`,
        sugerencia: "Revisa los datos que pasas entre los paréntesis y las operaciones de esa línea.",
      };
    },
  },
  {
    tipo: "ValueError",
    explicar: (_m, e) => ({
      titulo: "Valor no válido",
      explicacion: `El tipo de dato es el correcto, pero el valor no sirve${enLinea(e.linea)}.`,
      sugerencia: "Revisa el valor que pasas a la función.",
    }),
  },
  {
    tipo: "IndexError",
    explicar: (_m, e) => ({
      titulo: "Posición fuera de la lista",
      explicacion:
        `Pediste un elemento de la lista que no existe${enLinea(e.linea)}. Las listas empiezan en la posición 0, ` +
        "así que una lista de 5 elementos llega hasta la posición 4.",
      sugerencia: "Revisa el número entre corchetes o cuántas veces se repite tu ciclo.",
    }),
  },
  {
    tipo: "KeyError",
    explicar: (_m, e) => ({
      titulo: "Clave no encontrada",
      explicacion: `Buscaste en un diccionario una clave que no existe${enLinea(e.linea)}.`,
      sugerencia: "Revisa cómo escribiste la clave, incluidas mayúsculas y comillas.",
    }),
  },
  {
    tipo: "AttributeError",
    explicar: (m, e, ctx) => {
      const attr = ctx.mensaje.match(/has no attribute '([^']+)'/i)?.[1];
      return {
        titulo: "Ese objeto no tiene eso",
        explicacion:
          `Intentaste usar ${attr ? `\`.${attr}\`` : "un atributo o método"} en un objeto que no lo tiene${enLinea(e.linea)}. ` +
          "Puede ser una errata, o que olvidaste definirlo en la clase (o asignarlo con `self.` en `__init__`).",
        sugerencia: "Compara el nombre con el de la clase o con el método `append`, `__init__`, etc.",
      };
    },
  },
  {
    tipo: "ZeroDivisionError",
    explicar: (_m, e) => ({
      titulo: "División entre cero",
      explicacion: `No se puede dividir entre cero${enLinea(e.linea)}.`,
      sugerencia: "Revisa qué valor tiene el divisor en ese momento.",
    }),
  },
];

const GENERICO = (e) => ({
  titulo: "Algo salió mal",
  explicacion:
    `Tu programa falló${e.tipo ? ` con un ${e.tipo}` : ""}${enLinea(e.linea)}. ` +
    "Lee la línea marcada con calma y compárala con los ejemplos de la lección del nivel.",
});

/**
 * Traduce un error del contrato a una explicación en español.
 * @param {{tipo?:string, linea?:number|null, mensaje?:string}} error
 * @param {{nombres?:string[]}} [ctx]  nombres válidos del nivel, para sugerir correcciones
 * @returns {{titulo:string, explicacion:string, sugerencia?:string, tipo:string|null, linea:number|null}}
 */
export function explicarError(error, ctx = {}) {
  if (!error || typeof error !== "object") return null;
  const mensaje = String(error.mensaje ?? "");
  const e = { tipo: error.tipo ?? null, linea: Number.isInteger(error.linea) ? error.linea : null, mensaje };
  const c = { nombres: ctx.nombres ?? NOMBRES_CONOCIDOS, mensaje };

  const regla = REGLAS.find((r) => r.tipo === e.tipo);
  let salida;
  if (!regla) {
    salida = GENERICO(e);
  } else if (regla.casos) {
    const caso = regla.casos.find(([re]) => re.test(mensaje));
    salida = caso ? caso[1](mensaje.match(caso[0]), e, c) : regla.explicar(null, e, c);
  } else {
    salida = regla.explicar(regla.prueba?.(mensaje) ?? null, e, c);
  }
  return { ...salida, tipo: e.tipo, linea: e.linea };
}
