BEGIN;

-- Forward-only correction. The lending tables store money as double precision
-- and application dates as text. Farmer portal functions declared NUMERIC and
-- TIMESTAMPTZ, so RETURN QUERY failed when an authorised farmer opened loans,
-- repayments, or the credit passport. Casts preserve the declared contract.
-- Application dates stay text because historical values are not guaranteed
-- to be timestamps.

CREATE OR REPLACE FUNCTION public.get_farmer_portal_loans()
RETURNS TABLE (
    loan_id BIGINT,
    organisation_id UUID,
    organisation_name TEXT,
    principal NUMERIC,
    total_repayment NUMERIC,
    status TEXT,
    start_date DATE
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
        loan.id,
        loan.organisation_id,
        organisation.name,
        loan.principal::NUMERIC,
        loan.total_repayment::NUMERIC,
        loan.status,
        loan.start_date
    FROM public.farmer_organisation_links link
    JOIN public.farmer_consents consent
      ON consent.link_id = link.id
     AND consent.scope = 'LOAN_DETAILS'
     AND consent.revoked_at IS NULL
    JOIN public.loans loan
      ON loan.organisation_id = link.organisation_id
     AND loan.farmer_id = link.organisation_farmer_id
    JOIN public.organisations organisation
      ON organisation.id = link.organisation_id
    WHERE link.farmer_account_id = public.current_farmer_account_id()
      AND link.status = 'ACTIVE';
END;
$function$;

ALTER FUNCTION public.get_farmer_portal_loans() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_farmer_portal_loans()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_farmer_portal_loans()
TO authenticated;

CREATE OR REPLACE FUNCTION public.get_farmer_portal_repayments()
RETURNS TABLE (
    payment_id BIGINT,
    loan_id BIGINT,
    amount NUMERIC,
    payment_date DATE,
    organisation_name TEXT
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
        payment.id,
        payment.loan_id,
        payment.amount::NUMERIC,
        payment.payment_date,
        organisation.name
    FROM public.farmer_organisation_links link
    JOIN public.farmer_consents consent
      ON consent.link_id = link.id
     AND consent.scope = 'REPAYMENT_HISTORY'
     AND consent.revoked_at IS NULL
    JOIN public.loan_payments payment
      ON payment.organisation_id = link.organisation_id
    JOIN public.loans loan
      ON loan.id = payment.loan_id
     AND loan.farmer_id = link.organisation_farmer_id
    JOIN public.organisations organisation
      ON organisation.id = link.organisation_id
    WHERE link.farmer_account_id = public.current_farmer_account_id()
      AND link.status = 'ACTIVE';
END;
$function$;

ALTER FUNCTION public.get_farmer_portal_repayments() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_farmer_portal_repayments()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_farmer_portal_repayments()
TO authenticated;

CREATE OR REPLACE FUNCTION public.get_farmer_credit_passport()
RETURNS TABLE (
    organisation_id UUID,
    organisation_name TEXT,
    loan_count BIGINT,
    total_principal NUMERIC,
    total_repaid NUMERIC,
    active_links BIGINT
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
    WITH authorised_links AS (
        SELECT
            link.id,
            link.organisation_id,
            link.organisation_farmer_id
        FROM public.farmer_organisation_links link
        JOIN public.farmer_consents consent
          ON consent.link_id = link.id
         AND consent.scope = 'CREDIT_PASSPORT'
         AND consent.revoked_at IS NULL
        WHERE link.farmer_account_id = public.current_farmer_account_id()
          AND link.status = 'ACTIVE'
    ),
    loan_totals AS (
        SELECT
            loan.organisation_id,
            COUNT(*) AS loan_count,
            COALESCE(SUM(loan.principal), 0)::NUMERIC AS total_principal
        FROM public.loans loan
        JOIN authorised_links link
          ON link.organisation_id = loan.organisation_id
         AND link.organisation_farmer_id = loan.farmer_id
        GROUP BY loan.organisation_id
    ),
    repayment_totals AS (
        SELECT
            loan.organisation_id,
            COALESCE(SUM(payment.amount), 0)::NUMERIC AS total_repaid
        FROM public.loan_payments payment
        JOIN public.loans loan
          ON loan.id = payment.loan_id
         AND loan.organisation_id = payment.organisation_id
        JOIN authorised_links link
          ON link.organisation_id = loan.organisation_id
         AND link.organisation_farmer_id = loan.farmer_id
        GROUP BY loan.organisation_id
    )
    SELECT
        organisation.id,
        organisation.name,
        COALESCE(loan_totals.loan_count, 0),
        COALESCE(loan_totals.total_principal, 0),
        COALESCE(repayment_totals.total_repaid, 0),
        COUNT(authorised_links.id)
    FROM authorised_links
    JOIN public.organisations organisation
      ON organisation.id = authorised_links.organisation_id
    LEFT JOIN loan_totals
      ON loan_totals.organisation_id = organisation.id
    LEFT JOIN repayment_totals
      ON repayment_totals.organisation_id = organisation.id
    GROUP BY
        organisation.id,
        organisation.name,
        loan_totals.loan_count,
        loan_totals.total_principal,
        repayment_totals.total_repaid;
END;
$function$;

ALTER FUNCTION public.get_farmer_credit_passport() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_farmer_credit_passport()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_farmer_credit_passport()
TO authenticated;

DROP FUNCTION IF EXISTS public.get_farmer_portal_applications();

CREATE FUNCTION public.get_farmer_portal_applications()
RETURNS TABLE (
    application_id INTEGER,
    organisation_id UUID,
    organisation_name TEXT,
    workflow_status TEXT,
    application_date TEXT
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
        application.date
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

ALTER FUNCTION public.get_farmer_portal_applications() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_farmer_portal_applications()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_farmer_portal_applications()
TO authenticated;

COMMIT;
