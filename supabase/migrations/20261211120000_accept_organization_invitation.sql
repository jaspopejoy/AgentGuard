-- =============================================
-- AgentGuard: Accept Organization Invitation
-- Migration 12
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
    -- Identify the authenticated recipient.
    v_user_id := (SELECT auth.uid());

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Validate the supplied token hash.
    IF p_token_hash IS NULL
       OR p_token_hash !~ '^[a-f0-9]{64}$'
    THEN
        RAISE EXCEPTION 'Invalid invitation token';
    END IF;

    -- Retrieve the recipient's verified email from Supabase Auth.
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

    -- Verify that the user's profile exists.
    IF NOT EXISTS (
        SELECT 1
        FROM public.user_profiles AS profile
        WHERE profile.id = v_user_id
    ) THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;


    -- Find the invitation using its token hash.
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

    -- Serialize acceptance against other invitation operations
    -- for this organization and recipient email.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            v_organization_id::TEXT || ':' || v_invitation_email,
            0
        )
    );

    -- Lock and re-read the invitation before validating it.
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
      AND invitation.token_hash = p_token_hash
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid or unavailable invitation';
    END IF;

    -- Require a pending invitation.
    IF v_invitation_status <> 'pending' THEN
        RAISE EXCEPTION 'This invitation is no longer pending';
    END IF;

    -- Require an invitation that has not expired.
    IF v_invitation_expires_at <= pg_catalog.now() THEN
        RAISE EXCEPTION 'This invitation has expired';
    END IF;

    -- Ensure the authenticated user's verified email matches.
    IF v_invitation_email <> v_user_email THEN
        RAISE EXCEPTION 'This invitation belongs to a different email address';
    END IF;

    -- Prevent duplicate or implicit membership reactivation.
    IF EXISTS (
        SELECT 1
        FROM public.organization_memberships AS membership
        WHERE membership.organization_id = v_organization_id
          AND membership.user_id = v_user_id
    ) THEN
        RAISE EXCEPTION 'This user already has an organization membership';
    END IF;

    -- Ensure the invitation contains at least one role.
    IF NOT EXISTS (
        SELECT 1
        FROM public.organization_invitation_roles AS invitation_role
        WHERE invitation_role.organization_id = v_organization_id
          AND invitation_role.invitation_id = v_invitation_id
    ) THEN
        RAISE EXCEPTION 'This invitation has no assigned roles';
    END IF;

    -- Prevent assignment of the predefined Owner role.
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
            ON inviter_permission.organization_role_id = inviter_role.organization_role_id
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
            ON requested_permission.organization_role_id = invitation_role.organization_role_id
        WHERE invitation_role.organization_id = v_organization_id
          AND invitation_role.invitation_id = v_invitation_id
          AND NOT EXISTS (
              SELECT 1
              FROM public.organization_memberships AS inviter_membership
              JOIN public.membership_roles AS inviter_role
                  ON inviter_role.organization_id = inviter_membership.organization_id
                  AND inviter_role.membership_id = inviter_membership.id
              JOIN public.role_permissions AS inviter_permission
                  ON inviter_permission.organization_role_id = inviter_role.organization_role_id
              WHERE inviter_membership.organization_id = v_organization_id
                AND inviter_membership.user_id = v_inviter_id
                AND inviter_membership.status = 'active'
                AND inviter_permission.permission_id = requested_permission.permission_id
          )
    ) THEN
        RAISE EXCEPTION 'The original inviter can no longer delegate all permissions in this invitation';
    END IF;


    -- Create the recipient's active organization membership.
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

    -- Assign every role attached to the invitation.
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

    -- Confirm that at least one role was assigned.
    GET DIAGNOSTICS
        v_role_assignment_count = ROW_COUNT;

    IF v_role_assignment_count = 0 THEN
        RAISE EXCEPTION 'No roles could be assigned to the new membership';
    END IF;

    -- Mark the invitation as accepted.
    UPDATE public.organization_invitations
    SET
        status = 'accepted',
        accepted_at = pg_catalog.now()
    WHERE id = v_invitation_id
      AND status = 'pending';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The invitation could not be accepted';
    END IF;

    -- Return the new membership details.
    RETURN QUERY
    SELECT
        v_organization_id,
        v_membership_id;

END;
$$;

-- =============================================
-- Function Permissions
-- =============================================

REVOKE ALL ON FUNCTION public.accept_organization_invitation(TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.accept_organization_invitation(TEXT)
TO authenticated;