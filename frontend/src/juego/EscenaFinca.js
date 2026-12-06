// Escena de Phaser: dibuja la finca de un nivel y anima la lista de acciones
// que devuelve el intérprete (docs/contrato.md, sección 2).
//
// Para saber cómo queda la finca después de cada acción reutiliza la misma
// simulación del intérprete (finca.js), así el dibujo nunca se desfasa de las reglas.
//
// shortcut: figuras de colores en lugar de sprites; cambiar por los paquetes de Kenney.

import Phaser from "phaser";
import * as F from "../interprete/finca.js";

export const CASILLA = 64;

const COLOR = {
  tierra: 0x7a4b25,
  seca: 0xc9a468,
  borde: 0x5c3a1c,
  marca: 0x7cff5a,
  hoja: 0x2f7d32,
  hojaClara: 0x4caf50,
  grano: 0xd32f2f,
  piel: 0xf1c27d,
  sombrero: 0xe0c068,
  camisa: [0x1e88e5, 0xfb8c00, 0x8e24aa, 0x00897b],
};

const espera = (escena, ms) => new Promise((r) => escena.time.delayedCall(ms, r));

export class EscenaFinca extends Phaser.Scene {
  constructor() {
    super("finca");
    this.nivel = null;
    this.corrida = 0; // cambia cada vez que se recarga: corta animaciones viejas
  }

  create() {
    this.suelo = this.add.graphics();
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
    this.scale.setGameSize(nivel.ancho * CASILLA, nivel.alto * CASILLA);

    for (const t of this.trabajadores) t.destroy();
    this.trabajadores = this.finca.trabajadores.map((t, i) => this.crearTrabajador(t, i));
    this.dibujarSuelo();
  }

  crearTrabajador(t, i) {
    const c = this.add.container(...this.centro(t.x, t.y));
    const camisa = COLOR.camisa[i % COLOR.camisa.length];
    c.add([
      this.add.ellipse(0, 22, 34, 10, 0x000000, 0.25),
      this.add.rectangle(0, 10, 22, 20, camisa).setStrokeStyle(2, 0x222222),
      this.add.circle(0, -6, 10, COLOR.piel).setStrokeStyle(2, 0x222222),
      this.add.ellipse(0, -14, 34, 8, COLOR.sombrero).setStrokeStyle(2, 0x6d5a1e),
      this.add.ellipse(0, -18, 16, 10, COLOR.sombrero).setStrokeStyle(2, 0x6d5a1e),
    ]);
    if (this.finca.trabajadores.length > 1) {
      c.add(this.add.text(0, 10, String(i), { fontSize: "13px", color: "#fff", fontStyle: "bold" }).setOrigin(0.5));
    }
    c.canasto = this.add.text(14, 14, "", { fontSize: "12px", color: "#fff", backgroundColor: "#5d4037", padding: { x: 3, y: 1 } });
    c.add(c.canasto);
    return c;
  }

  centro(x, y) {
    return [x * CASILLA + CASILLA / 2, y * CASILLA + CASILLA / 2];
  }

  dibujarSuelo() {
    const g = this.suelo;
    const { ancho, alto } = this.nivel;
    g.clear();
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const c = F.casilla(this.finca, x, y);
        const px = x * CASILLA;
        const py = y * CASILLA;
        g.fillStyle(c.seca ? COLOR.seca : COLOR.tierra).fillRect(px, py, CASILLA, CASILLA);
        g.lineStyle(2, COLOR.borde).strokeRect(px, py, CASILLA, CASILLA);
        if (c.seca) {
          g.lineStyle(2, 0x9c7a44).lineBetween(px + 10, py + 14, px + 24, py + 22).lineBetween(px + 40, py + 44, px + 54, py + 36);
        }
        if (c.planta) this.dibujarCafeto(g, px + CASILLA / 2, py + CASILLA / 2, c);
      }
    }
    for (const m of this.nivel.marcas ?? []) {
      g.lineStyle(4, COLOR.marca).strokeRect(m.x * CASILLA + 3, m.y * CASILLA + 3, CASILLA - 6, CASILLA - 6);
    }
    this.trabajadores.forEach((t, i) => {
      const n = this.finca.trabajadores[i].canasto;
      t.canasto.setText(n ? `☕${n}` : "").setVisible(n > 0);
    });
  }

  dibujarCafeto(g, cx, cy, c) {
    // Más ancho que el trabajador, para que se vea aunque esté parado encima.
    g.fillStyle(COLOR.hoja).fillCircle(cx, cy - 2, 26);
    g.fillStyle(COLOR.hojaClara).fillCircle(cx - 14, cy - 12, 11).fillCircle(cx + 14, cy + 4, 10);
    if (c.maduro) {
      g.fillStyle(COLOR.grano);
      for (const [dx, dy] of [[-20, 0], [20, -10], [18, 12], [-16, 14], [-18, -18], [14, -22]]) g.fillCircle(cx + dx, cy + dy, 4);
    }
  }

  // Aplica a la simulación la misma acción que ya hizo el intérprete.
  aplicar(a) {
    const q = a.quien ?? 0;
    if (a.tipo === "mover") F.mover(this.finca, a.dir, q);
    else F[a.tipo](this.finca, q);
  }

  /**
   * Anima las acciones una por una. `alPaso(accion)` se llama antes de cada una
   * (para resaltar la línea en el editor). Devuelve false si se interrumpió.
   */
  async animar(acciones, { ms = 300, alPaso } = {}) {
    const corrida = this.corrida;
    for (const a of acciones) {
      if (corrida !== this.corrida) return false;
      alPaso?.(a);
      this.aplicar(a);
      const t = this.trabajadores[a.quien ?? 0];
      if (a.tipo === "mover") {
        const [x, y] = this.centro(...F.posicion(this.finca, a.quien ?? 0));
        await new Promise((fin) => this.tweens.add({ targets: t, x, y, duration: ms, ease: "Sine.inOut", onComplete: fin, onStop: fin }));
      } else {
        this.dibujarSuelo();
        await new Promise((fin) =>
          this.tweens.add({ targets: t, scaleY: 0.8, duration: ms / 3, yoyo: true, onComplete: fin, onStop: fin }),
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
