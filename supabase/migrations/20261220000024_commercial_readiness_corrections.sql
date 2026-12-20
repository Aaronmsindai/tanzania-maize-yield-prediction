BEGIN;

-- Forward-only commercial-readiness corrections after migrations 014-023.
-- Prepared for review only. Do not apply without explicit approval.
--
-- Policies introduced here:
-- 1. Expired invitations persist EXPIRED and return that result.
-- 2. LOAN_DETAILS is required before financial loan fields are returned.
-- 3. Subscription payments must exactly match the open invoice amount.
-- 4. Zero-value Starter invoices are settled without a positive payment.
-- 5. Monthly renewal preserves unused time and a 7-day grace period.
-- 6. Staff-seat limits are enforced when memberships are approved.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE public.farmer_consents
    DROP CONSTRAINT IF EXISTS farmer_consents_scope_check;

ALTER TABLE public.farmer_consents
    ADD CONSTRAINT farmer_consents_scope_check
    CHECK (scope IN (
        'PROFILE',
        'FARM_DETAILS',
        'APPLICATION_STATUS',
        'LOAN_DETAILS',
        'REPAYMENT_HISTORY',
        'CREDIT_PASSPORT'
    ));

CREATE UNIQUE INDEX IF NOT EXISTS billing_payments_one_payment_per_invoice
ON public.billing_payments (invoice_id);

