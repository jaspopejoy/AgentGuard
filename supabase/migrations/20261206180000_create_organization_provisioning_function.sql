
-- =============================================
-- AgentGuard: Organization Provisioning
-- Migration 5
-- =============================================

CREATE OR REPLACE FUNCTION public.create_organization(
    p_name text,
    p_slug text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid;
    v_organization_id uuid;
    v_membership_id uuid;
    v_owner_role_id uuid;
BEGIN
    -- Identify the authenticated caller.
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- Validate organization input.
    IF p_name IS NULL
       OR btrim(p_name) = ''
       OR char_length(btrim(p_name)) > 100 THEN
        RAISE EXCEPTION 'Organization name must contain 1 to 100 characters';
    END IF;

    IF p_slug IS NULL
       OR char_length(p_slug) > 63
       OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
        RAISE EXCEPTION 'Invalid organization slug';
    END IF;

    -- Ensure the authenticated user has a profile.
    INSERT INTO public.user_profiles (id)
    VALUES (v_user_id)
    ON CONFLICT (id) DO NOTHING;

    -- Verify that all five predefined templates exist.
    IF (
        SELECT count(*)
        FROM public.role_templates
        WHERE name IN (
            'Owner',
            'Admin',
            'Security Manager',
            'Developer',
            'Viewer'
        )
    ) <> 5 THEN
        RAISE EXCEPTION 'Required role templates are missing';
    END IF;

    -- Verify that every predefined template has permissions.
    IF EXISTS (
        SELECT 1
        FROM public.role_templates rt
        WHERE rt.name IN (
            'Owner',
            'Admin',
            'Security Manager',
            'Developer',
            'Viewer'
        )
        AND NOT EXISTS (
            SELECT 1
            FROM public.role_template_permissions rtp
            WHERE rtp.role_template_id = rt.id
        )
    ) THEN
        RAISE EXCEPTION 'A predefined role template has no permissions';
    END IF;

    -- Create the organization.
    INSERT INTO public.organizations (name, slug)
    VALUES (btrim(p_name), p_slug)
    RETURNING id INTO v_organization_id;

    -- Copy predefined roles and their permissions.
    WITH created_roles AS (
        INSERT INTO public.organization_roles (
            organization_id,
            name,
            description,
            is_system_role,
            based_on_template_id,
            created_by
        )
        SELECT
            v_organization_id,
            rt.name,
            rt.description,
            TRUE,
            rt.id,
            v_user_id
        FROM public.role_templates rt
        WHERE rt.name IN (
            'Owner',
            'Admin',
            'Security Manager',
            'Developer',
            'Viewer'
        )
        RETURNING id, based_on_template_id
    )
    INSERT INTO public.role_permissions (
        organization_role_id,
        permission_id
    )
    SELECT
        cr.id,
        rtp.permission_id
    FROM created_roles cr
    JOIN public.role_template_permissions rtp
        ON rtp.role_template_id = cr.based_on_template_id;

    -- Find this organization's copied Owner role.
    SELECT org_role.id
    INTO v_owner_role_id
    FROM public.organization_roles org_role
    JOIN public.role_templates rt
        ON rt.id = org_role.based_on_template_id
    WHERE org_role.organization_id = v_organization_id
      AND rt.name = 'Owner';

    IF v_owner_role_id IS NULL THEN
        RAISE EXCEPTION 'Unable to locate the organization Owner role';
    END IF;

    -- Create the initial Owner membership.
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

    -- Assign the Owner role to the creator.
    INSERT INTO public.membership_roles (
        organization_id,
        membership_id,
        organization_role_id,
        assigned_by
    )
    VALUES (
        v_organization_id,
        v_membership_id,
        v_owner_role_id,
        v_user_id
    );

    RETURN v_organization_id;
END;
$$;

-- Restrict function execution.
REVOKE ALL ON FUNCTION public.create_organization(text, text)
FROM PUBLIC;

REVOKE ALL ON FUNCTION public.create_organization(text, text)
FROM anon;

GRANT EXECUTE ON FUNCTION public.create_organization(text, text)
TO authenticated;
