BEGIN;

-- Stage 1 support functions.
-- This migration is prepared for review only.
-- Do not apply it until the project owner explicitly authorises database changes.
--
-- It does not weaken existing RLS policies.
-- Platform administrators still cannot read lender financial tables
-- unless they also hold an active organisation membership.

CREATE OR REPLACE FUNCTION public.list_organisation_applications_for_review()
RETURNS TABLE (
    id UUID,
    applicant_user_id UUID,
    applicant_name TEXT,
    applicant_email TEXT,
    proposed_name TEXT,
    proposed_slug TEXT,
    proposed_country TEXT,
    status TEXT,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        application.id,
        application.applicant_user_id,
        profile.full_name,
        profile.email,
        application.proposed_name,
        application.proposed_slug,
        application.proposed_country,
        application.status,
        application.created_at
    FROM public.organisation_applications AS application
    LEFT JOIN public.profiles AS profile
      ON profile.id = application.applicant_user_id
    ORDER BY application.created_at ASC;
END;
$function$;

ALTER FUNCTION public.list_organisation_applications_for_review()
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.list_organisation_applications_for_review()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.list_organisation_applications_for_review()
TO authenticated;

CREATE OR REPLACE FUNCTION public.get_account_routing_snapshot()
RETURNS TABLE (
    is_platform_admin BOOLEAN,
    has_active_organisation_membership BOOLEAN,
    has_farmer_account BOOLEAN,
    organisation_application_status TEXT,
    has_pending_join_request BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_user_id UUID;
    v_has_farmer_account BOOLEAN := FALSE;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF to_regclass('public.farmer_accounts') IS NOT NULL THEN
        EXECUTE
            'SELECT EXISTS (
                SELECT 1
                FROM public.farmer_accounts
                WHERE user_id = $1
            )'
        INTO v_has_farmer_account
        USING v_user_id;
    END IF;

    RETURN QUERY
    SELECT
        public.is_platform_admin(),
        EXISTS (
            SELECT 1
            FROM public.organisation_members AS membership
            JOIN public.organisations AS organisation
              ON organisation.id = membership.organisation_id
            WHERE membership.user_id = v_user_id
              AND membership.status = 'ACTIVE'
              AND organisation.status = 'ACTIVE'
        ),
        v_has_farmer_account,
        (
            SELECT application.status
            FROM public.organisation_applications AS application
            WHERE application.applicant_user_id = v_user_id
            ORDER BY application.created_at DESC
            LIMIT 1
        ),
        EXISTS (
            SELECT 1
            FROM public.organisation_join_requests AS request
            WHERE request.user_id = v_user_id
              AND request.status = 'PENDING'
        );
END;
$function$;

ALTER FUNCTION public.get_account_routing_snapshot()
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_account_routing_snapshot()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_account_routing_snapshot()
TO authenticated;

COMMIT;
