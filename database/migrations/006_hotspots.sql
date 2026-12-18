CREATE TABLE hotspot_runs (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 actor_id INT UNSIGNED NOT NULL,
 ward_id INT UNSIGNED NULL,
 started_at DATETIME NOT NULL,
 ended_at DATETIME NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 eps_metres INT UNSIGNED NOT NULL,
 min_samples INT UNSIGNED NOT NULL,
 analyzed_count INT UNSIGNED NOT NULL,
 noise_count INT UNSIGNED NOT NULL,
 version VARCHAR(80) NOT NULL,
 data_source ENUM('OBSERVED','SIMULATED') NOT NULL,
 FOREIGN KEY (actor_id) REFERENCES users(id),
 FOREIGN KEY (ward_id) REFERENCES wards(id),
 INDEX run_window(ward_id,started_at,ended_at),
 CHECK (ended_at>started_at)
) ENGINE=InnoDB;

ALTER TABLE waste_hotspots
 ADD run_id INT UNSIGNED NULL,
 ADD properties JSON NULL,
 ADD FOREIGN KEY (run_id) REFERENCES hotspot_runs(id),
 ADD UNIQUE INDEX cluster_in_run(run_id,cluster_identifier),
 ADD INDEX hotspot_risk(run_id,risk_level);

CREATE TABLE hotspot_members (
 hotspot_id INT UNSIGNED NOT NULL,
 complaint_id INT UNSIGNED NOT NULL,
 PRIMARY KEY (hotspot_id,complaint_id),
 FOREIGN KEY (hotspot_id) REFERENCES waste_hotspots(id),
 FOREIGN KEY (complaint_id) REFERENCES complaints(id)
) ENGINE=InnoDB;

CREATE TABLE priority_scores (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 complaint_id INT UNSIGNED NOT NULL,
 actor_id INT UNSIGNED NOT NULL,
 calculated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 score DECIMAL(5,2) NOT NULL CHECK (score BETWEEN 0 AND 100),
 level ENUM('LOW','MEDIUM','HIGH','CRITICAL') NOT NULL,
 breakdown JSON NOT NULL,
 FOREIGN KEY (complaint_id) REFERENCES complaints(id),
 FOREIGN KEY (actor_id) REFERENCES users(id),
 INDEX complaint_scores(complaint_id,id)
) ENGINE=InnoDB;

CREATE TABLE priority_overrides (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 complaint_id INT UNSIGNED NOT NULL,
 actor_id INT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 level ENUM('LOW','MEDIUM','HIGH','CRITICAL','URGENT') NULL,
 reason VARCHAR(500) NOT NULL CHECK (CHAR_LENGTH(TRIM(reason))>0),
 FOREIGN KEY (complaint_id) REFERENCES complaints(id),
 FOREIGN KEY (actor_id) REFERENCES users(id),
 INDEX complaint_overrides(complaint_id,id)
) ENGINE=InnoDB;
