-- =============================================
-- AgentGuard: Organization Invitation Management
-- Migration 14
-- =============================================

-- =============================================
-- Invitation Audit Logs
-- =============================================

CREATE TABLE public.organization_invitation_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES public.organizations(id)
        ON DELETE CASCADE,

    invitation_id UUID
        REFERENCES public.organization_invitations(id)
        ON DELETE SET NULL,

    actor_id UUID
        REFERENCES public.user_profiles(id)
        ON DELETE SET NULL,

    recipient_email TEXT NOT NULL,

    action TEXT NOT NULL CHECK (
        action IN (
            'created',
            'replaced',
            'resent',
            'revoked',
            'accepted',
            'expired'
        )
    ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX organization_invitation_audit_org_created_idx
    ON public.organization_invitation_audit_logs (
        organization_id,
        created_at DESC
    );

CREATE INDEX organization_invitation_audit_invitation_idx
    ON public.organization_invitation_audit_logs (invitation_id);

ALTER TABLE public.organization_invitation_audit_logs
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.organization_invitation_audit_logs
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.organization_invitation_audit_logs
TO authenticated;

CREATE POLICY "Authorized members can view invitation audit logs"
ON public.organization_invitation_audit_logs
FOR SELECT
TO authenticated
USING (
    public.has_organization_permission(
        organization_id,
        'audit.view'
    )
);


-- =============================================
-- List Organization Invitations
-- =============================================

CREATE OR REPLACE FUNCTION public.list_organization_invitations(
    p_organization_id UUID
)
RETURNS TABLE (
    invitation_id UUID,
    email TEXT,
    status TEXT,
    invited_by UUID,
    created_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    role_ids UUID[],
    role_names TEXT[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF NOT public.has_organization_permission(
        p_organization_id,
        'members.view'
    ) THEN
        RAISE EXCEPTION 'You do not have permission to view organization invitations';
    END IF;

    RETURN QUERY
    SELECT
        invitation.id,
        invitation.email,
        invitation.status,
        invitation.invited_by,
        invitation.created_at,
        invitation.expires_at,
        COALESCE(
            ARRAY_AGG(
                organization_role.id
                ORDER BY organization_role.name
            ) FILTER (WHERE organization_role.id IS NOT NULL),
            ARRAY[]::UUID[]
        ),
        COALESCE(
            ARRAY_AGG(
                organization_role.name
                ORDER BY organization_role.name
            ) FILTER (WHERE organization_role.id IS NOT NULL),
            ARRAY[]::TEXT[]
        )
    FROM public.organization_invitations AS invitation
    LEFT JOIN public.organization_invitation_roles AS invitation_role
        ON invitation_role.organization_id = invitation.organization_id
        AND invitation_role.invitation_id = invitation.id
    LEFT JOIN public.organization_roles AS organization_role
        ON organization_role.organization_id = invitation_role.organization_id
        AND organization_role.id = invitation_role.organization_role_id
    WHERE invitation.organization_id = p_organization_id
    GROUP BY
        invitation.id,
        invitation.email,
        invitation.status,
        invitation.invited_by,
        invitation.created_at,
        invitation.expires_at
    ORDER BY
        invitation.created_at DESC,
        invitation.id DESC
    LIMIT 100;
END;
$$;

-- =============================================
-- Revoke Organization Invitation
-- =============================================

CREATE OR REPLACE FUNCTION public.revoke_organization_invitation(
    p_organization_id UUID,
    p_invitation_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_email TEXT;
BEGIN
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF NOT public.has_organization_permission(
        p_organization_id,
        'members.manage'
    ) THEN
        RAISE EXCEPTION 'You do not have permission to manage organization invitations';
    END IF;

    -- Read the recipient email before acquiring the shared lock.
    SELECT invitation.email
    INTO v_email
    FROM public.organization_invitations AS invitation
    WHERE invitation.id = p_invitation_id
      AND invitation.organization_id = p_organization_id
      AND invitation.status = 'pending';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'This invitation is no longer pending';
    END IF;

    -- Serialize this operation against creation, resend, and acceptance.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            p_organization_id::TEXT || ':' || v_email,
            0
        )
    );

    IF NOT public.has_organization_permission(
        p_organization_id,
        'members.manage'
    ) THEN
        RAISE EXCEPTION 'You do not have permission to manage organization invitations';
    END IF;

    -- Recheck and revoke after acquiring the lock.
    UPDATE public.organization_invitations
    SET status = 'revoked'
    WHERE id = p_invitation_id
      AND organization_id = p_organization_id
      AND status = 'pending';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'This invitation is no longer pending';
    END IF;

    INSERT INTO public.organization_invitation_audit_logs (
        organization_id,
        invitation_id,
        actor_id,
        recipient_email,
        action
    )
    VALUES (
        p_organization_id,
        p_invitation_id,
        v_user_id,
        v_email,
        'revoked'
    );
END;
$$;


-- =============================================
-- Resend Organization Invitation
-- =============================================

CREATE OR REPLACE FUNCTION public.resend_organization_invitation(
    p_organization_id UUID,
    p_invitation_id UUID,
    p_token_hash TEXT
)
RETURNS TABLE (
    invitation_id UUID,
    expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_email TEXT;
    v_status TEXT;
    v_expires_at TIMESTAMPTZ;
BEGIN
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF NOT public.has_organization_permission(
        p_organization_id,
        'members.manage'
    ) THEN
        RAISE EXCEPTION 'You do not have permission to manage organization invitations';
    END IF;

    IF p_token_hash IS NULL
       OR p_token_hash !~ '^[a-f0-9]{64}$'
    THEN
        RAISE EXCEPTION 'A valid SHA-256 token hash is required';
    END IF;

    -- Read the email before acquiring the shared lock.
    SELECT invitation.email
    INTO v_email
    FROM public.organization_invitations AS invitation
    WHERE invitation.id = p_invitation_id
      AND invitation.organization_id = p_organization_id
      AND invitation.status = 'pending';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'This invitation is no longer pending';
    END IF;

    -- Serialize against creation, revoke, and acceptance.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            p_organization_id::TEXT || ':' || v_email,
            0
        )
    );

    -- Recheck permission after acquiring the lock.
    IF NOT public.has_organization_permission(
        p_organization_id,
        'members.manage'
    ) THEN
        RAISE EXCEPTION 'You do not have permission to manage organization invitations';
    END IF;

    -- Lock and revalidate the same pending invitation.
    SELECT invitation.status
    INTO v_status
    FROM public.organization_invitations AS invitation
    WHERE invitation.id = p_invitation_id
      AND invitation.organization_id = p_organization_id
      AND invitation.email = v_email
      AND invitation.status = 'pending'
    FOR UPDATE;

    IF NOT FOUND OR v_status <> 'pending' THEN
        RAISE EXCEPTION 'This invitation is no longer pending';
    END IF;

    -- Ensure the current administrator can still delegate
    -- every permission assigned to this invitation.
    IF EXISTS (
        SELECT 1
        FROM public.organization_invitation_roles AS invitation_role
        JOIN public.role_permissions AS requested_permission
            ON requested_permission.organization_role_id =
               invitation_role.organization_role_id
        WHERE invitation_role.organization_id = p_organization_id
          AND invitation_role.invitation_id = p_invitation_id
          AND NOT EXISTS (
              SELECT 1
              FROM public.organization_memberships AS inviter_membership
              JOIN public.membership_roles AS inviter_role
                  ON inviter_role.organization_id =
                     inviter_membership.organization_id
                 AND inviter_role.membership_id = inviter_membership.id
              JOIN public.role_permissions AS inviter_permission
                  ON inviter_permission.organization_role_id =
                     inviter_role.organization_role_id
              WHERE inviter_membership.organization_id = p_organization_id
                AND inviter_membership.user_id = v_user_id
                AND inviter_membership.status = 'active'
                AND inviter_permission.permission_id =
                    requested_permission.permission_id
          )
    ) THEN
        RAISE EXCEPTION 'You cannot grant permissions you do not possess';
    END IF;

    -- Rotate the token hash and extend expiration.
    -- The previous invitation link becomes invalid.
    v_expires_at := pg_catalog.now() + INTERVAL '7 days';

    UPDATE public.organization_invitations
    SET
        token_hash = p_token_hash,
        expires_at = v_expires_at,
        invited_by = v_user_id
    WHERE id = p_invitation_id
      AND organization_id = p_organization_id
      AND status = 'pending';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The invitation could not be resent';
    END IF;

    INSERT INTO public.organization_invitation_audit_logs (
        organization_id,
        invitation_id,
        actor_id,
        recipient_email,
        action
    )
    VALUES (
        p_organization_id,
        p_invitation_id,
        v_user_id,
        v_email,
        'resent'
    );

    RETURN QUERY
    SELECT p_invitation_id, v_expires_at;
END;
$$;

-- =============================================
-- Update Invitation Creation Audit Logging
-- =============================================

CREATE OR REPLACE FUNCTION public.create_organization_invitation(
    p_organization_id UUID,
    p_email TEXT,
    p_role_ids UUID[],
    p_token_hash TEXT
)
RETURNS TABLE (
    invitation_id UUID,
    expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_email TEXT;
    v_expires_at TIMESTAMPTZ;
    v_invitation_id UUID;
BEGIN
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    v_email := LOWER(BTRIM(p_email));

    IF v_email IS NULL
       OR LENGTH(v_email) < 3
       OR LENGTH(v_email) > 254
       OR v_email !~ '^[A-Za-z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$'
    THEN
        RAISE EXCEPTION 'A valid email address is required';
    END IF;

    IF p_role_ids IS NULL
       OR CARDINALITY(p_role_ids) = 0
       OR ARRAY_NDIMS(p_role_ids) <> 1
       OR ARRAY_POSITION(p_role_ids, NULL) IS NOT NULL
    THEN
        RAISE EXCEPTION 'At least one valid role is required';
    END IF;

    IF CARDINALITY(p_role_ids) <>
    (
        SELECT COUNT(DISTINCT requested_roles.role_id)
        FROM UNNEST(p_role_ids) AS requested_roles(role_id)
    )
    THEN
        RAISE EXCEPTION 'Duplicate role assignments are not allowed';
    END IF;

    IF p_token_hash IS NULL
       OR p_token_hash !~ '^[a-f0-9]{64}$'
    THEN
        RAISE EXCEPTION 'A valid SHA-256 token hash is required';
    END IF;

    IF NOT public.has_organization_permission(
        p_organization_id,
        'members.manage'
    ) THEN
        RAISE EXCEPTION 'You do not have permission to invite organization members';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public.organization_roles AS organization_role
        WHERE organization_role.organization_id = p_organization_id
          AND organization_role.id = ANY(p_role_ids)
    ) <> CARDINALITY(p_role_ids) THEN
        RAISE EXCEPTION 'One or more requested roles are invalid';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.organization_roles AS organization_role
        JOIN public.role_templates AS role_template
            ON role_template.id = organization_role.based_on_template_id
        WHERE organization_role.organization_id = p_organization_id
          AND organization_role.id = ANY(p_role_ids)
          AND role_template.name = 'Owner'
    ) THEN
        RAISE EXCEPTION 'The Owner role cannot be assigned through invitations';
    END IF;

    -- Shared lock used by all invitation operations.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            p_organization_id::TEXT || ':' || v_email,
            0
        )
    );

        -- Recheck permission after acquiring the shared lock.
    IF NOT public.has_organization_permission(
        p_organization_id,
        'members.manage'
    ) THEN
        RAISE EXCEPTION 'You do not have permission to invite organization members';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM auth.users AS existing_user
        JOIN public.organization_memberships AS membership
            ON membership.user_id = existing_user.id
        WHERE membership.organization_id = p_organization_id
          AND LOWER(BTRIM(existing_user.email)) = v_email
    ) THEN
        RAISE EXCEPTION 'This user already has an organization membership';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.role_permissions AS requested_permission
        JOIN public.organization_roles AS requested_role
            ON requested_role.id = requested_permission.organization_role_id
        WHERE requested_role.organization_id = p_organization_id
          AND requested_role.id = ANY(p_role_ids)
          AND NOT EXISTS (
              SELECT 1
              FROM public.organization_memberships AS inviter_membership
              JOIN public.membership_roles AS inviter_role
                  ON inviter_role.organization_id = inviter_membership.organization_id
                  AND inviter_role.membership_id = inviter_membership.id
              JOIN public.role_permissions AS inviter_permission
                  ON inviter_permission.organization_role_id =
                     inviter_role.organization_role_id
              WHERE inviter_membership.organization_id = p_organization_id
                AND inviter_membership.user_id = v_user_id
                AND inviter_membership.status = 'active'
                AND inviter_permission.permission_id =
                    requested_permission.permission_id
          )
    ) THEN
        RAISE EXCEPTION 'You cannot grant permissions you do not possess';
    END IF;

    v_expires_at := pg_catalog.now() + INTERVAL '7 days';

    -- Expire previous pending invitations and record replacements.
    WITH replaced_invitations AS (
        UPDATE public.organization_invitations AS invitation
        SET status = 'expired'
        WHERE invitation.organization_id = p_organization_id
          AND invitation.email = v_email
          AND invitation.status = 'pending'
        RETURNING
            invitation.id,
            invitation.organization_id,
            invitation.email
    )
    INSERT INTO public.organization_invitation_audit_logs (
        organization_id,
        invitation_id,
        actor_id,
        recipient_email,
        action
    )
    SELECT
        replaced.organization_id,
        replaced.id,
        v_user_id,
        replaced.email,
        'replaced'
    FROM replaced_invitations AS replaced;

    INSERT INTO public.organization_invitations AS new_invitation (
        organization_id,
        email,
        token_hash,
        status,
        invited_by,
        expires_at
    )
    VALUES (
        p_organization_id,
        v_email,
        p_token_hash,
        'pending',
        v_user_id,
        v_expires_at
    )
    RETURNING
        new_invitation.id,
        new_invitation.expires_at
    INTO
        v_invitation_id,
        v_expires_at;

    INSERT INTO public.organization_invitation_roles (
        organization_id,
        invitation_id,
        organization_role_id
    )
    SELECT
        p_organization_id,
        v_invitation_id,
        requested_roles.role_id
    FROM UNNEST(p_role_ids) AS requested_roles(role_id);

    INSERT INTO public.organization_invitation_audit_logs (
        organization_id,
        invitation_id,
        actor_id,
        recipient_email,
        action
    )
    VALUES (
        p_organization_id,
        v_invitation_id,
        v_user_id,
        v_email,
        'created'
    );

    RETURN QUERY
    SELECT v_invitation_id, v_expires_at;
