// Vista 3D de la finca con Three.js y modelos de Kenney (CC0):
//   - Nature Kit: terrazas, surcos, arbustos (cafetos), brotes, cercas, árboles, rocas, flores
//   - Blocky Characters: los trabajadores, con sus animaciones (idle, walk, pick-up…)
// Tiene la misma interfaz que la escena 2D (EscenaFinca.js): cargar(nivel), animar(acciones,
// opciones) y sacudir(quien). Nivel.jsx la usa igual; el jugador elige 2D o 3D con el interruptor.
//
// Ejes: x de la finca → X; y de la finca → Z (el sur hacia la cámara). Las hileras del
// norte quedan más arriba: un cafetal en terrazas de montaña.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as clonarConEsqueleto } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as F from "../interprete/finca.js";

const NATURALEZA = "/assets/kenney-nature-kit/";
const PERSONAJES = "/assets/kenney-blocky-characters/";
const MODELOS = {
  bloque: "cliff_block_rock", surco: "crops_dirtRow", arbusto: "plant_bushDetailed",
  brote: "crops_leafsStageA", cerca: "fence_simple", arbol: "tree_default", roble: "tree_oak",
  pino: "tree_pineDefaultA", roca: "rock_smallA", rocaGrande: "rock_largeA",
  florRoja: "flower_redA", florAmarilla: "flower_yellowA", pasto: "grass_large",
};
const TRABAJADORES = ["character-k", "character-e", "character-m", "character-f"];

const ALTO_TERRAZA = 0.32;
const COL = {
  cielo: 0xbfe3f7, pasto: 0x86c45a, hoja: 0x4f9a3c, maduro: 0xc0392b, verde: 0xa8d86e, paja: 0xe9c46a, pajaOscura: 0xc9a14a,
  seca: 0xd8bb8c, marca: 0x7cff5a, tronco: 0x7a4f2b,
};
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
const facil = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function rngDesde(semilla) {
  let s = [...semilla].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// --- Carga de modelos: una sola vez para toda la página ---

// Deja el modelo con la base en y=0, centrado en x/z y del tamaño pedido.
function normalizar(objeto, { ancho, alto }) {
  const caja = new THREE.Box3().setFromObject(objeto);
  const tam = caja.getSize(new THREE.Vector3());
  const escala = alto ? alto / tam.y : ancho / Math.max(tam.x, tam.z);
  const centro = caja.getCenter(new THREE.Vector3());
  objeto.position.set(-centro.x, -caja.min.y, -centro.z);
  const grupo = new THREE.Group();
  grupo.add(objeto);
  grupo.scale.setScalar(escala);
  grupo.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return grupo;
}

let cargaModelos = null;
function cargarModelos() {
  if (cargaModelos) return cargaModelos;
  const cargador = new GLTFLoader();
  const uno = (url) => cargador.loadAsync(url);
  cargaModelos = Promise.all([
    ...Object.entries(MODELOS).map(([clave, archivo]) => uno(`${NATURALEZA}${archivo}.glb`).then((g) => [clave, g])),
    ...TRABAJADORES.map((n) => uno(`${PERSONAJES}${n}.glb`).then((g) => [n, g])),
  ]).then((lista) => Object.fromEntries(lista));
  return cargaModelos;
}

function textoSprite(texto, color = "#ffffff", fondo = null, tam = 64) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  if (fondo) { g.fillStyle = fondo; g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill(); }
  g.font = `bold ${tam}px Nunito, Segoe UI, sans-serif`;
  g.textAlign = "center"; g.textBaseline = "middle";
  if (!fondo) { g.lineWidth = 10; g.strokeStyle = "#2a1d14"; g.strokeText(texto, 64, 68); }
  g.fillStyle = color; g.fillText(texto, 64, 68);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.renderOrder = 10;
  return s;
}

