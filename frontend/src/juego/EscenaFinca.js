// Escena de Phaser: dibuja la finca de un nivel y anima la lista de acciones
// que devuelve el intérprete (docs/contrato.md, sección 2).
//
// Para saber cómo queda la finca después de cada acción reutiliza la misma
// simulación del intérprete (finca.js), así el dibujo nunca se desfasa de las reglas.
//
// Gráficos: Kenney "Tiny Farm" (CC0), tiles de 16×16 dibujados a 4×.
// Índices del tilesheet (public/assets/kenney-tiny-farm/tilemap_packed.png):
const T = {
  tierraSeca: 0, tierraHumeda: 1, // parcela clara (seca) y oscura (regada)
  brote: 28, // recién sembrado
  arbusto: 39, // cafeto con granos verdes (o ya cosechado)
  arbustoMaduro: 78, // cafeto con granos rojos
  regadera: 84,
  bolsaSemillas: 9,
  granjero: 109,
  granjera: 108,
};

import Phaser from "phaser";
import * as F from "../interprete/finca.js";

export const CASILLA = 64; // 16 px × 4
const ESC = CASILLA / 16;
const BORDE = 20; // franja de pasto con la cerca alrededor de la finca

// Tamaño del lienzo para un nivel (lo usa Lienzo.jsx al crear el juego).
export const tamano = (nivel) => ({ ancho: BORDE * 2 + nivel.ancho * CASILLA, alto: BORDE * 2 + nivel.alto * CASILLA });

const COLOR = {
  pasto: 0x84c669,
  pastoOscuro: 0x6fb058,
  cerca: 0x8a5a33,
  marca: 0x7cff5a, // verde: las lecciones hablan de "la casilla con borde verde"
  granoVerde: 0xb9e38a,
  granoBorde: 0x4d7a2a,
  camisa: [0x1e88e5, 0xfb8c00, 0x8e24aa, 0x00897b],
};

const espera = (escena, ms) => new Promise((r) => escena.time.delayedCall(ms, r));

export class EscenaFinca extends Phaser.Scene {
  constructor() {
    super("finca");
    this.nivel = null;
    this.corrida = 0; // cambia cada vez que se recarga: corta animaciones viejas
    this.recienSembradas = new Set(); // casillas sembradas en esta corrida: se dibujan como brote
  }

  preload() {
    this.load.spritesheet("finca", "/assets/kenney-tiny-farm/tilemap_packed.png", { frameWidth: 16, frameHeight: 16 });
  }

  create() {
    this.fondo = this.add.graphics().setDepth(0);
    this.casillas = this.add.group();
    this.suelo = this.add.graphics().setDepth(5); // granos verdes y marcas, encima de los tiles
    this.trabajadores = [];
    if (this.nivel) this.cargar(this.nivel);
  }

  // Pone la finca en el estado inicial del nivel. Se puede llamar antes de create().
  cargar(nivel) {
    this.nivel = nivel;
    this.corrida++;
    if (!this.suelo) return;
    this.tweens.killAll();
    this.finca = F.crearFinca(nivel.ancho, nivel.alto, nivel.estadoInicial);
    this.recienSembradas.clear();
    const { ancho, alto } = tamano(nivel);
    this.scale.setGameSize(ancho, alto);

    for (const t of this.trabajadores) t.destroy();
    this.trabajadores = this.finca.trabajadores.map((t, i) => this.crearTrabajador(t, i));
    this.dibujarFondo();
    this.dibujarSuelo();
  }

  crearTrabajador(t, i) {
    const c = this.add.container(...this.lugarTrabajador(t.x, t.y)).setDepth(10);
    c.cuerpo = this.add.image(0, 0, "finca", i % 2 === 0 ? T.granjero : T.granjera).setScale(3);
    c.add([this.add.ellipse(0, 22, 30, 9, 0x000000, 0.2), c.cuerpo]);
    if (this.finca.trabajadores.length > 1) {
      const color = COLOR.camisa[i % COLOR.camisa.length];
      c.add(this.add.circle(15, -18, 9, 0xffffff).setStrokeStyle(3, color));
      c.add(this.add.text(15, -18, String(i), { fontSize: "13px", color: "#1f2933", fontStyle: "bold" }).setOrigin(0.5));
    }
    c.canasto = this.add.text(-24, 14, "", { fontSize: "12px", color: "#fff", backgroundColor: "#5d4037", padding: { x: 3, y: 1 } });
    c.add(c.canasto);
    return c;
  }

