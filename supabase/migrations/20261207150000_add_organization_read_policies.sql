-- =============================================
-- AgentGuard: Organization Read Access
-- Migration 7
-- =============================================

CREATE POLICY "Members can view their organizations"
ON public.organizations
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.organization_memberships AS membership
        WHERE membership.organization_id = organizations.id
          AND membership.user_id = (SELECT auth.uid())
          AND membership.status = 'active'
    )
);

-- =============================================
-- AgentGuard: Membership Read Access
-- Migration 7 (continued)
-- =============================================

CREATE POLICY "Users can view their own memberships"
ON public.organization_memberships
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
);

-- /Table Permissions
GRANT SELECT ON TABLE public.organization_memberships TO authenticated;
GRANT SELECT ON TABLE public.organizations TO authenticated;
