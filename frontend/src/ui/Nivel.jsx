import { useEffect, useRef, useState } from "react";
import Lienzo from "../juego/Lienzo.jsx";
import Editor from "./Editor.jsx";
import Texto from "./Texto.jsx";
import { ejecutar, contarLineas } from "../interprete/ejecutar.js";
import funciones from "../niveles/funciones.json";
import * as api from "../api.js";

const VELOCIDADES = { lento: 600, normal: 300, rápido: 80 };

// Pantalla de un nivel: lección, finca, editor, botón Ejecutar y resultado.
export default function Nivel({ nivel, granos, onGranos, onFallo, onIntento, onVolver, onSiguiente }) {
  const escena = useRef(null);
  const editor = useRef(null);
  const [corriendo, setCorriendo] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [velocidad, setVelocidad] = useState("normal");

  async function correr() {
    const codigo = editor.current.codigo();
    setCorriendo(true);
    setResultado(null);
    escena.current.cargar(nivel);

    let r;
    try {
      r = await ejecutar(codigo, nivel);
    } catch (e) {
      r = { acciones: [], salida: "", error: { tipo: "ErrorInterno", linea: null, mensaje: e.message } };
    }

    const completo = await escena.current.animar(r.acciones, {
      ms: VELOCIDADES[velocidad],
      alPaso: (a) => editor.current.resaltar(a.linea),
    });
    setCorriendo(false);
    if (!completo) return; // lo detuvieron

    if (r.error) {
      editor.current.resaltar(r.error.linea, "linea-error");
      escena.current.sacudir();
    } else {
      editor.current.resaltar(null);
    }
    // Los errores de Python también cuentan como intento; el backend solo suma granos en el primer éxito.
    onIntento(nivel, { exito: Boolean(r.exito), acciones: Math.min(r.acciones.length, 1000), lineas: Math.min(contarLineas(codigo), 1000), codigo });
    setResultado(r);
  }

  function detener() {
    escena.current.cargar(nivel);
    editor.current.resaltar(null);
    setCorriendo(false);
  }

  function reiniciar() {
    detener();
    editor.current.poner(nivel.codigoInicial ?? "");
    setResultado(null);
  }

  return (
    <div className="nivel">
      <header className="barra">
        <button onClick={onVolver}>← Mapa</button>
        <h1>
          Nivel {nivel.id}: {nivel.titulo} <span className="concepto">{nivel.concepto}</span>
        </h1>
        <span className="granos">☕ {nivel.granos} granos</span>
      </header>

      <aside className="leccion">
        <p className="objetivo">
          <strong>Objetivo:</strong> {nivel.objetivo}
        </p>
        {nivel.leccion?.map((p) => (
          <details key={p.titulo} open={nivel.leccion.length === 1}>
            <summary>{p.titulo}</summary>
            <p>
              <Texto>{p.texto}</Texto>
            </p>
            {p.codigo && <pre>{p.codigo}</pre>}
          </details>
        ))}
        <h3>Órdenes que conoce tu trabajador</h3>
        <ul className="fichas">
          {nivel.funciones.map((n) =>
            funciones[n] ? (
              <li key={n}>
                <code>{funciones[n].firma}</code> — {funciones[n].descripcion}
              </li>
            ) : null,
          )}
        </ul>
        <Ayuda
          nivelId={nivel.id}
          granos={granos}
          onGranos={onGranos}
          onFallo={onFallo}
          contexto={() => ({ codigo: editor.current.codigo(), error: resultado?.error ?? null })}
        />
      </aside>

      <section className="centro">
        <Lienzo nivel={nivel} escenaRef={escena} />
        <p className="brujula">⬆ norte · ⬇ sur · ➡ este · ⬅ oeste</p>
        {resultado && <Resultado r={resultado} nivel={nivel} onSiguiente={onSiguiente} />}
      </section>

      <section className="codigo">
        <Editor ref={editor} codigoInicial={nivel.codigoInicial ?? ""} />
        {nivel.fragmentos?.length > 0 && (
          <div className="fragmentos">
            {nivel.fragmentos.map((f) => (
              <button key={f.etiqueta} disabled={corriendo} onClick={() => editor.current.insertar(f.codigo)}>
                {f.etiqueta}
              </button>
            ))}
          </div>
        )}
        <div className="acciones">
          {corriendo ? (
            <button className="principal" onClick={detener}>
              ■ Detener
            </button>
          ) : (
            <button className="principal" onClick={correr}>
              ▶ Ejecutar
            </button>
          )}
          <button onClick={reiniciar} disabled={corriendo}>
            Reiniciar código
          </button>
          <label>
            Velocidad{" "}
            <select value={velocidad} onChange={(e) => setVelocidad(e.target.value)} disabled={corriendo}>
              {Object.keys(VELOCIDADES).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        {nivel.maxLineas && <p className="nota">Máximo {nivel.maxLineas} líneas (sin contar comentarios ni líneas vacías).</p>}
      </section>
    </div>
  );
}

function Resultado({ r, nivel, onSiguiente }) {
  return (
    <div className={`resultado ${r.exito ? "bien" : "mal"}`} role="status">
      {r.error ? (
        <>
          <strong>
            {r.error.tipo}
            {r.error.linea ? ` en la línea ${r.error.linea}` : ""}
          </strong>
          <p>{r.error.mensaje}</p>
        </>
      ) : r.exito ? (
        <>
          <strong>¡Nivel superado! +{nivel.granos} granos ☕</strong>
          {nivel.aprendiste && (
            <p>
              <Texto>{nivel.aprendiste}</Texto>
            </p>
          )}
          {onSiguiente && <button onClick={onSiguiente}>Siguiente nivel →</button>}
        </>
      ) : (
        <>
          <strong>Todavía no</strong>
          <p>{r.motivo ?? "El trabajador terminó, pero no se cumplió el objetivo."}</p>
        </>
      )}
      {r.salida && <pre className="salida">{r.salida}</pre>}
    </div>
  );
}

// Pistas (las compra el backend con granos) y tutor de IA.
function Ayuda({ nivelId, granos, onGranos, onFallo, contexto }) {
  const [pistas, setPistas] = useState([]);
  const [total, setTotal] = useState(0);
  const [respuesta, setRespuesta] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    api.nivel(nivelId).then((d) => (setPistas(d.pistas), setTotal(d.totalPistas)), (e) => setAviso(e.message));
  }, [nivelId]);

  async function llamar(fn) {
    setOcupado(true);
    setAviso(null);
    try {
      await fn();
    } catch (e) {
      if (e.estado === 401) return onFallo(e);
      setAviso(e.message);
    } finally {
      setOcupado(false);
    }
  }

  const pedirPista = () =>
    llamar(async () => {
      const r = await api.pista(nivelId);
      setPistas((p) => [...p, r.pista]);
      onGranos(r.granos);
    });

  function preguntar(e) {
    e.preventDefault();
    const pregunta = new FormData(e.currentTarget).get("pregunta").trim();
    llamar(async () => {
      const r = await api.tutor({ nivelId, ...contexto(), ...(pregunta && { pregunta }) });
      setRespuesta(r.mensaje);
    });
  }

  return (
    <section className="ayuda" aria-labelledby="titulo-ayuda">
      <h3 id="titulo-ayuda">¿Atorado?</h3>
      {pistas.length > 0 && (
        <ol className="pistas">
          {pistas.map((p) => (
            <li key={p}>
              <Texto>{p}</Texto>
            </li>
          ))}
        </ol>
      )}
      <button onClick={pedirPista} disabled={ocupado || pistas.length >= total}>
        {pistas.length >= total ? "Ya tienes todas las pistas" : `Pedir pista ${pistas.length + 1} de ${total}`}
      </button>
      <p className="nota">La primera pista es gratis; las demás cuestan granos. Tienes ☕ {granos}.</p>

      <form className="tutor" onSubmit={preguntar}>
        <label htmlFor="pregunta">Pregúntale al tutor (usa tu código y tu último error)</label>
        <textarea id="pregunta" name="pregunta" rows={2} maxLength={500} placeholder="Opcional: ¿qué no entiendes?" />
        <button disabled={ocupado}>{ocupado ? "Pensando…" : "Preguntar al tutor"}</button>
      </form>
      {respuesta && (
        <p className="respuesta-tutor" role="status">
          <Texto>{respuesta}</Texto>
        </p>
      )}
      {aviso && (
        <p className="error" role="alert">
          {aviso}
        </p>
      )}
    </section>
  );
}
