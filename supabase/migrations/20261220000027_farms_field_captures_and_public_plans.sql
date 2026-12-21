BEGIN;

-- Farmer-owned farm and production records, append-only field captures,
-- and a public plan catalogue. Prices already stored on subscription_plans
-- are returned as configured values. This migration does not set prices.

CREATE TABLE IF NOT EXISTS public.farmer_farms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_account_id UUID NOT NULL
        REFERENCES public.farmer_accounts(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(btrim(name)) >= 2),
    region TEXT,
    district TEXT,
    village TEXT,
    size_hectares NUMERIC CHECK (size_hectares IS NULL OR size_hectares > 0),
    latitude NUMERIC CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    longitude NUMERIC CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.farmer_farm_crops (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id UUID NOT NULL
        REFERENCES public.farmer_farms(id) ON DELETE CASCADE,
    farmer_account_id UUID NOT NULL
        REFERENCES public.farmer_accounts(id) ON DELETE CASCADE,
    crop TEXT NOT NULL CHECK (length(btrim(crop)) >= 2),
    season TEXT NOT NULL CHECK (length(btrim(season)) >= 2),
    planted_on DATE,
    harvested_on DATE,
    yield_kg NUMERIC CHECK (yield_kg IS NULL OR yield_kg >= 0),
    gross_revenue NUMERIC CHECK (gross_revenue IS NULL OR gross_revenue >= 0),
    production_expenses NUMERIC CHECK (production_expenses IS NULL OR production_expenses >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (harvested_on IS NULL OR planted_on IS NULL OR harvested_on >= planted_on)
);

CREATE TABLE IF NOT EXISTS public.field_captures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    recorded_by UUID NOT NULL,
    client_id TEXT NOT NULL CHECK (length(btrim(client_id)) >= 4),
    kind TEXT NOT NULL CHECK (kind IN ('farmer_note', 'field_visit')),
    payload JSONB NOT NULL DEFAULT '{}'::JSONB,
    captured_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organisation_id, client_id)
);

CREATE INDEX IF NOT EXISTS farmer_farms_account_idx
ON public.farmer_farms (farmer_account_id);

CREATE INDEX IF NOT EXISTS farmer_farm_crops_farm_idx
ON public.farmer_farm_crops (farm_id);

ALTER TABLE public.farmer_farms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farmer_farm_crops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_captures ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.farmer_farms, public.farmer_farm_crops, public.field_captures
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.farmer_farms, public.farmer_farm_crops, public.field_captures
TO authenticated;

DROP POLICY IF EXISTS farmer_farms_select_own ON public.farmer_farms;
CREATE POLICY farmer_farms_select_own
ON public.farmer_farms
FOR SELECT
TO authenticated
USING (farmer_account_id = public.current_farmer_account_id());

DROP POLICY IF EXISTS farmer_farm_crops_select_own ON public.farmer_farm_crops;
CREATE POLICY farmer_farm_crops_select_own
ON public.farmer_farm_crops
FOR SELECT
TO authenticated
USING (farmer_account_id = public.current_farmer_account_id());

