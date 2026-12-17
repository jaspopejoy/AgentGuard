-- Remove unnecessary privileges from application tables.
-- Preserve SELECT access and existing RLS policies.

REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
ON TABLE
    public.organization_memberships,
    public.organizations,
    public.permissions,
    public.role_template_permissions,
    public.role_templates,
    public.user_profiles
FROM PUBLIC, anon, authenticated;