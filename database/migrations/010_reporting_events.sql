ALTER TABLE complaints ADD INDEX resolution_reporting(resolved_at,ward_id);
ALTER TABLE collection_tasks ADD INDEX completion_reporting(completed_at,worker_id);
