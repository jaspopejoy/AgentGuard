-- =============================================
-- AgentGuard: Agent Approval Request Submission
-- =============================================

-- Track approval submissions independently from credential verification.
CREATE TABLE public.agent_approval_submission_attempts (
    public_id TEXT PRIMARY KEY,
    attempt_count INTEGER NOT NULL DEFAULT 0
        CHECK (attempt_count >= 0),
    window_started_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX agent_approval_submission_attempts_updated_idx
    ON public.agent_approval_submission_attempts(updated_at);

ALTER TABLE public.agent_approval_submission_attempts
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.agent_approval_submission_attempts
    FROM PUBLIC, anon, authenticated;


-- Submit an approval request using an active agent credential.
CREATE OR REPLACE FUNCTION public.submit_agent_approval_request(
    p_public_id TEXT,
    p_secret_hash TEXT,
    p_operation TEXT,
    p_description TEXT,
    p_details JSONB DEFAULT '{}'::JSONB
)
RETURNS TABLE (
    request_id UUID,
    request_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_attempt_count INTEGER;
    v_agent_id UUID;
    v_organization_id UUID;
    v_request_id UUID;
    v_has_scope BOOLEAN;
BEGIN
    -- Validate credential input format.
    IF p_public_id IS NULL
       OR p_secret_hash IS NULL
       OR p_public_id !~ '^[A-Za-z0-9_-]{8,64}$'
       OR p_secret_hash !~ '^[0-9a-f]{64}$'
    THEN
        RETURN QUERY SELECT NULL::UUID, 'invalid_credential'::TEXT;
        RETURN;
    END IF;

    -- Validate request content.
    IF p_operation IS NULL
       OR LENGTH(TRIM(p_operation)) = 0
       OR LENGTH(p_operation) > 100
       OR p_description IS NULL
       OR LENGTH(TRIM(p_description)) = 0
       OR LENGTH(p_description) > 2000
       OR p_details IS NULL
       OR pg_catalog.jsonb_typeof(p_details) <> 'object'
       OR pg_catalog.pg_column_size(p_details) > 16384
    THEN
        RETURN QUERY SELECT NULL::UUID, 'invalid_request'::TEXT;
        RETURN;
    END IF;

    -- Enforce 10 submissions per credential ID per 15-minute window.
    INSERT INTO public.agent_approval_submission_attempts AS attempts (
        public_id,
        attempt_count,
        window_started_at,
        updated_at
    )
    VALUES (
        p_public_id,
        1,
        pg_catalog.now(),
        pg_catalog.now()
    )
    ON CONFLICT (public_id)
    DO UPDATE SET
        attempt_count = CASE
            WHEN attempts.window_started_at <=
                pg_catalog.now() - INTERVAL '15 minutes'
            THEN 1
            ELSE attempts.attempt_count + 1
        END,
        window_started_at = CASE
            WHEN attempts.window_started_at <=
                pg_catalog.now() - INTERVAL '15 minutes'
            THEN pg_catalog.now()
            ELSE attempts.window_started_at
        END,
        updated_at = pg_catalog.now()
    RETURNING attempt_count INTO v_attempt_count;

    IF v_attempt_count > 10 THEN
        RETURN QUERY SELECT NULL::UUID, 'rate_limited'::TEXT;
        RETURN;
    END IF;

    -- Authenticate and lock the credential and agent records.
    -- This prevents concurrent revocation or suspension during submission.
    SELECT
        c.agent_id,
        c.organization_id
    INTO
        v_agent_id,
        v_organization_id
    FROM public.agent_credentials AS c
    INNER JOIN public.agents AS a
        ON a.id = c.agent_id
       AND a.organization_id = c.organization_id
    WHERE c.public_id = p_public_id
      AND c.secret_hash = p_secret_hash
      AND c.status = 'active'
      AND a.status = 'active'
    FOR UPDATE OF c, a;

    IF v_agent_id IS NULL THEN
        RETURN QUERY SELECT NULL::UUID, 'invalid_credential'::TEXT;
        RETURN;
    END IF;

    -- Lock the assigned scope so it cannot be removed mid-submission.
    PERFORM 1
    FROM public.agent_scope_assignments AS assignment
    WHERE assignment.organization_id = v_organization_id
      AND assignment.agent_id = v_agent_id
      AND assignment.scope_id = 'approvals:request'
    FOR SHARE;

    v_has_scope := FOUND;

    IF NOT v_has_scope THEN
        RETURN QUERY SELECT NULL::UUID, 'scope_required'::TEXT;
        RETURN;
    END IF;
    
    -- Require the approvals:request scope.
    IF NOT EXISTS (
        SELECT 1
        FROM public.agent_scope_assignments AS assignment
        WHERE assignment.organization_id = v_organization_id
          AND assignment.agent_id = v_agent_id
          AND assignment.scope_id = 'approvals:request'
    ) THEN
        RETURN QUERY SELECT NULL::UUID, 'scope_required'::TEXT;
        RETURN;
    END IF;

    -- Record credential usage.
    UPDATE public.agent_credentials
    SET last_used_at = pg_catalog.now()
    WHERE public_id = p_public_id;

    -- Create the pending approval request.
    INSERT INTO public.agent_approval_requests (
        organization_id,
        agent_id,
        operation,
        description,
        details
    )
    VALUES (
        v_organization_id,
        v_agent_id,
        TRIM(p_operation),
        TRIM(p_description),
        p_details
    )
    RETURNING id INTO v_request_id;

    RETURN QUERY
    SELECT v_request_id, 'pending'::TEXT;
END;
$$;

ALTER FUNCTION public.submit_agent_approval_request(
    TEXT, TEXT, TEXT, TEXT, JSONB
)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.submit_agent_approval_request(
    TEXT, TEXT, TEXT, TEXT, JSONB
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.submit_agent_approval_request(
    TEXT, TEXT, TEXT, TEXT, JSONB
)
TO anon;