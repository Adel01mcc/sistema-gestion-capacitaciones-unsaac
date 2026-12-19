-- HU28 / AD59 / AD76: relación aditiva; no se generan sesiones históricas ficticias.
-- Conserva UNIQUE(training_id,date) del contrato previo: una sesión diaria.
CREATE TABLE training_sessions (
  id INTEGER PRIMARY KEY,
  training_id INTEGER NOT NULL REFERENCES trainings(id),
  date TEXT NOT NULL CHECK(length(date)=10 AND date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(date,'+0 days') IS date),
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 160),
  start_time TEXT NOT NULL CHECK(length(start_time)=5 AND start_time GLOB '[0-2][0-9]:[0-5][0-9]' AND start_time<'24:00'),
  end_time TEXT NOT NULL CHECK(length(end_time)=5 AND end_time GLOB '[0-2][0-9]:[0-5][0-9]' AND end_time<'24:00' AND end_time>start_time),
  created_at TEXT NOT NULL,
  UNIQUE(training_id,date)
) STRICT;

CREATE TRIGGER training_sessions_validate_insert BEFORE INSERT ON training_sessions
WHEN EXISTS(SELECT 1 FROM trainings t WHERE t.id=NEW.training_id AND (
  t.status IN ('finalizada','cancelada') OR NEW.date<t.start_date OR NEW.date>t.end_date OR NEW.start_time<t.start_time OR NEW.end_time>t.end_time))
BEGIN SELECT RAISE(ABORT,'sesiones: capacitación cerrada o intervalo fuera de rango'); END;

CREATE TRIGGER training_sessions_validate_update BEFORE UPDATE ON training_sessions
WHEN EXISTS(SELECT 1 FROM trainings t WHERE t.id IN (OLD.training_id,NEW.training_id) AND t.status IN ('finalizada','cancelada'))
OR EXISTS(SELECT 1 FROM trainings t WHERE t.id=NEW.training_id AND (
  NEW.date<t.start_date OR NEW.date>t.end_date OR NEW.start_time<t.start_time OR NEW.end_time>t.end_time))
BEGIN SELECT RAISE(ABORT,'sesiones: capacitación cerrada o intervalo fuera de rango'); END;

CREATE TRIGGER trainings_preserve_sessions BEFORE UPDATE OF start_date,end_date,start_time,end_time ON trainings
WHEN EXISTS(SELECT 1 FROM training_sessions s WHERE s.training_id=OLD.id AND (
  s.date<NEW.start_date OR s.date>NEW.end_date OR s.start_time<NEW.start_time OR s.end_time>NEW.end_time))
BEGIN SELECT RAISE(ABORT,'sesiones: el nuevo intervalo excluye sesiones registradas'); END;
