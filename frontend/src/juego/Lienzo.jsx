import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { EscenaFinca, tamano } from "./EscenaFinca.js";

// Monta la finca en un div y deja la escena en escenaRef.current.
//   modo "2d": juego de Phaser (EscenaFinca).
//   modo "3d": Three.js (EscenaFinca3D), que se descarga solo si alguien elige la vista 3D.
// Las dos escenas tienen la misma interfaz: cargar(nivel), animar(acciones, opciones) y sacudir().
// onLista(true|false) avisa cuándo la escena puede animar (la 3D tarda en cargar sus modelos).
export default function Lienzo({ nivel, escenaRef, modo = "2d", onLista }) {
  const div = useRef(null);

  useEffect(() => {
    let cancelado = false;
    let destruir = () => {};
    onLista?.(false);

    if (modo === "3d") {
      import("./EscenaFinca3D.js")
        .then((m) => m.crearEscena3D(div.current))
        .then((escena) => {
          if (cancelado) return escena.destroy();
          escena.cargar(nivel);
          escenaRef.current = escena;
          destruir = () => escena.destroy();
          onLista?.(true);
        });
    } else {
      const escena = new EscenaFinca();
      escena.nivel = nivel;
      const { ancho, alto } = tamano(nivel);
      const juego = new Phaser.Game({
        type: Phaser.AUTO,
        parent: div.current,
        backgroundColor: "#84c669",
        render: { smoothPixelArt: true }, // los tiles de 16 px se agrandan sin verse borrosos
        audio: { noAudio: true }, // sin sonido: evita avisos de AudioContext al recrear el juego
        banner: false,
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: ancho, height: alto },
        scene: escena,
      });
      escenaRef.current = escena;
      destruir = () => juego.destroy(true);
      onLista?.(true);
    }

    return () => {
      cancelado = true;
      escenaRef.current = null;
      destruir();
    };
    // El juego se crea una vez por modo; los cambios de nivel van por escena.cargar().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo]);

  useEffect(() => {
    escenaRef.current?.cargar(nivel);
  }, [nivel, escenaRef]);

  // En 2D el marco toma la proporción de la finca, para que no queden franjas vacías.
  const { ancho, alto } = tamano(nivel);
  const estilo = modo === "2d" ? { aspectRatio: `${ancho} / ${alto}` } : undefined;
  return <div ref={div} className={`lienzo lienzo-${modo}`} style={estilo} />;
}
