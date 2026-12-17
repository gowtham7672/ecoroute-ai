CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(120) NOT NULL,
  phone VARCHAR(120),
  role ENUM('CITIZEN','WORKER','ADMIN') NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE CHECK (is_active IN (0,1)),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX (role,is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE refresh_tokens (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wards (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ward_code VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  latitude DECIMAL(10,7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DECIMAL(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  population_estimate INT UNSIGNED,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE worker_profiles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  ward_id INT UNSIGNED NOT NULL,
  employee_code VARCHAR(120) NOT NULL UNIQUE,
  availability_status VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (ward_id) REFERENCES wards(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vehicles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_number VARCHAR(120) NOT NULL UNIQUE,
  vehicle_type VARCHAR(120) NOT NULL,
  capacity_kg DECIMAL(12,3) NOT NULL CHECK (capacity_kg > 0),
  assigned_worker_id INT UNSIGNED,
  status VARCHAR(120) NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (assigned_worker_id) REFERENCES worker_profiles(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE complaints (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  complaint_number VARCHAR(120) NOT NULL UNIQUE,
  citizen_id INT UNSIGNED NOT NULL,
  ward_id INT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  latitude DECIMAL(10,7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DECIMAL(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  address TEXT NOT NULL,
  location_type VARCHAR(120) NOT NULL,
  status VARCHAR(120) NOT NULL,
  priority_level VARCHAR(120),
  priority_score DECIMAL(5,2) CHECK (priority_score BETWEEN 0 AND 100),
  priority_explanation TEXT,
  estimated_waste_kg DECIMAL(12,3) CHECK (estimated_waste_kg > 0),
  dumping_flag BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by INT UNSIGNED,
  verified_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  resolved_at DATETIME,
  FOREIGN KEY (citizen_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (ward_id) REFERENCES wards(id) ON DELETE RESTRICT,
  FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX (citizen_id,status,created_at),
  INDEX (ward_id,created_at),
  INDEX (latitude,longitude,created_at),
  INDEX (created_at,latitude,longitude)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE complaint_images (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT UNSIGNED NOT NULL,
  storage_path VARCHAR(1024) NOT NULL,
  perceptual_hash VARCHAR(120),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE complaint_status_history (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT UNSIGNED NOT NULL,
  previous_status VARCHAR(120),
  new_status VARCHAR(120) NOT NULL,
  changed_by INT UNSIGNED NOT NULL,
  notes TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE RESTRICT,
  FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ai_detections (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  complaint_image_id INT UNSIGNED NOT NULL,
  detected_class VARCHAR(120) NOT NULL,
  waste_category VARCHAR(120) NOT NULL,
  confidence DECIMAL(7,6) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  bounding_box JSON NOT NULL,
  model_name VARCHAR(120) NOT NULL,
  model_version VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (complaint_image_id) REFERENCES complaint_images(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE duplicate_matches (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT UNSIGNED NOT NULL,
  matched_complaint_id INT UNSIGNED NOT NULL,
  image_hash_distance INT UNSIGNED NOT NULL,
  geographical_distance_m DECIMAL(12,3) NOT NULL CHECK (geographical_distance_m >= 0),
  time_difference_minutes INT UNSIGNED NOT NULL,
  similarity_score DECIMAL(5,2) NOT NULL CHECK (similarity_score BETWEEN 0 AND 100),
  verification_status VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE RESTRICT,
  FOREIGN KEY (matched_complaint_id) REFERENCES complaints(id) ON DELETE RESTRICT,
  CHECK (complaint_id < matched_complaint_id),
  UNIQUE (complaint_id,matched_complaint_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE waste_bins (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bin_code VARCHAR(120) NOT NULL UNIQUE,
  ward_id INT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  latitude DECIMAL(10,7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DECIMAL(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  capacity_kg DECIMAL(12,3) NOT NULL CHECK (capacity_kg > 0),
  current_fill_level DECIMAL(5,2) CHECK (current_fill_level BETWEEN 0 AND 100),
  waste_type VARCHAR(120) NOT NULL,
  status VARCHAR(120) NOT NULL,
  last_collected_at DATETIME,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (ward_id) REFERENCES wards(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE bin_readings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bin_id INT UNSIGNED NOT NULL,
  fill_level DECIMAL(5,2) NOT NULL CHECK (fill_level BETWEEN 0 AND 100),
  recorded_at DATETIME NOT NULL,
  data_source ENUM('MANUAL','SIMULATED','OBSERVED','MIXED') NOT NULL,
  FOREIGN KEY (bin_id) REFERENCES waste_bins(id) ON DELETE RESTRICT,
  INDEX (bin_id,recorded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE bin_predictions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bin_id INT UNSIGNED NOT NULL,
  predicted_fill_level DECIMAL(5,2) NOT NULL CHECK (predicted_fill_level BETWEEN 0 AND 100),
  prediction_target_at DATETIME NOT NULL,
  predicted_overflow_at DATETIME,
  model_version VARCHAR(120) NOT NULL,
  data_source ENUM('MANUAL','SIMULATED','OBSERVED','MIXED') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (bin_id) REFERENCES waste_bins(id) ON DELETE RESTRICT,
  INDEX (bin_id,prediction_target_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE waste_hotspots (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ward_id INT UNSIGNED NOT NULL,
  cluster_identifier VARCHAR(120) NOT NULL,
  latitude DECIMAL(10,7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DECIMAL(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  radius_m DECIMAL(12,3) NOT NULL CHECK (radius_m > 0),
  complaint_count INT UNSIGNED NOT NULL,
  risk_score DECIMAL(5,2) NOT NULL CHECK (risk_score BETWEEN 0 AND 100),
  risk_level VARCHAR(120) NOT NULL,
  analysis_period_start DATETIME NOT NULL,
  analysis_period_end DATETIME NOT NULL,
  model_version VARCHAR(120) NOT NULL,
  data_source ENUM('MANUAL','SIMULATED','OBSERVED','MIXED') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ward_id) REFERENCES wards(id) ON DELETE RESTRICT,
  CHECK (analysis_period_end > analysis_period_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE collection_tasks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  task_number VARCHAR(120) NOT NULL UNIQUE,
  complaint_id INT UNSIGNED,
  bin_id INT UNSIGNED,
  worker_id INT UNSIGNED NOT NULL,
  assigned_by INT UNSIGNED NOT NULL,
  priority_level VARCHAR(120) NOT NULL,
  status VARCHAR(120) NOT NULL,
  scheduled_at DATETIME NOT NULL,
  started_at DATETIME,
  completed_at DATETIME,
  collected_waste_kg DECIMAL(12,3) CHECK (collected_waste_kg > 0),
  notes TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE RESTRICT,
  FOREIGN KEY (bin_id) REFERENCES waste_bins(id) ON DELETE RESTRICT,
  FOREIGN KEY (worker_id) REFERENCES worker_profiles(id) ON DELETE RESTRICT,
  FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE RESTRICT,
  CHECK ((complaint_id IS NULL) <> (bin_id IS NULL)),
  INDEX (worker_id,status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE task_evidence (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  task_id INT UNSIGNED NOT NULL,
  uploaded_by INT UNSIGNED NOT NULL,
  evidence_type ENUM('BEFORE','AFTER') NOT NULL,
  storage_path VARCHAR(1024) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES collection_tasks(id) ON DELETE RESTRICT,
  FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE task_status_history (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  task_id INT UNSIGNED NOT NULL,
  previous_status VARCHAR(120),
  new_status VARCHAR(120) NOT NULL,
  changed_by INT UNSIGNED NOT NULL,
  notes TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES collection_tasks(id) ON DELETE RESTRICT,
  FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE collection_routes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  worker_id INT UNSIGNED NOT NULL,
  vehicle_id INT UNSIGNED NOT NULL,
  created_by INT UNSIGNED NOT NULL,
  route_date DATE NOT NULL,
  depot_latitude DECIMAL(10,7) NOT NULL CHECK (depot_latitude BETWEEN -90 AND 90),
  depot_longitude DECIMAL(10,7) NOT NULL CHECK (depot_longitude BETWEEN -180 AND 180),
  total_distance_km DECIMAL(12,3) NOT NULL CHECK (total_distance_km >= 0),
  estimated_duration_minutes INT UNSIGNED NOT NULL,
  baseline_distance_km DECIMAL(12,3) NOT NULL CHECK (baseline_distance_km >= 0),
  total_load_kg DECIMAL(12,3) NOT NULL CHECK (total_load_kg >= 0),
  optimization_method VARCHAR(120) NOT NULL,
  distance_source VARCHAR(120) NOT NULL,
  route_geometry JSON,
  status VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (worker_id) REFERENCES worker_profiles(id) ON DELETE RESTRICT,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE route_stops (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  route_id INT UNSIGNED NOT NULL,
  task_id INT UNSIGNED NOT NULL,
  stop_order INT UNSIGNED NOT NULL,
  latitude DECIMAL(10,7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DECIMAL(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  estimated_arrival_at DATETIME,
  demand_kg DECIMAL(12,3) NOT NULL CHECK (demand_kg > 0),
  status VARCHAR(120) NOT NULL,
  FOREIGN KEY (route_id) REFERENCES collection_routes(id) ON DELETE RESTRICT,
  FOREIGN KEY (task_id) REFERENCES collection_tasks(id) ON DELETE RESTRICT,
  UNIQUE (route_id,stop_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE recycling_listings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  citizen_id INT UNSIGNED NOT NULL,
  ward_id INT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  material_type VARCHAR(120) NOT NULL,
  quantity_kg DECIMAL(12,3) NOT NULL CHECK (quantity_kg > 0),
  image_url VARCHAR(1024),
  latitude DECIMAL(10,7) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DECIMAL(10,7) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  address TEXT NOT NULL,
  status VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (citizen_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (ward_id) REFERENCES wards(id) ON DELETE RESTRICT,
  INDEX (material_type,status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE recycling_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  listing_id INT UNSIGNED NOT NULL,
  requested_by INT UNSIGNED NOT NULL,
  assigned_worker_id INT UNSIGNED,
  requested_quantity_kg DECIMAL(12,3) NOT NULL CHECK (requested_quantity_kg > 0),
  status VARCHAR(120) NOT NULL,
  scheduled_at DATETIME,
  collected_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (listing_id) REFERENCES recycling_listings(id) ON DELETE RESTRICT,
  FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (assigned_worker_id) REFERENCES worker_profiles(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(120) NOT NULL,
  entity_id INT UNSIGNED NOT NULL,
  metadata JSON,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


