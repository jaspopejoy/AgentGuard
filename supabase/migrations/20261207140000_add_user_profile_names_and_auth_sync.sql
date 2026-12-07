
-- =============================================
-- AgentGuard: User Profile Names and Auth Sync
-- Migration 6
-- =============================================

-- 1. Add separate first and last name fields.
ALTER TABLE public.user_profiles
ADD COLUMN IF NOT EXISTS first_name text,
ADD COLUMN IF NOT EXISTS last_name text;


-- 2. Create the profile synchronization function.
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_first_name text;
    v_last_name text;
    v_display_name text;
BEGIN
    v_first_name := NULLIF(
        pg_catalog.btrim(NEW.raw_user_meta_data ->> 'first_name'),
        ''
    );

    v_last_name := NULLIF(
        pg_catalog.btrim(NEW.raw_user_meta_data ->> 'last_name'),
        ''
    );

    v_display_name := NULLIF(
        pg_catalog.concat_ws(' ', v_first_name, v_last_name),
        ''
    );

    INSERT INTO public.user_profiles (
        id,
        first_name,
        last_name,
        display_name,
        created_at,
        updated_at
    )
    VALUES (
        NEW.id,
        v_first_name,
        v_last_name,
        v_display_name,
        pg_catalog.now(),
        pg_catalog.now()
    )
    ON CONFLICT (id)
    DO UPDATE SET
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        display_name = EXCLUDED.display_name,
        updated_at = pg_catalog.now();

    RETURN NEW;
END;
$$;


-- 3. Run profile synchronization after registration
--    or changes to the user's Auth metadata.
DROP TRIGGER IF EXISTS on_auth_user_profile_created
ON auth.users;

CREATE TRIGGER on_auth_user_profile_created
AFTER INSERT OR UPDATE OF raw_user_meta_data
ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user_profile();


-- 4. Allow authenticated users to read their own profile.
DROP POLICY IF EXISTS "Users can read their own profile"
ON public.user_profiles;

CREATE POLICY "Users can read their own profile"
ON public.user_profiles
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = id);


-- 5. Ensure authenticated users have SELECT permission.
GRANT SELECT ON public.user_profiles TO authenticated;


-- 6. Restrict direct execution of the trigger function.
REVOKE ALL ON FUNCTION public.handle_new_user_profile()
FROM PUBLIC, anon, authenticated;
