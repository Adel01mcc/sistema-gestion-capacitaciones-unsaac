-- AD-53/AD-59/AD-76. El migrador fija un search_path privado y aplica DDL en tx.
-- Funciones invoker: no elevan privilegios. READ COMMITTED es contrato de escritura.

CREATE OR REPLACE FUNCTION guard_enrollment_capacity() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY INVOKER AS $function$
DECLARE
  parent_capacity INTEGER;
  parent_status VARCHAR(16);
  enrolled BIGINT;
  check_capacity BOOLEAN := TG_OP='INSERT';
  excluding_id BIGINT := NULL;
BEGIN
  IF TG_OP='UPDATE' THEN
    check_capacity := OLD.status<>'inscrito' OR NEW.training_id<>OLD.training_id;
    excluding_id := OLD.id;
  END IF;
  IF NEW.status='inscrito' AND check_capacity THEN
    IF current_setting('transaction_isolation') NOT IN ('read committed','read uncommitted') THEN
      RAISE EXCEPTION 'capacity_requires_read_committed' USING ERRCODE='40001';
    END IF;
    SELECT capacity,status INTO parent_capacity,parent_status FROM trainings WHERE id=NEW.training_id FOR UPDATE;
    IF NOT FOUND THEN RETURN NEW; END IF; -- La FK informa la referencia inválida.
    IF parent_status IN ('finalizada','cancelada') THEN
      RAISE EXCEPTION 'training_closed' USING ERRCODE='23514';
    END IF;
    -- VOLATILE + READ COMMITTED: consulta posterior al bloqueo con snapshot nuevo.
    SELECT COUNT(*) INTO enrolled FROM enrollments WHERE training_id=NEW.training_id AND status='inscrito'
      AND (excluding_id IS NULL OR id<>excluding_id);
    IF enrolled>=parent_capacity THEN
      RAISE EXCEPTION 'training_full' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION guard_training_capacity() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY INVOKER AS $function$
DECLARE enrolled BIGINT;
BEGIN
  IF NEW.capacity IS DISTINCT FROM OLD.capacity THEN
    IF current_setting('transaction_isolation') NOT IN ('read committed','read uncommitted') THEN
      RAISE EXCEPTION 'capacity_requires_read_committed' USING ERRCODE='40001';
    END IF;
    -- UPDATE ya bloquea la fila padre; el conteo usa una consulta actual.
    SELECT COUNT(*) INTO enrolled FROM enrollments WHERE training_id=OLD.id AND status='inscrito';
    IF NEW.capacity<enrolled THEN
      RAISE EXCEPTION 'capacity_below_enrolled' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION guard_training_session() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY INVOKER AS $function$
DECLARE
  parent RECORD;
  old_parent_status VARCHAR(16);
  old_training_id BIGINT := NULL;
BEGIN
  IF TG_OP='UPDATE' THEN old_training_id := OLD.training_id; END IF;
  IF old_training_id<NEW.training_id THEN
    SELECT status INTO old_parent_status FROM trainings WHERE id=old_training_id FOR UPDATE;
  END IF;
  SELECT status,start_date,end_date,start_time,end_time INTO parent FROM trainings WHERE id=NEW.training_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF old_training_id>NEW.training_id THEN
    SELECT status INTO old_parent_status FROM trainings WHERE id=old_training_id FOR UPDATE;
  END IF;
  IF parent.status IN ('finalizada','cancelada') OR old_parent_status IN ('finalizada','cancelada')
    OR NEW.date<parent.start_date OR NEW.date>parent.end_date
    OR NEW.start_time<parent.start_time OR NEW.end_time>parent.end_time THEN
    RAISE EXCEPTION 'sesiones: capacitación cerrada o intervalo fuera de rango' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION preserve_training_sessions() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY INVOKER AS $function$
BEGIN
  IF NEW.start_date IS DISTINCT FROM OLD.start_date OR NEW.end_date IS DISTINCT FROM OLD.end_date
    OR NEW.start_time IS DISTINCT FROM OLD.start_time OR NEW.end_time IS DISTINCT FROM OLD.end_time THEN
    IF current_setting('transaction_isolation') NOT IN ('read committed','read uncommitted') THEN
      RAISE EXCEPTION 'sessions_require_read_committed' USING ERRCODE='40001';
    END IF;
    IF EXISTS(SELECT 1 FROM training_sessions WHERE training_id=OLD.id AND (
      date<NEW.start_date OR date>NEW.end_date OR start_time<NEW.start_time OR end_time>NEW.end_time)) THEN
      RAISE EXCEPTION 'sesiones: el nuevo intervalo excluye sesiones registradas' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS enrollments_capacity_insert ON enrollments;
CREATE TRIGGER enrollments_capacity_insert BEFORE INSERT ON enrollments FOR EACH ROW EXECUTE FUNCTION guard_enrollment_capacity();
DROP TRIGGER IF EXISTS enrollments_capacity_update ON enrollments;
CREATE TRIGGER enrollments_capacity_update BEFORE UPDATE ON enrollments FOR EACH ROW EXECUTE FUNCTION guard_enrollment_capacity();
DROP TRIGGER IF EXISTS trainings_capacity_update ON trainings;
CREATE TRIGGER trainings_capacity_update BEFORE UPDATE OF capacity ON trainings FOR EACH ROW EXECUTE FUNCTION guard_training_capacity();
DROP TRIGGER IF EXISTS training_sessions_validate_insert ON training_sessions;
CREATE TRIGGER training_sessions_validate_insert BEFORE INSERT ON training_sessions FOR EACH ROW EXECUTE FUNCTION guard_training_session();
DROP TRIGGER IF EXISTS training_sessions_validate_update ON training_sessions;
CREATE TRIGGER training_sessions_validate_update BEFORE UPDATE ON training_sessions FOR EACH ROW EXECUTE FUNCTION guard_training_session();
DROP TRIGGER IF EXISTS trainings_preserve_sessions ON trainings;
CREATE TRIGGER trainings_preserve_sessions BEFORE UPDATE OF start_date,end_date,start_time,end_time ON trainings FOR EACH ROW EXECUTE FUNCTION preserve_training_sessions();

DO $security$
DECLARE app_schema TEXT := current_schema(); client_role TEXT;
BEGIN
  EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA %I FROM PUBLIC',app_schema);
  FOREACH client_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS(SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=client_role) THEN
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA %I FROM %I',app_schema,client_role);
    END IF;
  END LOOP;
END
$security$;
