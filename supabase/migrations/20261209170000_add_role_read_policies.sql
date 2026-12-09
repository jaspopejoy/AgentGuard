
-- =============================================
-- AgentGuard: Role Read Policies
-- Migration 8
-- =============================================

-- =============================================
-- Organization Roles
-- Active members can view roles in their organization.
-- =============================================

CREATE POLICY "Active members can view organization roles"
ON public.organization_roles
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.organization_memberships AS membership
        WHERE membership.organization_id = organization_roles.organization_id
          AND membership.user_id = (SELECT auth.uid())
          AND membership.status = 'active'
    )
);

-- =============================================
-- Membership Role Assignments
-- Users can view their own active role assignments.
-- =============================================

CREATE POLICY "Users can view their own role assignments"
ON public.membership_roles
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.organization_memberships AS membership
        WHERE membership.id = membership_roles.membership_id
          AND membership.organization_id = membership_roles.organization_id
          AND membership.user_id = (SELECT auth.uid())
          AND membership.status = 'active'
    )
);

-- =============================================
-- Role Permissions
-- Active members can view permissions attached
-- to roles within their organization.
-- =============================================

CREATE POLICY "Active members can view organization role permissions"
ON public.role_permissions
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.organization_roles AS organization_role
        WHERE organization_role.id = role_permissions.organization_role_id
    )
);

-- =============================================
-- Permission Catalog
-- Authenticated users can read permission definitions.
-- =============================================

CREATE POLICY "Authenticated users can view permissions"
ON public.permissions
FOR SELECT
TO authenticated
USING (true);

-- =============================================
-- Table Permissions
-- =============================================

GRANT SELECT ON TABLE public.organization_roles TO authenticated;
GRANT SELECT ON TABLE public.membership_roles TO authenticated;
GRANT SELECT ON TABLE public.role_permissions TO authenticated;
GRANT SELECT ON TABLE public.permissions TO authenticated;
