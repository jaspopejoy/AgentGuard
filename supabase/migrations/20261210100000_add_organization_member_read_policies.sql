
-- =============================================
-- AgentGuard: Organization Member Read Policies
-- Migration 9
-- =============================================

-- Check whether the authenticated user has a
-- specific permission within an organization.
CREATE OR REPLACE FUNCTION public.has_organization_permission(
    p_organization_id UUID,
    p_permission_key TEXT
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.organization_memberships AS membership
        JOIN public.membership_roles AS membership_role
            ON membership_role.organization_id = membership.organization_id
            AND membership_role.membership_id = membership.id
        JOIN public.organization_roles AS organization_role
            ON organization_role.organization_id = membership_role.organization_id
            AND organization_role.id = membership_role.organization_role_id
        JOIN public.role_permissions AS role_permission
            ON role_permission.organization_role_id = organization_role.id
        JOIN public.permissions AS permission
            ON permission.id = role_permission.permission_id
        WHERE membership.organization_id = p_organization_id
          AND membership.user_id = (SELECT auth.uid())
          AND membership.status = 'active'
          AND permission.permission_key = p_permission_key
    );
$$;

-- Restrict access to the helper function.
REVOKE ALL ON FUNCTION public.has_organization_permission(UUID, TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.has_organization_permission(UUID, TEXT)
TO authenticated;


-- =============================================
-- Organization Memberships
-- Only members with members.view can see
-- organization membership records.
-- =============================================

CREATE POLICY "Authorized members can view organization memberships"
ON public.organization_memberships
FOR SELECT
TO authenticated
USING (
    public.has_organization_permission(
        organization_id,
        'members.view'
    )
);


-- =============================================
-- User Profiles
-- Only members with members.view can see
-- profiles belonging to organization members.
-- =============================================

CREATE POLICY "Authorized members can view teammate profiles"
ON public.user_profiles
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.organization_memberships AS target_membership
        WHERE target_membership.user_id = user_profiles.id
          AND target_membership.status = 'active'
          AND public.has_organization_permission(
              target_membership.organization_id,
              'members.view'
          )
    )
);


-- =============================================
-- Membership Role Assignments
-- Only members with members.view can see
-- organization role assignments.
-- =============================================

CREATE POLICY "Authorized members can view organization role assignments"
ON public.membership_roles
FOR SELECT
TO authenticated
USING (
    public.has_organization_permission(
        organization_id,
        'members.view'
    )
);
