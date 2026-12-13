import { useEffect, useRef, useState } from "react";
import Lienzo from "../juego/Lienzo.jsx";
import Editor from "./Editor.jsx";
import Texto from "./Texto.jsx";
import Guia from "./Guia.jsx";
import { ejecutar, contarLineas } from "../interprete/ejecutar.js";
import funciones from "../niveles/funciones.json";
import * as api from "../api.js";

const VELOCIDADES = { lento: 600, normal: 300, rápido: 80 };

// Cómo se ve cada acción en el indicador de paso a paso.
const describir = (a) => (a.tipo === "mover" ? `mover("${a.dir}")` : `${a.tipo}()`);

// Lo que el navegador recuerda entre visitas: la vista elegida y las guías ya vistas.
const leer = (clave, defecto) => {
  try {
    return JSON.parse(localStorage.getItem(clave)) ?? defecto;
  } catch {
    return defecto;
  }
};
const guardar = (clave, valor) => localStorage.setItem(clave, JSON.stringify(valor));

// Pausa y paso a paso: la escena llama a control.esperar() antes de cada acción.
function crearControl() {
  return {
    pausado: false,
    despertar: null,
    esperar() {
      if (!this.pausado) return Promise.resolve();
      return new Promise((r) => (this.despertar = r));
    },
    seguir() {
      const d = this.despertar;
      this.despertar = null;
      d?.();
    },
  };
}

