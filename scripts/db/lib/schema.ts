// Esquema de la base de cartas (spec, sección 3).
// `scenarios` NO vive aquí: escenarios y correcciones manuales van en IndexedDB (RD-06).
export const SCHEMA_VERSION = 1;

export const SCHEMA_SQL = `
CREATE TABLE cards (
  passcode   INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  type       TEXT NOT NULL,
  frame_type TEXT,
  race       TEXT,            -- incluye Quick-Play, Counter, Equip, Continuous, etc.
  attribute  TEXT,
  atk        INTEGER,
  def        INTEGER,
  level      INTEGER,         -- Level (o Rank en Xyz)
  link_val   INTEGER,
  scale      INTEGER,
  archetype  TEXT,
  desc       TEXT NOT NULL    -- texto original en inglés (RD-01)
);
CREATE INDEX idx_cards_name ON cards(name);

CREATE TABLE card_passcodes (
  passcode INTEGER PRIMARY KEY,   -- passcode de cada arte (incluye el principal)
  card     INTEGER NOT NULL REFERENCES cards(passcode)
);

CREATE TABLE card_effects (
  card         INTEGER NOT NULL REFERENCES cards(passcode),
  ord          INTEGER NOT NULL,
  text         TEXT NOT NULL,
  category     TEXT NOT NULL,   -- activation | ignition | trigger_optional | trigger_mandatory | quick | unclassified
  spell_speed  INTEGER,
  uses_target  INTEGER NOT NULL DEFAULT 0,
  cost         TEXT,
  once_per_turn TEXT,           -- soft | hard | hard+once_that_turn
  origin       TEXT NOT NULL,   -- auto | manual
  section      TEXT NOT NULL,   -- main | pendulum | monster | materials | note
  PRIMARY KEY (card, ord)
);

CREATE TABLE concepts (
  id         TEXT PRIMARY KEY,
  titulo     TEXT NOT NULL,
  activacion TEXT NOT NULL,
  fuente     TEXT NOT NULL,
  url        TEXT NOT NULL DEFAULT '',
  fecha      TEXT NOT NULL,
  licencia   TEXT NOT NULL,
  estado     TEXT NOT NULL CHECK (estado IN ('borrador','revisado')),
  version    TEXT NOT NULL,
  orden      INTEGER NOT NULL,
  cuerpo     TEXT NOT NULL
);

CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;
