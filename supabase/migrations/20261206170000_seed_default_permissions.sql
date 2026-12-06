INSERT INTO public.permissions (
    permission_key,
    description
)
VALUES
    -- Organization
    ('organization.view', 'View organization details and settings'),
    ('organization.manage', 'Update organization settings'),

    -- Membership
    ('members.view', 'View organization members'),
    ('members.manage', 'Invite, update, suspend, and remove members'),

    -- Roles
    ('roles.view', 'View organization roles and permissions'),
    ('roles.manage', 'Create and manage organization roles'),

    -- Agents
    ('agents.view', 'View registered agents'),
    ('agents.create', 'Register new agents'),
    ('agents.manage', 'Update agent configuration and details'),
    ('agents.control', 'Activate, deactivate, and revoke agent access'),

    -- Credentials
    ('credentials.manage', 'Generate, rotate, and revoke agent credentials'),

    -- Approvals
    ('approvals.submit', 'Submit sensitive agent actions for approval'),
    ('approvals.review', 'Approve or reject pending agent actions'),

    -- Activity and audit
    ('activity.view', 'View agent activity and action history'),
    ('audit.view', 'View security and administrative audit events'),

    -- Usage
    ('usage.view', 'View organization usage and limits'),
    ('usage.manage', 'Configure organization usage policies and limits')

ON CONFLICT (permission_key) DO NOTHING;

-- =============================================
-- Default Role Templates
-- =============================================

INSERT INTO public.role_templates (
    name,
    description,
    is_system_role
)
VALUES
    (
        'Owner',
        'Full organizational authority and ownership',
        TRUE
    ),
    (
        'Admin',
        'Administrative management within delegated authority',
        TRUE
    ),
    (
        'Security Manager',
        'Security oversight, credential management, and approval review',
        TRUE
    ),
    (
        'Developer',
        'Agent development and management with approval controls',
        TRUE
    ),
    (
        'Viewer',
        'Read-only access to organization resources',
        TRUE
    )
ON CONFLICT (name) DO NOTHING;

-- =============================================
-- Default Role Template Permissions
-- =============================================

WITH role_permission_map (role_name, permission_key) AS (
    VALUES
        -- Owner: All permissions
        ('Owner', 'organization.view'),
        ('Owner', 'organization.manage'),
        ('Owner', 'members.view'),
        ('Owner', 'members.manage'),
        ('Owner', 'roles.view'),
        ('Owner', 'roles.manage'),
        ('Owner', 'agents.view'),
        ('Owner', 'agents.create'),
        ('Owner', 'agents.manage'),
        ('Owner', 'agents.control'),
        ('Owner', 'credentials.manage'),
        ('Owner', 'approvals.submit'),
        ('Owner', 'approvals.review'),
        ('Owner', 'activity.view'),
        ('Owner', 'audit.view'),
        ('Owner', 'usage.view'),
        ('Owner', 'usage.manage'),

        -- Admin
        ('Admin', 'organization.view'),
        ('Admin', 'organization.manage'),
        ('Admin', 'members.view'),
        ('Admin', 'members.manage'),
        ('Admin', 'roles.view'),
        ('Admin', 'roles.manage'),
        ('Admin', 'agents.view'),
        ('Admin', 'agents.create'),
        ('Admin', 'agents.manage'),
        ('Admin', 'agents.control'),
        ('Admin', 'approvals.submit'),
        ('Admin', 'approvals.review'),
        ('Admin', 'activity.view'),
        ('Admin', 'audit.view'),
        ('Admin', 'usage.view'),
        ('Admin', 'usage.manage'),

        -- Security Manager
        ('Security Manager', 'organization.view'),
        ('Security Manager', 'members.view'),
        ('Security Manager', 'roles.view'),
        ('Security Manager', 'agents.view'),
        ('Security Manager', 'agents.control'),
        ('Security Manager', 'credentials.manage'),
        ('Security Manager', 'approvals.submit'),
        ('Security Manager', 'approvals.review'),
        ('Security Manager', 'activity.view'),
        ('Security Manager', 'audit.view'),
        ('Security Manager', 'usage.view'),

        -- Developer
        ('Developer', 'organization.view'),
        ('Developer', 'agents.view'),
        ('Developer', 'agents.create'),
        ('Developer', 'agents.manage'),
        ('Developer', 'approvals.submit'),
        ('Developer', 'activity.view'),
        ('Developer', 'usage.view'),

        -- Viewer
        ('Viewer', 'organization.view'),
        ('Viewer', 'members.view'),
        ('Viewer', 'roles.view'),
        ('Viewer', 'agents.view'),
        ('Viewer', 'activity.view'),
        ('Viewer', 'usage.view')
)
INSERT INTO public.role_template_permissions (
    role_template_id,
    permission_id
)
SELECT
    rt.id,
    p.id
FROM role_permission_map rpm
JOIN public.role_templates rt
    ON rt.name = rpm.role_name
JOIN public.permissions p
    ON p.permission_key = rpm.permission_key
ON CONFLICT (role_template_id, permission_id) DO NOTHING;