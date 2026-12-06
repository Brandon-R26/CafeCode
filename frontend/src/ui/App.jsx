import { useState } from "react";
import Nivel from "./Nivel.jsx";

const NIVELES = Object.values(import.meta.glob("../niveles/nivel-*.json", { eager: true, import: "default" })).sort(
  (a, b) => a.id - b.id,
);

// shortcut: el progreso vive en localStorage; pasarlo a /progreso cuando exista la API (parte 3).
const CLAVE = "cafecode.progreso";
const leer = () => {
  try {
    return { completados: [], granos: 0, ...JSON.parse(localStorage.getItem(CLAVE)) };
  } catch {
    return { completados: [], granos: 0 };
  }
};

export default function App() {
  const [progreso, setProgreso] = useState(leer);
  const [actual, setActual] = useState(null);

  const desbloqueado = (i) => i === 0 || progreso.completados.includes(NIVELES[i - 1].id);

  function superado(nivel) {
    setProgreso((p) => {
      if (p.completados.includes(nivel.id)) return p;
      const nuevo = { completados: [...p.completados, nivel.id], granos: p.granos + nivel.granos };
      localStorage.setItem(CLAVE, JSON.stringify(nuevo));
      return nuevo;
    });
  }

  if (actual !== null) {
    const nivel = NIVELES[actual];
    const haySiguiente = actual + 1 < NIVELES.length;
    return (
      <Nivel
        key={nivel.id}
        nivel={nivel}
        onSuperado={superado}
        onVolver={() => setActual(null)}
        onSiguiente={haySiguiente ? () => setActual(actual + 1) : null}
      />
    );
  }

  return (
    <main className="mapa">
      <header>
        <h1>☕ CafeCode</h1>
        <p>Tu finca de café se maneja con Python. Cada nivel te enseña algo nuevo.</p>
        <p className="granos">Granos: ☕ {progreso.granos}</p>
      </header>
      <ol className="lista-niveles">
        {NIVELES.map((n, i) => {
          const abierto = desbloqueado(i);
          const hecho = progreso.completados.includes(n.id);
          return (
            <li key={n.id}>
              <button disabled={!abierto} onClick={() => setActual(i)} className={hecho ? "hecho" : ""}>
                <span className="numero" aria-hidden="true">
                  {hecho ? "✓" : abierto ? n.id : "🔒"}
                </span>
                <span>
                  <strong>
                    Nivel {n.id}: {n.titulo}
                  </strong>
                  <small>{abierto ? n.concepto : "Bloqueado: supera el nivel anterior"}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
