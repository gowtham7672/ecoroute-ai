ALTER TABLE complaint_images
 ADD dumping_confirmed BOOLEAN NULL,
 ADD verified_material ENUM('PLASTIC','PAPER','CARDBOARD','GLASS','METAL','E_WASTE','TEXTILES','OTHER') NULL;
ALTER TABLE collection_tasks ADD INDEX task_reporting(created_at,worker_id);
ALTER TABLE recycling_listings ADD INDEX recycling_reporting(created_at,ward_id);
ALTER TABLE route_runs ADD INDEX route_reporting(is_demo,created_at);
ALTER TABLE duplicate_matches ADD INDEX match_reporting(created_at,verification_status);
ALTER TABLE priority_overrides ADD INDEX override_reporting(created_at,complaint_id);
ALTER TABLE hotspot_runs ADD INDEX hotspot_reporting(created_at,data_source);
