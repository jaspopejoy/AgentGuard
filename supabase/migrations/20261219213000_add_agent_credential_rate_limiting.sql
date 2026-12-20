
-- =============================================
-- AgentGuard: Credential Verification Rate Limit
-- =============================================

CREATE TABLE public.agent_credential_verification_attempts (
    public_id TEXT PRIMARY KEY,
    attempt_count INTEGER NOT NULL DEFAULT 0
        CHECK (attempt_count >= 0),
    window_started_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX agent_credential_verification_attempts_updated_idx
    ON public.agent_credential_verification_attempts(updated_at);

ALTER TABLE public.agent_credential_verification_attempts
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.agent_credential_verification_attempts
    FROM PUBLIC, anon, authenticated;

-- Replace the verifier with an atomic attempt counter.
CREATE OR REPLACE FUNCTION public.verify_agent_credential(
    p_public_id TEXT,
    p_secret_hash TEXT
)
RETURNS TABLE (
    verified_agent_id UUID,
    verified_organization_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_attempt_count INTEGER;
BEGIN
    IF p_public_id IS NULL
       OR p_secret_hash IS NULL
       OR p_public_id !~ '^[A-Za-z0-9_-]{8,64}$'
       OR p_secret_hash !~ '^[0-9a-f]{64}$'
    THEN
        RETURN;
    END IF;

    INSERT INTO public.agent_credential_verification_attempts AS attempts (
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

    -- Permit at most 10 attempts per credential ID per window.
    IF v_attempt_count > 10 THEN
        RETURN QUERY
        SELECT NULL::UUID, NULL::UUID;
        RETURN;
    END IF;

    RETURN QUERY
    UPDATE public.agent_credentials AS c
    SET last_used_at = pg_catalog.now()
    FROM public.agents AS a
    WHERE c.public_id = p_public_id
      AND c.secret_hash = p_secret_hash
      AND c.status = 'active'
      AND a.id = c.agent_id
      AND a.organization_id = c.organization_id
      AND a.status = 'active'
    RETURNING c.agent_id, c.organization_id;
END;
$$;

ALTER FUNCTION public.verify_agent_credential(TEXT, TEXT)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION
    public.verify_agent_credential(TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.verify_agent_credential(TEXT, TEXT)
    TO anon;
