# frontend

React + Vite. Aquí viven la parte 1 (escena de Phaser, interfaz) y la parte 2 (Skulpt,
módulo `finca`, verificación de niveles). Ver [docs/PLAN.md](../docs/PLAN.md).

Carpetas previstas:

```
src/
├── juego/      # parte 1: escena de Phaser, sprites, animación de acciones
├── interprete/ # parte 2: Skulpt, módulo finca, simulación del estado
├── niveles/    # parte 2: definición de cada nivel (JSON) y sus verificadores
└── ui/         # parte 1: editor CodeMirror, menús, ranking
```

## Correrlo

```
cd frontend
npm install
npm run dev      # http://localhost:5173
npm test         # pruebas de la simulación de la finca
```

El progreso (niveles superados y granos) se guarda por ahora en `localStorage`, hasta que
exista la API de la parte 3. Para empezar de cero: `localStorage.removeItem("cafecode.progreso")`.
