
-- =============================================
-- AgentGuard: Agent Credential Functions
-- Migration: Secure credential management RPCs
-- =============================================

-- =============================================
-- Generate or rotate an agent credential
-- =============================================

CREATE OR REPLACE FUNCTION public.create_agent_credential(
    p_agent_id UUID,
    p_public_id TEXT,
    p_secret_hash TEXT
)
RETURNS TABLE (
    credential_id UUID,
    public_id TEXT,
    credential_status TEXT,
    credential_created_at TIMESTAMPTZ,
    operation TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor_id UUID;
    v_organization_id UUID;
    v_agent_status TEXT;
    v_existing_credential_id UUID;
    v_credential_id UUID;
    v_operation TEXT;
BEGIN
    v_actor_id := (SELECT auth.uid());

    IF v_actor_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF p_agent_id IS NULL
       OR p_public_id IS NULL
       OR p_secret_hash IS NULL THEN
        RAISE EXCEPTION 'Required credential information is missing.';
    END IF;

    IF p_public_id !~ '^[A-Za-z0-9_-]{8,64}$' THEN
        RAISE EXCEPTION 'Invalid credential public ID.';
    END IF;

    IF p_secret_hash !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'Invalid credential hash format.';
    END IF;

    SELECT a.organization_id, a.status
    INTO v_organization_id, v_agent_status
    FROM public.agents AS a
    WHERE a.id = p_agent_id
    FOR UPDATE;

    IF v_organization_id IS NULL THEN
        RAISE EXCEPTION 'Agent not found.';
    END IF;

    IF v_agent_status <> 'active' THEN
        RAISE EXCEPTION 'Credentials can only be issued to active agents.';
    END IF;

    IF NOT public.has_organization_permission(
        v_organization_id,
        'credentials.manage'
    ) THEN
        RAISE EXCEPTION 'Insufficient permission to manage credentials.';
    END IF;

    SELECT c.id
    INTO v_existing_credential_id
    FROM public.agent_credentials AS c
    WHERE c.organization_id = v_organization_id
      AND c.agent_id = p_agent_id
      AND c.status = 'active'
    FOR UPDATE;

    IF v_existing_credential_id IS NOT NULL THEN
        UPDATE public.agent_credentials
        SET
            status = 'revoked',
            revoked_at = pg_catalog.now()
        WHERE id = v_existing_credential_id;

        v_operation := 'rotated';
    ELSE
        v_operation := 'generated';
    END IF;

    INSERT INTO public.agent_credentials (
        organization_id,
        agent_id,
        public_id,
        secret_hash,
        status,
        created_by
    )
    VALUES (
        v_organization_id,
        p_agent_id,
        p_public_id,
        p_secret_hash,
        'active',
        v_actor_id
    )
    RETURNING id INTO v_credential_id;

    INSERT INTO public.agent_credential_audit_logs (
        organization_id,
        agent_id,
        credential_id,
        actor_id,
        action
    )
    VALUES (
        v_organization_id,
        p_agent_id,
        v_credential_id,
        v_actor_id,
        v_operation
    );

    RETURN QUERY
    SELECT
        c.id,
        c.public_id,
        c.status,
        c.created_at,
        v_operation
    FROM public.agent_credentials AS c
    WHERE c.id = v_credential_id;
END;
$$;


-- =============================================
-- Revoke an agent credential
-- =============================================

CREATE OR REPLACE FUNCTION public.revoke_agent_credential(
    p_agent_id UUID,
    p_credential_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor_id UUID;
    v_organization_id UUID;
    v_credential_status TEXT;
BEGIN
    v_actor_id := (SELECT auth.uid());

    IF v_actor_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    SELECT a.organization_id
    INTO v_organization_id
    FROM public.agents AS a
    WHERE a.id = p_agent_id
    FOR UPDATE;

    IF v_organization_id IS NULL THEN
        RAISE EXCEPTION 'Agent not found.';
    END IF;

    IF NOT public.has_organization_permission(
        v_organization_id,
        'credentials.manage'
    ) THEN
        RAISE EXCEPTION 'Insufficient permission to manage credentials.';
    END IF;

    SELECT c.status
    INTO v_credential_status
    FROM public.agent_credentials AS c
    WHERE c.id = p_credential_id
      AND c.agent_id = p_agent_id
      AND c.organization_id = v_organization_id
    FOR UPDATE;

    IF v_credential_status IS NULL THEN
        RAISE EXCEPTION 'Credential not found.';
    END IF;

    IF v_credential_status = 'revoked' THEN
        RAISE EXCEPTION 'Credential is already revoked.';
    END IF;

    UPDATE public.agent_credentials
    SET
        status = 'revoked',
        revoked_at = pg_catalog.now()
    WHERE id = p_credential_id;

    INSERT INTO public.agent_credential_audit_logs (
        organization_id,
        agent_id,
        credential_id,
        actor_id,
        action
    )
    VALUES (
        v_organization_id,
        p_agent_id,
        p_credential_id,
        v_actor_id,
        'revoked'
    );

    RETURN TRUE;
END;
$$;


-- =============================================
-- List safe credential metadata
-- Never return secret hashes.
-- =============================================

CREATE OR REPLACE FUNCTION public.list_agent_credentials(
    p_agent_id UUID
)
RETURNS TABLE (
    credential_id UUID,
    public_id TEXT,
    credential_status TEXT,
    credential_created_at TIMESTAMPTZ,
    credential_revoked_at TIMESTAMPTZ,
    credential_last_used_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_organization_id UUID;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    SELECT a.organization_id
    INTO v_organization_id
    FROM public.agents AS a
    WHERE a.id = p_agent_id;

    IF v_organization_id IS NULL THEN
        RAISE EXCEPTION 'Agent not found.';
    END IF;

    IF NOT public.has_organization_permission(
        v_organization_id,
        'credentials.manage'
    ) THEN
        RAISE EXCEPTION 'Insufficient permission to view credentials.';
    END IF;

    RETURN QUERY
    SELECT
        c.id,
        c.public_id,
        c.status,
        c.created_at,
        c.revoked_at,
        c.last_used_at
    FROM public.agent_credentials AS c
    WHERE c.agent_id = p_agent_id
      AND c.organization_id = v_organization_id
    ORDER BY c.created_at DESC;
END;
$$;

-- =============================================
-- Automatically revoke credentials when an
-- agent becomes inactive, suspended, or revoked.
-- =============================================

CREATE OR REPLACE FUNCTION public.revoke_inactive_agent_credentials()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    WITH revoked_credentials AS (
        UPDATE public.agent_credentials AS c
        SET
            status = 'revoked',
            revoked_at = pg_catalog.now()
        WHERE c.organization_id = NEW.organization_id
          AND c.agent_id = NEW.id
          AND c.status = 'active'
        RETURNING c.id
    )
    INSERT INTO public.agent_credential_audit_logs (
        organization_id,
        agent_id,
        credential_id,
        actor_id,
        action
    )
    SELECT
        NEW.organization_id,
        NEW.id,
        revoked_credentials.id,
        (SELECT auth.uid()),
        'revoked'
    FROM revoked_credentials;

    RETURN NEW;
END;
$$;

ALTER FUNCTION public.revoke_inactive_agent_credentials()
    OWNER TO postgres;

REVOKE ALL ON FUNCTION
    public.revoke_inactive_agent_credentials()
    FROM PUBLIC, anon, authenticated;

CREATE TRIGGER revoke_credentials_when_agent_inactive
AFTER UPDATE OF status ON public.agents
FOR EACH ROW
WHEN (
    OLD.status IS DISTINCT FROM NEW.status
    AND NEW.status <> 'active'
)
EXECUTE FUNCTION public.revoke_inactive_agent_credentials();


-- =============================================
-- Verify an agent credential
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
BEGIN
    IF p_public_id IS NULL
       OR p_secret_hash IS NULL
       OR p_public_id !~ '^[A-Za-z0-9_-]{8,64}$'
       OR p_secret_hash !~ '^[0-9a-f]{64}$'
    THEN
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

-- =============================================
-- Function ownership and execution permissions
-- =============================================

ALTER FUNCTION public.create_agent_credential(UUID, TEXT, TEXT)
    OWNER TO postgres;

ALTER FUNCTION public.revoke_agent_credential(UUID, UUID)
    OWNER TO postgres;

ALTER FUNCTION public.list_agent_credentials(UUID)
    OWNER TO postgres;

ALTER FUNCTION public.verify_agent_credential(TEXT, TEXT)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION
    public.create_agent_credential(UUID, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.revoke_agent_credential(UUID, UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.list_agent_credentials(UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.verify_agent_credential(TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.create_agent_credential(UUID, TEXT, TEXT)
    TO authenticated, postgres;

GRANT EXECUTE ON FUNCTION
    public.revoke_agent_credential(UUID, UUID)
    TO authenticated, postgres;

GRANT EXECUTE ON FUNCTION
    public.list_agent_credentials(UUID)
    TO authenticated, postgres;

GRANT EXECUTE ON FUNCTION
    public.verify_agent_credential(TEXT, TEXT)
    TO anon;