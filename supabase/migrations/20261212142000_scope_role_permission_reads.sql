DROP POLICY IF EXISTS
    "Active members can view organization role permissions"
ON public.role_permissions;

CREATE POLICY
    "Active members can view organization role permissions"
ON public.role_permissions
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.organization_roles AS organization_role
        JOIN public.organization_memberships AS membership
            ON membership.organization_id =
               organization_role.organization_id
        WHERE organization_role.id =
              role_permissions.organization_role_id
          AND membership.user_id = (SELECT auth.uid())
          AND membership.status = 'active'
    )
);