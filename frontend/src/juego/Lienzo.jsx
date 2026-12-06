import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { EscenaFinca } from "./EscenaFinca.js";

// Monta el juego de Phaser en un div y deja la escena en escenaRef.current.
export default function Lienzo({ nivel, escenaRef }) {
  const div = useRef(null);

  useEffect(() => {
    const escena = new EscenaFinca();
    escena.nivel = nivel;
    const juego = new Phaser.Game({
      type: Phaser.AUTO,
      parent: div.current,
      backgroundColor: "#4e7d2e",
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: nivel.ancho * 64, height: nivel.alto * 64 },
      scene: escena,
    });
    escenaRef.current = escena;
    return () => {
      escenaRef.current = null;
      juego.destroy(true);
    };
    // El juego se crea una vez; los cambios de nivel van por escena.cargar().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    escenaRef.current?.cargar(nivel);
  }, [nivel, escenaRef]);

  return <div ref={div} className="lienzo" />;
}
