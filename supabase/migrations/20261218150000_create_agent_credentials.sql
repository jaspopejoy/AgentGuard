
-- =============================================
-- AgentGuard: Agent Credentials
-- Migration: Agent credential foundation
-- =============================================

-- Store credential metadata and hashes only.
-- Plaintext secrets are never stored in the database.

CREATE TABLE public.agent_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL,
    agent_id UUID NOT NULL,

    public_id TEXT NOT NULL UNIQUE,
    secret_hash TEXT NOT NULL UNIQUE,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'revoked')),

    created_by UUID
        REFERENCES public.user_profiles(id)
        ON DELETE SET NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ,
    last_used_at TIMESTAMPTZ,

    CONSTRAINT agent_credentials_agent_fkey
        FOREIGN KEY (organization_id, agent_id)
        REFERENCES public.agents(organization_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT agent_credentials_public_id_format
        CHECK (public_id ~ '^[A-Za-z0-9_-]{8,64}$'),

    CONSTRAINT agent_credentials_hash_format
        CHECK (secret_hash ~ '^[0-9a-f]{64}$'),

    CONSTRAINT agent_credentials_revocation_consistency
        CHECK (
            (status = 'active' AND revoked_at IS NULL)
            OR
            (status = 'revoked' AND revoked_at IS NOT NULL)
        )
);

-- Only one active credential per agent.
CREATE UNIQUE INDEX agent_credentials_one_active_per_agent
    ON public.agent_credentials(organization_id, agent_id)
    WHERE status = 'active';

CREATE INDEX agent_credentials_organization_created_idx
    ON public.agent_credentials(organization_id, created_at DESC);

CREATE INDEX agent_credentials_agent_created_idx
    ON public.agent_credentials(agent_id, created_at DESC);

-- =============================================
-- Credential audit history
-- =============================================

CREATE TABLE public.agent_credential_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL,
    agent_id UUID NOT NULL,

    credential_id UUID
        REFERENCES public.agent_credentials(id)
        ON DELETE SET NULL,

    actor_id UUID
        REFERENCES public.user_profiles(id)
        ON DELETE SET NULL,

    action TEXT NOT NULL
        CHECK (action IN ('generated', 'rotated', 'revoked')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT agent_credential_audit_agent_fkey
        FOREIGN KEY (organization_id, agent_id)
        REFERENCES public.agents(organization_id, id)
        ON DELETE RESTRICT
);

CREATE INDEX agent_credential_audit_organization_created_idx
    ON public.agent_credential_audit_logs(
        organization_id,
        created_at DESC
    );

CREATE INDEX agent_credential_audit_agent_created_idx
    ON public.agent_credential_audit_logs(
        agent_id,
        created_at DESC
    );

-- =============================================
-- Row-level security and privileges
-- =============================================

ALTER TABLE public.agent_credentials
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.agent_credential_audit_logs
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.agent_credentials
    FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.agent_credential_audit_logs
    FROM PUBLIC, anon, authenticated;

-- Authenticated users may read credential metadata only
-- when they have the dedicated credential permission.
-- Credential audit events require audit.view.
GRANT SELECT ON TABLE public.agent_credential_audit_logs
    TO authenticated;

CREATE POLICY "Authorized members can view credential audit logs"
    ON public.agent_credential_audit_logs
    FOR SELECT
    TO authenticated
    USING (
        public.has_organization_permission(
            organization_id,
            'audit.view'
        )
    );
