import { useEffect, useState } from "react";
import Nivel from "./Nivel.jsx";
import Acceso from "./Acceso.jsx";
import * as api from "../api.js";

const NIVELES = Object.values(import.meta.glob("../niveles/nivel-*.json", { eager: true, import: "default" })).sort(
  (a, b) => a.id - b.id,
);

export default function App() {
  const [sesion, setSesion] = useState(api.sesionGuardada);
  const [progreso, setProgreso] = useState(null); // { completados, granos } traído de la API
  const [error, setError] = useState(null);
  const [actual, setActual] = useState(null);

  function salir() {
    api.guardarSesion(null);
    setSesion(null);
    setProgreso(null);
    setActual(null);
  }

  function fallo(e) {
    if (e.estado === 401) return salir(); // token vencido o inválido
    setError(e.message);
  }

  useEffect(() => {
    if (!sesion) return;
    Promise.all([api.yo(), api.progreso(sesion.usuario.id)])
      .then(([u, filas]) => setProgreso({ granos: u.granos, completados: filas.filter((f) => f.completado).map((f) => f.nivelId) }))
      .catch(fallo);
  }, [sesion]);

  if (!sesion) {
    return (
      <Acceso
        onEntrar={(s) => {
          api.guardarSesion(s);
          setError(null);
          setSesion(s);
        }}
      />
    );
  }
  if (!progreso) {
    return (
      <main className="mapa">
        <p role={error ? "alert" : "status"}>{error ?? "Cargando tu finca…"}</p>
        {error && <button onClick={salir}>Salir</button>}
      </main>
    );
  }

  const desbloqueado = (i) => i === 0 || progreso.completados.includes(NIVELES[i - 1].id);

  // Reporta el intento a la API y actualiza granos y niveles completados con su respuesta.
  async function reportar(nivel, datos) {
    try {
      const r = await api.reportar(sesion.usuario.id, { nivelId: nivel.id, ...datos });
      setProgreso((p) => ({
        granos: r.granos,
        completados: r.completado && !p.completados.includes(nivel.id) ? [...p.completados, nivel.id] : p.completados,
      }));
      setError(null);
    } catch (e) {
      fallo(e);
    }
  }

  if (actual !== null) {
    const nivel = NIVELES[actual];
    const haySiguiente = actual + 1 < NIVELES.length;
    return (
      <Nivel
        key={nivel.id}
        nivel={nivel}
        onIntento={reportar}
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
        <p className="granos">
          {sesion.usuario.nombre} · Granos: ☕ {progreso.granos} <button onClick={salir}>Salir</button>
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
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
