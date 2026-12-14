
-- =============================================
-- AgentGuard: Agent Foundation
-- Migration 16
-- =============================================

-- =============================================
-- Agents
-- =============================================

CREATE TABLE public.agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES public.organizations(id)
        ON DELETE CASCADE,

    name TEXT NOT NULL,
    description TEXT,

    status TEXT NOT NULL DEFAULT 'inactive'
        CHECK (
            status IN (
                'inactive',
                'active',
                'suspended',
                'revoked'
            )
        ),

    configuration JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_by UUID
        REFERENCES public.user_profiles(id)
        ON DELETE SET NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_agent_name_per_organization
        UNIQUE (organization_id, name),

    CONSTRAINT unique_agent_organization_pair
        UNIQUE (organization_id, id),

    CONSTRAINT agent_name_not_empty
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT agent_configuration_must_be_object
        CHECK (JSONB_TYPEOF(configuration) = 'object')
);


-- =============================================
-- Automatic Updated Timestamp
-- =============================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = pg_catalog.now();
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_updated_at()
FROM PUBLIC, anon, authenticated;

CREATE TRIGGER set_agents_updated_at
BEFORE UPDATE ON public.agents
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- =============================================
-- Indexes
-- =============================================

CREATE INDEX idx_agents_organization_status
    ON public.agents(organization_id, status);

CREATE INDEX idx_agents_created_by
    ON public.agents(created_by);

-- =============================================
-- Row Level Security
-- =============================================

ALTER TABLE public.agents
    ENABLE ROW LEVEL SECURITY;


-- =============================================
-- Table Privileges
-- =============================================

REVOKE ALL PRIVILEGES
ON TABLE public.agents
FROM PUBLIC, anon, authenticated;

-- Members can view agents they are authorized to see.
GRANT SELECT
ON TABLE public.agents
TO authenticated;

-- Registration cannot explicitly set status or system fields.
GRANT INSERT (
    organization_id,
    name,
    description,
    configuration,
    created_by
)
ON TABLE public.agents
TO authenticated;

-- Agent managers can edit configuration, but not control access.
GRANT UPDATE (
    name,
    description,
    configuration
)
ON TABLE public.agents
TO authenticated;

REVOKE TRUNCATE, REFERENCES, TRIGGER
ON TABLE public.agents
FROM anon, authenticated;

-- =============================================
-- Agent Read Policy
-- =============================================

CREATE POLICY "Authorized members can view organization agents"
ON public.agents
FOR SELECT
TO authenticated
USING (
    public.has_organization_permission(
        organization_id,
        'agents.view'
    )
);

-- =============================================
-- Agent Registration Policy
-- =============================================

CREATE POLICY "Authorized members can register organization agents"
ON public.agents
FOR INSERT
TO authenticated
WITH CHECK (
    public.has_organization_permission(
        organization_id,
        'agents.create'
    )
    AND created_by = (SELECT auth.uid())
    AND status = 'inactive'
);

-- =============================================
-- Agent Management Policy
-- =============================================

CREATE POLICY "Authorized members can update organization agents"
ON public.agents
FOR UPDATE
TO authenticated
USING (
    public.has_organization_permission(
        organization_id,
        'agents.manage'
    )
)
WITH CHECK (
    public.has_organization_permission(
        organization_id,
        'agents.manage'
    )
);

