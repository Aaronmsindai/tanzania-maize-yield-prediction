BEGIN;

-- Portfolio simulation, seasonal alignment, external imports, and monitoring support.
-- Simulations are illustrative assumption results. They are not guaranteed profit forecasts.
-- Seasonal dates are estimates unless a lender or farmer records them.
-- External imports never overwrite farmer records.

ALTER TABLE public.farmer_farms
    ADD COLUMN IF NOT EXISTS ward TEXT;

ALTER TABLE public.farmer_farm_crops
    ADD COLUMN IF NOT EXISTS planting_month INTEGER
        CHECK (planting_month IS NULL OR planting_month BETWEEN 1 AND 12),
    ADD COLUMN IF NOT EXISTS expected_harvest_month INTEGER
        CHECK (expected_harvest_month IS NULL OR expected_harvest_month BETWEEN 1 AND 12),
    ADD COLUMN IF NOT EXISTS expected_harvest_date DATE,
    ADD COLUMN IF NOT EXISTS expected_sale_date DATE,
    ADD COLUMN IF NOT EXISTS other_income NUMERIC
        CHECK (other_income IS NULL OR other_income >= 0),
    ADD COLUMN IF NOT EXISTS existing_obligations NUMERIC
        CHECK (existing_obligations IS NULL OR existing_obligations >= 0),
    ADD COLUMN IF NOT EXISTS date_basis TEXT
        CHECK (date_basis IS NULL OR date_basis IN ('ESTIMATED', 'RECORDED'));

CREATE TABLE IF NOT EXISTS public.crop_catalogue (
    crop_name TEXT PRIMARY KEY,
    swahili_name TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO public.crop_catalogue (crop_name, swahili_name)
VALUES
    ('Maize', 'Mahindi'),
    ('Rice', 'Mpunga'),
    ('Beans', 'Maharage'),
    ('Sunflower', 'Alizeti'),
    ('Cassava', 'Muhogo'),
    ('Coffee', 'Kahawa'),
    ('Cotton', 'Pamba')
ON CONFLICT (crop_name) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.location_catalogue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    region TEXT NOT NULL,
    district TEXT,
    ward TEXT,
    village TEXT,
    source_note TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seasonal_crop_calendars (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    crop TEXT NOT NULL,
    region TEXT NOT NULL,
    district TEXT,
    planting_month INTEGER CHECK (planting_month IS NULL OR planting_month BETWEEN 1 AND 12),
    harvest_month INTEGER CHECK (harvest_month IS NULL OR harvest_month BETWEEN 1 AND 12),
    date_basis TEXT NOT NULL DEFAULT 'ESTIMATED'
        CHECK (date_basis IN ('ESTIMATED', 'RECORDED')),
    source_note TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.loan_repayment_alignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    application_id INTEGER REFERENCES public.loan_applications(id) ON DELETE CASCADE,
    loan_id BIGINT REFERENCES public.loans(id) ON DELETE CASCADE,
    structure TEXT NOT NULL
        CHECK (structure IN (
            'MONTHLY',
            'SEASONAL_LUMP_SUM',
            'GRACE_UNTIL_HARVEST',
            'AFTER_SALE',
            'MULTI_HARVEST',
            'CUSTOM'
        )),
    assessment JSONB NOT NULL,
    proposed_schedule JSONB NOT NULL DEFAULT '[]'::JSONB,
    applied_to_loan BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.portfolio_simulations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    dataset_reference TEXT NOT NULL,
    assumptions JSONB NOT NULL,
    model_version TEXT NOT NULL,
    result JSONB NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.external_data_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    source_organisation TEXT NOT NULL,
    source_system TEXT NOT NULL,
    connection_status TEXT NOT NULL DEFAULT 'NOT_CONNECTED'
        CHECK (connection_status IN ('NOT_CONNECTED', 'FILE_IMPORT')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.external_data_imports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    source_id UUID REFERENCES public.external_data_sources(id),
    file_name TEXT NOT NULL,
    legal_basis TEXT NOT NULL,
    consent_reference TEXT NOT NULL,
    row_count INTEGER NOT NULL CHECK (row_count >= 0),
    error_count INTEGER NOT NULL DEFAULT 0,
    imported_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.external_data_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    import_id UUID NOT NULL REFERENCES public.external_data_imports(id) ON DELETE CASCADE,
    external_record_id TEXT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organisation_id, external_record_id)
);

CREATE TABLE IF NOT EXISTS public.external_data_record_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    record_id UUID NOT NULL REFERENCES public.external_data_records(id) ON DELETE CASCADE,
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    changed_by UUID NOT NULL,
    previous_payload JSONB,
    new_payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.portfolio_monitoring_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    as_of_date DATE NOT NULL,
    metrics JSONB NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.crop_catalogue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.location_catalogue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasonal_crop_calendars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_repayment_alignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_simulations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_data_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_data_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_data_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_data_record_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_monitoring_snapshots ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
    public.crop_catalogue,
    public.location_catalogue,
    public.seasonal_crop_calendars,
    public.loan_repayment_alignments,
    public.portfolio_simulations,
    public.external_data_sources,
    public.external_data_imports,
    public.external_data_records,
    public.external_data_record_history,
    public.portfolio_monitoring_snapshots
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON
    public.crop_catalogue,
    public.location_catalogue,
    public.seasonal_crop_calendars,
    public.loan_repayment_alignments,
    public.portfolio_simulations,
    public.external_data_sources,
    public.external_data_imports,
    public.external_data_records,
    public.external_data_record_history,
    public.portfolio_monitoring_snapshots
TO authenticated;

CREATE POLICY crop_catalogue_select
ON public.crop_catalogue FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY location_catalogue_select
ON public.location_catalogue FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY seasonal_crop_calendars_select
ON public.seasonal_crop_calendars FOR SELECT TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE POLICY loan_repayment_alignments_select
ON public.loan_repayment_alignments FOR SELECT TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE POLICY portfolio_simulations_select
ON public.portfolio_simulations FOR SELECT TO authenticated
USING (
    public.has_org_role(
        organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'AUDITOR']::TEXT[]
    )
);

