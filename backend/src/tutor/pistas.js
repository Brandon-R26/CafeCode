// Capa 1 del tutor (parte B): pistas escritas a mano, de la más suave a la más directa.
// La primera pista de cada nivel es gratis; las siguientes cuestan granos (ver COSTO_PISTA).
// Ninguna da el código completo: la última sólo describe el plan.

export const COSTO_PISTA = [0, 2, 5, 8]; // granos por índice de pista

export const PISTAS = {
  1: [
    "Un programa es una lista de órdenes que Python cumple de arriba hacia abajo. Mira dónde está tu trabajador y dónde está la casilla con borde verde.",
    "Cada `mover(...)` avanza una sola casilla. Cuenta cuántas casillas hay entre el trabajador y la marca, y en qué dirección (recuerda: este es a la derecha).",
    "Necesitas tantas órdenes `mover(\"este\")` como casillas te separan de la marca. Escríbelas una debajo de la otra, o usa los botones de abajo.",
    "Plan: primero todos los `mover` hasta quedar encima de la casilla marcada, y hasta el final una sola orden `sembrar()`. Si siembras antes de llegar, el cafeto queda en otra casilla.",
  ],
  2: [
    "Una variable es una caja con nombre donde guardas un valor. En el código inicial ya existe `quintales`; ¿qué valor tiene al empezar?",
    "Cada vez que cosechas un cafeto, `quintales` debe subir en 1. Mira las dos líneas que ya vienen hechas para el primer cafeto: se repiten para los demás.",
    "El patrón de cada cafeto es siempre el mismo: avanzar, cosechar y actualizar la cuenta con `quintales = quintales + 1`. Son 4 cafetos en total.",
    "Plan: repite el trío (mover, cosechar, sumar 1) hasta cubrir los 4 cafetos. Al final `quintales` debe valer 4. Si vale otra cosa, revisa si te saltaste una suma o sumaste de más.",
  ],
  3: [
    "La finca cambia cada vez, así que no puedes escribir el mismo programa para siempre: tu código tiene que decidir sobre la marcha. Para eso existe `if`.",
    "`grano_maduro()` responde `True` o `False` sobre la casilla donde está el trabajador. Un `if` con esa pregunta ejecuta su bloque solo si la respuesta es `True`.",
    "Después del `if grano_maduro():` va un `:` al final y la línea de adentro lleva sangría (4 espacios). Lo que está fuera de la sangría se ejecuta siempre; lo de adentro, solo si el grano está maduro.",
    "Plan: por cada casilla de la hilera, avanza con `mover`, pregunta con `if grano_maduro():` y cosecha solo dentro del `if`. El `mover` va fuera del `if`, porque tu trabajador debe avanzar también cuando el grano está verde.",
  ],
  4: [
    "Piensa en cuántas veces se repite la misma pareja de órdenes. Escribirla 6 veces no cabe en 4 líneas: necesitas algo que repita por ti.",
    "Un ciclo `for` repite un bloque. `for i in range(6):` lo repite 6 veces, y lo que va con sangría debajo es lo que se repite.",
    "Tu trabajador empieza en la primera casilla, que también hay que sembrar. Fíjate en el orden dentro del ciclo: ¿qué conviene hacer primero, sembrar o moverse? Cuenta cuántos pasos puede dar sin chocar con la cerca.",
    "Plan: un `for` con `range(...)` y, dentro, `sembrar()` y `mover(\"este\")`. Ojo con el último paso: si avanzas después de sembrar la última casilla, el trabajador chocará con la cerca. Ajusta el número de repeticiones o el orden para evitarlo.",
  ],
  5: [
    "Una función agrupa varias órdenes bajo un nombre para reutilizarlas. Fíjate que el código inicial ya empieza a definir `cosechar_hilera`.",
    "Lo que va dentro de la función es lo necesario para cosechar UNA hilera. Después de definirla, la llamas por su nombre con paréntesis, tantas veces como hileras haya.",
    "Entre hilera y hilera, el trabajador tiene que cambiar de fila y volver a empezar. Piensa en la dirección en que recorre la primera hilera y en la que le conviene recorrer la siguiente; el parámetro `direccion` está ahí para eso.",
    "Plan: (1) la función recorre una hilera cosechando cada cafeto, (2) fuera de la función la llamas, bajas a la siguiente fila con un `mover(\"sur\")`, y la llamas otra vez con la dirección contraria si así te ahorra recorrido. Te piden 12 líneas o menos, así que apóyate en un `for` dentro de la función.",
  ],
  6: [
    "Una lista guarda varios valores en orden, entre corchetes. `inventario = []` es una lista vacía; tu trabajo es ir llenándola.",
    "El método `.append(valor)` agrega un elemento al final de la lista. El valor que quieres guardar es la respuesta de `grano_maduro()`.",
    "Anota primero el estado del cafeto donde empiezas, y luego, por cada casilla que sigue: avanzar y anotar. Fíjate que la lista debe quedar en el mismo orden de la hilera y con una entrada por cafeto.",
    "Plan: `inventario.append(grano_maduro())` se repite por cada cafeto, con un `mover` entre uno y otro. No hace falta un `if`: `append` guarda directamente `True` o `False`.",
  ],
  7: [
    "Una clase es un molde y un objeto es algo hecho con ese molde. Aquí el molde es `Trabajador`: cada objeto que crees controla a UN trabajador de la finca.",
    "Al crear `Trabajador(0)` y `Trabajador(1)` obtienes dos objetos distintos, uno por trabajador. Sus métodos se usan con un punto: `objeto.mover(\"este\")`, `objeto.cosechar()`. Cada uno solo mueve a su propio trabajador.",
    "El código inicial ya guarda a los dos en la lista `cuadrilla`. Cada trabajador debe cosechar SU hilera, y ambas hileras hacen lo mismo. Como son 8 líneas o menos, piensa en recorrer la cuadrilla con un `for` en lugar de repetir las órdenes para cada uno.",
    "Plan: `for obrero in cuadrilla:` y, dentro, el recorrido de una hilera (`obrero.cosechar()`, `obrero.mover(\"este\")`…). Cuenta bien cuántos cafetos tiene la hilera para no chocar con la cerca al final.",
  ],
  8: [
    "Herencia es construir una clase nueva a partir de otra que ya existe: la hija recibe todo lo de la madre sin copiarlo. `Sembrador` y `Cortador` son tipos de `Trabajador`, así que ya saben mover, sembrar, regar y cosechar.",
    "Se escribe con la clase madre entre paréntesis: `class Sembrador(Trabajador):`. En el código inicial las dos clases ya están declaradas; lo que falta es el cuerpo de `jornada()` en cada una.",
    "Dentro de un método, `self` es el trabajador que lo ejecuta, así que sus órdenes se llaman con `self.`, por ejemplo `self.mover(\"este\")`. El Sembrador necesita sembrar Y regar su hilera, y el Cortador solo cosechar la suya.",
    "Plan: en `Sembrador.jornada` recorre la hilera 0 sembrando y regando en cada casilla; en `Cortador.jornada` recorre la hilera 1 cosechando. Un `for` con `range(...)` evita repetir líneas. Al final, las dos últimas líneas del código inicial ya crean un trabajador de cada clase y llaman a `jornada()`.",
  ],
};

/** Devuelve las pistas de un nivel (arreglo, posiblemente vacío). */
export function pistasDe(nivelId) {
  return PISTAS[nivelId] ?? [];
}

export function costoDePista(indice) {
  return COSTO_PISTA[Math.min(indice, COSTO_PISTA.length - 1)] ?? 0;
}
