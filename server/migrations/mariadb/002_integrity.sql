-- AD-53/AD-59/AD-76: invariantes compartidas; el consumidor usa una transacción.
-- DELIMITER es una directiva del cliente/ejecutor, no una sentencia del servidor.
-- Se bloquea primero la capacitación para serializar decisiones de capacidad.
DELIMITER $$

CREATE OR REPLACE TRIGGER enrollments_capacity_insert BEFORE INSERT ON enrollments
FOR EACH ROW
BEGIN
  DECLARE parent_capacity INT DEFAULT NULL;
  DECLARE parent_status VARCHAR(16) DEFAULT NULL;
  DECLARE enrolled BIGINT DEFAULT 0;
  IF NEW.status='inscrito' THEN
    SELECT capacity,status INTO parent_capacity,parent_status FROM trainings WHERE id=NEW.training_id FOR UPDATE;
    IF parent_status IN ('finalizada','cancelada') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='training_closed';
    END IF;
    SELECT COUNT(*) INTO enrolled FROM enrollments WHERE training_id=NEW.training_id AND status='inscrito' LOCK IN SHARE MODE;
    IF enrolled>=parent_capacity THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='training_full';
    END IF;
  END IF;
END$$

CREATE OR REPLACE TRIGGER enrollments_capacity_update BEFORE UPDATE ON enrollments
FOR EACH ROW
BEGIN
  DECLARE parent_capacity INT DEFAULT NULL;
  DECLARE parent_status VARCHAR(16) DEFAULT NULL;
  DECLARE enrolled BIGINT DEFAULT 0;
  IF NEW.status='inscrito' AND (OLD.status<>'inscrito' OR NEW.training_id<>OLD.training_id) THEN
    SELECT capacity,status INTO parent_capacity,parent_status FROM trainings WHERE id=NEW.training_id FOR UPDATE;
    IF parent_status IN ('finalizada','cancelada') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='training_closed';
    END IF;
    SELECT COUNT(*) INTO enrolled FROM enrollments
      WHERE training_id=NEW.training_id AND status='inscrito' AND id<>OLD.id LOCK IN SHARE MODE;
    IF enrolled>=parent_capacity THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='training_full';
    END IF;
  END IF;
END$$

CREATE OR REPLACE TRIGGER trainings_capacity_update BEFORE UPDATE ON trainings
FOR EACH ROW
BEGIN
  DECLARE enrolled BIGINT DEFAULT 0;
  -- UPDATE ya mantiene un bloqueo exclusivo sobre esta fila padre.
  IF NEW.capacity<>OLD.capacity THEN
    SELECT COUNT(*) INTO enrolled FROM enrollments WHERE training_id=OLD.id AND status='inscrito' FOR UPDATE;
    IF NEW.capacity<enrolled THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='capacity_below_enrolled';
    END IF;
  END IF;
END$$

CREATE OR REPLACE TRIGGER training_sessions_validate_insert BEFORE INSERT ON training_sessions
FOR EACH ROW
BEGIN
  DECLARE parent_status VARCHAR(16) DEFAULT NULL;
  DECLARE parent_start_date VARCHAR(10) DEFAULT NULL;
  DECLARE parent_end_date VARCHAR(10) DEFAULT NULL;
  DECLARE parent_start_time VARCHAR(5) DEFAULT NULL;
  DECLARE parent_end_time VARCHAR(5) DEFAULT NULL;
  SELECT status,start_date,end_date,start_time,end_time
    INTO parent_status,parent_start_date,parent_end_date,parent_start_time,parent_end_time
    FROM trainings WHERE id=NEW.training_id FOR UPDATE;
  IF parent_status IN ('finalizada','cancelada')
    OR NEW.date<parent_start_date OR NEW.date>parent_end_date
    OR NEW.start_time<parent_start_time OR NEW.end_time>parent_end_time THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='sesiones: capacitación cerrada o intervalo fuera de rango';
  END IF;
END$$

CREATE OR REPLACE TRIGGER training_sessions_validate_update BEFORE UPDATE ON training_sessions
FOR EACH ROW
BEGIN
  DECLARE parent_status VARCHAR(16) DEFAULT NULL;
  DECLARE old_parent_status VARCHAR(16) DEFAULT NULL;
  DECLARE parent_start_date VARCHAR(10) DEFAULT NULL;
  DECLARE parent_end_date VARCHAR(10) DEFAULT NULL;
  DECLARE parent_start_time VARCHAR(5) DEFAULT NULL;
  DECLARE parent_end_time VARCHAR(5) DEFAULT NULL;
  -- Si cambia el padre, ordenar ambos bloqueos reduce movimientos cruzados.
  IF OLD.training_id<NEW.training_id THEN
    SELECT status INTO old_parent_status FROM trainings WHERE id=OLD.training_id FOR UPDATE;
    SELECT status,start_date,end_date,start_time,end_time
      INTO parent_status,parent_start_date,parent_end_date,parent_start_time,parent_end_time
      FROM trainings WHERE id=NEW.training_id FOR UPDATE;
  ELSE
    SELECT status,start_date,end_date,start_time,end_time
      INTO parent_status,parent_start_date,parent_end_date,parent_start_time,parent_end_time
      FROM trainings WHERE id=NEW.training_id FOR UPDATE;
    IF OLD.training_id<>NEW.training_id THEN
      SELECT status INTO old_parent_status FROM trainings WHERE id=OLD.training_id FOR UPDATE;
    END IF;
  END IF;
  IF parent_status IN ('finalizada','cancelada') OR old_parent_status IN ('finalizada','cancelada')
    OR NEW.date<parent_start_date OR NEW.date>parent_end_date
    OR NEW.start_time<parent_start_time OR NEW.end_time>parent_end_time THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='sesiones: capacitación cerrada o intervalo fuera de rango';
  END IF;
END$$

CREATE OR REPLACE TRIGGER trainings_preserve_sessions BEFORE UPDATE ON trainings
FOR EACH ROW
BEGIN
  DECLARE excluded BIGINT DEFAULT 0;
  IF NEW.start_date<>OLD.start_date OR NEW.end_date<>OLD.end_date
    OR NEW.start_time<>OLD.start_time OR NEW.end_time<>OLD.end_time THEN
    SELECT COUNT(*) INTO excluded FROM training_sessions WHERE training_id=OLD.id AND (
      date<NEW.start_date OR date>NEW.end_date OR start_time<NEW.start_time OR end_time>NEW.end_time) FOR UPDATE;
    IF excluded>0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='sesiones: el nuevo intervalo excluye sesiones registradas';
    END IF;
  END IF;
END$$

DELIMITER ;
