BEGIN;

CREATE TABLE public.farmer_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_account_id UUID NOT NULL
        REFERENCES public.farmer_accounts(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.farmer_notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.farmer_notifications
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.farmer_notifications TO authenticated;

CREATE POLICY farmer_notifications_select_own
ON public.farmer_notifications
FOR SELECT
TO authenticated
USING (farmer_account_id = public.current_farmer_account_id());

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
        loan.principal,
        loan.total_repayment,
        loan.status,
        loan.start_date
    FROM public.farmer_organisation_links link
    JOIN public.farmer_consents consent
      ON consent.link_id = link.id
     AND consent.scope = 'APPLICATION_STATUS'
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
        payment.amount,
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
    SELECT
        organisation.name,
        COUNT(DISTINCT loan.id),
        COALESCE(SUM(DISTINCT loan.principal), 0),
        COALESCE(SUM(payment.amount), 0),
        COUNT(DISTINCT link.id)
    FROM public.farmer_organisation_links link
    JOIN public.farmer_consents consent
      ON consent.link_id = link.id
     AND consent.scope = 'CREDIT_PASSPORT'
     AND consent.revoked_at IS NULL
    JOIN public.organisations organisation
      ON organisation.id = link.organisation_id
    LEFT JOIN public.loans loan
      ON loan.organisation_id = link.organisation_id
     AND loan.farmer_id = link.organisation_farmer_id
    LEFT JOIN public.loan_payments payment
      ON payment.loan_id = loan.id
    WHERE link.farmer_account_id = public.current_farmer_account_id()
      AND link.status = 'ACTIVE'
    GROUP BY organisation.name;
END;
$function$;

ALTER FUNCTION public.get_farmer_credit_passport() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_farmer_credit_passport()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_farmer_credit_passport()
TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_farmer_notification_read(
    p_notification_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    UPDATE public.farmer_notifications
    SET read_at = NOW()
    WHERE id = p_notification_id
      AND farmer_account_id = public.current_farmer_account_id();
END;
$function$;

ALTER FUNCTION public.mark_farmer_notification_read(UUID) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.mark_farmer_notification_read(UUID)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.mark_farmer_notification_read(UUID)
TO authenticated;

COMMIT;