CREATE OR REPLACE FUNCTION public.renew_organisation_subscription(
    p_subscription_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_subscription public.organisation_subscriptions%ROWTYPE;
    v_period_start DATE;
BEGIN
    SELECT *
    INTO v_subscription
    FROM public.organisation_subscriptions
    WHERE id = p_subscription_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation subscription not found.';
    END IF;

    -- Early payment keeps the unused remainder of the current period.
    -- Late payment inside the 7-day grace window continues from the
    -- previous period end. Payment after grace starts a new period today.
    IF v_subscription.current_period_end >= CURRENT_DATE THEN
        v_period_start := v_subscription.current_period_end;
    ELSIF COALESCE(v_subscription.grace_until, v_subscription.current_period_end + 7) >= CURRENT_DATE THEN
        v_period_start := v_subscription.current_period_end;
    ELSE
        v_period_start := CURRENT_DATE;
    END IF;

    UPDATE public.organisation_subscriptions
    SET
        status = 'ACTIVE',
        current_period_start = v_period_start,
        current_period_end = (v_period_start + INTERVAL '1 month')::DATE,
        grace_until = (v_period_start + INTERVAL '1 month')::DATE + 7,
        updated_at = NOW()
    WHERE id = p_subscription_id;
END;
$function$;

ALTER FUNCTION public.renew_organisation_subscription(UUID) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.renew_organisation_subscription(UUID)
FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_farmer_link_invitation(
    p_organisation_farmer_id BIGINT,
    p_invited_phone TEXT DEFAULT NULL,
    p_expires_in_hours INTEGER DEFAULT 72
)
RETURNS TABLE (invitation_id UUID, invitation_token TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, extensions
AS $function$
DECLARE
    v_user_id UUID;
    v_org_id UUID;
    v_token TEXT;
    v_invitation_id UUID;
    v_farmer_account_id UUID;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT organisation_id
    INTO v_org_id
    FROM public.farmers
    WHERE id = p_organisation_farmer_id;

    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'Organisation farmer record not found.';
    END IF;

    IF NOT public.has_org_role(
        v_org_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to invite this farmer.'
            USING ERRCODE = '42501';
    END IF;

    IF p_expires_in_hours IS NULL
       OR p_expires_in_hours < 1
       OR p_expires_in_hours > 168 THEN
        RAISE EXCEPTION 'Invitation expiry must be between 1 and 168 hours.';
    END IF;

    -- Phone matching may identify a candidate account.
    -- It does not create or activate a link.
    IF p_invited_phone IS NOT NULL AND length(btrim(p_invited_phone)) > 0 THEN
        SELECT id
        INTO v_farmer_account_id
        FROM public.farmer_accounts
        WHERE phone = btrim(p_invited_phone)
          AND status = 'ACTIVE'
        LIMIT 1;
    END IF;

    v_token := encode(gen_random_bytes(24), 'hex');

    INSERT INTO public.farmer_link_invitations (
        organisation_id,
        organisation_farmer_id,
        farmer_account_id,
        invited_phone,
        token_hash,
        expires_at,
        created_by
    )
    VALUES (
        v_org_id,
        p_organisation_farmer_id,
        v_farmer_account_id,
        NULLIF(btrim(COALESCE(p_invited_phone, '')), ''),
        encode(digest(v_token, 'sha256'), 'hex'),
        NOW() + make_interval(hours => p_expires_in_hours),
        v_user_id
    )
    RETURNING id INTO v_invitation_id;

    PERFORM public.write_audit_event(
        'FARMER_INVITATION_CREATED',
        'farmer_link_invitations',
        v_invitation_id::TEXT,
        'Farmer link invitation created.',
        v_org_id,
        v_farmer_account_id
    );

    RETURN QUERY SELECT v_invitation_id, v_token;
END;
$function$;

ALTER FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER)
TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_to_farmer_link_invitation(
    p_invitation_token TEXT,
    p_decision TEXT,
    p_scopes TEXT[] DEFAULT ARRAY[
        'PROFILE',
        'FARM_DETAILS',
        'APPLICATION_STATUS',
        'LOAN_DETAILS',
        'REPAYMENT_HISTORY',
        'CREDIT_PASSPORT'
    ]::TEXT[]
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, extensions
AS $function$
DECLARE
    v_account_id UUID;
    v_invitation public.farmer_link_invitations%ROWTYPE;
    v_link_id UUID;
    v_scope TEXT;
    v_decision TEXT;
    v_normalised TEXT[];
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_decision IS NULL OR length(btrim(p_decision)) = 0 THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
    END IF;

    v_decision := upper(btrim(p_decision));

    IF v_decision NOT IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
    END IF;

    IF p_invitation_token IS NULL OR length(btrim(p_invitation_token)) = 0 THEN
        RAISE EXCEPTION 'Invitation not found.';
    END IF;

    SELECT *
    INTO v_invitation
    FROM public.farmer_link_invitations
    WHERE token_hash = encode(digest(p_invitation_token, 'sha256'), 'hex')
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invitation not found.';
    END IF;

    IF v_invitation.status <> 'PENDING' THEN
        RAISE EXCEPTION 'This invitation is no longer pending.';
    END IF;

    IF v_invitation.expires_at <= NOW() THEN
        UPDATE public.farmer_link_invitations
        SET status = 'EXPIRED', responded_at = NOW()
        WHERE id = v_invitation.id;

        RETURN 'EXPIRED';
    END IF;

    IF v_invitation.farmer_account_id IS NOT NULL
       AND v_invitation.farmer_account_id <> v_account_id THEN
        RAISE EXCEPTION 'This invitation was issued to a different farmer account.'
            USING ERRCODE = '42501';
    END IF;

    IF v_decision = 'REJECTED' THEN
        UPDATE public.farmer_link_invitations
        SET
            status = 'REJECTED',
            farmer_account_id = v_account_id,
            responded_at = NOW()
        WHERE id = v_invitation.id;

        PERFORM public.write_audit_event(
            'FARMER_INVITATION_REJECTED',
            'farmer_link_invitations',
            v_invitation.id::TEXT,
            'Farmer rejected a lender invitation.',
            v_invitation.organisation_id,
            v_account_id
        );

        RETURN 'REJECTED';
    END IF;

    IF p_scopes IS NULL OR COALESCE(array_length(p_scopes, 1), 0) = 0 THEN
        RAISE EXCEPTION 'At least one consent scope is required.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM unnest(p_scopes) AS scope
        WHERE scope IS NULL
           OR length(btrim(scope)) = 0
           OR scope NOT IN (
                'PROFILE',
                'FARM_DETAILS',
                'APPLICATION_STATUS',
                'LOAN_DETAILS',
                'REPAYMENT_HISTORY',
                'CREDIT_PASSPORT'
           )
    ) THEN
        RAISE EXCEPTION 'Invalid consent scope.';
    END IF;

    SELECT ARRAY(
        SELECT DISTINCT scope
        FROM unnest(p_scopes) AS scope
    )
    INTO v_normalised;

    IF COALESCE(array_length(v_normalised, 1), 0) <> array_length(p_scopes, 1) THEN
        RAISE EXCEPTION 'Duplicate consent scopes are not allowed.';
    END IF;

    INSERT INTO public.farmer_organisation_links (
        farmer_account_id,
        organisation_id,
        organisation_farmer_id,
        status
    )
    VALUES (
        v_account_id,
        v_invitation.organisation_id,
        v_invitation.organisation_farmer_id,
        'ACTIVE'
    )
    ON CONFLICT (farmer_account_id, organisation_id)
    DO UPDATE SET
        organisation_farmer_id = EXCLUDED.organisation_farmer_id,
        status = 'ACTIVE',
        approved_at = NOW(),
        revoked_at = NULL
    RETURNING id INTO v_link_id;

    UPDATE public.farmer_consents
    SET revoked_at = NOW()
    WHERE link_id = v_link_id
      AND revoked_at IS NULL
      AND scope <> ALL (v_normalised);

    FOREACH v_scope IN ARRAY v_normalised LOOP
        INSERT INTO public.farmer_consents (link_id, scope)
        VALUES (v_link_id, v_scope)
        ON CONFLICT (link_id, scope)
        DO UPDATE SET granted_at = NOW(), revoked_at = NULL;
    END LOOP;

    UPDATE public.farmer_link_invitations
    SET
        status = 'APPROVED',
        farmer_account_id = v_account_id,
        responded_at = NOW()
    WHERE id = v_invitation.id;

    PERFORM public.write_audit_event(
        'FARMER_INVITATION_APPROVED',
        'farmer_organisation_links',
        v_link_id::TEXT,
        'Farmer approved a lender invitation.',
        v_invitation.organisation_id,
        v_account_id
    );

    RETURN 'APPROVED';
END;
$function$;

ALTER FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_farmer_organisation_link(
    p_link_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_org_id UUID;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.farmer_organisation_links
    SET status = 'REVOKED', revoked_at = NOW()
    WHERE id = p_link_id
      AND farmer_account_id = v_account_id
      AND status = 'ACTIVE'
    RETURNING organisation_id INTO v_org_id;

    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'Active farmer link not found.';
    END IF;

    UPDATE public.farmer_consents
    SET revoked_at = NOW()
    WHERE link_id = p_link_id
      AND revoked_at IS NULL;

    PERFORM public.write_audit_event(
        'FARMER_LINK_REVOKED',
        'farmer_organisation_links',
        p_link_id::TEXT,
        'Farmer revoked a lender link.',
        v_org_id,
        v_account_id
    );
END;
$function$;

ALTER FUNCTION public.revoke_farmer_organisation_link(UUID)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.revoke_farmer_organisation_link(UUID)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.revoke_farmer_organisation_link(UUID)
TO authenticated;

CREATE OR REPLACE FUNCTION public.get_farmer_portal_applications()
RETURNS TABLE (
    application_id INTEGER,
    organisation_id UUID,
    organisation_name TEXT,
    workflow_status TEXT,
    application_date TIMESTAMPTZ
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

DROP FUNCTION IF EXISTS public.get_farmer_credit_passport();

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
            COALESCE(SUM(loan.principal), 0) AS total_principal
        FROM public.loans loan
        JOIN authorised_links link
          ON link.organisation_id = loan.organisation_id
         AND link.organisation_farmer_id = loan.farmer_id
        GROUP BY loan.organisation_id
    ),
    repayment_totals AS (
        SELECT
            loan.organisation_id,
            COALESCE(SUM(payment.amount), 0) AS total_repaid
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

CREATE OR REPLACE FUNCTION public.create_subscription_invoice(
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

    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_subscription
    FROM public.organisation_subscriptions
    WHERE organisation_id = p_organisation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation subscription not found.';
    END IF;

    SELECT monthly_amount_tzs INTO v_amount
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
        CASE WHEN v_amount = 0 THEN 'PAID' ELSE 'OPEN' END,
        CURRENT_DATE + 14
    )
    RETURNING id INTO v_invoice_id;

    -- Zero-value Starter invoices are settled immediately.
    -- They do not require an impossible positive payment.
    IF v_amount = 0 THEN
        PERFORM public.renew_organisation_subscription(v_subscription.id);
    END IF;

    RETURN v_invoice_id;
END;
$function$;

ALTER FUNCTION public.create_subscription_invoice(UUID)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.create_subscription_invoice(UUID)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_subscription_invoice(UUID)
TO authenticated;

CREATE OR REPLACE FUNCTION public.record_subscription_payment(
    p_invoice_id UUID,
    p_amount_tzs NUMERIC,
    p_method TEXT,
    p_provider_reference TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_invoice public.billing_invoices%ROWTYPE;
    v_subscription public.organisation_subscriptions%ROWTYPE;
    v_payment_id UUID;
    v_method TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_method IS NULL OR length(btrim(p_method)) = 0 THEN
        RAISE EXCEPTION 'Payment method must be MANUAL_BANK or MOBILE_MONEY.';
    END IF;

    v_method := upper(btrim(p_method));

    IF v_method NOT IN ('MANUAL_BANK', 'MOBILE_MONEY') THEN
        RAISE EXCEPTION 'Payment method must be MANUAL_BANK or MOBILE_MONEY.';
    END IF;

    IF p_amount_tzs IS NULL OR p_amount_tzs <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be greater than zero.';
    END IF;

    SELECT * INTO v_invoice
    FROM public.billing_invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice not found.';
    END IF;

    SELECT * INTO v_subscription
    FROM public.organisation_subscriptions
    WHERE id = v_invoice.subscription_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_subscription.organisation_id <> v_invoice.organisation_id THEN
        RAISE EXCEPTION 'Invoice and subscription organisation do not match.';
    END IF;

    IF v_invoice.status <> 'OPEN' THEN
        RAISE EXCEPTION 'Only an open subscription invoice can be paid.';
    END IF;

    IF v_invoice.amount_tzs = 0 THEN
        RAISE EXCEPTION 'Zero-value invoices are settled without a payment record.';
    END IF;

    IF p_amount_tzs <> v_invoice.amount_tzs THEN
        RAISE EXCEPTION 'Payment amount must exactly match the invoice amount.';
    END IF;

    INSERT INTO public.billing_payments (
        invoice_id, organisation_id, amount_tzs, method, provider_reference, recorded_by
    )
    VALUES (
        v_invoice.id,
        v_invoice.organisation_id,
        p_amount_tzs,
        v_method,
        NULLIF(btrim(COALESCE(p_provider_reference, '')), ''),
        auth.uid()
    )
    RETURNING id INTO v_payment_id;

    UPDATE public.billing_invoices
    SET status = 'PAID'
    WHERE id = v_invoice.id;

    PERFORM public.renew_organisation_subscription(v_subscription.id);

    RETURN v_payment_id;
END;
$function$;

ALTER FUNCTION public.record_subscription_payment(UUID, NUMERIC, TEXT, TEXT)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.record_subscription_payment(UUID, NUMERIC, TEXT, TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.record_subscription_payment(UUID, NUMERIC, TEXT, TEXT)
TO authenticated;

CREATE OR REPLACE FUNCTION public.change_organisation_plan(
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

    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator permission required.'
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

ALTER FUNCTION public.change_organisation_plan(UUID, TEXT)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.change_organisation_plan(UUID, TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.change_organisation_plan(UUID, TEXT)
TO authenticated;

CREATE OR REPLACE FUNCTION public.review_organisation_join_request(
    p_request_id UUID,
    p_decision TEXT,
    p_role TEXT DEFAULT 'CREDIT_OFFICER'
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_admin_id UUID;
    v_request public.organisation_join_requests%ROWTYPE;
    v_plan_id TEXT;
    v_status TEXT;
    v_limit INTEGER;
    v_enabled BOOLEAN;
    v_staff_count INTEGER;
BEGIN
    v_admin_id := auth.uid();

    IF v_admin_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_decision IS NULL
       OR upper(btrim(p_decision)) NOT IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
    END IF;

    SELECT *
    INTO v_request
    FROM public.organisation_join_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Join request not found.';
    END IF;

    IF NOT public.has_org_role(
        v_request.organisation_id,
        ARRAY['ORG_ADMIN']::TEXT[]
    ) THEN
        RAISE EXCEPTION
            'Only an active organisation administrator can review requests.'
            USING ERRCODE = '42501';
    END IF;

    IF v_request.status <> 'PENDING' THEN
        RAISE EXCEPTION 'This request has already been reviewed.';
    END IF;

    IF upper(btrim(p_decision)) = 'REJECTED' THEN
        UPDATE public.organisation_join_requests
        SET
            status = 'REJECTED',
            reviewed_at = NOW(),
            reviewed_by = v_admin_id
        WHERE id = p_request_id;

        RETURN 'REJECTED';
    END IF;

    IF p_role IS NULL
       OR p_role NOT IN (
           'CREDIT_OFFICER',
           'LOAN_MANAGER',
           'AUDITOR'
       ) THEN
        RAISE EXCEPTION 'Invalid membership role.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.organisation_members
        WHERE organisation_id = v_request.organisation_id
          AND user_id = v_request.user_id
    ) THEN
        RAISE EXCEPTION
            'A membership already exists for this applicant.';
    END IF;

    INSERT INTO public.organisation_subscriptions (
        organisation_id, plan_id, status
    )
    VALUES (
        v_request.organisation_id, 'STARTER', 'TRIAL'
    )
    ON CONFLICT (organisation_id) DO NOTHING;

    SELECT plan_id, status
    INTO v_plan_id, v_status
    FROM public.organisation_subscriptions
    WHERE organisation_id = v_request.organisation_id
    FOR UPDATE;

    IF v_status NOT IN ('TRIAL', 'ACTIVE', 'PAST_DUE') THEN
        RAISE EXCEPTION 'This organisation subscription cannot add staff.';
    END IF;

    SELECT enabled, limit_value
    INTO v_enabled, v_limit
    FROM public.plan_entitlements
    WHERE plan_id = v_plan_id
      AND feature_key = 'staff_seats';

    SELECT COUNT(*)
    INTO v_staff_count
    FROM public.organisation_members
    WHERE organisation_id = v_request.organisation_id
      AND status = 'ACTIVE';

    IF v_enabled IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Staff seats are not included in the current plan.';
    END IF;

    IF v_limit IS NOT NULL AND v_staff_count >= v_limit THEN
        RAISE EXCEPTION 'The current subscription staff-seat limit has been reached.';
    END IF;

    INSERT INTO public.organisation_members (
        organisation_id,
        user_id,
        role,
        status
    )
    VALUES (
        v_request.organisation_id,
        v_request.user_id,
        p_role,
        'ACTIVE'
    );

    UPDATE public.organisation_join_requests
    SET
        status = 'APPROVED',
        reviewed_at = NOW(),
        reviewed_by = v_admin_id
    WHERE id = p_request_id;

    RETURN 'APPROVED';
END;
$function$;

ALTER FUNCTION public.review_organisation_join_request(UUID, TEXT, TEXT)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.review_organisation_join_request(UUID, TEXT, TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.review_organisation_join_request(UUID, TEXT, TEXT)
TO authenticated;

CREATE OR REPLACE FUNCTION public.update_organisation_farmer(
    p_farmer_id BIGINT,
    p_full_name TEXT,
    p_phone TEXT,
    p_email TEXT,
    p_region TEXT,
    p_district TEXT,
    p_village TEXT,
    p_farm_size_ha NUMERIC,
    p_primary_crop TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_org_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT organisation_id INTO v_org_id
    FROM public.farmers
    WHERE id = p_farmer_id
    FOR UPDATE;

    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'Farmer record not found.';
    END IF;

    IF NOT public.has_org_role(
        v_org_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to update farmers.'
            USING ERRCODE = '42501';
    END IF;

    IF p_full_name IS NULL OR length(btrim(p_full_name)) < 2 THEN
        RAISE EXCEPTION 'Farmer name is required.';
    END IF;

    IF p_farm_size_ha IS NULL OR p_farm_size_ha <= 0 THEN
        RAISE EXCEPTION 'Farm size must be greater than zero.';
    END IF;

    IF p_region IS NULL OR length(btrim(p_region)) = 0 THEN
        RAISE EXCEPTION 'Region is required.';
    END IF;

    IF p_primary_crop IS NULL OR length(btrim(p_primary_crop)) = 0 THEN
        RAISE EXCEPTION 'Primary crop is required.';
    END IF;

    UPDATE public.farmers
    SET
        full_name = btrim(p_full_name),
        phone = NULLIF(btrim(COALESCE(p_phone, '')), ''),
        email = NULLIF(btrim(COALESCE(p_email, '')), ''),
        region = btrim(p_region),
        district = NULLIF(btrim(COALESCE(p_district, '')), ''),
        village = NULLIF(btrim(COALESCE(p_village, '')), ''),
        farm_size_ha = p_farm_size_ha,
        primary_crop = btrim(p_primary_crop)
    WHERE id = p_farmer_id
      AND organisation_id = v_org_id;

    PERFORM public.write_audit_event(
        'FARMER_UPDATED',
        'farmers',
        p_farmer_id::TEXT,
        'Organisation farmer record updated.',
        v_org_id,
        NULL
    );
END;
$function$;

ALTER FUNCTION public.update_organisation_farmer(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.update_organisation_farmer(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.update_organisation_farmer(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT)
TO authenticated;

CREATE OR REPLACE FUNCTION
public.enforce_new_loan_application_pending_review()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
DECLARE
    v_status TEXT;
BEGIN
    NEW.workflow_status := 'PENDING_REVIEW';
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.review_comment := NULL;

    IF NEW.farmer_id IS NULL THEN
        RAISE EXCEPTION 'A verified farmer record is required.';
    END IF;

    SELECT status
    INTO v_status
    FROM public.farmers
    WHERE id = NEW.farmer_id
      AND organisation_id = NEW.organisation_id;

    IF v_status IS DISTINCT FROM 'Active' THEN
        RAISE EXCEPTION 'Only verified active farmers can be used in new loan applications.';
    END IF;

    RETURN NEW;
END;
$function$;

ALTER FUNCTION
public.enforce_new_loan_application_pending_review()
OWNER TO postgres;

REVOKE ALL ON FUNCTION
public.enforce_new_loan_application_pending_review()
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_explainable_risk_assessment(
    p_organisation_id UUID,
    p_farmer_id BIGINT,
    p_application_id INTEGER,
    p_score NUMERIC,
    p_recommendation TEXT,
    p_factors JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_id UUID;
    v_farmer_org UUID;
    v_application_org UUID;
    v_application_farmer BIGINT;
    v_factor JSONB;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to record risk assessments.'
            USING ERRCODE = '42501';
    END IF;

    SELECT organisation_id
    INTO v_farmer_org
    FROM public.farmers
    WHERE id = p_farmer_id;

    IF v_farmer_org IS DISTINCT FROM p_organisation_id THEN
        RAISE EXCEPTION 'Farmer record not found in this organisation.';
    END IF;

    IF p_score IS NULL OR p_score < 0 OR p_score > 100 THEN
        RAISE EXCEPTION 'Risk score must be between 0 and 100.';
    END IF;

    IF p_recommendation IS NULL
       OR p_recommendation NOT IN (
            'Suitable for officer review',
            'Further human review required'
       ) THEN
        RAISE EXCEPTION 'Invalid risk recommendation.';
    END IF;

    IF p_factors IS NULL
       OR jsonb_typeof(p_factors) <> 'array'
       OR jsonb_array_length(p_factors) > 20 THEN
        RAISE EXCEPTION 'Risk factors must be a JSON array of at most 20 items.';
    END IF;

    FOR v_factor IN SELECT value FROM jsonb_array_elements(p_factors)
    LOOP
        IF jsonb_typeof(v_factor) <> 'object'
           OR COALESCE(v_factor->>'key', '') = ''
           OR COALESCE(v_factor->>'label', '') = ''
           OR COALESCE(v_factor->>'detail', '') = ''
           OR COALESCE(v_factor->>'impact', '') NOT IN ('positive', 'negative', 'neutral') THEN
            RAISE EXCEPTION 'Invalid risk factor structure.';
        END IF;
    END LOOP;

    IF p_application_id IS NOT NULL THEN
        SELECT organisation_id, farmer_id
        INTO v_application_org, v_application_farmer
        FROM public.loan_applications
        WHERE id = p_application_id;

        IF v_application_org IS DISTINCT FROM p_organisation_id
           OR v_application_farmer IS DISTINCT FROM p_farmer_id THEN
            RAISE EXCEPTION 'The application does not belong to this farmer and organisation.';
        END IF;
    END IF;

    INSERT INTO public.risk_assessments (
        organisation_id,
        farmer_id,
        application_id,
        score,
        recommendation,
        factors,
        created_by
    )
    VALUES (
        p_organisation_id,
        p_farmer_id,
        p_application_id,
        p_score,
        p_recommendation,
        p_factors,
        auth.uid()
    )
    RETURNING id INTO v_id;

    PERFORM public.write_audit_event(
        'RISK_ASSESSMENT_RECORDED',
        'risk_assessments',
        v_id::TEXT,
        'Explainable risk assessment recorded for officer review.',
        p_organisation_id,
        NULL
    );

    RETURN v_id;
END;
$function$;

ALTER FUNCTION public.record_explainable_risk_assessment(UUID, BIGINT, INTEGER, NUMERIC, TEXT, JSONB)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.record_explainable_risk_assessment(UUID, BIGINT, INTEGER, NUMERIC, TEXT, JSONB)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.record_explainable_risk_assessment(UUID, BIGINT, INTEGER, NUMERIC, TEXT, JSONB)
TO authenticated;

REVOKE ALL ON FUNCTION
public.create_organisation_for_current_user(text, text, text)
FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