END;
$$;


-- =============================================
-- Update Invitation Acceptance Audit Logging
-- =============================================

CREATE OR REPLACE FUNCTION public.accept_organization_invitation(
    p_token_hash TEXT
)
RETURNS TABLE (
    organization_id UUID,
    membership_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_user_email TEXT;
    v_email_confirmed_at TIMESTAMPTZ;
    v_invitation_id UUID;
    v_organization_id UUID;
    v_invitation_email TEXT;
    v_invitation_status TEXT;
    v_invitation_expires_at TIMESTAMPTZ;
    v_inviter_id UUID;
    v_membership_id UUID;
    v_role_assignment_count INTEGER;
BEGIN
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF p_token_hash IS NULL
       OR p_token_hash !~ '^[a-f0-9]{64}$'
    THEN
        RAISE EXCEPTION 'Invalid invitation token';
    END IF;

    SELECT
        LOWER(BTRIM(auth_user.email)),
        auth_user.email_confirmed_at
    INTO
        v_user_email,
        v_email_confirmed_at
    FROM auth.users AS auth_user
    WHERE auth_user.id = v_user_id;

    IF NOT FOUND
       OR v_user_email IS NULL
       OR v_email_confirmed_at IS NULL
    THEN
        RAISE EXCEPTION 'A verified email address is required';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.user_profiles AS profile
        WHERE profile.id = v_user_id
    ) THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;

    SELECT
        invitation.id,
        invitation.organization_id,
        invitation.email
    INTO
        v_invitation_id,
        v_organization_id,
        v_invitation_email
    FROM public.organization_invitations AS invitation
    WHERE invitation.token_hash = p_token_hash;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid or unavailable invitation';
    END IF;

    -- Shared lock used by all invitation operations.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_organization_id::TEXT || ':' || v_invitation_email,
            0
        )
    );

    SELECT
        invitation.status,
        invitation.expires_at,
        invitation.invited_by
    INTO
        v_invitation_status,
        v_invitation_expires_at,
        v_inviter_id
    FROM public.organization_invitations AS invitation
    WHERE invitation.id = v_invitation_id
      AND invitation.organization_id = v_organization_id
      AND invitation.email = v_invitation_email
      AND invitation.token_hash = p_token_hash
    FOR UPDATE;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid or unavailable invitation';
    END IF;

    IF v_invitation_status <> 'pending' THEN
        RAISE EXCEPTION 'This invitation is no longer pending';
    END IF;

    IF v_invitation_expires_at <= pg_catalog.now() THEN
        RAISE EXCEPTION 'This invitation has expired';
    END IF;

    IF v_invitation_email <> v_user_email THEN
        RAISE EXCEPTION 'This invitation belongs to a different email address';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.organization_memberships AS membership
        WHERE membership.organization_id = v_organization_id
          AND membership.user_id = v_user_id
    ) THEN
        RAISE EXCEPTION 'This user already has an organization membership';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.organization_invitation_roles AS invitation_role
        WHERE invitation_role.organization_id = v_organization_id
          AND invitation_role.invitation_id = v_invitation_id
    ) THEN
        RAISE EXCEPTION 'This invitation has no assigned roles';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.organization_invitation_roles AS invitation_role
        JOIN public.organization_roles AS organization_role
            ON organization_role.organization_id = invitation_role.organization_id
            AND organization_role.id = invitation_role.organization_role_id
        JOIN public.role_templates AS role_template
            ON role_template.id = organization_role.based_on_template_id
        WHERE invitation_role.organization_id = v_organization_id
          AND invitation_role.invitation_id = v_invitation_id
          AND role_template.name = 'Owner'
    ) THEN
        RAISE EXCEPTION 'The Owner role cannot be assigned through invitations';
    END IF;

    -- Ensure the original inviter still has an active membership
    -- and retains members.manage permission.
    IF v_inviter_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.organization_memberships AS inviter_membership
        JOIN public.membership_roles AS inviter_role
            ON inviter_role.organization_id = inviter_membership.organization_id
            AND inviter_role.membership_id = inviter_membership.id
        JOIN public.role_permissions AS inviter_permission
            ON inviter_permission.organization_role_id =
               inviter_role.organization_role_id
        JOIN public.permissions AS permission
            ON permission.id = inviter_permission.permission_id
        WHERE inviter_membership.organization_id = v_organization_id
          AND inviter_membership.user_id = v_inviter_id
          AND inviter_membership.status = 'active'
          AND permission.permission_key = 'members.manage'
    ) THEN
        RAISE EXCEPTION 'The original inviter no longer has permission to authorize this invitation';
    END IF;

    -- Revalidate that the inviter can still delegate every
    -- permission contained in the invited roles.
    IF EXISTS (
        SELECT 1
        FROM public.organization_invitation_roles AS invitation_role
        JOIN public.role_permissions AS requested_permission
            ON requested_permission.organization_role_id =
               invitation_role.organization_role_id
        WHERE invitation_role.organization_id = v_organization_id
          AND invitation_role.invitation_id = v_invitation_id
          AND NOT EXISTS (
              SELECT 1
              FROM public.organization_memberships AS inviter_membership
              JOIN public.membership_roles AS inviter_role
                  ON inviter_role.organization_id =
                     inviter_membership.organization_id
                  AND inviter_role.membership_id = inviter_membership.id
              JOIN public.role_permissions AS inviter_permission
                  ON inviter_permission.organization_role_id =
                     inviter_role.organization_role_id
              WHERE inviter_membership.organization_id = v_organization_id
                AND inviter_membership.user_id = v_inviter_id
                AND inviter_membership.status = 'active'
                AND inviter_permission.permission_id =
                    requested_permission.permission_id
          )
    ) THEN
        RAISE EXCEPTION 'The original inviter can no longer delegate all permissions in this invitation';
    END IF;

    INSERT INTO public.organization_memberships (
        organization_id,
        user_id,
        status
    )
    VALUES (
        v_organization_id,
        v_user_id,
        'active'
    )
    RETURNING id INTO v_membership_id;

    INSERT INTO public.membership_roles (
        organization_id,
        membership_id,
        organization_role_id,
        assigned_by
    )
    SELECT
        invitation_role.organization_id,
        v_membership_id,
        invitation_role.organization_role_id,
        v_inviter_id
    FROM public.organization_invitation_roles AS invitation_role
    WHERE invitation_role.organization_id = v_organization_id
      AND invitation_role.invitation_id = v_invitation_id;

    GET DIAGNOSTICS
        v_role_assignment_count = ROW_COUNT;

    IF v_role_assignment_count = 0 THEN
        RAISE EXCEPTION 'No roles could be assigned to the new membership';
    END IF;

    UPDATE public.organization_invitations
    SET
        status = 'accepted',
        accepted_at = pg_catalog.now()
    WHERE id = v_invitation_id
      AND status = 'pending';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The invitation could not be accepted';
    END IF;

    INSERT INTO public.organization_invitation_audit_logs (
        organization_id,
        invitation_id,
        actor_id,
        recipient_email,
        action
    )
    VALUES (
        v_organization_id,
        v_invitation_id,
        v_user_id,
        v_invitation_email,
        'accepted'
    );

    RETURN QUERY
    SELECT
        v_organization_id,
        v_membership_id;
END;
$$;


-- =============================================
-- Function Permissions
-- =============================================

REVOKE ALL ON FUNCTION public.list_organization_invitations(UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.revoke_organization_invitation(UUID, UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.resend_organization_invitation(UUID, UUID, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.create_organization_invitation(UUID, TEXT, UUID[], TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.accept_organization_invitation(TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.list_organization_invitations(UUID)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.revoke_organization_invitation(UUID, UUID)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.resend_organization_invitation(UUID, UUID, TEXT)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.create_organization_invitation(UUID, TEXT, UUID[], TEXT)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.accept_organization_invitation(TEXT)
TO authenticated;