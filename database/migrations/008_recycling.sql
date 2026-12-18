ALTER TABLE recycling_listings
 ADD preferred_date DATE,
 ADD INDEX recycling_review(status,ward_id,preferred_date),
 ADD INDEX recycling_owner(citizen_id,id);

ALTER TABLE recycling_requests
 ADD municipal BOOLEAN NOT NULL DEFAULT FALSE,
 ADD municipal_listing INT UNSIGNED GENERATED ALWAYS AS (IF(municipal,listing_id,NULL)) STORED,
 ADD UNIQUE INDEX one_municipal_pickup(municipal_listing),
 ADD reviewed_by INT UNSIGNED,
 ADD reviewed_at DATETIME,
 ADD assigned_by INT UNSIGNED,
 ADD started_at DATETIME,
 ADD actual_kg DECIMAL(12,3) CHECK(actual_kg>0),
 ADD material_condition VARCHAR(500),
 ADD problem VARCHAR(500),
 ADD decision_reason VARCHAR(500),
 ADD verified_by INT UNSIGNED,
 ADD completed_at DATETIME,
 ADD FOREIGN KEY(reviewed_by) REFERENCES users(id),
 ADD FOREIGN KEY(assigned_by) REFERENCES users(id),
 ADD FOREIGN KEY(verified_by) REFERENCES users(id),
 ADD INDEX pickup_schedule(assigned_worker_id,status,scheduled_at),
 ADD INDEX pickup_completed(municipal,status,completed_at),
 ADD CHECK (NOT municipal OR status IN ('PENDING','APPROVED','REJECTED','ASSIGNED','IN_PROGRESS','COLLECTED','COMPLETED','CANCELLED')),
 ADD CHECK (NOT municipal OR status<>'COMPLETED' OR (actual_kg IS NOT NULL AND verified_by IS NOT NULL AND completed_at IS NOT NULL));

CREATE TABLE recycling_photos (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 listing_id INT UNSIGNED NOT NULL,
 uploaded_by INT UNSIGNED NOT NULL,
 kind ENUM('LISTING','EVIDENCE') NOT NULL,
 storage_path VARCHAR(255) NOT NULL UNIQUE,
 size_bytes INT UNSIGNED NOT NULL,
 width INT UNSIGNED NOT NULL,
 height INT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(listing_id) REFERENCES recycling_listings(id),
 FOREIGN KEY(uploaded_by) REFERENCES users(id),
 INDEX listing_photos(listing_id,kind)
) ENGINE=InnoDB;

CREATE TABLE recycling_history (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 listing_id INT UNSIGNED NOT NULL,
 actor_id INT UNSIGNED NOT NULL,
 event VARCHAR(32) NOT NULL,
 status VARCHAR(32) NOT NULL,
 notes VARCHAR(500),
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(listing_id) REFERENCES recycling_listings(id),
 FOREIGN KEY(actor_id) REFERENCES users(id),
 INDEX pickup_timeline(listing_id,id)
) ENGINE=InnoDB;
