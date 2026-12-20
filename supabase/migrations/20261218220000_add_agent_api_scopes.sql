-- =============================================
-- AgentGuard: Agent API Scopes
-- Migration: API scope foundation
-- =============================================

-- =============================================
-- Canonical scope catalog
-- =============================================

CREATE TABLE public.agent_scopes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.agent_scopes (
    id,
    name,
    description,
    category
)
VALUES
    (
        'agent:read',
        'Read Agent',
        'Read agent profile and configuration information.',
        'Agent Access'
    ),
    (
        'agent:execute',
        'Execute Agent',
        'Execute authorized agent operations.',
        'Agent Access'
    ),
    (
        'tools:read',
        'View Tools',
        'View tools available to the agent.',
        'Tool Access'
    ),
    (
        'tools:execute',
        'Execute Tools',
        'Invoke tools authorized for the agent.',
        'Tool Access'
    ),
    (
        'data:read',
        'Read Data',
        'Read resources permitted by the agent''s access policy.',
        'Data Access'
    ),
    (
        'data:write',
        'Write Data',
        'Create or modify permitted resources.',
        'Data Access'
    ),
    (
        'approvals:request',
        'Request Approval',
        'Submit operations for human review and approval.',
        'Governance'
    );

-- =============================================
-- Agent scope assignments
-- =============================================

