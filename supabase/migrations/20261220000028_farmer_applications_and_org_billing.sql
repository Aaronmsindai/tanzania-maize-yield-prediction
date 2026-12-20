BEGIN;

-- Farmer-submitted applications and organisation billing actions.
-- These functions do not mark a subscription payment as successful.
-- Yield probability is not written and is not treated as repayment probability.

CREATE OR REPLACE FUNCTION public.list_my_linked_farmer_records()
RETURNS TABLE (
    organisation_id UUID,
    organisation_name TEXT,
    organisation_farmer_id BIGINT,
    region TEXT,
    farm_size_ha NUMERIC,
    farmer_status TEXT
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
        link.organisation_id,
        organisation.name,
        farmer.id,
        farmer.region,
        farmer.farm_size_ha::NUMERIC,
        farmer.status
    FROM public.farmer_organisation_links link
    JOIN public.organisations organisation
      ON organisation.id = link.organisation_id
    JOIN public.farmers farmer
      ON farmer.id = link.organisation_farmer_id
     AND farmer.organisation_id = link.organisation_id
    WHERE link.farmer_account_id = public.current_farmer_account_id()
      AND link.status = 'ACTIVE';
END;
$function$;

CREATE OR REPLACE FUNCTION public.submit_own_loan_application(
    p_organisation_id UUID,
    p_loan_amount NUMERIC,
    p_term_months INTEGER,
    p_interest_rate NUMERIC,
    p_expected_revenue NUMERIC,
    p_total_expenses NUMERIC,
    p_loan_purpose TEXT,
    p_season TEXT,
    p_notes TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_farmer public.farmers%ROWTYPE;
    v_net NUMERIC;
    v_interest NUMERIC;
    v_repayment NUMERIC;
    v_coverage NUMERIC;
    v_application_id INTEGER;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT farmer.*
    INTO v_farmer
    FROM public.farmer_organisation_links link
    JOIN public.farmers farmer
      ON farmer.id = link.organisation_farmer_id
     AND farmer.organisation_id = link.organisation_id
    WHERE link.farmer_account_id = v_account_id
      AND link.organisation_id = p_organisation_id
      AND link.status = 'ACTIVE';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'An approved lender link is required before applying.'
            USING ERRCODE = '42501';
    END IF;

    IF p_loan_amount IS NULL OR p_loan_amount <= 0
       OR p_term_months IS NULL OR p_term_months <= 0
       OR p_interest_rate IS NULL OR p_interest_rate < 0 OR p_interest_rate > 100
       OR p_expected_revenue IS NULL OR p_expected_revenue < 0
       OR p_total_expenses IS NULL OR p_total_expenses < 0 THEN
        RAISE EXCEPTION 'Enter valid loan amounts and farm figures.';
    END IF;

    IF p_total_expenses > p_expected_revenue THEN
        RAISE EXCEPTION 'Farm operating expenses cannot exceed expected gross revenue.';
    END IF;

    IF p_loan_purpose IS NULL OR length(btrim(p_loan_purpose)) < 3 THEN
        RAISE EXCEPTION 'Loan purpose is required.';
    END IF;

    v_net := p_expected_revenue - p_total_expenses;
    v_interest := p_loan_amount * (p_interest_rate / 100) * (p_term_months / 12.0);
    v_repayment := p_loan_amount + v_interest;
    v_coverage := CASE WHEN v_repayment > 0 THEN v_net / v_repayment ELSE 0 END;

    INSERT INTO public.loan_applications (
        organisation_id,
        farmer_id,
        date,
        region,
        area_ha,
        loan_amount,
        expected_revenue,
        interest_rate,
        total_expenses,
        net_farm_income,
        estimated_repayment,
        repayment_coverage,
        term_months,
        loan_purpose,
        season,
        notes,
        workflow_status,
        decision_reason
    )
    VALUES (
        p_organisation_id,
        v_farmer.id,
        NOW()::TEXT,
        v_farmer.region,
        v_farmer.farm_size_ha,
        p_loan_amount,
        p_expected_revenue,
        p_interest_rate,
        p_total_expenses,
        v_net,
        v_repayment,
        v_coverage,
        p_term_months,
        btrim(p_loan_purpose),
        NULLIF(btrim(COALESCE(p_season, '')), ''),
        NULLIF(btrim(COALESCE(p_notes, '')), ''),
        'PENDING_REVIEW',
        'Submitted by the farmer and awaiting officer review.'
    )
    RETURNING id INTO v_application_id;

    RETURN v_application_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.select_organisation_plan(
    p_organisation_id UUID,
    p_plan_id TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_limit INTEGER;
    v_enabled BOOLEAN;
    v_staff_count INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.has_org_role(p_organisation_id, ARRAY['ORG_ADMIN']::TEXT[]) THEN
        RAISE EXCEPTION 'Organisation administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_plan_id IS NULL OR p_plan_id NOT IN ('STARTER', 'PROFESSIONAL', 'ENTERPRISE') THEN
        RAISE EXCEPTION 'Invalid subscription plan.';
    END IF;

    SELECT enabled, limit_value
    INTO v_enabled, v_limit
    FROM public.plan_entitlements
    WHERE plan_id = p_plan_id
      AND feature_key = 'staff_seats';

    SELECT COUNT(*)
    INTO v_staff_count
    FROM public.organisation_members
    WHERE organisation_id = p_organisation_id
      AND status = 'ACTIVE';

    IF v_enabled IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Staff seats are not included in the selected plan.';
    END IF;

    IF v_limit IS NOT NULL AND v_staff_count > v_limit THEN
        RAISE EXCEPTION 'The selected plan does not have enough staff seats.';
    END IF;

    UPDATE public.organisation_subscriptions
    SET plan_id = p_plan_id, updated_at = NOW()
    WHERE organisation_id = p_organisation_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation subscription not found.';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.request_organisation_subscription_invoice(
    p_organisation_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_subscription public.organisation_subscriptions%ROWTYPE;
    v_amount NUMERIC;
    v_invoice_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.has_org_role(p_organisation_id, ARRAY['ORG_ADMIN']::TEXT[]) THEN
        RAISE EXCEPTION 'Organisation administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT *
    INTO v_subscription
    FROM public.organisation_subscriptions
    WHERE organisation_id = p_organisation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation subscription not found.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.billing_invoices
        WHERE organisation_id = p_organisation_id
          AND status = 'OPEN'
    ) THEN
        RAISE EXCEPTION 'An open subscription invoice already exists.';
    END IF;

    SELECT monthly_amount_tzs
    INTO v_amount
    FROM public.subscription_plans
    WHERE id = v_subscription.plan_id;

    IF v_amount IS NULL THEN
        RAISE EXCEPTION 'Subscription plan amount is not configured.';
    END IF;

    INSERT INTO public.billing_invoices (
        organisation_id, subscription_id, amount_tzs, status, due_date
    )
    VALUES (
        p_organisation_id,
        v_subscription.id,
        v_amount,
        'OPEN',
        CURRENT_DATE + 14
    )
    RETURNING id INTO v_invoice_id;

    RETURN v_invoice_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_organisation_subscription(
    p_organisation_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.has_org_role(p_organisation_id, ARRAY['ORG_ADMIN']::TEXT[]) THEN
        RAISE EXCEPTION 'Organisation administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.organisation_subscriptions
    SET status = 'CANCELLED', updated_at = NOW()
    WHERE organisation_id = p_organisation_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation subscription not found.';
    END IF;
END;
$function$;

ALTER FUNCTION public.list_my_linked_farmer_records() OWNER TO postgres;
ALTER FUNCTION public.submit_own_loan_application(UUID, NUMERIC, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT) OWNER TO postgres;
ALTER FUNCTION public.select_organisation_plan(UUID, TEXT) OWNER TO postgres;
ALTER FUNCTION public.request_organisation_subscription_invoice(UUID) OWNER TO postgres;
ALTER FUNCTION public.cancel_organisation_subscription(UUID) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.list_my_linked_farmer_records() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.submit_own_loan_application(UUID, NUMERIC, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.select_organisation_plan(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.request_organisation_subscription_invoice(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.cancel_organisation_subscription(UUID) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.list_my_linked_farmer_records() TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_own_loan_application(UUID, NUMERIC, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.select_organisation_plan(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_organisation_subscription_invoice(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_organisation_subscription(UUID) TO authenticated;

COMMIT;
