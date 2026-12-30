CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  organization VARCHAR(160) NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('role_admin', 'role_authority') NOT NULL DEFAULT 'role_authority',
  approval_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  email_verified TINYINT(1) NOT NULL DEFAULT 0,
  verify_token_hash CHAR(64) NULL UNIQUE,
  verify_expires_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_sign_in TIMESTAMP NULL,
  reviewed_by VARCHAR(190) NULL,
  reviewed_at TIMESTAMP NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS locations (
  code VARCHAR(4) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sensors (
  id VARCHAR(20) PRIMARY KEY,
  location_code VARCHAR(4) NOT NULL,
  type ENUM('esp32', 'ultrasonic', 'lcd', 'other') NOT NULL,
  max_capacity INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sensor_location FOREIGN KEY (location_code) REFERENCES locations (code) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS readings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sensor_id VARCHAR(20) NOT NULL,
  vehicle_count INT UNSIGNED NOT NULL DEFAULT 0,
  battery TINYINT UNSIGNED NULL,
  rssi SMALLINT NULL,
  recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sensor_time (sensor_id, recorded_at),
  INDEX idx_time (recorded_at),
  CONSTRAINT fk_reading_sensor FOREIGN KEY (sensor_id) REFERENCES sensors (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS thresholds (
  id TINYINT UNSIGNED PRIMARY KEY,
  free_max TINYINT UNSIGNED NOT NULL,
  moderate_max TINYINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO thresholds (id, free_max, moderate_max) VALUES (1, 39, 74);


CREATE TABLE IF NOT EXISTS password_resets (
  user_id INT UNSIGNED PRIMARY KEY,
  token_hash CHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP NOT NULL,
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notices (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  location_code VARCHAR(4) NULL,
  type ENUM('closure', 'accident', 'roadworks', 'event', 'other') NOT NULL,
  message VARCHAR(300) NOT NULL,
  starts_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notice_time (starts_at, ends_at),
  CONSTRAINT fk_notice_location FOREIGN KEY (location_code) REFERENCES locations (code) ON DELETE CASCADE,
  CONSTRAINT fk_notice_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS alerts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kind ENUM('offline', 'battery', 'heavy') NOT NULL,
  subject VARCHAR(20) NOT NULL,
  message VARCHAR(255) NOT NULL,
  opened_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL,
  acknowledged_by VARCHAR(190) NULL,
  acknowledged_at TIMESTAMP NULL,
  open_key VARCHAR(40) GENERATED ALWAYS AS (IF(resolved_at IS NULL, CONCAT(kind, ':', subject), NULL)) STORED,
  UNIQUE KEY one_open_alert (open_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS activity (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_email VARCHAR(190) NOT NULL,
  action VARCHAR(400) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


CREATE TABLE IF NOT EXISTS readings_hourly (
  sensor_id VARCHAR(20) NOT NULL,
  hour_start TIMESTAMP NOT NULL,
  readings INT UNSIGNED NOT NULL,
  congestion_sum DOUBLE NOT NULL,
  PRIMARY KEY (sensor_id, hour_start),
  INDEX idx_hour (hour_start),
  CONSTRAINT fk_hourly_sensor FOREIGN KEY (sensor_id) REFERENCES sensors (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
