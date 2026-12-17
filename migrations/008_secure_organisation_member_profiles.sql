BEGIN;

-- 1. Profile directory, separate from organisation membership.
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    email TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX profiles_email_idx ON public.profiles (email);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 2. Check profile visibility within the viewer's active organisation.
CREATE OR REPLACE FUNCTION public.can_view_organisation_profile(
    p_target_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.organisation_members AS viewer
        JOIN public.organisations AS organisation
          ON organisation.id = viewer.organisation_id
        JOIN public.organisation_members AS target
          ON target.organisation_id = viewer.organisation_id
        WHERE viewer.user_id = auth.uid()
          AND viewer.status = 'ACTIVE'
          AND organisation.status = 'ACTIVE'
          AND target.user_id = p_target_user_id
          AND target.status = 'ACTIVE'
    )
    OR EXISTS (
        SELECT 1
        FROM public.organisation_members AS viewer
        JOIN public.organisations AS organisation
          ON organisation.id = viewer.organisation_id
        JOIN public.organisation_join_requests AS request
          ON request.organisation_id = viewer.organisation_id
        WHERE viewer.user_id = auth.uid()
          AND viewer.status = 'ACTIVE'
          AND viewer.role = 'ORG_ADMIN'
          AND organisation.status = 'ACTIVE'
          AND request.user_id = p_target_user_id
          AND request.status = 'PENDING'
    );
$function$;

ALTER FUNCTION public.can_view_organisation_profile(UUID)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.can_view_organisation_profile(UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.can_view_organisation_profile(UUID)
TO authenticated;

-- 3. Users can see their own profile and permitted colleagues.
CREATE POLICY profiles_select_organisation_directory
ON public.profiles
FOR SELECT
TO authenticated
USING (
    id = (SELECT auth.uid())
    OR public.can_view_organisation_profile(id)
);

-- 3. Authenticated users can read permitted profiles only.
-- No direct frontend writes are granted.
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;

-- 4. Synchronise profile records from Supabase Auth.
CREATE OR REPLACE FUNCTION public.sync_profile_from_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    INSERT INTO public.profiles (
        id,
        full_name,
        email,
        created_at,
        updated_at
    )
    VALUES (
        NEW.id,
        NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
        NEW.email,
        now(),
        now()
    )
    ON CONFLICT (id)
    DO UPDATE SET
        email = EXCLUDED.email,
        full_name = COALESCE(
            EXCLUDED.full_name,
            public.profiles.full_name
        ),
        updated_at = now();

    RETURN NEW;
END;
$function$;

ALTER FUNCTION public.sync_profile_from_auth_user()
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.sync_profile_from_auth_user()
FROM PUBLIC, anon, authenticated;

-- 5. Create or synchronise profiles on account creation
-- and relevant Auth account updates.
CREATE TRIGGER on_auth_user_profile_insert
AFTER INSERT
ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.sync_profile_from_auth_user();

CREATE TRIGGER on_auth_user_profile_update
AFTER UPDATE OF email, raw_user_meta_data
ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.sync_profile_from_auth_user();

-- 6. Backfill existing Auth accounts.
INSERT INTO public.profiles (
    id,
    full_name,
    email,
    created_at,
    updated_at
)
SELECT
    id,
    NULLIF(BTRIM(raw_user_meta_data ->> 'full_name'), ''),
    email,
    now(),
    now()
FROM auth.users
WHERE email IS NOT NULL
ON CONFLICT (id)
DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(
        EXCLUDED.full_name,
        public.profiles.full_name
    ),
    updated_at = now();

COMMIT;
