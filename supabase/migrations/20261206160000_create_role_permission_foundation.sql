
-- =============================================
-- AgentGuard: Role and Permission Foundation
-- Migration 2
-- =============================================

CREATE TABLE public.permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    permission_key TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- =============================================
-- Predefined Role Templates
-- =============================================

CREATE TABLE public.role_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    is_system_role BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- =============================================
-- Role Template Permissions
-- =============================================

CREATE TABLE public.role_template_permissions (
    role_template_id UUID NOT NULL
        REFERENCES public.role_templates(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL
        REFERENCES public.permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (role_template_id, permission_id)
);


-- =============================================
-- Organization Roles
-- =============================================

CREATE TABLE public.organization_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL
        REFERENCES public.organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    is_system_role BOOLEAN NOT NULL DEFAULT FALSE,
    based_on_template_id UUID
        REFERENCES public.role_templates(id) ON DELETE SET NULL,
    created_by UUID
        REFERENCES public.user_profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_organization_role_name
        UNIQUE (organization_id, name)
);


-- =============================================
-- Organization Role Permissions
-- =============================================

CREATE TABLE public.role_permissions (
    organization_role_id UUID NOT NULL
        REFERENCES public.organization_roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL
        REFERENCES public.permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (organization_role_id, permission_id)
);


-- =============================================
-- Row Level Security
-- =============================================

ALTER TABLE public.permissions
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.role_templates
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.role_template_permissions
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.organization_roles
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.role_permissions
    ENABLE ROW LEVEL SECURITY;
