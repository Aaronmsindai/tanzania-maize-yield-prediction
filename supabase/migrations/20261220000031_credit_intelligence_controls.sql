BEGIN;

-- Follow-on controls for simulations, seasonal calendars, imports, and monitoring.
-- Imported rows stay separate from farmer master records.
-- Seasonal dates returned to lenders require farm-details consent.

CREATE TABLE IF NOT EXISTS public.external_data_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    mapping JSONB NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organisation_id, name)
);

ALTER TABLE public.external_data_mappings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.external_data_mappings FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.external_data_mappings TO authenticated;

CREATE POLICY external_data_mappings_select
ON public.external_data_mappings FOR SELECT TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE INDEX IF NOT EXISTS external_data_mappings_org_idx
    ON public.external_data_mappings (organisation_id, name);

CREATE OR REPLACE FUNCTION public.save_portfolio_simulation(
    p_organisation_id UUID,
    p_name TEXT,
    p_dataset_reference TEXT,
    p_assumptions JSONB,
    p_model_version TEXT,
    p_result JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_id UUID;
BEGIN
    IF NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to save portfolio simulations.'
            USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.portfolio_simulations (
        organisation_id, name, dataset_reference, assumptions, model_version, result, created_by
    )
    VALUES (
        p_organisation_id,
        btrim(p_name),
        btrim(p_dataset_reference),
        p_assumptions,
        btrim(p_model_version),
        p_result,
        auth.uid()
    )
    RETURNING id INTO v_id;

    PERFORM public.write_audit_event(
        'SAVE_PORTFOLIO_SIMULATION',
        'portfolio_simulation',
        v_id::TEXT,
        'Saved an illustrative portfolio simulation.',
        p_organisation_id,
        NULL
    );

    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_external_data_mapping(
    p_organisation_id UUID,
    p_name TEXT,
    p_mapping JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_id UUID;
BEGIN
    IF NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to save import mappings.'
            USING ERRCODE = '42501';
    END IF;

    IF p_mapping IS NULL OR jsonb_typeof(p_mapping) <> 'object' THEN
        RAISE EXCEPTION 'An import mapping must be an object.';
    END IF;

    INSERT INTO public.external_data_mappings (
        organisation_id, name, mapping, created_by
    )
    VALUES (
        p_organisation_id,
        btrim(p_name),
        p_mapping,
        auth.uid()
    )
    ON CONFLICT (organisation_id, name)
    DO UPDATE SET mapping = EXCLUDED.mapping
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_external_data_import(
    p_organisation_id UUID,
    p_source_organisation TEXT,
    p_source_system TEXT,
    p_file_name TEXT,
    p_legal_basis TEXT,
    p_consent_reference TEXT,
    p_records JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_source_id UUID;
    v_import_id UUID;
    v_record JSONB;
    v_external_id TEXT;
    v_record_id UUID;
BEGIN
    IF NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to import external farmer data.'
            USING ERRCODE = '42501';
    END IF;

    IF p_legal_basis IS NULL OR length(btrim(p_legal_basis)) < 3
       OR p_consent_reference IS NULL OR length(btrim(p_consent_reference)) < 3 THEN
        RAISE EXCEPTION 'External imports require a legal basis and a consent or authority reference.';
    END IF;

    IF p_records IS NULL OR jsonb_typeof(p_records) <> 'array' THEN
        RAISE EXCEPTION 'Import records must be a list.';
    END IF;

    IF jsonb_array_length(p_records) > 5000 THEN
        RAISE EXCEPTION 'An import can include at most 5000 records.';
    END IF;

    INSERT INTO public.external_data_sources (
        organisation_id, source_organisation, source_system, connection_status
    )
    VALUES (
        p_organisation_id,
        btrim(p_source_organisation),
        btrim(p_source_system),
        'FILE_IMPORT'
    )
    RETURNING id INTO v_source_id;

    INSERT INTO public.external_data_imports (
        organisation_id, source_id, file_name, legal_basis, consent_reference,
        row_count, imported_by
    )
    VALUES (
        p_organisation_id,
        v_source_id,
        btrim(p_file_name),
        btrim(p_legal_basis),
        btrim(p_consent_reference),
        jsonb_array_length(p_records),
        auth.uid()
    )
    RETURNING id INTO v_import_id;

    FOR v_record IN SELECT value FROM jsonb_array_elements(p_records)
    LOOP
        v_external_id := btrim(COALESCE(v_record->>'externalRecordId', ''));
        IF v_external_id = '' THEN
            RAISE EXCEPTION 'Each imported record needs an external record ID.';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.external_data_records
            WHERE organisation_id = p_organisation_id
              AND external_record_id = v_external_id
        ) THEN
            RAISE EXCEPTION 'Imported records cannot overwrite an existing external record.';
        END IF;

        INSERT INTO public.external_data_records (
            organisation_id, import_id, external_record_id, payload
        )
        VALUES (
            p_organisation_id, v_import_id, v_external_id, v_record
        )
        RETURNING id INTO v_record_id;

        INSERT INTO public.external_data_record_history (
            record_id, organisation_id, changed_by, previous_payload, new_payload
        )
        VALUES (
            v_record_id, p_organisation_id, auth.uid(), NULL, v_record
        );
    END LOOP;

    PERFORM public.write_audit_event(
        'IMPORT_EXTERNAL_DATA',
        'external_data_import',
        v_import_id::TEXT,
        'Imported external records without changing farmer master records.',
        p_organisation_id,
        NULL
    );

    RETURN v_import_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_monitoring_snapshot(
    p_organisation_id UUID,
    p_as_of_date DATE,
    p_metrics JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_id UUID;
BEGIN
    IF NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'AUDITOR']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to save a monitoring snapshot.'
            USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.portfolio_monitoring_snapshots (
        organisation_id, as_of_date, metrics, created_by
    )
    VALUES (
        p_organisation_id,
        p_as_of_date,
        p_metrics,
        auth.uid()
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_own_farm_ward(
    p_farm_id UUID,
    p_ward TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF public.current_farmer_account_id() IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.farmer_farms
    SET ward = NULLIF(btrim(COALESCE(p_ward, '')), ''),
        updated_at = NOW()
    WHERE id = p_farm_id
      AND farmer_account_id = public.current_farmer_account_id();

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Farm record not found.'
            USING ERRCODE = '42501';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_own_crop_cycles()
RETURNS TABLE (
    crop_id UUID,
    crop TEXT,
    season TEXT,
    region TEXT,
    district TEXT,
    ward TEXT,
    planting_month INTEGER,
    expected_harvest_month INTEGER,
    expected_harvest_date DATE,
    expected_sale_date DATE,
    gross_revenue NUMERIC,
    production_expenses NUMERIC,
    other_income NUMERIC,
    existing_obligations NUMERIC,
    date_basis TEXT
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
        crop.id,
        crop.crop,
        crop.season,
        farm.region,
        farm.district,
        farm.ward,
        crop.planting_month,
        crop.expected_harvest_month,
        crop.expected_harvest_date,
        crop.expected_sale_date,
        crop.gross_revenue,
        crop.production_expenses,
        crop.other_income,
        crop.existing_obligations,
        COALESCE(crop.date_basis, 'ESTIMATED')
    FROM public.farmer_farm_crops crop
    JOIN public.farmer_farms farm
      ON farm.id = crop.farm_id
    WHERE crop.farmer_account_id = public.current_farmer_account_id()
    ORDER BY crop.created_at DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_authorised_crop_cycles(
    p_organisation_farmer_id BIGINT
)
RETURNS TABLE (
    crop_id UUID,
    farm_name TEXT,
    crop TEXT,
    season TEXT,
    region TEXT,
    district TEXT,
    ward TEXT,
    planting_month INTEGER,
    expected_harvest_month INTEGER,
    expected_harvest_date DATE,
    expected_sale_date DATE,
    gross_revenue NUMERIC,
    production_expenses NUMERIC,
    other_income NUMERIC,
    existing_obligations NUMERIC,
    date_basis TEXT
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
        crop.id,
        farm.name,
        crop.crop,
        crop.season,
        farm.region,
        farm.district,
        farm.ward,
        crop.planting_month,
        crop.expected_harvest_month,
        crop.expected_harvest_date,
        crop.expected_sale_date,
        crop.gross_revenue,
        crop.production_expenses,
        crop.other_income,
        crop.existing_obligations,
        COALESCE(crop.date_basis, 'ESTIMATED')
    FROM public.farmer_organisation_links link
    JOIN public.farmer_consents consent
      ON consent.link_id = link.id
     AND consent.scope = 'FARM_DETAILS'
     AND consent.revoked_at IS NULL
    JOIN public.farmer_farms farm
      ON farm.farmer_account_id = link.farmer_account_id
    JOIN public.farmer_farm_crops crop
      ON crop.farm_id = farm.id
    WHERE link.organisation_farmer_id = p_organisation_farmer_id
      AND link.status = 'ACTIVE'
      AND public.has_active_org_membership(link.organisation_id);
END;
$function$;

ALTER FUNCTION public.save_portfolio_simulation(UUID, TEXT, TEXT, JSONB, TEXT, JSONB) OWNER TO postgres;
ALTER FUNCTION public.save_external_data_mapping(UUID, TEXT, JSONB) OWNER TO postgres;
ALTER FUNCTION public.save_external_data_import(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) OWNER TO postgres;
ALTER FUNCTION public.save_monitoring_snapshot(UUID, DATE, JSONB) OWNER TO postgres;
ALTER FUNCTION public.save_own_farm_ward(UUID, TEXT) OWNER TO postgres;
ALTER FUNCTION public.get_own_crop_cycles() OWNER TO postgres;
ALTER FUNCTION public.list_authorised_crop_cycles(BIGINT) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.save_portfolio_simulation(UUID, TEXT, TEXT, JSONB, TEXT, JSONB) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_external_data_mapping(UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_external_data_import(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_monitoring_snapshot(UUID, DATE, JSONB) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_own_farm_ward(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_own_crop_cycles() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_authorised_crop_cycles(BIGINT) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.save_portfolio_simulation(UUID, TEXT, TEXT, JSONB, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_external_data_mapping(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_external_data_import(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_monitoring_snapshot(UUID, DATE, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_own_farm_ward(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_own_crop_cycles() TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_authorised_crop_cycles(BIGINT) TO authenticated;

COMMIT;
