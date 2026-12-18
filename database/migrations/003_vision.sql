ALTER TABLE ai_detections MODIFY waste_category VARCHAR(120) NULL, ADD class_id INT UNSIGNED NULL;
ALTER TABLE complaint_images
  ADD ai_status ENUM('NOT_RUN','PENDING','COMPLETED','FAILED') NOT NULL DEFAULT 'NOT_RUN',
  ADD ai_attempt CHAR(36),
  ADD ai_error VARCHAR(80),
  ADD ai_model JSON,
  ADD ai_ms INT UNSIGNED,
  ADD ai_processed DATETIME,
  ADD assessment JSON,
  ADD annotated_path VARCHAR(255),
  ADD ai_review ENUM('APPROVED','REJECTED','CORRECTED'),
  ADD review_note VARCHAR(500),
  ADD INDEX vision_status (ai_status,ai_review);
