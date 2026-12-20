BEGIN;

-- Forward-only hardening after the first-release review.
-- Prepared for review only. Do not apply without explicit approval.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- One pending join request per organisation remains allowed.
-- A user may request access to more than one organisation.
DROP INDEX IF EXISTS public.organisation_join_requests_one_pending_per_user;

CREATE UNIQUE INDEX IF NOT EXISTS organisation_join_requests_one_pending
ON public.organisation_join_requests (
    organisation_id,
    user_id
)
WHERE status = 'PENDING';

INSERT INTO public.organisation_subscriptions (organisation_id, plan_id, status)
SELECT id, 'STARTER', 'TRIAL'
FROM public.organisations
ON CONFLICT (organisation_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.review_organisation_application(
    p_application_id UUID,
    p_decision TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_admin_id UUID;
    v_application public.organisation_applications%ROWTYPE;
    v_organisation_id UUID;
    v_decision TEXT;
BEGIN
    v_admin_id := auth.uid();

    IF v_admin_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    v_decision := upper(btrim(p_decision));

    IF v_decision IS NULL
       OR v_decision NOT IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
    END IF;

    SELECT *
    INTO v_application
    FROM public.organisation_applications
    WHERE id = p_application_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation application not found.';
    END IF;

    IF v_application.status <> 'PENDING' THEN
        RAISE EXCEPTION 'This application has already been reviewed.';
    END IF;

    IF v_decision = 'REJECTED' THEN
        UPDATE public.organisation_applications
        SET
            status = 'REJECTED',
            reviewed_at = NOW(),
            reviewed_by = v_admin_id
        WHERE id = p_application_id;

        RETURN 'REJECTED';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.organisations
        WHERE slug = v_application.proposed_slug
    ) THEN
        RAISE EXCEPTION
            'The proposed organisation slug is no longer available.';
    END IF;

    INSERT INTO public.organisations (
        name,
        slug,
        country,
        status
    )
    VALUES (
        v_application.proposed_name,
        v_application.proposed_slug,
        v_application.proposed_country,
        'ACTIVE'
    )
    RETURNING id INTO v_organisation_id;

    INSERT INTO public.organisation_members (
        organisation_id,
        user_id,
        role,
        status
    )
    VALUES (
        v_organisation_id,
        v_application.applicant_user_id,
        'ORG_ADMIN',
        'ACTIVE'
    );

    INSERT INTO public.organisation_subscriptions (
        organisation_id,
        plan_id,
        status
    )
    VALUES (
        v_organisation_id,
        'STARTER',
        'TRIAL'
    )
    ON CONFLICT (organisation_id) DO NOTHING;

    UPDATE public.organisation_applications
    SET
        status = 'APPROVED',
        organisation_id = v_organisation_id,
        reviewed_at = NOW(),
        reviewed_by = v_admin_id
    WHERE id = p_application_id;

    RETURN 'APPROVED';
END;
$function$;

ALTER FUNCTION public.review_organisation_application(uuid, text)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.review_organisation_application(uuid, text)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.review_organisation_application(uuid, text)
TO authenticated;

CREATE OR REPLACE FUNCTION public.register_organisation_farmer(
    p_organisation_id UUID,
    p_full_name TEXT,
    p_phone TEXT,
    p_email TEXT,
    p_region TEXT,
    p_district TEXT,
    p_village TEXT,
    p_farm_size_ha NUMERIC,
    p_primary_crop TEXT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_farmer_id BIGINT;
    v_code TEXT;
    v_plan_id TEXT;
    v_status TEXT;
    v_limit INTEGER;
    v_enabled BOOLEAN;
    v_count INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to register farmers.'
            USING ERRCODE = '42501';
    END IF;

    IF p_full_name IS NULL OR length(btrim(p_full_name)) < 2 THEN
        RAISE EXCEPTION 'Farmer name is required.';
    END IF;

    IF p_farm_size_ha IS NULL OR p_farm_size_ha <= 0 THEN
        RAISE EXCEPTION 'Farm size must be greater than zero.';
    END IF;

    INSERT INTO public.organisation_subscriptions (
        organisation_id,
        plan_id,
        status
    )
    VALUES (
        p_organisation_id,
        'STARTER',
        'TRIAL'
    )
    ON CONFLICT (organisation_id) DO NOTHING;

    SELECT plan_id, status
    INTO v_plan_id, v_status
    FROM public.organisation_subscriptions
    WHERE organisation_id = p_organisation_id
    FOR UPDATE;

    IF v_plan_id IS NULL THEN
        RAISE EXCEPTION 'Organisation subscription not found.';
    END IF;

    IF v_status NOT IN ('TRIAL', 'ACTIVE', 'PAST_DUE') THEN
        RAISE EXCEPTION 'This organisation subscription cannot register farmers.';
    END IF;

    SELECT enabled, limit_value
    INTO v_enabled, v_limit
    FROM public.plan_entitlements
    WHERE plan_id = v_plan_id
      AND feature_key = 'farmer_records';

    IF v_enabled IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Farmer records are not included in the current plan.';
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM public.farmers
    WHERE organisation_id = p_organisation_id;

    IF v_limit IS NOT NULL AND v_count >= v_limit THEN
        RAISE EXCEPTION 'The current subscription farmer-record limit has been reached.';
    END IF;

    v_code := 'FMR-' || upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 8));

    INSERT INTO public.farmers (
        farmer_code,
        full_name,
        phone,
        email,
        region,
        district,
        village,
        farm_size_ha,
        primary_crop,
        status,
        organisation_id
    )
    VALUES (
        v_code,
        btrim(p_full_name),
        NULLIF(btrim(COALESCE(p_phone, '')), ''),
        NULLIF(btrim(COALESCE(p_email, '')), ''),
        p_region,
        p_district,
        p_village,
        p_farm_size_ha,
        p_primary_crop,
        'Pending',
        p_organisation_id
    )
    RETURNING id INTO v_farmer_id;

    PERFORM public.write_audit_event(
        'FARMER_REGISTERED',
        'farmers',
        v_farmer_id::TEXT,
        'Organisation farmer record created pending verification.',
        p_organisation_id,
        NULL
    );

    RETURN v_farmer_id;
