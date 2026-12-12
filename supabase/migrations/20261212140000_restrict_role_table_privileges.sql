REVOKE ALL PRIVILEGES
ON TABLE
    public.membership_roles,
    public.organization_roles,
    public.role_permissions
FROM PUBLIC, anon, authenticated;

GRANT SELECT
ON TABLE
    public.membership_roles,
    public.organization_roles,
    public.role_permissions
TO authenticated;