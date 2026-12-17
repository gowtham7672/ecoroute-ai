ALTER TABLE collection_tasks
 ADD active_target VARCHAR(16) GENERATED ALWAYS AS
 (IF(status IN ('COMPLETED','CANCELLED'),NULL,COALESCE(CONCAT('C',complaint_id),CONCAT('B',bin_id)))) STORED,
 ADD UNIQUE INDEX one_active_target(active_target),
 ADD INDEX worker_schedule(worker_id,scheduled_at),
 ADD INDEX task_state(status,scheduled_at);
ALTER TABLE complaints ADD INDEX review_queue(status,created_at), ADD rejection_reason TEXT;
ALTER TABLE complaint_images ADD size_bytes INT UNSIGNED, ADD width INT UNSIGNED, ADD height INT UNSIGNED;
ALTER TABLE task_evidence ADD size_bytes INT UNSIGNED, ADD width INT UNSIGNED, ADD height INT UNSIGNED, ADD UNIQUE INDEX evidence_stage(task_id,evidence_type);
ALTER TABLE waste_bins ADD fill_source ENUM('MANUAL','COLLECTION');
