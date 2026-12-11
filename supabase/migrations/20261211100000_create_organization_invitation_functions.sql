-- =============================================
-- AgentGuard: Organization Invitation Functions
-- Migration 11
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
    -- Require an authenticated user.
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Normalize and validate the recipient email.
    v_email := LOWER(BTRIM(p_email));

    IF v_email IS NULL
       OR LENGTH(v_email) < 3
       OR LENGTH(v_email) > 254
       OR v_email !~ '^[A-Za-z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$'
    THEN
        RAISE EXCEPTION 'A valid email address is required';
    END IF;

    -- Validate the requested roles.
    IF p_role_ids IS NULL
       OR CARDINALITY(p_role_ids) = 0
       OR ARRAY_NDIMS(p_role_ids) <> 1
       OR ARRAY_POSITION(p_role_ids, NULL) IS NOT NULL
    THEN
        RAISE EXCEPTION 'At least one valid role is required';
    END IF;
    
    -- Reject duplicate role IDs.
    IF CARDINALITY(p_role_ids) <>
    (
        SELECT COUNT(DISTINCT requested_roles.role_id)
        FROM UNNEST(p_role_ids) AS requested_roles(role_id)
    )
    THEN        
        RAISE EXCEPTION 'Duplicate role assignments are not allowed';
    END IF;

    -- Validate the token hash.
    IF p_token_hash IS NULL
       OR p_token_hash !~ '^[a-f0-9]{64}$'
    THEN
        RAISE EXCEPTION 'A valid SHA-256 token hash is required';
    END IF;

    -- Require members.manage permission.
    IF NOT public.has_organization_permission(
        p_organization_id,
        'members.manage'
    ) THEN
        RAISE EXCEPTION 'You do not have permission to invite organization members';
    END IF;

    -- Ensure the requested roles belong to this organization.
    IF (
        SELECT COUNT(*)
        FROM public.organization_roles AS organization_role
        WHERE organization_role.organization_id = p_organization_id
          AND organization_role.id = ANY(p_role_ids)
    ) <> CARDINALITY(p_role_ids) THEN
        RAISE EXCEPTION 'One or more requested roles are invalid';
    END IF;

    -- Prevent invitations that assign the predefined Owner role.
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

    -- Serialize invitation creation for this organization and email.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            p_organization_id::TEXT || ':' || v_email,
            0
        )
    );

    -- Prevent invitations to users who already have a membership.
    -- Suspended and deactivated memberships require explicit reactivation.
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

    -- Ensure every requested role's permissions are delegated
    -- to the authenticated inviter through at least one active role.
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
                  ON inviter_permission.organization_role_id = inviter_role.organization_role_id
              WHERE inviter_membership.organization_id = p_organization_id
                AND inviter_membership.user_id = v_user_id
                AND inviter_membership.status = 'active'
                AND inviter_permission.permission_id = requested_permission.permission_id
          )
    ) THEN
        RAISE EXCEPTION 'You cannot grant permissions you do not possess';
    END IF;

    -- Set the invitation expiration to seven days from now.
    v_expires_at := NOW() + INTERVAL '7 days';

    -- Expire any previous pending invitation for this email
    -- within the same organization.
    UPDATE public.organization_invitations
    SET status = 'expired'
    WHERE organization_id = p_organization_id
      AND email = v_email
      AND status = 'pending';

    -- Create the new invitation.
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

    -- Attach all requested roles to the invitation.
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

    -- Return the new invitation details.
    RETURN QUERY
    SELECT v_invitation_id, v_expires_at;

END;
$$;

-- =============================================
-- Function Permissions
-- =============================================

REVOKE ALL ON FUNCTION public.create_organization_invitation(
    UUID,
    TEXT,
    UUID[],
    TEXT
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_organization_invitation(
    UUID,
    TEXT,
    UUID[],
    TEXT
)
TO authenticated;
