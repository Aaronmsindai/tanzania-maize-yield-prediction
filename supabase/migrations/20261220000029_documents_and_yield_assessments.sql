BEGIN;

-- Application documents and maize yield-class assessments.
-- Yield probability is not a repayment probability and is not shown to farmers.
-- This migration does not mark any payment as successful.

CREATE OR REPLACE FUNCTION public.list_public_plan_catalogue()
RETURNS TABLE (
    plan_id TEXT,
    name TEXT,
    currency TEXT,
    billing_interval TEXT,
    monthly_amount NUMERIC,
    annual_amount NUMERIC,
    trial_days INTEGER,
    staff_seats INTEGER,
    farmer_records INTEGER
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
        plan.trial_days,
        staff.limit_value,
        farmers.limit_value
    FROM public.subscription_plans plan
    LEFT JOIN public.plan_entitlements staff
      ON staff.plan_id = plan.id
     AND staff.feature_key = 'staff_seats'
    LEFT JOIN public.plan_entitlements farmers
      ON farmers.plan_id = plan.id
     AND farmers.feature_key = 'farmer_records'
    ORDER BY
        CASE plan.id
            WHEN 'STARTER' THEN 1
            WHEN 'PROFESSIONAL' THEN 2
            ELSE 3
        END;
$function$;

CREATE TABLE IF NOT EXISTS public.application_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    application_id INTEGER NOT NULL
        REFERENCES public.loan_applications(id) ON DELETE CASCADE,
    uploaded_by UUID NOT NULL,
    document_type TEXT NOT NULL
        CHECK (document_type IN ('NATIONAL_ID', 'FARM_RECORD', 'HARVEST_RECORD', 'OTHER')),
    file_name TEXT NOT NULL CHECK (length(btrim(file_name)) BETWEEN 1 AND 180),
    mime_type TEXT NOT NULL
        CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
    byte_size INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= 5242880),
    storage_path TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.yield_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    application_id INTEGER NOT NULL
        REFERENCES public.loan_applications(id) ON DELETE CASCADE,
    ag_year_start INTEGER NOT NULL,
    reported_area_ha NUMERIC NOT NULL CHECK (reported_area_ha > 0),
    gps_lat NUMERIC NOT NULL CHECK (gps_lat BETWEEN -90 AND 90),
    gps_lon NUMERIC NOT NULL CHECK (gps_lon BETWEEN -180 AND 180),
    l1_gid TEXT NOT NULL,
    l2_gid TEXT NOT NULL,
    l3_gid TEXT NOT NULL,
    high_yield_probability NUMERIC NOT NULL
        CHECK (high_yield_probability >= 0 AND high_yield_probability <= 1),
    model_version TEXT NOT NULL,
    training_source TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.application_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yield_assessments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.application_documents, public.yield_assessments
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.application_documents, public.yield_assessments
TO authenticated;

CREATE POLICY application_documents_select
ON public.application_documents
FOR SELECT
TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE POLICY yield_assessments_select
ON public.yield_assessments
FOR SELECT
TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE OR REPLACE FUNCTION public.farmer_owns_application(p_application_id INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.loan_applications application
        JOIN public.farmer_organisation_links link
          ON link.organisation_id = application.organisation_id
         AND link.organisation_farmer_id = application.farmer_id
        WHERE application.id = p_application_id
          AND link.farmer_account_id = public.current_farmer_account_id()
          AND link.status = 'ACTIVE'
    );
$function$;

