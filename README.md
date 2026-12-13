# CafeCode

Plataforma web para aprender a programar en Python automatizando un cafetal hondureño.
El estudiante hereda una finca de café y, en lugar de mover a su trabajador con el teclado,
le escribe las instrucciones en código. Cada concepto (ciclos, funciones, clases) se
desbloquea cuando la finca lo vuelve necesario.

Proyecto de **Desarrollo de Aplicaciones de Vanguardia** (CCC413), UNITEC, Q4 2026 — Grupo 1.

## Documentos

- [Plan del proyecto](docs/PLAN.md) — partes, responsables, calendario y reglas de trabajo.
- [Contrato entre el intérprete y el juego](docs/contrato.md) — formato de acciones y niveles.
- [Especificación de la API (OpenAPI)](docs/openapi.yaml) — también visible en Swagger al correr el backend.

## Estructura

```
CafeCode/
├── frontend/   # React + Phaser + CodeMirror + Skulpt (partes 1 y 2)
├── backend/    # Node.js + Express + PostgreSQL + tutor de IA (parte 3)
└── docs/
```

## Cómo correr el backend

```bash
cp .env.example .env          # llena los valores
docker compose up --build     # API + PostgreSQL
```

Swagger en <http://localhost:3000/api/docs>. Detalles en [backend/README.md](backend/README.md).

## Cómo correr el frontend (unido al backend)

```bash
cd frontend && npm install
npm run dev                   # http://localhost:5173 ; /api se redirige a http://localhost:3000
```

Con el backend levantado, el juego pide iniciar sesión o registrarse y guarda progreso y granos en la API.
Si la API corre en otro puerto: `API_URL=http://localhost:3100 npm run dev`.

## Todo junto en Docker

`docker compose up --build` levanta también el juego (imagen `frontend/Dockerfile`: build de Vite
servido con nginx, que reenvía `/api` a la API). Juego en <http://localhost:8080>.

```bash
docker build -t TU_USUARIO/cafecode-web:0.1.0 frontend   # imagen web para Docker Hub / Kubernetes
```

## Equipo

| Parte | Responsable |
|---|---|
| 1. Motor del juego | *por definir* |
| 2. Python y niveles | Brandon Hernández |
| 3. Backend y tutor | *por definir* |
