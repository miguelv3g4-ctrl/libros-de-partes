-- Bases libros-blobs-0..3 (bindings B0..B3): mismo esquema en las cuatro
CREATE TABLE IF NOT EXISTS partes (
  sha TEXT NOT NULL,
  n INTEGER NOT NULL,
  datos BLOB NOT NULL,
  PRIMARY KEY (sha, n)
);
