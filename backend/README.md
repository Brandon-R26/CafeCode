# backend

Node.js + Express + PostgreSQL, en Docker. **Parte 3** del proyecto: API REST documentada con
Swagger, progreso, granos, ranking y el tutor de IA. Ver [docs/PLAN.md](../docs/PLAN.md).

## Cómo correrlo (Docker)

Desde la **raíz del repo**:

```bash
cp .env.example .env     # y llena los valores (ver abajo)
docker compose up --build
```

- API: <http://localhost:3000/api>
- **Swagger**: <http://localhost:3000/api/docs>
- Salud: <http://localhost:3000/api/salud>

Al arrancar, la API crea las tablas (`backend/db/schema.sql`, idempotente) y carga los niveles
desde `/app/niveles`, una copia de `frontend/src/niveles/nivel-XX.json` (los que escribe la parte 2) que se mete en la imagen al construirla, junto con las pistas de
`src/tutor/pistas.js`. Si la parte 2 cambia un nivel, hay que volver a construir la imagen (`docker compose up --build`).

### Variables de entorno (`.env`, nunca se sube a GitHub)

| Variable | Para qué |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Credenciales de la base que crea `docker compose` |
| `JWT_SECRET` | Firma los tokens de sesión (mínimo 16 caracteres) |
| `CORS_ORIGIN` | Origen(es) del frontend, separados por coma (por defecto `http://localhost:5173`) |
| `TUTOR_PROVIDER` | `groq` o `gemini`. Vacío = el tutor usa solo pistas y diccionario de errores |
| `GROQ_API_KEY`, `GROQ_MODEL` / `GEMINI_API_KEY`, `GEMINI_MODEL` | Llave y modelo del proveedor elegido |

> Los modelos por defecto (`llama-3.3-70b-versatile` en Groq, `gemini-2.5-flash` en Gemini) pueden
> cambiar de nombre o de cuota gratuita; verifica en la consola del proveedor y ajusta `*_MODEL`.

### Sin Docker (desarrollo)

```bash
cd backend && npm install
export JWT_SECRET=un-secreto-de-16-o-mas DATABASE_URL=postgres://usuario:clave@localhost:5432/cafecode
npm run dev
```

## Endpoints

Todos bajo `/api`. Las rutas de usuarios, niveles y progreso siguen la sección 6 del Avance I; el login, el ranking, los granos y el tutor son adicionales. 🔒 = requiere `Authorization: Bearer <token>` (el token lo devuelven
`POST /usuarios` y `POST /usuarios/login`).

| Método y ruta | Qué hace |
|---|---|
| `POST /usuarios` | Registro → `{ usuario, token }` |
| `POST /usuarios/login` | Login → `{ usuario, token }` |
| 🔒 `GET /usuarios/me` | Perfil, granos e insignias |
| `GET /niveles` | Lista para el mapa (con token: `desbloqueado`, `completado`) |
| `GET /niveles/:id` | Nivel en el formato del contrato; `pistas` = solo las desbloqueadas |
| 🔒 `GET /usuarios/:id` | Estudiante y sus granos (el correo solo si es tu cuenta) |
| 🔒 `GET /usuarios/:id/progreso` | Niveles que el estudiante ha jugado (solo el dueño) |
| 🔒 `POST /usuarios/:id/progreso` | Reporta `{ nivelId, exito, acciones, lineas, codigo }`; suma granos la 1.ª vez |
| 🔒 `GET /granos` | Saldo y últimos movimientos |
| `GET /ranking?limite=20` | Más niveles → menos acciones acumuladas → más granos |
| 🔒 `POST /tutor/consulta` | Ayuda del tutor (LLM con respaldo) |
| 🔒 `POST /tutor/pista` | Desbloquea la siguiente pista del nivel |
| `GET /salud` | Estado de la API y la base |

## Tutor de IA en tres capas

1. **Respaldo local** (`src/tutor/errores.js`, `src/tutor/pistas.js`): diccionario que traduce los
   errores del contrato (`NameError`, `MovimientoInvalido`, `LimiteDeTiempo`…) al español, con
   "¿quisiste escribir `sembrar`?"; y 4 pistas por nivel, de la más suave a la más directa. La
   primera es gratis; las siguientes cuestan 2, 5 y 8 granos (`COSTO_PISTA`).
2. **LLM gratuito** (`src/tutor/llm.js`, Groq o Gemini), llamado solo desde el backend. El prompt
   prohíbe dar la solución y trata el código del estudiante como datos, no como instrucciones.
   Una respuesta con bloques de código largos se descarta.
3. **Si el LLM falla** (sin llave, error, 8 s sin respuesta, respuesta no permitida) se responde
   con la capa 1. El campo `fuente` (`"llm"` o `"respaldo"`) dice cuál se usó.

Límite: 10 consultas por minuto por usuario, para cuidar la cuota gratuita.

## Modelo de datos

`usuarios`, `niveles`, `progreso`, `movimientos_granos` (bitácora; `usuarios.granos` es el saldo),
`pistas_usadas`, `insignias`, `usuario_insignias` y la vista `vista_ranking`. Ver
[`db/schema.sql`](db/schema.sql).

## Pruebas

```bash
npm test                                                   # unitarias (tutor, auth, OpenAPI)
TEST_DATABASE_URL=postgres://u:p@localhost:5432/cafecode_test npm test   # + integración
```

La integración **vacía las tablas** de la base que le indiques: usa una base de pruebas.

## Cosas que conviene saber

- **El verificador corre en el navegador** (parte 2), así que el backend confía en el `exito` que
  reporta el cliente. Es suficiente para un MVP; no es a prueba de trampas.
- **Se agregó `totalPistas`** a la respuesta de `GET /niveles/:id`, y `pistas` ya no trae todas
  las pistas sino solo las desbloqueadas (para poder cobrarlas con granos). Es un cambio
  compatible con el contrato, pero hay que avisarlo en el grupo.
- Sin `package-lock.json` todavía: tras el primer `npm install`, súbelo y cambia `npm install`
  por `npm ci --omit=dev` en el `Dockerfile`.

## Imagen en Docker Hub

```bash
# desde la raíz del repo (la imagen copia frontend/src/niveles)
docker build -f backend/Dockerfile -t TU_USUARIO/cafecode-api:0.1.0 .
docker login
docker push TU_USUARIO/cafecode-api:0.1.0
```
