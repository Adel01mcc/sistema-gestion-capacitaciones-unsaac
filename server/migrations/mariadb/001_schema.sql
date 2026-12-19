-- AD-76: esquema MariaDB 11.4+, InnoDB. No aplica las migraciones SQLite históricas.
-- DDL confirma implícitamente: IF NOT EXISTS permite reintentar, no revierte DDL.
-- schema_migrations y su checksum pertenecen al ejecutor, no a este archivo.

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  email VARCHAR(254) CHARACTER SET utf8mb4 COLLATE utf8mb4_uca1400_nopad_as_ci NOT NULL,
  document VARCHAR(20) NULL,
  password_hash VARCHAR(255) NOT NULL,
  active TINYINT NOT NULL DEFAULT 1,
  department VARCHAR(120) NOT NULL DEFAULT '',
  specialty VARCHAR(120) NOT NULL DEFAULT '',
  created_at VARCHAR(32) NOT NULL,
  updated_at VARCHAR(32) NOT NULL,
  CONSTRAINT uq_users_email UNIQUE (email),
  CONSTRAINT uq_users_document UNIQUE (document),
  CONSTRAINT ck_users_active CHECK (active IN (0,1))
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS roles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(80) NOT NULL,
  CONSTRAINT uq_roles_code UNIQUE (code)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS permissions (
  code VARCHAR(128) NOT NULL PRIMARY KEY,
  name VARCHAR(160) NOT NULL
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS user_roles (
  user_id BIGINT UNSIGNED NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id,role_id),
  CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id BIGINT UNSIGNED NOT NULL,
  permission_code VARCHAR(128) NOT NULL,
  PRIMARY KEY (role_id,permission_code),
  CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id),
  CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_code) REFERENCES permissions(code)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS sessions_auth (
  token_hash VARCHAR(128) NOT NULL PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  csrf_token VARCHAR(128) NOT NULL,
  expires_at VARCHAR(32) NOT NULL,
  INDEX idx_sessions_user (user_id),
  CONSTRAINT fk_sessions_auth_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS trainings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_uca1400_nopad_as_ci NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  start_date VARCHAR(10) NOT NULL,
  end_date VARCHAR(10) NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NOT NULL,
  modality VARCHAR(16) NOT NULL,
  location VARCHAR(240) NOT NULL,
  capacity INT NOT NULL,
  status VARCHAR(16) NOT NULL,
  instructor_id BIGINT UNSIGNED NULL,
  responsible_id BIGINT UNSIGNED NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  updated_at VARCHAR(32) NOT NULL,
  CONSTRAINT uq_trainings_code UNIQUE (code),
  CONSTRAINT fk_trainings_instructor FOREIGN KEY (instructor_id) REFERENCES users(id),
  CONSTRAINT fk_trainings_responsible FOREIGN KEY (responsible_id) REFERENCES users(id),
  CONSTRAINT ck_trainings_capacity CHECK (capacity BETWEEN 1 AND 10000),
  CONSTRAINT ck_trainings_modality CHECK (modality IN ('presencial','virtual','hibrida')),
  CONSTRAINT ck_trainings_status CHECK (status IN ('planificada','programada','en_curso','finalizada','cancelada')),
  CONSTRAINT ck_trainings_start_date CHECK (
    CHAR_LENGTH(start_date)=10 AND start_date REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
    AND CAST(SUBSTRING(start_date,9,2) AS UNSIGNED) <= CASE CAST(SUBSTRING(start_date,6,2) AS UNSIGNED)
      WHEN 2 THEN 28 + (MOD(CAST(SUBSTRING(start_date,1,4) AS UNSIGNED),4)=0
        AND (MOD(CAST(SUBSTRING(start_date,1,4) AS UNSIGNED),100)<>0 OR MOD(CAST(SUBSTRING(start_date,1,4) AS UNSIGNED),400)=0))
      WHEN 4 THEN 30 WHEN 6 THEN 30 WHEN 9 THEN 30 WHEN 11 THEN 30 ELSE 31 END
  ),
  CONSTRAINT ck_trainings_end_date CHECK (
    CHAR_LENGTH(end_date)=10 AND end_date REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
    AND CAST(SUBSTRING(end_date,9,2) AS UNSIGNED) <= CASE CAST(SUBSTRING(end_date,6,2) AS UNSIGNED)
      WHEN 2 THEN 28 + (MOD(CAST(SUBSTRING(end_date,1,4) AS UNSIGNED),4)=0
        AND (MOD(CAST(SUBSTRING(end_date,1,4) AS UNSIGNED),100)<>0 OR MOD(CAST(SUBSTRING(end_date,1,4) AS UNSIGNED),400)=0))
      WHEN 4 THEN 30 WHEN 6 THEN 30 WHEN 9 THEN 30 WHEN 11 THEN 30 ELSE 31 END
    AND end_date>=start_date
  ),
  CONSTRAINT ck_trainings_start_time CHECK (CHAR_LENGTH(start_time)=5 AND start_time REGEXP '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT ck_trainings_end_time CHECK (CHAR_LENGTH(end_time)=5 AND end_time REGEXP '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND end_time>start_time),
  INDEX idx_trainings_status_date (status,start_date),
  INDEX idx_trainings_instructor (instructor_id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  action VARCHAR(64) NOT NULL,
  entity VARCHAR(64) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  created_at VARCHAR(32) NOT NULL,
  CONSTRAINT fk_audit_log_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS training_events (
  id VARCHAR(128) NOT NULL PRIMARY KEY,
  type VARCHAR(32) NOT NULL,
  training_id BIGINT UNSIGNED NOT NULL,
  payload LONGTEXT NOT NULL,
  occurred_at VARCHAR(32) NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  processed_at VARCHAR(32) NULL,
  CONSTRAINT fk_training_events_training FOREIGN KEY (training_id) REFERENCES trainings(id),
  CONSTRAINT ck_training_events_type CHECK (type IN ('training.scheduled','training.updated')),
  CONSTRAINT ck_training_events_payload CHECK (JSON_VALID(payload)),
  CONSTRAINT ck_training_events_attempts CHECK (attempts>=0),
  INDEX idx_training_events_pending (processed_at,occurred_at)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id VARCHAR(128) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  training_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(240) NOT NULL,
  message TEXT NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  read_at VARCHAR(32) NULL,
  CONSTRAINT fk_notifications_event FOREIGN KEY (event_id) REFERENCES training_events(id),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_notifications_training FOREIGN KEY (training_id) REFERENCES trainings(id),
  CONSTRAINT uq_notifications_event_user UNIQUE (event_id,user_id),
  INDEX idx_notifications_user (user_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS enrollments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  training_id BIGINT UNSIGNED NOT NULL,
  participant_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'inscrito',
  created_at VARCHAR(32) NOT NULL,
  updated_at VARCHAR(32) NOT NULL,
  CONSTRAINT fk_enrollments_training FOREIGN KEY (training_id) REFERENCES trainings(id),
  CONSTRAINT fk_enrollments_participant FOREIGN KEY (participant_id) REFERENCES users(id),
  CONSTRAINT ck_enrollments_status CHECK (status IN ('inscrito','cancelado')),
  CONSTRAINT uq_enrollments_training_participant UNIQUE (training_id,participant_id),
  INDEX idx_enrollments_capacity (training_id,status)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS brands (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  normalized_name VARCHAR(160) NOT NULL,
  active TINYINT NOT NULL DEFAULT 1,
  created_at VARCHAR(32) NOT NULL,
  updated_at VARCHAR(32) NOT NULL,
  CONSTRAINT uq_brands_normalized_name UNIQUE (normalized_name),
  CONSTRAINT ck_brands_name CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 160),
  CONSTRAINT ck_brands_normalized_name CHECK (CHAR_LENGTH(normalized_name) BETWEEN 1 AND 160),
  CONSTRAINT ck_brands_active CHECK (active IN (0,1))
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS campaigns (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  start_date VARCHAR(10) NOT NULL,
  end_date VARCHAR(10) NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  updated_at VARCHAR(32) NOT NULL,
  CONSTRAINT ck_campaigns_name CHECK (CHAR_LENGTH(TRIM(name)) BETWEEN 1 AND 160),
  CONSTRAINT ck_campaigns_start_date CHECK (
    CHAR_LENGTH(start_date)=10 AND start_date REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
    AND CAST(SUBSTRING(start_date,9,2) AS UNSIGNED) <= CASE CAST(SUBSTRING(start_date,6,2) AS UNSIGNED)
      WHEN 2 THEN 28 + (MOD(CAST(SUBSTRING(start_date,1,4) AS UNSIGNED),4)=0
        AND (MOD(CAST(SUBSTRING(start_date,1,4) AS UNSIGNED),100)<>0 OR MOD(CAST(SUBSTRING(start_date,1,4) AS UNSIGNED),400)=0))
      WHEN 4 THEN 30 WHEN 6 THEN 30 WHEN 9 THEN 30 WHEN 11 THEN 30 ELSE 31 END
  ),
  CONSTRAINT ck_campaigns_end_date CHECK (
    CHAR_LENGTH(end_date)=10 AND end_date REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
    AND CAST(SUBSTRING(end_date,9,2) AS UNSIGNED) <= CASE CAST(SUBSTRING(end_date,6,2) AS UNSIGNED)
      WHEN 2 THEN 28 + (MOD(CAST(SUBSTRING(end_date,1,4) AS UNSIGNED),4)=0
        AND (MOD(CAST(SUBSTRING(end_date,1,4) AS UNSIGNED),100)<>0 OR MOD(CAST(SUBSTRING(end_date,1,4) AS UNSIGNED),400)=0))
      WHEN 4 THEN 30 WHEN 6 THEN 30 WHEN 9 THEN 30 WHEN 11 THEN 30 ELSE 31 END
    AND end_date>=start_date
  )
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS training_brands (
  brand_id BIGINT UNSIGNED NOT NULL,
  training_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (brand_id,training_id),
  CONSTRAINT fk_training_brands_brand FOREIGN KEY (brand_id) REFERENCES brands(id),
  CONSTRAINT fk_training_brands_training FOREIGN KEY (training_id) REFERENCES trainings(id),
  INDEX idx_training_brands_training (training_id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS training_campaigns (
  campaign_id BIGINT UNSIGNED NOT NULL,
  training_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (campaign_id,training_id),
  CONSTRAINT fk_training_campaigns_campaign FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
  CONSTRAINT fk_training_campaigns_training FOREIGN KEY (training_id) REFERENCES trainings(id),
  INDEX idx_training_campaigns_training (training_id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;

CREATE TABLE IF NOT EXISTS training_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  training_id BIGINT UNSIGNED NOT NULL,
  date VARCHAR(10) NOT NULL,
  title VARCHAR(160) NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  CONSTRAINT fk_training_sessions_training FOREIGN KEY (training_id) REFERENCES trainings(id),
  CONSTRAINT uq_training_sessions_date UNIQUE (training_id,date),
  CONSTRAINT ck_training_sessions_title CHECK (CHAR_LENGTH(TRIM(title)) BETWEEN 1 AND 160),
  CONSTRAINT ck_training_sessions_date CHECK (
    CHAR_LENGTH(date)=10 AND date REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
    AND CAST(SUBSTRING(date,9,2) AS UNSIGNED) <= CASE CAST(SUBSTRING(date,6,2) AS UNSIGNED)
      WHEN 2 THEN 28 + (MOD(CAST(SUBSTRING(date,1,4) AS UNSIGNED),4)=0
        AND (MOD(CAST(SUBSTRING(date,1,4) AS UNSIGNED),100)<>0 OR MOD(CAST(SUBSTRING(date,1,4) AS UNSIGNED),400)=0))
      WHEN 4 THEN 30 WHEN 6 THEN 30 WHEN 9 THEN 30 WHEN 11 THEN 30 ELSE 31 END
  ),
  CONSTRAINT ck_training_sessions_start_time CHECK (CHAR_LENGTH(start_time)=5 AND start_time REGEXP '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT ck_training_sessions_end_time CHECK (CHAR_LENGTH(end_time)=5 AND end_time REGEXP '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND end_time>start_time)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin;
