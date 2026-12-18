ALTER TABLE complaints
  ADD duplicate_of_id INT UNSIGNED NULL,
  ADD FOREIGN KEY (duplicate_of_id) REFERENCES complaints(id) ON DELETE RESTRICT,
  ADD duplicate_check ENUM('NOT_RUN','FAILED','COMPLETED') NOT NULL DEFAULT 'NOT_RUN',
  ADD INDEX duplicate_retry (duplicate_check,status,id);

ALTER TABLE duplicate_matches
  ADD image_id INT UNSIGNED NULL,
  ADD matched_image_id INT UNSIGNED NULL,
  ADD FOREIGN KEY (image_id) REFERENCES complaint_images(id) ON DELETE RESTRICT,
  ADD FOREIGN KEY (matched_image_id) REFERENCES complaint_images(id) ON DELETE RESTRICT,
  ADD time_difference_seconds INT UNSIGNED NULL,
  ADD reviewed_by INT UNSIGNED NULL,
  ADD FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE RESTRICT,
  ADD reviewed_at DATETIME NULL,
  ADD CHECK (verification_status IN ('PENDING','CONFIRMED','DISMISSED')),
  ADD CHECK (image_hash_distance <= 64),
  ADD INDEX duplicate_queue (verification_status,id);