// Pantalla de un nivel: lección, finca, editor, botón Ejecutar y resultado.
export default function Nivel({ nivel, granos, onGranos, onFallo, onIntento, onVolver, onSiguiente }) {
  const escena = useRef(null);
  const editor = useRef(null);
  const control = useRef(crearControl());
  const [fase, setFase] = useState("quieto"); // quieto | corriendo | pausado
  const [resultado, setResultado] = useState(null);
  const [velocidad, setVelocidad] = useState("normal");
  const [modo, setModo] = useState(() => leer("cafecode.vista", "2d")); // 2d | 3d
  const [lista, setLista] = useState(false); // la escena está lista para animar
  const [paso, setPaso] = useState(null); // { i, total, texto }
  const [guia, setGuia] = useState(() => nivel.guia?.length > 0 && !leer("cafecode.guias", []).includes(nivel.id));
  const corriendo = fase !== "quieto";

  function cambiarModo(m) {
    guardar("cafecode.vista", m);
    setModo(m);
  }

  function terminarGuia() {
    guardar("cafecode.guias", [...new Set([...leer("cafecode.guias", []), nivel.id])]);
    setGuia(false);
  }

  async function correr(pasoAPaso = false) {
    const codigo = editor.current.codigo();
    const ctl = control.current;
    ctl.pausado = pasoAPaso;
    setFase(pasoAPaso ? "pausado" : "corriendo");
    setResultado(null);
    setPaso(null);
    escena.current.cargar(nivel);

    let r;
    try {
      r = await ejecutar(codigo, nivel);
    } catch (e) {
      r = { acciones: [], salida: "", error: { tipo: "ErrorInterno", linea: null, mensaje: e.message } };
    }

    const completo = await escena.current.animar(r.acciones, {
      ms: VELOCIDADES[velocidad],
      control: { esperar: () => (ctl.pausado && setFase("pausado"), ctl.esperar()) },
      alPaso: (a, i) => {
        if (!ctl.pausado) setFase("corriendo");
        editor.current.resaltar(a.linea);
        const quien = a.quien ? ` (trabajador ${a.quien})` : "";
        setPaso({ i: i + 1, total: r.acciones.length, texto: `${describir(a)}${quien} · línea ${a.linea}` });
      },
    });
    setFase("quieto");
    if (!completo) return; // lo detuvieron

    if (r.error) {
      editor.current.resaltar(r.error.linea, "linea-error");
      escena.current.sacudir();
    } else {
      editor.current.resaltar(null);
    }
    // Los errores de Python también cuentan como intento; el backend solo suma granos en el primer éxito.
    onIntento(nivel, { exito: Boolean(r.exito), acciones: Math.min(r.acciones.length, 1000), lineas: Math.min(contarLineas(codigo), 1000), codigo });
    setResultado({ ...r, lineasCodigo: contarLineas(codigo) });
  }

  const pausar = () => (control.current.pausado = true);
  function continuar() {
    control.current.pausado = false;
    setFase("corriendo");
    control.current.seguir();
  }
  const unPaso = () => control.current.seguir(); // sigue pausado: avanza solo una acción

  function detener() {
    escena.current.cargar(nivel); // cambia la corrida: la animación en curso se corta
    control.current.pausado = false;
    control.current.seguir();
    editor.current.resaltar(null);
    setPaso(null);
    setFase("quieto");
  }

  function reiniciar() {
    detener();
    editor.current.poner(nivel.codigoInicial ?? "");
    setResultado(null);
  }

  // Al salir del nivel, una animación pausada no debe quedarse esperando.
  useEffect(() => () => control.current.seguir(), []);

  return (
    <div className="nivel">
      <header className="barra">
        <button onClick={onVolver}>← Mapa</button>
        <h1>
          Nivel {nivel.id}: {nivel.titulo} <span className="concepto">{nivel.concepto}</span>
        </h1>
        {nivel.guia?.length > 0 && (
          <button className="enlace" onClick={() => setGuia(true)} disabled={corriendo}>
            ¿Cómo se juega?
          </button>
        )}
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
        <div data-guia="fichas">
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
        </div>
        <Ayuda
          nivelId={nivel.id}
          granos={granos}
          onGranos={onGranos}
          onFallo={onFallo}
          contexto={() => ({ codigo: editor.current.codigo(), error: resultado?.error ?? null })}
        />
      </aside>

      <section className="centro">
        <div className="vista-cabeza">
          <div className="selector-vista" role="group" aria-label="Vista de la finca">
            {["2d", "3d"].map((m) => (
              <button key={m} className={modo === m ? "activo" : ""} aria-pressed={modo === m} disabled={corriendo} onClick={() => cambiarModo(m)}>
                {m.toUpperCase()}
              </button>
            ))}
          </div>
          {modo === "3d" && <span className="nota">Arrastra para girar · rueda para acercar</span>}
        </div>
        <div className="marco-finca" data-guia="finca">
          <Lienzo key={modo} modo={modo} nivel={nivel} escenaRef={escena} onLista={setLista} />
          {!lista && <p className="cargando-finca">Cargando la finca…</p>}
        </div>
        <p className="brujula" data-guia="brujula">
          ⬆ norte · ⬇ sur · ➡ este · ⬅ oeste
        </p>
        {paso && (
          <p className="paso" role="status">
            Paso {paso.i} de {paso.total}: <code>{paso.texto}</code>
          </p>
        )}
        {resultado && <Resultado r={resultado} nivel={nivel} onSiguiente={onSiguiente} />}
      </section>

      <section className="codigo">
        <div data-guia="editor">
          <Editor ref={editor} codigoInicial={nivel.codigoInicial ?? ""} />
        </div>
        {nivel.fragmentos?.length > 0 && (
          <div className="fragmentos" data-guia="botones">
            <span>Escribir:</span>
            {nivel.fragmentos.map((f) => (
              <button key={f.etiqueta} disabled={corriendo} onClick={() => editor.current.insertar(f.codigo)}>
                {f.etiqueta}
              </button>
            ))}
          </div>
        )}
        <div className="acciones" data-guia="ejecutar">
          {fase === "quieto" && (
            <>
              <button className="principal" onClick={() => correr()} disabled={!lista}>
                ▶ Ejecutar
              </button>
              <button onClick={() => correr(true)} disabled={!lista} title="Ejecuta una acción a la vez">
                ⏭ Paso a paso
              </button>
            </>
          )}
          {fase === "corriendo" && <button onClick={pausar}>⏸ Pausar</button>}
          {fase === "pausado" && (
            <>
              <button className="principal" onClick={unPaso}>
                ⏭ Siguiente paso
              </button>
              <button onClick={continuar}>▶ Continuar</button>
            </>
          )}
          {corriendo && <button onClick={detener}>■ Detener</button>}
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

      {guia && lista && <Guia pasos={nivel.guia} onTerminar={terminarGuia} />}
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
          <strong className="superado-titulo">☕ ¡Nivel {nivel.id} superado!</strong>
          {nivel.aprendiste && (
            <div className="aprendiste">
              <span>Aprendiste</span>
              <p>
                <Texto>{nivel.aprendiste}</Texto>
              </p>
            </div>
          )}
          <div className="estadisticas">
            <div>
              <strong>{r.lineasCodigo}</strong>
              <span>líneas</span>
            </div>
            <div>
              <strong>{r.acciones.length}</strong>
              <span>pasos</span>
            </div>
            <div>
              <strong>+{nivel.granos}</strong>
              <span>granos</span>
            </div>
          </div>
          {onSiguiente && (
            <button className="principal" onClick={onSiguiente}>
              Siguiente nivel →
            </button>
          )}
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
