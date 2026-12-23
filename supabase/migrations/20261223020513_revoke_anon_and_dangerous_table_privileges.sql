-- Remove anonymous table access and dangerous table-level privileges from authenticated users.
-- Row-level CRUD remains available where existing RLS policies permit it.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon;
REVOKE REFERENCES, TRIGGER, TRUNCATE ON ALL TABLES IN SCHEMA public FROM authenticated;
