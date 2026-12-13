// Recorrido guiado del nivel (campo "guia" del JSON): resalta un elemento de la pantalla,
// marcado con data-guia="…", y explica qué es. Se muestra la primera vez que se abre el nivel.
import { useEffect, useLayoutEffect, useState } from "react";

export default function Guia({ pasos, onTerminar }) {
  const [i, setI] = useState(0);
  const [caja, setCaja] = useState(null);
  const paso = pasos[i];

  useLayoutEffect(() => {
    const medir = () => {
      const el = document.querySelector(`[data-guia="${paso?.apunta}"]`);
      if (!el) return setCaja(null);
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      const r = el.getBoundingClientRect();
      setCaja({ x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 });
    };
    medir();
    const t = setTimeout(medir, 350); // después del scroll suave
    window.addEventListener("resize", medir);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", medir);
    };
  }, [paso]);

  useEffect(() => {
    const tecla = (e) => e.key === "Escape" && onTerminar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onTerminar]);

  if (!paso) return null;
  const ultimo = i === pasos.length - 1;
  // El globo va debajo del elemento si cabe; si no, arriba.
  const abajo = !caja || caja.y + caja.h + 170 < window.innerHeight;
  const globo = caja
    ? {
        left: Math.max(12, Math.min(caja.x, window.innerWidth - 340)),
        top: abajo ? caja.y + caja.h + 10 : undefined,
        bottom: abajo ? undefined : window.innerHeight - caja.y + 10,
      }
    : { left: "50%", top: "40%", transform: "translateX(-50%)" };

  return (
    <div className="guia">
      {caja && <div className="guia-foco" style={{ left: caja.x, top: caja.y, width: caja.w, height: caja.h }} />}
      <div className="guia-globo" style={globo} role="dialog" aria-label="Guía del nivel">
        <div className="guia-cuenta">
          {i + 1} de {pasos.length}
        </div>
        <p>{paso.texto}</p>
        <div className="guia-botones">
          <button className="enlace" onClick={onTerminar}>
            Saltar
          </button>
          <button className="principal" autoFocus onClick={() => (ultimo ? onTerminar() : setI(i + 1))}>
            {ultimo ? "¡Entendido!" : "Siguiente →"}
          </button>
        </div>
      </div>
    </div>
  );
}