CREATE TABLE public.agent_scope_assignments (
    organization_id UUID NOT NULL,
    agent_id UUID NOT NULL,
    scope_id TEXT NOT NULL,

    assigned_by UUID
        REFERENCES public.user_profiles(id)
        ON DELETE SET NULL,

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT agent_scope_assignments_pkey
        PRIMARY KEY (organization_id, agent_id, scope_id),

    CONSTRAINT agent_scope_assignments_agent_fkey
        FOREIGN KEY (organization_id, agent_id)
        REFERENCES public.agents(organization_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT agent_scope_assignments_scope_fkey
        FOREIGN KEY (scope_id)
        REFERENCES public.agent_scopes(id)
        ON DELETE RESTRICT
);

CREATE INDEX agent_scope_assignments_scope_idx
    ON public.agent_scope_assignments(scope_id);

CREATE INDEX agent_scope_assignments_agent_idx
    ON public.agent_scope_assignments(agent_id);

    -- =============================================
-- Agent scope audit history
-- =============================================

CREATE TABLE public.agent_scope_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL,
    agent_id UUID NOT NULL,

    actor_id UUID
        REFERENCES public.user_profiles(id)
        ON DELETE SET NULL,

    action TEXT NOT NULL
        CHECK (action IN ('assigned', 'removed')),

    scope_id TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT agent_scope_audit_agent_fkey
        FOREIGN KEY (organization_id, agent_id)
        REFERENCES public.agents(organization_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT agent_scope_audit_scope_fkey
        FOREIGN KEY (scope_id)
        REFERENCES public.agent_scopes(id)
        ON DELETE RESTRICT
);

CREATE INDEX agent_scope_audit_organization_created_idx
    ON public.agent_scope_audit_logs(
        organization_id,
        created_at DESC
    );

CREATE INDEX agent_scope_audit_agent_created_idx
    ON public.agent_scope_audit_logs(
        agent_id,
        created_at DESC
    );

-- =============================================
-- Row-level security
-- =============================================

ALTER TABLE public.agent_scopes
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.agent_scope_assignments
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.agent_scope_audit_logs
    ENABLE ROW LEVEL SECURITY;

-- =============================================
-- Table privileges
-- =============================================

REVOKE ALL ON TABLE public.agent_scopes
    FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.agent_scope_assignments
    FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.agent_scope_audit_logs
    FROM PUBLIC, anon, authenticated;

-- Authenticated users can read the scope catalog.
GRANT SELECT ON TABLE public.agent_scopes
    TO authenticated;

-- Audit history is visible only to members with audit.view.
GRANT SELECT ON TABLE public.agent_scope_audit_logs
    TO authenticated;

CREATE POLICY "Authenticated users can view agent scope catalog"
    ON public.agent_scopes
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Authorized members can view agent scope audit logs"
    ON public.agent_scope_audit_logs
    FOR SELECT
    TO authenticated
    USING (
        public.has_organization_permission(
            organization_id,
            'audit.view'
        )
    );

    -- =============================================
-- List agent API scopes
-- =============================================

CREATE OR REPLACE FUNCTION public.list_agent_scopes(
    p_organization_id UUID,
    p_agent_id UUID
)
RETURNS TABLE (
    scope_id TEXT,
    scope_name TEXT,
    scope_description TEXT,
    scope_category TEXT,
    is_assigned BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.agents AS a
        WHERE a.id = p_agent_id
          AND a.organization_id = p_organization_id
    ) THEN
        RAISE EXCEPTION 'Agent not found.';
    END IF;

    IF NOT public.has_organization_permission(
        p_organization_id,
        'agents.view'
    ) THEN
        RAISE EXCEPTION 'You do not have permission to view this agent.';
    END IF;

    RETURN QUERY
    SELECT
        s.id,
        s.name,
        s.description,
        s.category,
        EXISTS (
            SELECT 1
            FROM public.agent_scope_assignments AS asa
            WHERE asa.organization_id = p_organization_id
              AND asa.agent_id = p_agent_id
              AND asa.scope_id = s.id
        )
    FROM public.agent_scopes AS s
    ORDER BY s.category, s.name;
END;
$$;

ALTER FUNCTION public.list_agent_scopes(UUID, UUID)
    OWNER TO postgres;

-- =============================================
-- Save agent API scopes
-- =============================================

CREATE OR REPLACE FUNCTION public.save_agent_scopes(
    p_organization_id UUID,
    p_agent_id UUID,
    p_scope_ids TEXT[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_agent_status TEXT;
    v_distinct_count INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF p_scope_ids IS NULL THEN
        RAISE EXCEPTION 'Scope selection is required.';
    END IF;

    -- Lock the agent row to serialize scope changes.
    SELECT a.status
    INTO v_agent_status
    FROM public.agents AS a
    WHERE a.id = p_agent_id
      AND a.organization_id = p_organization_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Agent not found.';
    END IF;

    IF NOT public.has_organization_permission(
        p_organization_id,
        'agents.manage'
    ) THEN
        RAISE EXCEPTION 'You do not have permission to manage agent scopes.';
    END IF;

    IF v_agent_status <> 'active' THEN
        RAISE EXCEPTION 'Scopes can only be changed for active agents.';
    END IF;

    -- Reject null entries.
    IF EXISTS (
        SELECT 1
        FROM unnest(p_scope_ids) AS requested(scope_id)
        WHERE requested.scope_id IS NULL
    ) THEN
        RAISE EXCEPTION 'Invalid scope selection.';
    END IF;

    -- Reject duplicate entries.
    SELECT COUNT(DISTINCT requested.scope_id)
    INTO v_distinct_count
    FROM unnest(p_scope_ids) AS requested(scope_id);

    IF v_distinct_count <> cardinality(p_scope_ids) THEN
        RAISE EXCEPTION 'Duplicate scopes are not allowed.';
    END IF;

    -- Reject unknown scope identifiers.
    IF EXISTS (
        SELECT 1
        FROM unnest(p_scope_ids) AS requested(scope_id)
        LEFT JOIN public.agent_scopes AS s
            ON s.id = requested.scope_id
        WHERE s.id IS NULL
    ) THEN
        RAISE EXCEPTION 'One or more selected scopes are invalid.';
    END IF;

    -- Remove assignments no longer selected.
    WITH removed AS (
        DELETE FROM public.agent_scope_assignments AS asa
        WHERE asa.organization_id = p_organization_id
          AND asa.agent_id = p_agent_id
          AND NOT (asa.scope_id = ANY(p_scope_ids))
        RETURNING asa.scope_id
    )
    INSERT INTO public.agent_scope_audit_logs (
        organization_id,
        agent_id,
        actor_id,
        action,
        scope_id
    )
    SELECT
        p_organization_id,
        p_agent_id,
        auth.uid(),
        'removed',
        removed.scope_id
    FROM removed;

    -- Add newly selected assignments.
    WITH added AS (
        INSERT INTO public.agent_scope_assignments (
            organization_id,
            agent_id,
            scope_id,
            assigned_by
        )
        SELECT
            p_organization_id,
            p_agent_id,
            requested.scope_id,
            auth.uid()
        FROM unnest(p_scope_ids) AS requested(scope_id)
        WHERE NOT EXISTS (
            SELECT 1
            FROM public.agent_scope_assignments AS asa
            WHERE asa.organization_id = p_organization_id
              AND asa.agent_id = p_agent_id
              AND asa.scope_id = requested.scope_id
        )
        RETURNING scope_id
    )
    INSERT INTO public.agent_scope_audit_logs (
        organization_id,
        agent_id,
        actor_id,
        action,
        scope_id
    )
    SELECT
        p_organization_id,
        p_agent_id,
        auth.uid(),
        'assigned',
        added.scope_id
    FROM added;
END;
$$;

ALTER FUNCTION public.save_agent_scopes(UUID, UUID, TEXT[])
    OWNER TO postgres;

-- =============================================
-- Function execution privileges
-- =============================================

REVOKE ALL ON FUNCTION public.list_agent_scopes(UUID, UUID)
    FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.save_agent_scopes(UUID, UUID, TEXT[])
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.list_agent_scopes(UUID, UUID)
    TO authenticated;

GRANT EXECUTE ON FUNCTION public.save_agent_scopes(UUID, UUID, TEXT[])
    TO authenticated;