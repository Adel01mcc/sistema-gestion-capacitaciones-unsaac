-- AD-53/HU-19. Contrato común con HU-06; no implementa su endpoint.
CREATE TABLE enrollments (
  id INTEGER PRIMARY KEY,
  training_id INTEGER NOT NULL REFERENCES trainings(id),
  participant_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'inscrito' CHECK (status IN ('inscrito','cancelado')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (training_id,participant_id)
) STRICT;
CREATE INDEX idx_enrollments_capacity ON enrollments(training_id,status);

CREATE TRIGGER enrollments_capacity_insert BEFORE INSERT ON enrollments
WHEN NEW.status='inscrito'
BEGIN
  SELECT RAISE(ABORT,'training_closed') WHERE (SELECT status FROM trainings WHERE id=NEW.training_id) IN ('finalizada','cancelada');
  SELECT RAISE(ABORT,'training_full') WHERE (SELECT COUNT(*) FROM enrollments WHERE training_id=NEW.training_id AND status='inscrito') >= (SELECT capacity FROM trainings WHERE id=NEW.training_id);
END;
CREATE TRIGGER enrollments_capacity_update BEFORE UPDATE OF training_id,status ON enrollments
WHEN NEW.status='inscrito' AND (OLD.status<>'inscrito' OR NEW.training_id<>OLD.training_id)
BEGIN
  SELECT RAISE(ABORT,'training_closed') WHERE (SELECT status FROM trainings WHERE id=NEW.training_id) IN ('finalizada','cancelada');
  SELECT RAISE(ABORT,'training_full') WHERE (SELECT COUNT(*) FROM enrollments WHERE training_id=NEW.training_id AND status='inscrito' AND id<>OLD.id) >= (SELECT capacity FROM trainings WHERE id=NEW.training_id);
END;
CREATE TRIGGER trainings_capacity_update BEFORE UPDATE OF capacity ON trainings
WHEN NEW.capacity < (SELECT COUNT(*) FROM enrollments WHERE training_id=OLD.id AND status='inscrito')
BEGIN
  SELECT RAISE(ABORT,'capacity_below_enrolled');
END;
