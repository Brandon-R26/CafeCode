import { useEffect, useState } from "react";
import Nivel from "./Nivel.jsx";
import Acceso from "./Acceso.jsx";
import * as api from "../api.js";

const NIVELES = Object.values(import.meta.glob("../niveles/nivel-*.json", { eager: true, import: "default" })).sort(
  (a, b) => a.id - b.id,
);

export default function App() {
  const [sesion, setSesion] = useState(api.sesionGuardada);
  const [progreso, setProgreso] = useState(null); // { completados, granos, insignias } traído de la API
  const [error, setError] = useState(null);
  const [actual, setActual] = useState(null);
  const [ranking, setRanking] = useState([]);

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
      .then(([u, filas]) =>
        setProgreso({ granos: u.granos, insignias: u.insignias, completados: filas.filter((f) => f.completado).map((f) => f.nivelId) }),
      )
      .catch(fallo);
  }, [sesion]);

  // El ranking se recarga cada vez que se vuelve al mapa.
  useEffect(() => {
    if (sesion && actual === null) api.ranking().then(setRanking, fallo);
  }, [sesion, actual]);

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
        ...p,
        granos: r.granos,
        completados: r.completado && !p.completados.includes(nivel.id) ? [...p.completados, nivel.id] : p.completados,
      }));
      // La respuesta trae solo los códigos de las insignias nuevas; /usuarios/me trae nombre y descripción.
      if (r.insigniasNuevas?.length) {
        const u = await api.yo();
        setProgreso((p) => ({ ...p, insignias: u.insignias }));
      }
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
        granos={progreso.granos}
        onGranos={(granos) => setProgreso((p) => ({ ...p, granos }))}
        onFallo={fallo}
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

      <section aria-labelledby="titulo-insignias">
        <h2 id="titulo-insignias">Insignias</h2>
        {progreso.insignias.length ? (
          <ul className="insignias">
            {progreso.insignias.map((i) => (
              <li key={i.codigo} title={i.descripcion}>
                🏅 <strong>{i.nombre}</strong>
                <small>{i.descripcion}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nota">Todavía no tienes insignias. Supera tu primer nivel para ganar una.</p>
        )}
      </section>

      <section aria-labelledby="titulo-ranking">
        <h2 id="titulo-ranking">Ranking</h2>
        {ranking.length ? (
          <table className="ranking">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Estudiante</th>
                <th scope="col">Niveles</th>
                <th scope="col">Acciones</th>
                <th scope="col">Granos</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((f) => (
                <tr key={f.usuarioId} className={f.usuarioId === sesion.usuario.id ? "yo" : ""}>
                  <td>{f.puesto}</td>
                  <td>{f.nombre}</td>
                  <td>{f.nivelesCompletados}</td>
                  <td>{f.accionesTotales}</td>
                  <td>{f.granosGanados}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="nota">Nadie ha completado un nivel todavía. ¡Sé el primero!</p>
        )}
      </section>

      <p className="creditos">Gráficos: Kenney (Tiny Farm, Nature Kit, Blocky Characters) · CC0 · kenney.nl</p>
    </main>
  );
}
