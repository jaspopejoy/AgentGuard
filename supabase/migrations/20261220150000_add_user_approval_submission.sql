ALTER TABLE public.agent_approval_requests
ADD COLUMN submitted_by UUID
REFERENCES public.user_profiles(id)
ON DELETE RESTRICT;

CREATE OR REPLACE FUNCTION public.submit_user_approval_request(
    p_organization_id UUID,
    p_agent_id UUID,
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
    v_user_id UUID;
    v_agent_status TEXT;
    v_request_id UUID;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.has_organization_permission(
        p_organization_id,
        'approvals.submit'
    ) THEN
        RAISE EXCEPTION 'Permission denied.'
            USING ERRCODE = '42501';
    END IF;

    IF p_organization_id IS NULL
       OR p_agent_id IS NULL
       OR p_operation IS NULL
       OR LENGTH(TRIM(p_operation)) = 0
       OR LENGTH(p_operation) > 100
       OR p_description IS NULL
       OR LENGTH(TRIM(p_description)) = 0
       OR LENGTH(p_description) > 2000
       OR p_details IS NULL
       OR JSONB_TYPEOF(p_details) <> 'object'
       OR PG_COLUMN_SIZE(p_details) > 16384
    THEN
        RAISE EXCEPTION 'Invalid approval request.'
            USING ERRCODE = '22023';
    END IF;

    SELECT a.status
    INTO v_agent_status
    FROM public.agents AS a
    WHERE a.id = p_agent_id
      AND a.organization_id = p_organization_id
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Agent not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_agent_status <> 'active' THEN
        RAISE EXCEPTION 'Agent must be active.'
            USING ERRCODE = '55000';
    END IF;

    INSERT INTO public.agent_approval_requests (
        organization_id,
        agent_id,
        submitted_by,
        operation,
        description,
        details
    )
    VALUES (
        p_organization_id,
        p_agent_id,
        v_user_id,
        TRIM(p_operation),
        TRIM(p_description),
        p_details
    )

    RETURNING id INTO v_request_id;

    RETURN QUERY
    SELECT v_request_id, 'pending'::TEXT;
END;
$$;

ALTER FUNCTION public.submit_user_approval_request(
    UUID, UUID, TEXT, TEXT, JSONB
)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.submit_user_approval_request(
    UUID, UUID, TEXT, TEXT, JSONB
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.submit_user_approval_request(
    UUID, UUID, TEXT, TEXT, JSONB
)
TO authenticated;