  esquina(x, y) {
    return [BORDE + x * CASILLA, BORDE + y * CASILLA];
  }

  centro(x, y) {
    return [BORDE + x * CASILLA + CASILLA / 2, BORDE + y * CASILLA + CASILLA / 2];
  }

  // El trabajador va un poco abajo a la derecha, para que se vea la planta que tiene enfrente.
  lugarTrabajador(x, y) {
    const [px, py] = this.centro(x, y);
    return [px + 14, py + 8];
  }

  // Pasto y cerca de palos: no cambian durante el nivel.
  dibujarFondo() {
    const g = this.fondo;
    const { ancho: W, alto: H } = tamano(this.nivel);
    g.clear();
    g.fillStyle(COLOR.pasto).fillRect(0, 0, W, H);
    const rnd = new Phaser.Math.RandomDataGenerator([`${this.nivel.ancho}x${this.nivel.alto}`]);
    g.fillStyle(COLOR.pastoOscuro);
    for (let k = 0; k < (W * H) / 700; k++) {
      const x = rnd.between(0, W);
      const y = rnd.between(0, H);
      g.fillRect(x, y, 4, 4).fillRect(x + 4, y - 4, 4, 4);
    }
    g.lineStyle(4, COLOR.cerca).strokeRect(BORDE / 2, BORDE / 2, W - BORDE, H - BORDE);
    g.fillStyle(COLOR.cerca);
    for (let x = BORDE / 2; x <= W - BORDE / 2; x += 32) {
      g.fillRect(x - 3, BORDE / 2 - 5, 6, 10).fillRect(x - 3, H - BORDE / 2 - 5, 6, 10);
    }
    for (let y = BORDE / 2; y <= H - BORDE / 2; y += 32) {
      g.fillRect(BORDE / 2 - 5, y - 3, 10, 6).fillRect(W - BORDE / 2 - 5, y - 3, 10, 6);
    }
  }

  sprite(x, y, frame, profundidad) {
    return this.add.image(x, y, "finca", frame).setOrigin(0).setScale(ESC).setDepth(profundidad);
  }

