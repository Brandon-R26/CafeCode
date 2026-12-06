// Capa 2 del tutor: LLM gratuito (Groq o Gemini) llamado desde el backend.
// La API key vive en el .env del servidor, nunca llega al frontend.
// `fetchImpl` se puede inyectar para probar sin red.

const TIMEOUT_MS = Number(process.env.TUTOR_TIMEOUT_MS ?? 8000);

export function configuracionDesdeEntorno(env = process.env) {
  const proveedor = (env.TUTOR_PROVIDER ?? "").toLowerCase();
  if (proveedor === "groq" && env.GROQ_API_KEY) {
    return { proveedor, apiKey: env.GROQ_API_KEY, modelo: env.GROQ_MODEL || "llama-3.3-70b-versatile" };
  }
  if (proveedor === "gemini" && env.GEMINI_API_KEY) {
    return { proveedor, apiKey: env.GEMINI_API_KEY, modelo: env.GEMINI_MODEL || "gemini-2.5-flash" };
  }
  return null; // sin proveedor: el tutor usa solo la capa 1
}

export class ErrorLLM extends Error {}

async function postJSON(fetchImpl, url, headers, body, timeoutMs) {
  const resp = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!resp.ok) throw new ErrorLLM(`El proveedor respondió ${resp.status}`);
  return resp.json();
}

/**
 * Pide una respuesta al LLM. Lanza ErrorLLM (o cualquier error de red) si algo falla;
 * quien llama debe caer a la capa 1.
 */
export async function consultarLLM(config, { sistema, usuario }, { fetchImpl = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  if (!config) throw new ErrorLLM("No hay proveedor de IA configurado");

  if (config.proveedor === "groq") {
    const data = await postJSON(
      fetchImpl,
      "https://api.groq.com/openai/v1/chat/completions",
      { Authorization: `Bearer ${config.apiKey}` },
      {
        model: config.modelo,
        temperature: 0.4,
        max_tokens: 350,
        messages: [
          { role: "system", content: sistema },
          { role: "user", content: usuario },
        ],
      },
      timeoutMs,
    );
    const texto = data?.choices?.[0]?.message?.content;
    if (typeof texto !== "string" || !texto.trim()) throw new ErrorLLM("Respuesta vacía de Groq");
    return texto.trim();
  }

  if (config.proveedor === "gemini") {
    const data = await postJSON(
      fetchImpl,
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.modelo)}:generateContent`,
      { "x-goog-api-key": config.apiKey },
      {
        systemInstruction: { parts: [{ text: sistema }] },
        contents: [{ role: "user", parts: [{ text: usuario }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 350 },
      },
      timeoutMs,
    );
    const texto = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
    if (!texto?.trim()) throw new ErrorLLM("Respuesta vacía de Gemini");
    return texto.trim();
  }

  throw new ErrorLLM(`Proveedor desconocido: ${config.proveedor}`);
}
