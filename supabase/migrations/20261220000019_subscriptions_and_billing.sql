BEGIN;

-- SaaS billing is separate from agricultural loan repayments.

CREATE TABLE public.subscription_plans (
    id TEXT PRIMARY KEY
        CHECK (id IN ('STARTER', 'PROFESSIONAL', 'ENTERPRISE')),
    name TEXT NOT NULL,
    monthly_amount_tzs NUMERIC NOT NULL CHECK (monthly_amount_tzs >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE public.plan_entitlements (
    plan_id TEXT NOT NULL REFERENCES public.subscription_plans(id),
    feature_key TEXT NOT NULL,
    limit_value INTEGER,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (plan_id, feature_key)
);

CREATE TABLE public.organisation_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL UNIQUE
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL REFERENCES public.subscription_plans(id),
    status TEXT NOT NULL DEFAULT 'TRIAL'
        CHECK (status IN ('TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED')),
    current_period_start DATE NOT NULL DEFAULT CURRENT_DATE,
    current_period_end DATE NOT NULL DEFAULT (CURRENT_DATE + 30),
    grace_until DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.billing_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    subscription_id UUID NOT NULL
        REFERENCES public.organisation_subscriptions(id) ON DELETE CASCADE,
    amount_tzs NUMERIC NOT NULL CHECK (amount_tzs >= 0),
    status TEXT NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'PAID', 'VOID')),
    due_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.billing_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL
        REFERENCES public.billing_invoices(id) ON DELETE RESTRICT,
    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    amount_tzs NUMERIC NOT NULL CHECK (amount_tzs > 0),
    method TEXT NOT NULL
        CHECK (method IN ('MANUAL_BANK', 'MOBILE_MONEY')),
    provider_reference TEXT,
    recorded_by UUID NOT NULL REFERENCES auth.users(id),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.subscription_plans (id, name, monthly_amount_tzs)
VALUES
    ('STARTER', 'Starter', 0),
    ('PROFESSIONAL', 'Professional', 150000),
    ('ENTERPRISE', 'Enterprise', 450000);

INSERT INTO public.plan_entitlements (plan_id, feature_key, limit_value, enabled)
VALUES
    ('STARTER', 'staff_seats', 3, TRUE),
    ('STARTER', 'farmer_records', 200, TRUE),
    ('STARTER', 'farmer_portal', 1, TRUE),
    ('PROFESSIONAL', 'staff_seats', 15, TRUE),
    ('PROFESSIONAL', 'farmer_records', 2000, TRUE),
    ('PROFESSIONAL', 'farmer_portal', 1, TRUE),
    ('ENTERPRISE', 'staff_seats', NULL, TRUE),
    ('ENTERPRISE', 'farmer_records', NULL, TRUE),
    ('ENTERPRISE', 'farmer_portal', 1, TRUE);

INSERT INTO public.organisation_subscriptions (organisation_id, plan_id, status)
SELECT id, 'STARTER', 'TRIAL'
FROM public.organisations
ON CONFLICT (organisation_id) DO NOTHING;

ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_payments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
    public.subscription_plans,
    public.plan_entitlements,
    public.organisation_subscriptions,
    public.billing_invoices,
    public.billing_payments
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON
    public.subscription_plans,
    public.plan_entitlements,
    public.organisation_subscriptions,
    public.billing_invoices,
    public.billing_payments
TO authenticated;

CREATE POLICY subscription_plans_select
ON public.subscription_plans FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY plan_entitlements_select
ON public.plan_entitlements FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY organisation_subscriptions_select
ON public.organisation_subscriptions FOR SELECT TO authenticated
USING (
    public.has_active_org_membership(organisation_id)
    OR public.is_platform_admin()
);

CREATE POLICY billing_invoices_select
ON public.billing_invoices FOR SELECT TO authenticated
USING (
    public.has_org_role(organisation_id, ARRAY['ORG_ADMIN']::TEXT[])
    OR public.is_platform_admin()
);

CREATE POLICY billing_payments_select
ON public.billing_payments FOR SELECT TO authenticated
USING (
    public.has_org_role(organisation_id, ARRAY['ORG_ADMIN']::TEXT[])
    OR public.is_platform_admin()
);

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

    SELECT * INTO v_invoice
    FROM public.billing_invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice not found.';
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
    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_subscription
    FROM public.organisation_subscriptions
    WHERE organisation_id = p_organisation_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation subscription not found.';
    END IF;

    SELECT monthly_amount_tzs INTO v_amount
    FROM public.subscription_plans
    WHERE id = v_subscription.plan_id;

    INSERT INTO public.billing_invoices (
        organisation_id, subscription_id, amount_tzs, due_date
    )
    VALUES (
        p_organisation_id,
        v_subscription.id,
        v_amount,
        CURRENT_DATE + 14
    )
    RETURNING id INTO v_invoice_id;

    RETURN v_invoice_id;
END;
$function$;

ALTER FUNCTION public.create_subscription_invoice(UUID)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.create_subscription_invoice(UUID)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_subscription_invoice(UUID)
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
    IF NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator permission required.'
            USING ERRCODE = '42501';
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
