BEGIN;

-- Idempotent farmer farm and crop captures for offline mobile sync.
-- A newer server crop record is not overwritten by an older device copy.

ALTER TABLE public.farmer_farms
    ADD COLUMN IF NOT EXISTS client_capture_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS farmer_farms_client_capture_uidx
ON public.farmer_farms (farmer_account_id, client_capture_id)
WHERE client_capture_id IS NOT NULL;

ALTER TABLE public.farmer_farm_crops
    ADD COLUMN IF NOT EXISTS client_capture_id TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS farmer_farm_crops_client_capture_uidx
ON public.farmer_farm_crops (farmer_account_id, client_capture_id)
WHERE client_capture_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.register_own_farm_capture(
    p_client_id TEXT,
    p_name TEXT,
    p_region TEXT,
    p_district TEXT,
    p_village TEXT,
    p_size_hectares NUMERIC,
    p_latitude NUMERIC,
    p_longitude NUMERIC,
    p_ward TEXT DEFAULT NULL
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

    IF p_client_id IS NULL OR length(btrim(p_client_id)) < 4 THEN
        RAISE EXCEPTION 'A client capture identifier is required.';
    END IF;

    SELECT id
    INTO v_farm_id
    FROM public.farmer_farms
    WHERE farmer_account_id = v_account_id
      AND client_capture_id = btrim(p_client_id);

    IF v_farm_id IS NOT NULL THEN
        RETURN v_farm_id;
    END IF;

    v_farm_id := public.register_own_farm(
        p_name,
        p_region,
        p_district,
        p_village,
        p_size_hectares,
        p_latitude,
        p_longitude
    );

    UPDATE public.farmer_farms
    SET client_capture_id = btrim(p_client_id),
        ward = NULLIF(btrim(COALESCE(p_ward, '')), ''),
        updated_at = NOW()
    WHERE id = v_farm_id
      AND farmer_account_id = v_account_id;

    RETURN v_farm_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.add_own_farm_crop_capture(
    p_client_id TEXT,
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

    IF p_client_id IS NULL OR length(btrim(p_client_id)) < 4 THEN
        RAISE EXCEPTION 'A client capture identifier is required.';
    END IF;

    SELECT id
    INTO v_crop_id
    FROM public.farmer_farm_crops
    WHERE farmer_account_id = v_account_id
      AND client_capture_id = btrim(p_client_id);

    IF v_crop_id IS NOT NULL THEN
        RETURN v_crop_id;
    END IF;

    v_crop_id := public.add_own_farm_crop(
        p_farm_id,
        p_crop,
        p_season,
        p_planted_on,
        p_harvested_on,
        p_yield_kg,
        p_gross_revenue,
        p_production_expenses
    );

    UPDATE public.farmer_farm_crops
    SET client_capture_id = btrim(p_client_id),
        updated_at = NOW()
    WHERE id = v_crop_id
      AND farmer_account_id = v_account_id;

    RETURN v_crop_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_own_crop_cycle_checked(
    p_crop_id UUID,
    p_planting_month INTEGER,
    p_expected_harvest_month INTEGER,
    p_expected_harvest_date DATE,
    p_expected_sale_date DATE,
    p_other_income NUMERIC,
    p_existing_obligations NUMERIC,
    p_date_basis TEXT,
    p_seen_updated_at TIMESTAMPTZ
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_updated_at TIMESTAMPTZ;
BEGIN
    IF public.current_farmer_account_id() IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT updated_at
    INTO v_updated_at
    FROM public.farmer_farm_crops
    WHERE id = p_crop_id
      AND farmer_account_id = public.current_farmer_account_id();

    IF v_updated_at IS NULL THEN
        RAISE EXCEPTION 'Crop record not found.'
            USING ERRCODE = '42501';
    END IF;

    IF p_seen_updated_at IS NOT NULL AND v_updated_at > p_seen_updated_at THEN
        RETURN 'CONFLICT';
    END IF;

    PERFORM public.save_own_crop_cycle(
        p_crop_id,
        p_planting_month,
        p_expected_harvest_month,
        p_expected_harvest_date,
        p_expected_sale_date,
        p_other_income,
        p_existing_obligations,
        p_date_basis
    );

    UPDATE public.farmer_farm_crops
    SET updated_at = NOW()
    WHERE id = p_crop_id
      AND farmer_account_id = public.current_farmer_account_id();

    RETURN 'SAVED';
END;
$function$;

ALTER FUNCTION public.register_own_farm_capture(TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT) OWNER TO postgres;
ALTER FUNCTION public.add_own_farm_crop_capture(TEXT, UUID, TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, NUMERIC) OWNER TO postgres;
ALTER FUNCTION public.save_own_crop_cycle_checked(UUID, INTEGER, INTEGER, DATE, DATE, NUMERIC, NUMERIC, TEXT, TIMESTAMPTZ) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.register_own_farm_capture(TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.add_own_farm_crop_capture(TEXT, UUID, TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_own_crop_cycle_checked(UUID, INTEGER, INTEGER, DATE, DATE, NUMERIC, NUMERIC, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.register_own_farm_capture(TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_own_farm_crop_capture(TEXT, UUID, TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_own_crop_cycle_checked(UUID, INTEGER, INTEGER, DATE, DATE, NUMERIC, NUMERIC, TEXT, TIMESTAMPTZ) TO authenticated;

COMMIT;
