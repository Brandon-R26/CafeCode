-- CafeCode · modelo de datos (PostgreSQL 16)
-- Idempotente: se puede correr varias veces sin romper nada.

CREATE TABLE IF NOT EXISTS usuarios (
  id             SERIAL PRIMARY KEY,
  nombre         VARCHAR(40)  NOT NULL,
  email          VARCHAR(120) NOT NULL,
  password_hash  TEXT         NOT NULL,
  granos         INTEGER      NOT NULL DEFAULT 0 CHECK (granos >= 0),  -- saldo actual (moneda)
  creado_en      TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_email_uq ON usuarios (lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_nombre_uq ON usuarios (lower(nombre));

-- Los niveles los escribe la parte 2 (JSON del contrato); aquí se guardan tal cual.
CREATE TABLE IF NOT EXISTS niveles (
  id          INTEGER PRIMARY KEY,
  titulo      VARCHAR(120) NOT NULL,
  concepto    VARCHAR(40)  NOT NULL,
  granos      INTEGER      NOT NULL DEFAULT 0 CHECK (granos >= 0),  -- recompensa al completarlo
  definicion  JSONB        NOT NULL,                                -- JSON completo, sin las pistas
  pistas      JSONB        NOT NULL DEFAULT '[]'::jsonb             -- pistas escritas por la parte 3
);

-- Un renglón por usuario y nivel.
CREATE TABLE IF NOT EXISTS progreso (
  usuario_id      INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  nivel_id        INTEGER NOT NULL REFERENCES niveles(id)  ON DELETE CASCADE,
  completado      BOOLEAN NOT NULL DEFAULT FALSE,
  intentos        INTEGER NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  mejor_acciones  INTEGER CHECK (mejor_acciones >= 0),  -- menos es mejor (eficiencia)
  mejor_lineas    INTEGER CHECK (mejor_lineas   >= 0),
  mejor_codigo    TEXT,
  completado_en   TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, nivel_id)
);

-- Bitácora de granos: cada ganancia o gasto. usuarios.granos es la suma de esto.
CREATE TABLE IF NOT EXISTS movimientos_granos (
  id          BIGSERIAL PRIMARY KEY,
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  cantidad    INTEGER NOT NULL CHECK (cantidad <> 0),      -- positivo gana, negativo gasta
  motivo      VARCHAR(30) NOT NULL CHECK (motivo IN ('nivel','pista','mejora','otro')),
  nivel_id    INTEGER REFERENCES niveles(id) ON DELETE SET NULL,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS movimientos_usuario_idx ON movimientos_granos (usuario_id, creado_en DESC);

-- Pistas del tutor que el usuario ya desbloqueó (la primera de cada nivel es gratis).
CREATE TABLE IF NOT EXISTS pistas_usadas (
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  nivel_id    INTEGER NOT NULL REFERENCES niveles(id)  ON DELETE CASCADE,
  indice      INTEGER NOT NULL CHECK (indice >= 0),
  costo       INTEGER NOT NULL DEFAULT 0 CHECK (costo >= 0),
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, nivel_id, indice)
);

CREATE TABLE IF NOT EXISTS insignias (
  codigo       VARCHAR(40) PRIMARY KEY,
  nombre       VARCHAR(60) NOT NULL,
  descripcion  VARCHAR(200) NOT NULL
);

CREATE TABLE IF NOT EXISTS usuario_insignias (
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  codigo      VARCHAR(40) NOT NULL REFERENCES insignias(codigo) ON DELETE CASCADE,
  obtenida_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, codigo)
);

INSERT INTO insignias (codigo, nombre, descripcion) VALUES
  ('primer_cafeto',  'Primer cafeto',      'Completaste tu primer nivel.'),
  ('sin_pistas',     'Sin ayuda',          'Completaste un nivel sin pedir pistas.'),
  ('mitad_camino',   'Mitad del camino',   'Completaste 4 niveles.'),
  ('maestro_finca',  'Maestro de la finca','Completaste los 8 niveles.')
ON CONFLICT (codigo) DO NOTHING;

-- Ranking por eficiencia: más niveles, luego menos acciones acumuladas, luego más granos ganados.
CREATE OR REPLACE VIEW vista_ranking AS
SELECT
  u.id AS usuario_id,
  u.nombre,
  COUNT(p.nivel_id) FILTER (WHERE p.completado)                        AS niveles_completados,
  COALESCE(SUM(p.mejor_acciones) FILTER (WHERE p.completado), 0)::int  AS acciones_totales,
  COALESCE((SELECT SUM(m.cantidad) FROM movimientos_granos m
             WHERE m.usuario_id = u.id AND m.cantidad > 0), 0)::int    AS granos_ganados
FROM usuarios u
LEFT JOIN progreso p ON p.usuario_id = u.id
GROUP BY u.id, u.nombre;