CREATE POLICY external_data_sources_select
ON public.external_data_sources FOR SELECT TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE POLICY external_data_imports_select
ON public.external_data_imports FOR SELECT TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE POLICY external_data_records_select
ON public.external_data_records FOR SELECT TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE POLICY external_data_record_history_select
ON public.external_data_record_history FOR SELECT TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE POLICY portfolio_monitoring_snapshots_select
ON public.portfolio_monitoring_snapshots FOR SELECT TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE INDEX IF NOT EXISTS portfolio_simulations_org_created_idx
    ON public.portfolio_simulations (organisation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS external_data_records_org_idx
    ON public.external_data_records (organisation_id, external_record_id);
CREATE INDEX IF NOT EXISTS seasonal_crop_calendars_org_idx
    ON public.seasonal_crop_calendars (organisation_id, region, crop);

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
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER']::TEXT[]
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

CREATE OR REPLACE FUNCTION public.save_seasonal_calendar(
    p_organisation_id UUID,
    p_crop TEXT,
    p_region TEXT,
    p_district TEXT,
    p_planting_month INTEGER,
    p_harvest_month INTEGER,
    p_source_note TEXT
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
        RAISE EXCEPTION 'You are not authorised to save seasonal calendars.'
            USING ERRCODE = '42501';
    END IF;

    IF p_source_note IS NULL OR length(btrim(p_source_note)) < 3 THEN
        RAISE EXCEPTION 'Record the source of this seasonal calendar.';
    END IF;

    INSERT INTO public.seasonal_crop_calendars (
        organisation_id, crop, region, district, planting_month, harvest_month,
        date_basis, source_note, created_by
    )
    VALUES (
        p_organisation_id,
        btrim(p_crop),
        btrim(p_region),
        NULLIF(btrim(COALESCE(p_district, '')), ''),
        p_planting_month,
        p_harvest_month,
        'ESTIMATED',
        btrim(p_source_note),
        auth.uid()
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_repayment_alignment(
    p_organisation_id UUID,
    p_application_id INTEGER,
    p_structure TEXT,
    p_assessment JSONB,
    p_proposed_schedule JSONB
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
        RAISE EXCEPTION 'You are not authorised to save repayment alignment.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.loan_applications
        WHERE id = p_application_id
          AND organisation_id = p_organisation_id
    ) THEN
        RAISE EXCEPTION 'Application not found.';
    END IF;

    INSERT INTO public.loan_repayment_alignments (
        organisation_id, application_id, structure, assessment, proposed_schedule, created_by
    )
    VALUES (
        p_organisation_id,
        p_application_id,
        p_structure,
        p_assessment,
        COALESCE(p_proposed_schedule, '[]'::JSONB),
        auth.uid()
    )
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

CREATE OR REPLACE FUNCTION public.save_own_crop_cycle(
    p_crop_id UUID,
    p_planting_month INTEGER,
    p_expected_harvest_month INTEGER,
    p_expected_harvest_date DATE,
    p_expected_sale_date DATE,
    p_other_income NUMERIC,
    p_existing_obligations NUMERIC,
    p_date_basis TEXT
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

    UPDATE public.farmer_farm_crops
    SET planting_month = p_planting_month,
        expected_harvest_month = p_expected_harvest_month,
        expected_harvest_date = p_expected_harvest_date,
        expected_sale_date = p_expected_sale_date,
        other_income = p_other_income,
        existing_obligations = p_existing_obligations,
        date_basis = COALESCE(p_date_basis, 'ESTIMATED')
    WHERE id = p_crop_id
      AND farmer_account_id = public.current_farmer_account_id();

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Crop record not found.'
            USING ERRCODE = '42501';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_farmer_repayment_alignment()
RETURNS TABLE (
    loan_id BIGINT,
    organisation_name TEXT,
    due_date DATE,
    amount_due NUMERIC,
    amount_paid NUMERIC,
    status TEXT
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
        organisation.name,
        schedule.due_date,
        schedule.amount_due::NUMERIC,
        schedule.amount_paid::NUMERIC,
        schedule.status
    FROM public.farmer_organisation_links link
    JOIN public.farmer_consents consent
      ON consent.link_id = link.id
     AND consent.scope = 'REPAYMENT_HISTORY'
     AND consent.revoked_at IS NULL
    JOIN public.loans loan
      ON loan.organisation_id = link.organisation_id
     AND loan.farmer_id = link.organisation_farmer_id
    JOIN public.repayment_schedule schedule
      ON schedule.loan_id = loan.id
    JOIN public.organisations organisation
      ON organisation.id = link.organisation_id
    WHERE link.farmer_account_id = public.current_farmer_account_id()
      AND link.status = 'ACTIVE'
    ORDER BY schedule.due_date;
END;
$function$;

ALTER FUNCTION public.save_portfolio_simulation(UUID, TEXT, TEXT, JSONB, TEXT, JSONB) OWNER TO postgres;
ALTER FUNCTION public.save_seasonal_calendar(UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT) OWNER TO postgres;
ALTER FUNCTION public.save_repayment_alignment(UUID, INTEGER, TEXT, JSONB, JSONB) OWNER TO postgres;
ALTER FUNCTION public.save_external_data_import(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) OWNER TO postgres;
ALTER FUNCTION public.save_own_crop_cycle(UUID, INTEGER, INTEGER, DATE, DATE, NUMERIC, NUMERIC, TEXT) OWNER TO postgres;
ALTER FUNCTION public.get_farmer_repayment_alignment() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.save_portfolio_simulation(UUID, TEXT, TEXT, JSONB, TEXT, JSONB) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_seasonal_calendar(UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_repayment_alignment(UUID, INTEGER, TEXT, JSONB, JSONB) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_external_data_import(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_own_crop_cycle(UUID, INTEGER, INTEGER, DATE, DATE, NUMERIC, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_farmer_repayment_alignment() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.save_portfolio_simulation(UUID, TEXT, TEXT, JSONB, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_seasonal_calendar(UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_repayment_alignment(UUID, INTEGER, TEXT, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_external_data_import(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_own_crop_cycle(UUID, INTEGER, INTEGER, DATE, DATE, NUMERIC, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_farmer_repayment_alignment() TO authenticated;

COMMIT;
