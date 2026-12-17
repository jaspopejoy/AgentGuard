-- Keep updated_at current whenever application records change.
-- Reuse the existing public.set_updated_at() trigger function.

CREATE TRIGGER set_organizations_updated_at
BEFORE UPDATE ON public.organizations
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER set_organization_memberships_updated_at
BEFORE UPDATE ON public.organization_memberships
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER set_organization_roles_updated_at
BEFORE UPDATE ON public.organization_roles
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER set_user_profiles_updated_at
BEFORE UPDATE ON public.user_profiles
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();