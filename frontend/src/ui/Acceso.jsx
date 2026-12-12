import { useState } from "react";
import { entrar, registrar } from "../api.js";

// Pantalla de inicio de sesión / registro.
export default function Acceso({ onEntrar }) {
  const [modo, setModo] = useState("entrar");
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const nuevo = modo === "registro";

  async function enviar(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setEnviando(true);
    setError(null);
    try {
      const r = nuevo
        ? await registrar(f.get("nombre"), f.get("email"), f.get("password"))
        : await entrar(f.get("email"), f.get("password"));
      onEntrar(r);
    } catch (err) {
      setError(err.message);
      setEnviando(false);
    }
  }

  return (
    <main className="mapa">
      <header>
        <h1>☕ CafeCode</h1>
        <p>Tu finca de café se maneja con Python. {nuevo ? "Crea tu cuenta" : "Entra a tu cuenta"} para guardar tu progreso.</p>
      </header>
      <form className="acceso" onSubmit={enviar}>
        {nuevo && (
          <label>
            Nombre
            <input name="nombre" required minLength={2} maxLength={40} autoComplete="nickname" />
          </label>
        )}
        <label>
          Correo
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Contraseña
          <input name="password" type="password" required minLength={nuevo ? 6 : 1} autoComplete={nuevo ? "new-password" : "current-password"} />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="principal" disabled={enviando}>
          {nuevo ? "Crear cuenta" : "Entrar"}
        </button>
        <button type="button" onClick={() => (setModo(nuevo ? "entrar" : "registro"), setError(null))}>
          {nuevo ? "Ya tengo cuenta" : "No tengo cuenta: registrarme"}
        </button>
      </form>
    </main>
  );
}