END;
$function$;

ALTER FUNCTION public.register_organisation_farmer(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.register_organisation_farmer(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.register_organisation_farmer(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT)
TO authenticated;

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
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    v_decision := upper(btrim(p_decision));

    IF v_decision NOT IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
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

        RAISE EXCEPTION 'This invitation has expired.';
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

        RETURN 'REJECTED';
    END IF;

    IF p_scopes IS NULL OR array_length(p_scopes, 1) IS NULL THEN
        RAISE EXCEPTION 'At least one consent scope is required.';
    END IF;

    FOREACH v_scope IN ARRAY p_scopes LOOP
        IF v_scope NOT IN (
            'PROFILE',
            'FARM_DETAILS',
            'APPLICATION_STATUS',
            'REPAYMENT_HISTORY',
            'CREDIT_PASSPORT'
        ) THEN
            RAISE EXCEPTION 'Invalid consent scope.';
        END IF;
    END LOOP;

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

    FOREACH v_scope IN ARRAY p_scopes LOOP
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

    RETURN 'APPROVED';
END;
$function$;

ALTER FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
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
    v_payment_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_method NOT IN ('MANUAL_BANK', 'MOBILE_MONEY') THEN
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

    IF v_invoice.status <> 'OPEN' THEN
        RAISE EXCEPTION 'Only an open subscription invoice can be paid.';
    END IF;

    IF p_amount_tzs < v_invoice.amount_tzs THEN
        RAISE EXCEPTION 'Payment amount is less than the invoice amount.';
    END IF;

    INSERT INTO public.billing_payments (
        invoice_id, organisation_id, amount_tzs, method, provider_reference, recorded_by
    )
    VALUES (
        v_invoice.id,
        v_invoice.organisation_id,
        p_amount_tzs,
        p_method,
        NULLIF(btrim(COALESCE(p_provider_reference, '')), ''),
        auth.uid()
    )
    RETURNING id INTO v_payment_id;

    UPDATE public.billing_invoices
    SET status = 'PAID'
    WHERE id = v_invoice.id;

    UPDATE public.organisation_subscriptions
    SET
        status = 'ACTIVE',
        current_period_start = CURRENT_DATE,
        current_period_end = CURRENT_DATE + 30,
        updated_at = NOW()
    WHERE id = v_invoice.subscription_id;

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
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_plan_id NOT IN ('STARTER', 'PROFESSIONAL', 'ENTERPRISE') THEN
        RAISE EXCEPTION 'Invalid subscription plan.';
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

COMMIT;
