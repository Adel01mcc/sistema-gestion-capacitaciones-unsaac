-- HU-20/HU-21: catálogos y vínculos opcionales. Decisiones provisionales en
-- docs/evidencias/sprint2/adel/NOTAS_CATALOGOS.md; no altera filas históricas.
CREATE TABLE brands (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  normalized_name TEXT NOT NULL UNIQUE CHECK (length(normalized_name) BETWEEN 1 AND 160),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE TABLE campaigns (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  start_date TEXT NOT NULL CHECK (
    length(start_date)=10 AND start_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    AND date(start_date, '+0 days') IS NOT NULL AND date(start_date, '+0 days')=start_date
  ),
  end_date TEXT NOT NULL CHECK (
    length(end_date)=10 AND end_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    AND date(end_date, '+0 days') IS NOT NULL AND date(end_date, '+0 days')=end_date
    AND end_date >= start_date
  ),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE TABLE training_brands (
  brand_id INTEGER NOT NULL REFERENCES brands(id),
  training_id INTEGER NOT NULL REFERENCES trainings(id),
  PRIMARY KEY (brand_id, training_id)
) STRICT;
CREATE INDEX idx_training_brands_training ON training_brands(training_id);

CREATE TABLE training_campaigns (
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id),
  training_id INTEGER NOT NULL REFERENCES trainings(id),
  PRIMARY KEY (campaign_id, training_id)
) STRICT;
CREATE INDEX idx_training_campaigns_training ON training_campaigns(training_id);
