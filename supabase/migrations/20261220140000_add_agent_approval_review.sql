-- =============================================
-- AgentGuard: Human Approval Review
-- =============================================

-- Prevent direct authenticated inserts from bypassing agent credentials.
DROP POLICY IF EXISTS
    "Users can submit approval requests with submit permission"
    ON public.agent_approval_requests;

REVOKE INSERT ON TABLE public.agent_approval_requests
    FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.review_agent_approval_request(
    p_request_id UUID,
    p_decision TEXT,
    p_decision_note TEXT DEFAULT NULL
)
RETURNS TABLE (
    request_id UUID,
    request_status TEXT,
    reviewed_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_organization_id UUID;
    v_current_status TEXT;
    v_reviewed_at TIMESTAMPTZ;
BEGIN
    -- Require an authenticated Supabase user.
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    -- Validate the requested decision.
    IF p_request_id IS NULL
       OR p_decision IS NULL
       OR p_decision NOT IN ('approved', 'rejected')
    THEN
        RAISE EXCEPTION 'Invalid approval decision.'
            USING ERRCODE = '22023';
    END IF;

    IF p_decision_note IS NOT NULL
       AND LENGTH(p_decision_note) > 2000
    THEN
        RAISE EXCEPTION 'Decision note exceeds 2000 characters.'
            USING ERRCODE = '22023';
    END IF;

    -- Lock the request so concurrent reviewers cannot decide it twice.
    SELECT
        r.organization_id,
        r.status
    INTO
        v_organization_id,
        v_current_status
    FROM public.agent_approval_requests AS r
    WHERE r.id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Approval request not found.'
            USING ERRCODE = 'P0002';
    END IF;

    -- Require the organization-level review permission.
    IF NOT public.has_organization_permission(
        v_organization_id,
        'approvals.review'
    ) THEN
        RAISE EXCEPTION 'Permission denied.'
            USING ERRCODE = '42501';
    END IF;

    -- Decisions are final.
    IF v_current_status <> 'pending' THEN
        RAISE EXCEPTION 'Approval request has already been reviewed.'
            USING ERRCODE = '55000';
    END IF;

    v_reviewed_at := pg_catalog.now();

    UPDATE public.agent_approval_requests AS r
    SET
        status = p_decision,
        reviewer_id = v_user_id,
        reviewed_at = v_reviewed_at,
        decision_note = NULLIF(TRIM(p_decision_note), '')
    WHERE r.id = p_request_id
      AND r.organization_id = v_organization_id
      AND r.status = 'pending';

    RETURN QUERY
    SELECT
        p_request_id,
        p_decision,
        v_reviewed_at;
END;
$$;

ALTER FUNCTION public.review_agent_approval_request(
    UUID, TEXT, TEXT
)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.review_agent_approval_request(
    UUID, TEXT, TEXT
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.review_agent_approval_request(
    UUID, TEXT, TEXT
)
TO authenticated;