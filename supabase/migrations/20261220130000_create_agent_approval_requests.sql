CREATE TABLE public.agent_approval_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL,
    agent_id UUID NOT NULL,

    operation TEXT NOT NULL,
    description TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::JSONB,

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),

    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    reviewer_id UUID REFERENCES public.user_profiles(id)
        ON DELETE RESTRICT,
    reviewed_at TIMESTAMPTZ,
    decision_note TEXT,

    CONSTRAINT agent_approval_requests_agent_fkey
        FOREIGN KEY (organization_id, agent_id)
        REFERENCES public.agents(organization_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT approval_operation_not_empty
        CHECK (LENGTH(TRIM(operation)) > 0),

    CONSTRAINT approval_description_not_empty
        CHECK (LENGTH(TRIM(description)) > 0),

    CONSTRAINT approval_details_must_be_object
        CHECK (JSONB_TYPEOF(details) = 'object'),

    CONSTRAINT approval_decision_consistency
        CHECK (
            (status = 'pending' AND reviewer_id IS NULL AND reviewed_at IS NULL)
            OR
            (status IN ('approved', 'rejected')
                AND reviewer_id IS NOT NULL
                AND reviewed_at IS NOT NULL)
        )
);

CREATE INDEX agent_approval_requests_org_status_idx
    ON public.agent_approval_requests (organization_id, status, submitted_at DESC);

CREATE INDEX agent_approval_requests_agent_idx
    ON public.agent_approval_requests (organization_id, agent_id, submitted_at DESC);

ALTER TABLE public.agent_approval_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view approval requests with review permission"
    ON public.agent_approval_requests
    FOR SELECT
    TO authenticated
    USING (
        public.has_organization_permission(
            organization_id,
            'approvals.review'
        )
    );

CREATE POLICY "Users can submit approval requests with submit permission"
    ON public.agent_approval_requests
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.has_organization_permission(
            organization_id,
            'approvals.submit'
        )
        AND reviewer_id IS NULL
        AND reviewed_at IS NULL
        AND status = 'pending'
    );

REVOKE ALL ON public.agent_approval_requests FROM anon, authenticated;

GRANT SELECT, INSERT
    ON public.agent_approval_requests
    TO authenticated;