DROP POLICY IF EXISTS field_captures_select_org ON public.field_captures;
CREATE POLICY field_captures_select_org
ON public.field_captures
FOR SELECT
TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE OR REPLACE FUNCTION public.register_own_farm(
    p_name TEXT,
    p_region TEXT,
    p_district TEXT,
    p_village TEXT,
    p_size_hectares NUMERIC,
    p_latitude NUMERIC,
    p_longitude NUMERIC
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_farm_id UUID;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_name IS NULL OR length(btrim(p_name)) < 2 THEN
        RAISE EXCEPTION 'Farm name is required.';
    END IF;

    INSERT INTO public.farmer_farms (
        farmer_account_id, name, region, district, village,
        size_hectares, latitude, longitude
    )
    VALUES (
        v_account_id,
        btrim(p_name),
        NULLIF(btrim(COALESCE(p_region, '')), ''),
        NULLIF(btrim(COALESCE(p_district, '')), ''),
        NULLIF(btrim(COALESCE(p_village, '')), ''),
        p_size_hectares,
        p_latitude,
        p_longitude
    )
    RETURNING id INTO v_farm_id;

    RETURN v_farm_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.add_own_farm_crop(
    p_farm_id UUID,
    p_crop TEXT,
    p_season TEXT,
    p_planted_on DATE,
    p_harvested_on DATE,
    p_yield_kg NUMERIC,
    p_gross_revenue NUMERIC,
    p_production_expenses NUMERIC
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_crop_id UUID;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.farmer_farms
        WHERE id = p_farm_id
          AND farmer_account_id = v_account_id
    ) THEN
        RAISE EXCEPTION 'Farm not found.'
            USING ERRCODE = '42501';
    END IF;

    IF p_crop IS NULL OR length(btrim(p_crop)) < 2 OR p_season IS NULL OR length(btrim(p_season)) < 2 THEN
        RAISE EXCEPTION 'Crop and season are required.';
    END IF;

    INSERT INTO public.farmer_farm_crops (
        farm_id, farmer_account_id, crop, season, planted_on, harvested_on,
        yield_kg, gross_revenue, production_expenses
    )
    VALUES (
        p_farm_id,
        v_account_id,
        btrim(p_crop),
        btrim(p_season),
        p_planted_on,
        p_harvested_on,
        p_yield_kg,
        p_gross_revenue,
        p_production_expenses
    )
    RETURNING id INTO v_crop_id;

    RETURN v_crop_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_authorised_farmer_farms(
    p_organisation_farmer_id BIGINT
)
RETURNS TABLE (
    farm_id UUID,
    name TEXT,
    region TEXT,
    district TEXT,
    village TEXT,
    size_hectares NUMERIC,
    latitude NUMERIC,
    longitude NUMERIC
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

    RETURN QUERY
    SELECT
        farm.id,
        farm.name,
        farm.region,
        farm.district,
        farm.village,
        farm.size_hectares,
        farm.latitude,
        farm.longitude
    FROM public.farmer_organisation_links link
    JOIN public.farmer_consents consent
      ON consent.link_id = link.id
     AND consent.scope = 'FARM_DETAILS'
     AND consent.revoked_at IS NULL
    JOIN public.farmer_farms farm
      ON farm.farmer_account_id = link.farmer_account_id
    WHERE link.organisation_farmer_id = p_organisation_farmer_id
      AND link.status = 'ACTIVE'
      AND public.has_active_org_membership(link.organisation_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_field_capture(
    p_organisation_id UUID,
    p_client_id TEXT,
    p_kind TEXT,
    p_payload JSONB,
    p_captured_at TIMESTAMPTZ
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_id UUID;
BEGIN
    IF auth.uid() IS NULL OR NOT public.has_active_org_membership(p_organisation_id) THEN
        RAISE EXCEPTION 'An active organisation membership is required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_kind NOT IN ('farmer_note', 'field_visit') THEN
        RAISE EXCEPTION 'Unsupported field capture type.';
    END IF;

    INSERT INTO public.field_captures (
        organisation_id, recorded_by, client_id, kind, payload, captured_at
    )
    VALUES (
        p_organisation_id,
        auth.uid(),
        btrim(p_client_id),
        p_kind,
        COALESCE(p_payload, '{}'::JSONB),
        COALESCE(p_captured_at, NOW())
    )
    ON CONFLICT (organisation_id, client_id) DO UPDATE
    SET client_id = public.field_captures.client_id
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_public_subscription_plans()
RETURNS TABLE (
    plan_id TEXT,
    name TEXT,
    currency TEXT,
    billing_interval TEXT,
    monthly_amount NUMERIC,
    annual_amount NUMERIC,
    trial_days INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
    SELECT
        plan.id,
        plan.name,
        plan.currency,
        plan.billing_interval,
        plan.monthly_amount_tzs::NUMERIC,
        plan.annual_amount,
        plan.trial_days
    FROM public.subscription_plans plan
    ORDER BY plan.id;
$function$;

ALTER FUNCTION public.register_own_farm(TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC) OWNER TO postgres;
ALTER FUNCTION public.add_own_farm_crop(UUID, TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, NUMERIC) OWNER TO postgres;
ALTER FUNCTION public.list_authorised_farmer_farms(BIGINT) OWNER TO postgres;
ALTER FUNCTION public.record_field_capture(UUID, TEXT, TEXT, JSONB, TIMESTAMPTZ) OWNER TO postgres;
ALTER FUNCTION public.list_public_subscription_plans() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.register_own_farm(TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.add_own_farm_crop(UUID, TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_authorised_farmer_farms(BIGINT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.record_field_capture(UUID, TEXT, TEXT, JSONB, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_public_subscription_plans() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.register_own_farm(TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_own_farm_crop(UUID, TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_authorised_farmer_farms(BIGINT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_field_capture(UUID, TEXT, TEXT, JSONB, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_public_subscription_plans() TO anon, authenticated;

COMMIT;
