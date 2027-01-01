
-- =============================================
-- Centrava Security Event Tracking
-- =============================================

-- Record credential verification failures and rate-limit events.
CREATE TABLE public.agent_security_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL,
    agent_id UUID NOT NULL,
    credential_id UUID,

    event_type TEXT NOT NULL
        CHECK (
            event_type IN (
                'credential_verification_failed',
                'verification_rate_limited'
            )
        ),

    http_status INTEGER NOT NULL
        CHECK (http_status IN (401, 429)),

    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),

    CONSTRAINT agent_security_events_agent_fkey
        FOREIGN KEY (organization_id, agent_id)
        REFERENCES public.agents(organization_id, id)
        ON DELETE CASCADE,

    CONSTRAINT agent_security_events_credential_fkey
        FOREIGN KEY (credential_id)
        REFERENCES public.agent_credentials(id)
        ON DELETE SET NULL
);

-- Support organization and agent security-event queries.
CREATE INDEX agent_security_events_organization_created_idx
    ON public.agent_security_events(organization_id, created_at DESC);

CREATE INDEX agent_security_events_agent_created_idx
    ON public.agent_security_events(agent_id, created_at DESC);

-- =============================================
-- Security and permissions
-- =============================================

ALTER TABLE public.agent_security_events
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.agent_security_events
    FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.agent_security_events
    TO authenticated;

CREATE POLICY "Members with audit permission can view security events"
    ON public.agent_security_events
    FOR SELECT
    TO authenticated
    USING (
        public.has_organization_permission(
            organization_id,
            'audit.view'
        )
    );

-- =============================================
-- Update credential verification
-- =============================================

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
    v_verified_agent_id UUID;
    v_verified_organization_id UUID;
BEGIN
    -- Reject malformed input without creating database records.
    IF p_public_id IS NULL
       OR p_secret_hash IS NULL
       OR p_public_id !~ '^[A-Za-z0-9_-]{8,64}$'
       OR p_secret_hash !~ '^[0-9a-f]{64}$'
    THEN
        RETURN;
    END IF;

    -- Unknown public IDs do not create rate-limit or audit records.
    IF NOT EXISTS (
        SELECT 1
        FROM public.agent_credentials AS c
        WHERE c.public_id = p_public_id
    ) THEN
        RETURN;
    END IF;

    -- Count attempts for known credentials.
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

    -- Record the first request blocked by the rate limit.
    -- Subsequent blocked requests do not create additional events.
    IF v_attempt_count > 10 THEN

        IF v_attempt_count = 11 THEN
            INSERT INTO public.agent_security_events (
                organization_id,
                agent_id,
                credential_id,
                event_type,
                http_status
            )
            SELECT
                c.organization_id,
                c.agent_id,
                c.id,
                'verification_rate_limited',
                429
            FROM public.agent_credentials AS c
            WHERE c.public_id = p_public_id;
        END IF;

        RETURN QUERY
        SELECT NULL::UUID, NULL::UUID;

        RETURN;
    END IF;

    -- Verify the credential and confirm its agent is active.
    UPDATE public.agent_credentials AS c
    SET last_used_at = pg_catalog.now()
    FROM public.agents AS a
    WHERE c.public_id = p_public_id
      AND c.secret_hash = p_secret_hash
      AND c.status = 'active'
      AND a.id = c.agent_id
      AND a.organization_id = c.organization_id
      AND a.status = 'active'
    RETURNING c.agent_id, c.organization_id
    INTO v_verified_agent_id, v_verified_organization_id;

    -- Successful verification.
    IF FOUND THEN
        RETURN QUERY
        SELECT
            v_verified_agent_id,
            v_verified_organization_id;

        RETURN;
    END IF;

    -- Known credential, but verification failed.
    INSERT INTO public.agent_security_events (
        organization_id,
        agent_id,
        credential_id,
        event_type,
        http_status
    )
    SELECT
        c.organization_id,
        c.agent_id,
        c.id,
        'credential_verification_failed',
        401
    FROM public.agent_credentials AS c
    WHERE c.public_id = p_public_id;

    RETURN;
END;
$$;

-- =============================================
-- Function ownership and execution permissions
-- =============================================

ALTER FUNCTION public.verify_agent_credential(TEXT, TEXT)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION
    public.verify_agent_credential(TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.verify_agent_credential(TEXT, TEXT)
    TO anon;
