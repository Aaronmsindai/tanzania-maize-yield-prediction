BEGIN;

-- Farmers with application-status consent can read the submitted loan terms.
-- Review comments, yield assessments, and underwriting notes stay hidden.
-- A client submission identifier makes an offline application retry return the existing row.

DROP FUNCTION IF EXISTS public.get_farmer_portal_applications();

CREATE FUNCTION public.get_farmer_portal_applications()
RETURNS TABLE (
    application_id INTEGER,
    organisation_id UUID,
    organisation_name TEXT,
    workflow_status TEXT,
    application_date TEXT,
    loan_amount NUMERIC,
    term_months INTEGER,
    interest_rate NUMERIC,
    loan_purpose TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF public.current_farmer_account_id() IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        application.id,
        application.organisation_id,
        organisation.name,
        application.workflow_status,
        application.date,
        application.loan_amount::NUMERIC,
        application.term_months,
        application.interest_rate::NUMERIC,
        application.loan_purpose
    FROM public.farmer_organisation_links link
    JOIN public.farmer_consents consent
      ON consent.link_id = link.id
     AND consent.scope = 'APPLICATION_STATUS'
     AND consent.revoked_at IS NULL
    JOIN public.loan_applications application
      ON application.organisation_id = link.organisation_id
     AND application.farmer_id = link.organisation_farmer_id
    JOIN public.organisations organisation
      ON organisation.id = link.organisation_id
    WHERE link.farmer_account_id = public.current_farmer_account_id()
      AND link.status = 'ACTIVE';
END;
$function$;

CREATE TABLE IF NOT EXISTS public.farmer_application_submissions (
    farmer_account_id UUID NOT NULL REFERENCES public.farmer_accounts(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL,
    application_id INTEGER NOT NULL REFERENCES public.loan_applications(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (farmer_account_id, client_id)
);

ALTER TABLE public.farmer_application_submissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.farmer_application_submissions FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.submit_own_loan_application_once(
    p_client_id TEXT,
    p_organisation_id UUID,
    p_loan_amount NUMERIC,
    p_term_months INTEGER,
    p_interest_rate NUMERIC,
    p_expected_revenue NUMERIC,
    p_total_expenses NUMERIC,
    p_loan_purpose TEXT,
    p_season TEXT,
    p_notes TEXT,
    p_farm_id UUID DEFAULT NULL,
    p_crop_id UUID DEFAULT NULL,
    p_seeds_cost NUMERIC DEFAULT NULL,
    p_fertilizer_cost NUMERIC DEFAULT NULL,
    p_pesticide_cost NUMERIC DEFAULT NULL,
    p_labour_cost NUMERIC DEFAULT NULL,
    p_machinery_cost NUMERIC DEFAULT NULL,
    p_irrigation_cost NUMERIC DEFAULT NULL,
    p_transport_cost NUMERIC DEFAULT NULL,
    p_other_cost NUMERIC DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_application_id INTEGER;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_client_id IS NULL OR length(btrim(p_client_id)) < 4 THEN
        RAISE EXCEPTION 'A client submission identifier is required.';
    END IF;

    SELECT application_id
    INTO v_application_id
    FROM public.farmer_application_submissions
    WHERE farmer_account_id = v_account_id
      AND client_id = btrim(p_client_id);

    IF v_application_id IS NOT NULL THEN
        RETURN v_application_id;
    END IF;

    v_application_id := public.submit_own_loan_application(
        p_organisation_id,
        p_loan_amount,
        p_term_months,
        p_interest_rate,
        p_expected_revenue,
        p_total_expenses,
        p_loan_purpose,
        p_season,
        p_notes,
        p_farm_id,
        p_crop_id,
        p_seeds_cost,
        p_fertilizer_cost,
        p_pesticide_cost,
        p_labour_cost,
        p_machinery_cost,
        p_irrigation_cost,
        p_transport_cost,
        p_other_cost
    );

    INSERT INTO public.farmer_application_submissions (
        farmer_account_id,
        client_id,
        application_id
    )
    VALUES (
        v_account_id,
        btrim(p_client_id),
        v_application_id
    );

    PERFORM public.write_audit_event(
        'FARMER_APPLICATION_SUBMITTED',
        'loan_application',
        v_application_id::TEXT,
        'Farmer submitted a loan application.',
        p_organisation_id,
        v_account_id
    );

    RETURN v_application_id;
END;
$function$;

ALTER FUNCTION public.get_farmer_portal_applications() OWNER TO postgres;
ALTER FUNCTION public.submit_own_loan_application_once(TEXT, UUID, NUMERIC, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, UUID, UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_farmer_portal_applications() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.submit_own_loan_application_once(TEXT, UUID, NUMERIC, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, UUID, UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_farmer_portal_applications() TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_own_loan_application_once(TEXT, UUID, NUMERIC, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, UUID, UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_platform_organisation_overview()
RETURNS TABLE (
    organisation_id UUID,
    organisation_name TEXT,
    organisation_slug TEXT,
    organisation_status TEXT,
    plan_id TEXT,
    subscription_status TEXT,
    staff_count BIGINT,
    farmer_record_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator access is required.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        organisation.id,
        organisation.name,
        organisation.slug,
        organisation.status,
        subscription.plan_id,
        subscription.status,
        (
            SELECT count(*)
            FROM public.organisation_members member
            WHERE member.organisation_id = organisation.id
              AND member.status = 'ACTIVE'
        ),
        (
            SELECT count(*)
            FROM public.farmers farmer
            WHERE farmer.organisation_id = organisation.id
        )
    FROM public.organisations organisation
    LEFT JOIN public.organisation_subscriptions subscription
      ON subscription.organisation_id = organisation.id
    ORDER BY organisation.name;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_platform_users()
RETURNS TABLE (
    user_id UUID,
    email TEXT,
    farmer_name TEXT,
    organisation_name TEXT,
    organisation_role TEXT,
    membership_status TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator access is required.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        account.id,
        account.email,
        farmer.full_name,
        organisation.name,
        member.role,
        member.status
    FROM auth.users account
    LEFT JOIN public.farmer_accounts farmer
      ON farmer.user_id = account.id
    LEFT JOIN public.organisation_members member
      ON member.user_id = account.id
    LEFT JOIN public.organisations organisation
      ON organisation.id = member.organisation_id
    ORDER BY account.email
    LIMIT 200;
END;
$function$;

ALTER FUNCTION public.list_platform_organisation_overview() OWNER TO postgres;
ALTER FUNCTION public.list_platform_users() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.list_platform_organisation_overview() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_platform_users() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.list_platform_organisation_overview() TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_platform_users() TO authenticated;

COMMIT;