CREATE OR REPLACE FUNCTION public.can_write_application_document(p_application_id INTEGER)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_organisation_id UUID;
BEGIN
    SELECT organisation_id
    INTO v_organisation_id
    FROM public.loan_applications
    WHERE id = p_application_id;

    IF v_organisation_id IS NULL THEN
        RETURN FALSE;
    END IF;

    IF public.farmer_owns_application(p_application_id) THEN
        RETURN TRUE;
    END IF;

    RETURN public.has_org_role(
        v_organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER']::TEXT[]
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_my_uploadable_applications()
RETURNS TABLE (
    application_id INTEGER,
    organisation_id UUID,
    organisation_name TEXT,
    workflow_status TEXT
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
        application.workflow_status
    FROM public.farmer_organisation_links link
    JOIN public.loan_applications application
      ON application.organisation_id = link.organisation_id
     AND application.farmer_id = link.organisation_farmer_id
    JOIN public.organisations organisation
      ON organisation.id = link.organisation_id
    WHERE link.farmer_account_id = public.current_farmer_account_id()
      AND link.status = 'ACTIVE'
    ORDER BY application.id DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.register_application_document(
    p_application_id INTEGER,
    p_document_type TEXT,
    p_file_name TEXT,
    p_mime_type TEXT,
    p_byte_size INTEGER,
    p_storage_path TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_organisation_id UUID;
    v_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.can_write_application_document(p_application_id) THEN
        RAISE EXCEPTION 'You are not authorised to attach documents to this application.'
            USING ERRCODE = '42501';
    END IF;

    SELECT organisation_id
    INTO v_organisation_id
    FROM public.loan_applications
    WHERE id = p_application_id;

    IF p_storage_path IS NULL
       OR p_storage_path NOT LIKE (v_organisation_id::TEXT || '/' || p_application_id::TEXT || '/%')
       OR position('..' IN p_storage_path) > 0 THEN
        RAISE EXCEPTION 'The document storage path is not valid for this application.';
    END IF;

    INSERT INTO public.application_documents (
        organisation_id,
        application_id,
        uploaded_by,
        document_type,
        file_name,
        mime_type,
        byte_size,
        storage_path
    )
    VALUES (
        v_organisation_id,
        p_application_id,
        auth.uid(),
        p_document_type,
        btrim(p_file_name),
        p_mime_type,
        p_byte_size,
        p_storage_path
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_application_documents(p_application_id INTEGER)
RETURNS TABLE (
    document_id UUID,
    application_id INTEGER,
    document_type TEXT,
    file_name TEXT,
    mime_type TEXT,
    byte_size INTEGER,
    storage_path TEXT,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_organisation_id UUID;
BEGIN
    SELECT organisation_id
    INTO v_organisation_id
    FROM public.loan_applications
    WHERE id = p_application_id;

    IF v_organisation_id IS NULL THEN
        RAISE EXCEPTION 'Application not found.';
    END IF;

    IF NOT (
        public.has_active_org_membership(v_organisation_id)
        OR public.farmer_owns_application(p_application_id)
    ) THEN
        RAISE EXCEPTION 'You are not authorised to read these documents.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        document.id,
        document.application_id,
        document.document_type,
        document.file_name,
        document.mime_type,
        document.byte_size,
        document.storage_path,
        document.created_at
    FROM public.application_documents document
    WHERE document.application_id = p_application_id
    ORDER BY document.created_at DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_yield_assessment(
    p_application_id INTEGER,
    p_ag_year_start INTEGER,
    p_reported_area_ha NUMERIC,
    p_gps_lat NUMERIC,
    p_gps_lon NUMERIC,
    p_l1_gid TEXT,
    p_l2_gid TEXT,
    p_l3_gid TEXT,
    p_high_yield_probability NUMERIC,
    p_model_version TEXT,
    p_training_source TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_organisation_id UUID;
    v_id UUID;
BEGIN
    SELECT organisation_id
    INTO v_organisation_id
    FROM public.loan_applications
    WHERE id = p_application_id;

    IF v_organisation_id IS NULL THEN
        RAISE EXCEPTION 'Application not found.';
    END IF;

    IF NOT public.has_org_role(
        v_organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to record yield assessments.'
            USING ERRCODE = '42501';
    END IF;

    IF p_high_yield_probability IS NULL
       OR p_high_yield_probability < 0
       OR p_high_yield_probability > 1 THEN
        RAISE EXCEPTION 'Yield-class probability must be between 0 and 1.';
    END IF;

    INSERT INTO public.yield_assessments (
        organisation_id,
        application_id,
        ag_year_start,
        reported_area_ha,
        gps_lat,
        gps_lon,
        l1_gid,
        l2_gid,
        l3_gid,
        high_yield_probability,
        model_version,
        training_source,
        created_by
    )
    VALUES (
        v_organisation_id,
        p_application_id,
        p_ag_year_start,
        p_reported_area_ha,
        p_gps_lat,
        p_gps_lon,
        btrim(p_l1_gid),
        btrim(p_l2_gid),
        btrim(p_l3_gid),
        p_high_yield_probability,
        btrim(p_model_version),
        btrim(p_training_source),
        auth.uid()
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.can_read_application_storage(p_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_parts TEXT[];
    v_application_id INTEGER;
    v_organisation_id UUID;
BEGIN
    v_parts := string_to_array(p_name, '/');
    IF array_length(v_parts, 1) < 3 THEN
        RETURN FALSE;
    END IF;

    BEGIN
        v_application_id := v_parts[2]::INTEGER;
    EXCEPTION WHEN others THEN
        RETURN FALSE;
    END;

    SELECT organisation_id
    INTO v_organisation_id
    FROM public.loan_applications
    WHERE id = v_application_id;

    IF v_organisation_id IS NULL OR v_parts[1] <> v_organisation_id::TEXT THEN
        RETURN FALSE;
    END IF;

    RETURN public.has_active_org_membership(v_organisation_id)
        OR public.farmer_owns_application(v_application_id);
END;
$function$;

DO $storage$
BEGIN
    IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
        'application-documents',
        'application-documents',
        FALSE,
        5242880,
        ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
    )
    ON CONFLICT (id) DO NOTHING;

    DROP POLICY IF EXISTS application_documents_storage_select ON storage.objects;
    DROP POLICY IF EXISTS application_documents_storage_insert ON storage.objects;

    CREATE POLICY application_documents_storage_select
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'application-documents'
        AND public.can_read_application_storage(name)
    );

    CREATE POLICY application_documents_storage_insert
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'application-documents'
        AND public.can_write_application_document(
            NULLIF(split_part(name, '/', 2), '')::INTEGER
        )
        AND public.can_read_application_storage(name)
    );
END
$storage$;

ALTER FUNCTION public.list_public_plan_catalogue() OWNER TO postgres;
ALTER FUNCTION public.farmer_owns_application(INTEGER) OWNER TO postgres;
ALTER FUNCTION public.can_write_application_document(INTEGER) OWNER TO postgres;
ALTER FUNCTION public.list_my_uploadable_applications() OWNER TO postgres;
ALTER FUNCTION public.register_application_document(INTEGER, TEXT, TEXT, TEXT, INTEGER, TEXT) OWNER TO postgres;
ALTER FUNCTION public.list_application_documents(INTEGER) OWNER TO postgres;
ALTER FUNCTION public.record_yield_assessment(INTEGER, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) OWNER TO postgres;
ALTER FUNCTION public.can_read_application_storage(TEXT) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.list_public_plan_catalogue() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.farmer_owns_application(INTEGER) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.can_write_application_document(INTEGER) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_my_uploadable_applications() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.register_application_document(INTEGER, TEXT, TEXT, TEXT, INTEGER, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_application_documents(INTEGER) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.record_yield_assessment(INTEGER, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.can_read_application_storage(TEXT) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.list_public_plan_catalogue() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_write_application_document(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_read_application_storage(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_uploadable_applications() TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_application_document(INTEGER, TEXT, TEXT, TEXT, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_application_documents(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_yield_assessment(INTEGER, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) TO authenticated;

COMMIT;