class Escena3D {
  constructor(padre, modelos) {
    this.padre = padre;
    this.m = modelos;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.imageRendering = "auto";
    padre.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COL.cielo);
    this.scene.fog = new THREE.Fog(COL.cielo, 14, 30);
    this.camara = new THREE.PerspectiveCamera(38, 1.6, 0.1, 100);
    this.controles = new OrbitControls(this.camara, this.renderer.domElement);
    Object.assign(this.controles, { enableDamping: true, enablePan: false, minDistance: 3, maxDistance: 30, maxPolarAngle: Math.PI * 0.44 });

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xa8c88a, 1.6));
    const sol = new THREE.DirectionalLight(0xfff1d6, 2.4);
    sol.position.set(6, 10, 5);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0005;
    Object.assign(sol.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
    this.scene.add(sol);

    // Plantillas ya normalizadas: después solo se clonan.
    // El pasto del Nature Kit es verde azulado: se lleva a un verde cafetal más cálido.
    // Los materiales se comparten entre clones, así que basta con cambiarlos una vez.
    for (const g of Object.values(this.m)) {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material)) {
          // glTF da metalness = 1 si el modelo no lo indica, y sin mapa de entorno lo metálico
          // se ve casi negro: estos modelos son mate.
          m.metalness = 0;
          m.roughness = 0.9;
          if (m.name === "grass") m.color.set(COL.pasto);
          if (m.name === "leafsGreen") m.color.set(COL.hoja);
        }
      });
    }
    const n = (clave, medida) => normalizar(this.m[clave].scene.clone(true), medida);
    this.plantilla = {
      bloque: n("bloque", { ancho: 1 }),
      surco: n("surco", { ancho: 0.86 }),
      arbusto: n("arbusto", { ancho: 0.8 }),
      brote: n("brote", { ancho: 0.3 }),
      cerca: n("cerca", { ancho: 1 }),
      arbol: n("arbol", { alto: 1.7 }), roble: n("roble", { alto: 1.5 }), pino: n("pino", { alto: 1.9 }),
      roca: n("roca", { ancho: 0.35 }), rocaGrande: n("rocaGrande", { ancho: 0.8 }),
      florRoja: n("florRoja", { alto: 0.25 }), florAmarilla: n("florAmarilla", { alto: 0.25 }),
      pasto: n("pasto", { ancho: 0.35 }),
    };
    // La cerca del kit es alta para casillas de 1: más bajita no tapa los cafetos.
    this.plantilla.cerca.scale.y *= 0.65;
    // El arbusto del kit es bajito; el cafeto se ve mejor un poco más alto.
    this.plantilla.arbusto.scale.y *= 1.6;
    // Tierra seca: la misma parcela con los materiales aclarados.
    this.plantilla.surcoSeco = this.plantilla.surco.clone(true);
    this.plantilla.surcoSeco.traverse((o) => {
      if (o.isMesh) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(COL.seca), 0.65); }
    });

    this.mundo = new THREE.Group();
    this.casillas = new THREE.Group();
    this.scene.add(this.mundo, this.casillas);
    this.figuras = [];
    this.corrida = 0;
    this.recienSembradas = new Set();
    this.animaciones = new Map(); // función por cuadro → resolver de su promesa
    this.reloj = new THREE.Clock();

    this.redimensionar = this.redimensionar.bind(this);
    this.observador = new ResizeObserver(this.redimensionar);
    this.observador.observe(padre);
    this.renderer.setAnimationLoop((t) => this.cuadro(t));
  }

  cuadro(t) {
    const dt = this.reloj.getDelta();
    for (const f of this.figuras) f.userData.mezclador?.update(dt);
    for (const a of [...this.animaciones.keys()]) a(t);
    this.controles.update();
    this.renderer.render(this.scene, this.camara);
  }

  redimensionar() {
    const ancho = this.padre.clientWidth || 480;
    const alto = this.padre.clientHeight || Math.round(ancho * 0.62); // ocupa el mismo marco que la vista 2D
    this.renderer.setSize(ancho, alto);
    this.camara.aspect = ancho / alto;
    this.camara.updateProjectionMatrix();
    if (this.nivel) this.encuadrar();
  }

  // Cámara alta desde el sur: se ve toda la finca sin que la cerca de adelante tape.
  // En un marco angosto (aspecto menor a 1.6) la cámara se aleja para que quepa a lo ancho.
  encuadrar() {
    const { ancho, alto } = this.nivel;
    const radio = (Math.max(ancho, alto * 1.4) * 0.9 + 2.6) * Math.max(1, 1.6 / this.camara.aspect);
    this.camara.position.set(radio * 0.08, radio * 0.9 + this.altura(0) * 0.5, radio * 0.85);
    this.controles.target.set(0, this.altura(0) * 0.5, 0);
  }

  altura(y) {
    return (this.nivel.alto - 1 - y) * ALTO_TERRAZA;
  }

  // Centro de una casilla, encima de su terraza.
  pos(x, y) {
    const { ancho, alto } = this.nivel;
    return new THREE.Vector3(x - (ancho - 1) / 2, this.altura(y), y - (alto - 1) / 2);
  }

  // Interpola durante `ms` milisegundos: paso(k) recibe k de 0 a 1 en cada cuadro.
  interpolar(ms, paso) {
    return new Promise((listo) => {
      let inicio = null;
      const f = (t) => {
        inicio ??= t;
        const k = Math.min(1, (t - inicio) / ms);
        paso(k);
        if (k >= 1) { this.animaciones.delete(f); listo(); }
      };
      this.animaciones.set(f, listo);
    });
  }

  poner(plantilla, x, y, z, { rotY = 0, escala = 1 } = {}) {
    const o = plantilla.clone(true);
    o.position.set(x, y, z);
    o.rotation.y = rotY;
    if (escala !== 1) o.scale.multiplyScalar(escala);
    return o;
  }

  // Pone la finca en el estado inicial del nivel (igual que EscenaFinca.cargar).
  cargar(nivel) {
    this.corrida++;
    for (const listo of this.animaciones.values()) listo();
    this.animaciones.clear();
    this.nivel = nivel;
    this.finca = F.crearFinca(nivel.ancho, nivel.alto, nivel.estadoInicial);
    this.recienSembradas.clear();
    this.mundo.clear();
    this.figuras.forEach((f) => { f.userData.mezclador?.stopAllAction(); this.scene.remove(f); });
    this.construirMundo();
    this.dibujarCasillas();
    this.figuras = this.finca.trabajadores.map((t, i) => this.crearTrabajador(t, i));
    this.redimensionar(); // también encuadra la cámara
  }

  construirMundo() {
    const { ancho, alto } = this.nivel;
    const P = this.plantilla;
    const rnd = rngDesde(`${ancho}x${alto}`);
    const base = 0.5; // parte de cada bloque que queda bajo el suelo
    // Terrazas: una fila de bloques por hilera, con una casilla de orilla a cada lado,
    // más una fila de ladera detrás y dos de pasto adelante.
    for (let y = -2; y < alto + 3; y++) {
      const h = y < 0 ? this.altura(0) + 0.3 * -y : y >= alto ? 0 : this.altura(y);
      for (let x = -3; x < ancho + 3; x++) {
        const b = this.poner(P.bloque, x - (ancho - 1) / 2, -base, y - (alto - 1) / 2);
        b.scale.y = h + base;
        this.mundo.add(b);
      }
    }
    // Cerca alrededor de la zona de cultivo, a la altura de cada terraza.
    for (let y = 0; y < alto; y++) {
      const h = this.altura(y);
      for (const lado of [-1, 1]) {
        const x = lado * (ancho / 2 + 0.02);
        this.mundo.add(this.poner(P.cerca, x, h, y - (alto - 1) / 2, { rotY: Math.PI / 2 }));
      }
    }
    for (let x = 0; x < ancho; x++) {
      const px = x - (ancho - 1) / 2;
      this.mundo.add(this.poner(P.cerca, px, this.altura(alto - 1), alto / 2 + 0.02));
      this.mundo.add(this.poner(P.cerca, px, this.altura(0), -alto / 2 - 0.02));
    }
    // Árboles, rocas, flores y matas de pasto fuera de la cerca (siempre en el mismo lugar).
    const libres = [];
    for (let y = -2; y < alto + 3; y++) {
      for (let x = -3; x < ancho + 3; x++) {
        const adentro = x >= 0 && x < ancho && y >= 0 && y < alto;
        if (!adentro) libres.push([x, y]);
      }
    }
    for (const [x, y] of libres) {
      const r = rnd();
      const h = y < 0 ? this.altura(0) + 0.3 * -y : y >= alto ? 0 : this.altura(y);
      const px = x - (ancho - 1) / 2 + (rnd() - 0.5) * 0.4;
      const pz = y - (alto - 1) / 2 + (rnd() - 0.5) * 0.4;
      const giro = rnd() * Math.PI * 2;
      // Árboles solo atrás y a los lados: adelante taparían la finca desde la cámara.
      const lejos = (x < -1 || x > ancho || y < -1) && y <= alto;
      const adelante = y >= alto;
      let pieza = null;
      if (lejos && r < 0.45) pieza = [P.arbol, P.roble, P.pino][Math.floor(rnd() * 3)];
      else if (adelante && r < 0.55) pieza = null;
      else if (r < 0.55) pieza = P.rocaGrande;
      else if (r < 0.68) pieza = P.roca;
      else if (r < 0.78) pieza = rnd() < 0.5 ? P.florRoja : P.florAmarilla;
      else if (r < 0.92) pieza = P.pasto;
      if (pieza) this.mundo.add(this.poner(pieza, px, h, pz, { rotY: giro, escala: 0.85 + rnd() * 0.3 }));
    }
  }

  dibujarCasillas() {
    this.casillas.clear();
    const { ancho, alto } = this.nivel;
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const c = F.casilla(this.finca, x, y);
        const p = this.pos(x, y);
        const parcela = this.poner(c.seca ? this.plantilla.surcoSeco : this.plantilla.surco, p.x, p.y + 0.005, p.z);
        parcela.scale.z *= 1.45; // los surcos cubren casi toda la casilla
        this.casillas.add(parcela);
        if ((this.nivel.marcas ?? []).some((m) => m.x === x && m.y === y)) this.casillas.add(this.marca(p));
        if (c.planta) this.casillas.add(this.cafeto(p, c, this.recienSembradas.has(`${x},${y}`)));
      }
    }
  }

  marca(p) {
    const g = new THREE.Group();
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.03, 6, 4), mat(COL.marca, { emissive: 0x2a6000 }));
    aro.rotation.set(Math.PI / 2, 0, Math.PI / 4);
    aro.position.set(p.x, p.y + 0.06, p.z);
    const asta = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 5), mat(COL.tronco));
    asta.position.set(p.x + 0.34, p.y + 0.35, p.z - 0.34);
    const bandera = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 3), mat(0xd62828));
    bandera.rotation.z = -Math.PI / 2;
    bandera.position.set(p.x + 0.48, p.y + 0.6, p.z - 0.34);
    g.add(aro, asta, bandera);
    g.traverse((o) => (o.castShadow = true));
    return g;
  }

  cafeto(p, c, brote) {
    if (brote) return this.poner(this.plantilla.brote, p.x, p.y + 0.03, p.z);
    const g = new THREE.Group();
    g.add(this.poner(this.plantilla.arbusto, p.x, p.y + 0.03, p.z));
    if (!c.cosechado) {
      // Granos de café alrededor del arbusto: rojos si está maduro, verdes si no.
      const grano = new THREE.SphereGeometry(0.055, 8, 6);
      const material = mat(c.maduro ? COL.maduro : COL.verde, { roughness: 0.35, flatShading: false });
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + (k % 2) * 0.3;
        const b = new THREE.Mesh(grano, material);
        const r = 0.31 + (k % 3) * 0.035;
        b.position.set(p.x + Math.cos(a) * r, p.y + 0.18 + (k % 4) * 0.1, p.z + Math.sin(a) * r);
        b.castShadow = true;
        g.add(b);
      }
    }
    return g;
  }

  crearTrabajador(t, i) {
    const datos = this.m[TRABAJADORES[i % TRABAJADORES.length]];
    const modelo = clonarConEsqueleto(datos.scene);
    const g = normalizar(modelo, { alto: 0.62 });
    g.userData.mezclador = new THREE.AnimationMixer(modelo);
    g.userData.clips = Object.fromEntries(datos.animations.map((a) => [a.name, a]));
    this.ponerSombrero(g, modelo);
    if (this.finca.trabajadores.length > 1) {
      const n = textoSprite(String(i), "#1f2933", "#ffffff", 70);
      n.scale.set(0.24 / g.scale.x, 0.24 / g.scale.y, 1);
      n.position.y = 0.95 / g.scale.y;
      g.add(n);
    }
    this.colocar(g, t.x, t.y);
    this.scene.add(g);
    this.posar(g, "idle");
    return g;
  }

  // Sombrero de paja sobre la cabeza del modelo: así se ven caficultores.
  ponerSombrero(g, modelo) {
    const cabeza = modelo.getObjectByName("head");
    if (!cabeza) return;
    g.updateMatrixWorld(true);
    const caja = new THREE.Box3().setFromObject(cabeza);
    const tam = caja.getSize(new THREE.Vector3());
    const escala = cabeza.getWorldScale(new THREE.Vector3());
    const sombrero = new THREE.Group();
    const ala = new THREE.Mesh(new THREE.CylinderGeometry(tam.x * 0.95, tam.x * 0.95, tam.y * 0.08, 14), mat(COL.paja));
    const copa = new THREE.Mesh(new THREE.CylinderGeometry(tam.x * 0.42, tam.x * 0.5, tam.y * 0.32, 14), mat(COL.paja));
    copa.position.y = tam.y * 0.18;
    const cinta = new THREE.Mesh(new THREE.CylinderGeometry(tam.x * 0.51, tam.x * 0.51, tam.y * 0.08, 14), mat(COL.pajaOscura));
    cinta.position.y = tam.y * 0.06;
    sombrero.add(ala, copa, cinta);
    sombrero.traverse((o) => (o.castShadow = true));
    // Pasar de medidas del mundo a las de la cabeza.
    sombrero.scale.set(1 / escala.x, 1 / escala.y, 1 / escala.z);
    const tope = cabeza.worldToLocal(new THREE.Vector3((caja.min.x + caja.max.x) / 2, caja.max.y, (caja.min.z + caja.max.z) / 2));
    sombrero.position.copy(tope);
    cabeza.add(sombrero);
  }

  // Cambia la animación del trabajador con una transición suave.
  posar(g, nombre, { unaVez = false, duracion } = {}) {
    const { mezclador, clips, actual } = g.userData;
    const clip = clips[nombre];
    if (!clip) return;
    const accion = mezclador.clipAction(clip);
    accion.reset();
    accion.setLoop(unaVez ? THREE.LoopOnce : THREE.LoopRepeat);
    accion.clampWhenFinished = unaVez;
    if (duracion) accion.setDuration(duracion / 1000);
    else accion.timeScale = 1;
    accion.play();
    if (actual && actual !== accion) actual.crossFadeTo(accion, 0.15, false);
    g.userData.actual = accion;
  }

  colocar(g, x, y) {
    const p = this.pos(x, y);
    g.position.set(p.x + 0.2, p.y + 0.02, p.z + 0.24);
  }

  flotar(texto, p, color) {
    const s = textoSprite(texto, color);
    s.scale.set(0.6, 0.6, 1);
    s.position.set(p.x, p.y + 0.9, p.z);
    this.scene.add(s);
    this.interpolar(750, (k) => {
      s.position.y = p.y + 0.9 + k * 0.6;
      s.material.opacity = 1 - k;
      if (k >= 1) { this.scene.remove(s); s.material.map.dispose(); }
    });
  }

  /**
   * Anima las acciones una por una, con la misma firma que EscenaFinca.animar:
   * alPaso(accion, i) antes de cada una y control.esperar() para pausa y paso a paso.
   * Devuelve false si se interrumpió (alguien volvió a llamar a cargar()).
   */
  async animar(acciones, { ms = 300, alPaso, control } = {}) {
    const corrida = this.corrida;
    for (const [i, a] of acciones.entries()) {
      if (control) await control.esperar();
      if (corrida !== this.corrida) return false;
      alPaso?.(a, i);
      await this.animarUna(a, ms);
    }
    return corrida === this.corrida;
  }

  async animarUna(a, ms) {
    const q = a.quien ?? 0;
    const t = this.finca.trabajadores[q];
    const g = this.figuras[q];
    switch (a.tipo) {
      case "mover": F.mover(this.finca, a.dir, q); break;
      case "sembrar": F.sembrar(this.finca, q); this.recienSembradas.add(`${t.x},${t.y}`); break;
      case "regar": F.regar(this.finca, q); break;
      case "cosechar": F.cosechar(this.finca, q); break;
    }
    if (a.tipo === "mover") {
      g.rotation.y = { norte: Math.PI, sur: 0, este: Math.PI / 2, oeste: -Math.PI / 2 }[a.dir];
      this.posar(g, "walk");
      const p0 = g.position.clone();
      const destino = this.pos(t.x, t.y);
      const p1 = new THREE.Vector3(destino.x + 0.2, destino.y + 0.02, destino.z + 0.24);
      await this.interpolar(ms * 0.85, (k) => g.position.lerpVectors(p0, p1, facil(k)));
      this.posar(g, "idle");
      return;
    }
    g.rotation.y = 0; // de frente a la cámara para que se vea lo que hace
    this.posar(g, a.tipo === "cosechar" ? "pick-up" : "interact-right", { unaVez: true, duracion: ms * 0.8 });
    const p = this.pos(t.x, t.y);
    await this.interpolar(ms * 0.4, () => {});
    this.dibujarCasillas();
    if (a.tipo === "cosechar") this.flotar("+1 ☕", p, "#ffe08a");
    if (a.tipo === "regar") this.flotar("💧", p, "#ffffff");
    if (a.tipo === "sembrar") this.flotar("🌱", p, "#ffffff");
    await this.interpolar(ms * 0.45, () => {});
    this.posar(g, "idle");
  }

  sacudir(quien = 0) {
    const g = this.figuras[quien];
    if (!g) return;
    this.posar(g, "emote-no", { unaVez: true });
  }

  destroy() {
    this.renderer.setAnimationLoop(null);
    this.observador.disconnect();
    this.controles.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

// Crea la vista 3D dentro de `padre` cuando terminan de cargar los modelos.
export async function crearEscena3D(padre) {
  const modelos = await cargarModelos();
  return new Escena3D(padre, modelos);
}
