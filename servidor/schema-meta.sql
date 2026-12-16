-- Base libros-meta (binding META)
CREATE TABLE IF NOT EXISTS registros (
  ruta TEXT PRIMARY KEY,
  firma TEXT,
  ts INTEGER NOT NULL,
  aparato TEXT,
  borrado INTEGER NOT NULL DEFAULT 0,
  datos TEXT,
  seq INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_registros_seq ON registros(seq);

CREATE TABLE IF NOT EXISTS contador (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  seq INTEGER NOT NULL
);
INSERT OR IGNORE INTO contador (id, seq) VALUES (1, 0);

CREATE TABLE IF NOT EXISTS blobs (
  sha TEXT PRIMARY KEY,
  tam INTEGER NOT NULL,
  tipo TEXT,
  partes INTEGER NOT NULL,
  base INTEGER NOT NULL,
  creado INTEGER
);