  // Tierra, cafetos y marcas según el estado actual de la simulación.
  dibujarSuelo() {
    const g = this.suelo;
    const { ancho, alto } = this.nivel;
    this.casillas.clear(true, true);
    g.clear();
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const c = F.casilla(this.finca, x, y);
        const [x0, y0] = this.esquina(x, y);
        this.casillas.add(this.sprite(x0, y0, c.seca ? T.tierraSeca : T.tierraHumeda, 1));
        if (c.planta) this.dibujarCafeto(g, x0, y0, c, this.recienSembradas.has(`${x},${y}`));
      }
    }
    for (const m of this.nivel.marcas ?? []) this.dibujarMarca(g, ...this.esquina(m.x, m.y));
    this.trabajadores.forEach((t, i) => {
      const n = this.finca.trabajadores[i].canasto;
      t.canasto.setText(n ? `☕${n}` : "").setVisible(n > 0);
    });
  }

  dibujarCafeto(g, x0, y0, c, brote) {
    let frame = T.arbusto;
    if (brote) frame = T.brote;
    else if (c.maduro) frame = T.arbustoMaduro;
    this.casillas.add(this.sprite(x0, y0 - 6, frame, 2));
    // Granos verdes: puntitos verde claro sobre el arbusto (si no se ha cosechado).
    if (frame === T.arbusto && !c.cosechado) {
      g.fillStyle(COLOR.granoVerde).lineStyle(2, COLOR.granoBorde);
      for (const [dx, dy] of [[20, 22], [36, 18], [28, 34], [42, 32]]) {
        g.fillRect(x0 + dx, y0 - 6 + dy, 6, 6).strokeRect(x0 + dx, y0 - 6 + dy, 6, 6);
      }
    }
  }

  // Borde punteado amarillo con una banderita: a donde hay que llegar.
  dibujarMarca(g, x0, y0) {
    const t = CASILLA - 4;
    const a = x0 + 2;
    const b = y0 + 2;
    const paso = 8;
    g.lineStyle(4, COLOR.marca);
    for (let k = 0; k < t; k += paso * 2) {
      const fin = Math.min(k + paso, t);
      g.lineBetween(a + k, b, a + fin, b).lineBetween(a + k, b + t, a + fin, b + t);
      g.lineBetween(a, b + k, a, b + fin).lineBetween(a + t, b + k, a + t, b + fin);
    }
    g.lineStyle(3, 0x5a3a1a).lineBetween(a + t - 12, b + 6, a + t - 12, b + 24);
    g.fillStyle(0xd62828).fillTriangle(a + t - 12, b + 6, a + t, b + 11, a + t - 12, b + 16);
  }

  // Texto o sprite que sube y se desvanece sobre la casilla (efecto de cada acción).
  flotar(objeto, y) {
    this.tweens.add({ targets: objeto, y: y - 28, alpha: 0, duration: 750, onComplete: () => objeto.destroy() });
  }

  efecto(a, x, y) {
    const [px, py] = this.centro(x, y);
    if (a.tipo === "cosechar") {
      const t = this.add.text(px, py - 14, "+1 ☕", { fontSize: "18px", color: "#ffe08a", fontStyle: "bold", stroke: "#2a1d14", strokeThickness: 4 });
      this.flotar(t.setOrigin(0.5).setDepth(20), py - 14);
    } else {
      const frame = a.tipo === "regar" ? T.regadera : T.bolsaSemillas;
      this.flotar(this.add.image(px - 10, py - 10, "finca", frame).setScale(3).setDepth(20), py - 10);
    }
  }

  // Aplica a la simulación la misma acción que ya hizo el intérprete.
  aplicar(a) {
    const q = a.quien ?? 0;
    if (a.tipo === "mover") F.mover(this.finca, a.dir, q);
    else F[a.tipo](this.finca, q);
    if (a.tipo === "sembrar") this.recienSembradas.add(F.posicion(this.finca, q).join(","));
  }

  /**
   * Anima las acciones una por una. `alPaso(accion, i)` se llama antes de cada una
   * (para resaltar la línea en el editor). `control.esperar()`, si viene, se espera antes
   * de cada acción: así funcionan la pausa y el paso a paso. Devuelve false si se interrumpió.
   */
  async animar(acciones, { ms = 300, alPaso, control } = {}) {
    const corrida = this.corrida;
    for (const [i, a] of acciones.entries()) {
      if (control) await control.esperar();
      if (corrida !== this.corrida) return false;
      alPaso?.(a, i);
      this.aplicar(a);
      const q = a.quien ?? 0;
      const t = this.trabajadores[q];
      const [x, y] = F.posicion(this.finca, q);
      if (a.tipo === "mover") {
        if (a.dir === "oeste") t.cuerpo.setFlipX(true);
        if (a.dir === "este") t.cuerpo.setFlipX(false);
        const [tx, ty] = this.lugarTrabajador(x, y);
        await new Promise((fin) => this.tweens.add({ targets: t, x: tx, y: ty, duration: ms, ease: "Sine.inOut", onComplete: fin, onStop: fin }));
      } else {
        this.dibujarSuelo();
        this.efecto(a, x, y);
        await new Promise((fin) =>
          this.tweens.add({ targets: t, y: t.y - 8, duration: ms / 3, yoyo: true, ease: "Quad.out", onComplete: fin, onStop: fin }),
        );
        await espera(this, ms / 3);
      }
    }
    return corrida === this.corrida;
  }

  // Sacude al trabajador para señalar un error.
  sacudir(quien = 0) {
    const t = this.trabajadores[quien];
    if (t) this.tweens.add({ targets: t, x: t.x + 6, duration: 50, yoyo: true, repeat: 3 });
  }
}
