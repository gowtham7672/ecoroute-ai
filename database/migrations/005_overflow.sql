ALTER TABLE waste_bins ADD area_type ENUM('RESIDENTIAL','COMMERCIAL','MARKET','PUBLIC','OTHER') NOT NULL DEFAULT 'OTHER';

ALTER TABLE bin_readings
 ADD capacity_kg DECIMAL(12,3) NULL CHECK (capacity_kg > 0),
 ADD area_type ENUM('RESIDENTIAL','COMMERCIAL','MARKET','PUBLIC','OTHER') NULL,
 ADD last_collection_at DATETIME NULL,
 ADD is_collection BOOLEAN NOT NULL DEFAULT FALSE,
 ADD recorded_by INT UNSIGNED NULL,
 ADD simulation_key VARCHAR(80) NULL UNIQUE,
 ADD FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE RESTRICT,
 ADD INDEX reading_window(bin_id,data_source,recorded_at,id);

ALTER TABLE bin_predictions
 ADD reading_id INT UNSIGNED NULL,
 ADD horizon_hours TINYINT UNSIGNED NULL CHECK (horizon_hours IN (24,48)),
 ADD risk_level ENUM('LOW','MEDIUM','HIGH','CRITICAL') NULL,
 ADD training_source ENUM('SIMULATED') NULL,
 ADD FOREIGN KEY (reading_id) REFERENCES bin_readings(id) ON DELETE RESTRICT,
 ADD INDEX latest_forecast(reading_id,horizon_hours,id);
