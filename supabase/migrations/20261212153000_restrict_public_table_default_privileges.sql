-- Remove unnecessary privileges from existing authorization tables.
REVOKE TRUNCATE, REFERENCES, TRIGGER
ON TABLE
    public.membership_roles,
    public.organization_roles,
    public.role_permissions
FROM anon, authenticated;

-- Prevent future tables created by postgres in public
-- from inheriting these unnecessary privileges.
ALTER DEFAULT PRIVILEGES
FOR ROLE postgres
IN SCHEMA public
REVOKE TRUNCATE, REFERENCES, TRIGGER
ON TABLES
FROM anon, authenticated;