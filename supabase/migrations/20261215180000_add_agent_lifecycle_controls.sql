
-- Agent lifecycle controls and audit logging.
-- Status changes are performed only through the authorized RPC function.

-- 1. Create an organization-scoped audit log.
CREATE TABLE public.agent_audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL
        REFERENCES public.organizations(id) ON DELETE  RESTRICT,
    agent_id uuid NOT NULL,
    actor_id uuid
        REFERENCES public.user_profiles(id) ON DELETE SET NULL,
    action text NOT NULL
        CHECK (action IN ('activate', 'suspend', 'reactivate', 'revoke')),
    previous_status text NOT NULL
        CHECK (previous_status IN ('inactive', 'active', 'suspended')),
    new_status text NOT NULL
        CHECK (new_status IN ('active', 'suspended', 'revoked')),
    created_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT agent_audit_logs_agent_fkey
        FOREIGN KEY (organization_id, agent_id)
        REFERENCES public.agents(organization_id, id)
        ON DELETE RESTRICT
);

CREATE INDEX agent_audit_logs_organization_created_idx
    ON public.agent_audit_logs (organization_id, created_at DESC);

CREATE INDEX agent_audit_logs_agent_created_idx
    ON public.agent_audit_logs (agent_id, created_at DESC);

-- 2. Enable RLS and deny direct client-side writes.
ALTER TABLE public.agent_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.agent_audit_logs
    FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.agent_audit_logs
    TO authenticated;

CREATE POLICY "Authorized members can view agent audit logs"
    ON public.agent_audit_logs
    FOR SELECT
    TO authenticated
    USING (
        public.has_organization_permission(
            organization_id,
            'audit.view'
        )
    );

-- 3. Create the controlled lifecycle transition function.
CREATE OR REPLACE FUNCTION public.transition_agent_status(
    p_agent_id uuid,
    p_action text
)
RETURNS TABLE (
    agent_id uuid,
    previous_status text,
    new_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_user_id uuid;
    v_organization_id uuid;
    v_previous_status text;
    v_new_status text;
BEGIN
    -- Require an authenticated caller.
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Validate the requested action.
    IF p_action IS NULL
       OR p_action NOT IN (
           'activate',
           'suspend',
           'reactivate',
           'revoke'
       )
    THEN
        RAISE EXCEPTION 'Invalid agent lifecycle action';
    END IF;

    -- Lock the agent row and retrieve its authoritative state.
    SELECT
        a.organization_id,
        a.status
    INTO
        v_organization_id,
        v_previous_status
    FROM public.agents AS a
    WHERE a.id = p_agent_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Agent not found';
    END IF;

    -- Require the dedicated lifecycle permission.
    IF NOT public.has_organization_permission(
        v_organization_id,
        'agents.control'
    ) THEN
        RAISE EXCEPTION 'Insufficient permission to control agents';
    END IF;

    -- Enforce explicit lifecycle transitions.
    CASE p_action
        WHEN 'activate' THEN
            IF v_previous_status <> 'inactive' THEN
                RAISE EXCEPTION
                    'Only inactive agents can be activated';
            END IF;
            v_new_status := 'active';

        WHEN 'suspend' THEN
            IF v_previous_status <> 'active' THEN
                RAISE EXCEPTION
                    'Only active agents can be suspended';
            END IF;
            v_new_status := 'suspended';

        WHEN 'reactivate' THEN
            IF v_previous_status <> 'suspended' THEN
                RAISE EXCEPTION
                    'Only suspended agents can be reactivated';
            END IF;
            v_new_status := 'active';

        WHEN 'revoke' THEN
            IF v_previous_status = 'revoked' THEN
                RAISE EXCEPTION 'Agent is already revoked';
            END IF;
            v_new_status := 'revoked';
    END CASE;

    -- Update the protected status column.
    UPDATE public.agents AS a
    SET status = v_new_status
    WHERE a.id = p_agent_id
      AND a.organization_id = v_organization_id;

    -- Record the successful transition in the same transaction.
    INSERT INTO public.agent_audit_logs (
        organization_id,
        agent_id,
        actor_id,
        action,
        previous_status,
        new_status
    )
    VALUES (
        v_organization_id,
        p_agent_id,
        v_user_id,
        p_action,
        v_previous_status,
        v_new_status
    );

    RETURN QUERY
    SELECT p_agent_id, v_previous_status, v_new_status;
END;
$function$;

-- 4. Restrict function execution to authenticated users.
ALTER FUNCTION public.transition_agent_status(uuid, text)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.transition_agent_status(uuid, text)
    FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.transition_agent_status(uuid, text)
    TO authenticated, postgres;
