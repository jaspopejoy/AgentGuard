-- Prevent anon and authenticated from inheriting
-- MAINTAIN privileges on future public tables.

ALTER DEFAULT PRIVILEGES
FOR ROLE postgres
IN SCHEMA public
REVOKE MAINTAIN ON TABLES
FROM anon, authenticated;