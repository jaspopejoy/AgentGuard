-- Add indexes to support foreign-key lookups,
-- joins, and referenced-row updates/deletions.

CREATE INDEX IF NOT EXISTS idx_agent_audit_logs_actor_id
    ON public.agent_audit_logs (actor_id);

CREATE INDEX IF NOT EXISTS idx_agent_audit_logs_org_agent
    ON public.agent_audit_logs (organization_id, agent_id);

CREATE INDEX IF NOT EXISTS idx_membership_roles_org_membership
    ON public.membership_roles (organization_id, membership_id);

CREATE INDEX IF NOT EXISTS idx_membership_roles_org_role
    ON public.membership_roles (organization_id, organization_role_id);

CREATE INDEX IF NOT EXISTS idx_membership_roles_assigned_by
    ON public.membership_roles (assigned_by);

CREATE INDEX IF NOT EXISTS idx_invitation_roles_org_role
    ON public.organization_invitation_roles
    (organization_id, organization_role_id);

CREATE INDEX IF NOT EXISTS idx_organization_invitations_invited_by
    ON public.organization_invitations (invited_by);

CREATE INDEX IF NOT EXISTS idx_organization_memberships_user_id
    ON public.organization_memberships (user_id);

CREATE INDEX IF NOT EXISTS idx_organization_roles_template
    ON public.organization_roles (based_on_template_id);

CREATE INDEX IF NOT EXISTS idx_organization_roles_created_by
    ON public.organization_roles (created_by);

CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id
    ON public.role_permissions (permission_id);

CREATE INDEX IF NOT EXISTS idx_role_template_permissions_permission_id
    ON public.role_template_permissions (permission_id);