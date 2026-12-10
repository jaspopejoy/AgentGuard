-- =============================================
-- AgentGuard: Organization Invitations
-- Migration 10
-- =============================================

-- =============================================
-- Organization Invitations
-- =============================================

CREATE TABLE public.organization_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES public.organizations(id)
        ON DELETE CASCADE,

    email TEXT NOT NULL,

    token_hash TEXT NOT NULL UNIQUE,

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'pending',
                'accepted',
                'revoked',
                'expired'
            )
        ),

    invited_by UUID
        REFERENCES public.user_profiles(id)
        ON DELETE SET NULL,

    expires_at TIMESTAMPTZ NOT NULL,

    accepted_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT valid_invitation_email
        CHECK (
            email = lower(btrim(email))
            AND char_length(email) BETWEEN 3 AND 254
        ),

    CONSTRAINT valid_invitation_expiration
        CHECK (expires_at > created_at)
);


ALTER TABLE public.organization_invitations
    ADD CONSTRAINT unique_invitation_organization_pair
    UNIQUE (organization_id, id);

ALTER TABLE public.organization_invitations
    ADD CONSTRAINT valid_invitation_acceptance_timestamp
    CHECK (
        (status = 'accepted' AND accepted_at IS NOT NULL)
        OR
        (status <> 'accepted' AND accepted_at IS NULL)
    );

-- =============================================
-- Invitation Role Assignments
-- =============================================

CREATE TABLE public.organization_invitation_roles (
    organization_id UUID NOT NULL,

    invitation_id UUID NOT NULL,

    organization_role_id UUID NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (invitation_id, organization_role_id),

    CONSTRAINT fk_invitation_role_invitation
        FOREIGN KEY (organization_id, invitation_id)
        REFERENCES public.organization_invitations
            (organization_id, id)
        ON DELETE CASCADE,

    CONSTRAINT fk_invitation_role_organization
        FOREIGN KEY (organization_id, organization_role_id)
        REFERENCES public.organization_roles
            (organization_id, id)
        ON DELETE CASCADE
);


-- =============================================
-- Row Level Security
-- =============================================

ALTER TABLE public.organization_invitations
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.organization_invitation_roles
    ENABLE ROW LEVEL SECURITY;

-- =============================================
-- Invitation Constraints and Indexes
-- =============================================

-- Fast lookup of invitations by organization and email.
CREATE INDEX idx_organization_invitations_email
    ON public.organization_invitations (organization_id, email);

-- Prevent multiple pending invitations for the same
-- email address within one organization.
CREATE UNIQUE INDEX idx_unique_pending_organization_invitation
    ON public.organization_invitations (organization_id, email)
    WHERE status = 'pending';


-- Fast lookup of invitation roles.
CREATE INDEX idx_organization_invitation_roles
    ON public.organization_invitation_roles (organization_id, invitation_id);


-- =============================================
-- Restrict Direct Table Access
-- =============================================

REVOKE ALL ON TABLE public.organization_invitations
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.organization_invitation_roles
FROM PUBLIC, anon, authenticated;
