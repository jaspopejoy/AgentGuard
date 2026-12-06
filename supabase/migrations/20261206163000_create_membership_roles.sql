
-- =============================================
-- AgentGuard: Membership Role Assignments
-- Migration 3
-- =============================================

-- Ensure referenced organization/record pairs are unique.
ALTER TABLE public.organization_memberships
    ADD CONSTRAINT unique_membership_organization_pair
    UNIQUE (organization_id, id);

ALTER TABLE public.organization_roles
    ADD CONSTRAINT unique_role_organization_pair
    UNIQUE (organization_id, id);


-- =============================================
-- Membership Roles
-- =============================================

CREATE TABLE public.membership_roles (
    organization_id UUID NOT NULL,
    membership_id UUID NOT NULL,
    organization_role_id UUID NOT NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    assigned_by UUID
        REFERENCES public.user_profiles(id) ON DELETE SET NULL,

    PRIMARY KEY (membership_id, organization_role_id),

    CONSTRAINT fk_membership_role_membership
        FOREIGN KEY (organization_id, membership_id)
        REFERENCES public.organization_memberships
            (organization_id, id)
        ON DELETE CASCADE,

    CONSTRAINT fk_membership_role_role
        FOREIGN KEY (organization_id, organization_role_id)
        REFERENCES public.organization_roles
            (organization_id, id)
        ON DELETE CASCADE
);


-- =============================================
-- Row Level Security
-- =============================================

ALTER TABLE public.membership_roles
    ENABLE ROW LEVEL SECURITY;

