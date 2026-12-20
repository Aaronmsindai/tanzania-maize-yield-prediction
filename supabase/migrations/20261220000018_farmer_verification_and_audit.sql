BEGIN;

CREATE TABLE public.audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    organisation_id UUID REFERENCES public.organisations(id) ON DELETE SET NULL,
    farmer_account_id UUID REFERENCES public.farmer_accounts(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.audit_events
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.audit_events TO authenticated;

CREATE POLICY audit_events_select
ON public.audit_events
FOR SELECT
TO authenticated
USING (
    actor_user_id = auth.uid()
    OR farmer_account_id = public.current_farmer_account_id()
    OR (
        organisation_id IS NOT NULL
        AND public.has_org_role(
            organisation_id,
            ARRAY['ORG_ADMIN', 'AUDITOR']::TEXT[]
        )
    )
    OR public.is_platform_admin()
);

CREATE OR REPLACE FUNCTION public.write_audit_event(
    p_action TEXT,
    p_entity_type TEXT,
    p_entity_id TEXT,
    p_summary TEXT,
    p_organisation_id UUID DEFAULT NULL,
    p_farmer_account_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    INSERT INTO public.audit_events (
        actor_user_id,
        organisation_id,
        farmer_account_id,
        action,
        entity_type,
        entity_id,
        summary
    )
    VALUES (
        auth.uid(),
        p_organisation_id,
        p_farmer_account_id,
        p_action,
        p_entity_type,
        p_entity_id,
        p_summary
    );
END;
$function$;

ALTER FUNCTION public.write_audit_event(TEXT, TEXT, TEXT, TEXT, UUID, UUID)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.write_audit_event(TEXT, TEXT, TEXT, TEXT, UUID, UUID)
FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE public.farmers
    ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES auth.users(id),
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS verification_comment TEXT,
    ADD COLUMN IF NOT EXISTS farmer_account_id UUID
        REFERENCES public.farmer_accounts(id);

CREATE OR REPLACE FUNCTION public.register_organisation_farmer(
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
    v_org_id UUID;
    v_farmer_id BIGINT;
    v_code TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT membership.organisation_id
    INTO v_org_id
    FROM public.organisation_members membership
    JOIN public.organisations organisation
      ON organisation.id = membership.organisation_id
    WHERE membership.user_id = auth.uid()
      AND membership.status = 'ACTIVE'
      AND organisation.status = 'ACTIVE'
      AND membership.role IN ('ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER')
    ORDER BY membership.created_at
    LIMIT 1;

    -- Organisation identity is taken from the caller's verified membership
    -- for the requested active organisation cookie is enforced by the app.
    -- The function still requires a role in the farmer's organisation.
    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'You are not authorised to register farmers.'
            USING ERRCODE = '42501';
    END IF;

    RAISE EXCEPTION 'Use register_organisation_farmer_for_org with a verified organisation.';
END;
$function$;

-- The first function is intentionally closed. Organisation ID must come from
-- a verified server-side membership check, not from an untrusted default.
DROP FUNCTION public.register_organisation_farmer(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT);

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

CREATE OR REPLACE FUNCTION public.review_organisation_farmer(
    p_farmer_id BIGINT,
    p_decision TEXT,
    p_comment TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_org_id UUID;
    v_decision TEXT;
    v_status TEXT;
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
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to verify farmers.'
            USING ERRCODE = '42501';
    END IF;

    v_decision := upper(btrim(p_decision));

    IF v_decision = 'VERIFIED' THEN
        v_status := 'Active';
    ELSIF v_decision = 'REJECTED' THEN
        v_status := 'Inactive';
    ELSE
        RAISE EXCEPTION 'Decision must be VERIFIED or REJECTED.';
    END IF;

    UPDATE public.farmers
    SET
        status = v_status,
        verified_by = auth.uid(),
        verified_at = NOW(),
        verification_comment = NULLIF(btrim(COALESCE(p_comment, '')), '')
    WHERE id = p_farmer_id;

    PERFORM public.write_audit_event(
        'FARMER_' || v_decision,
        'farmers',
        p_farmer_id::TEXT,
        COALESCE(p_comment, v_decision),
        v_org_id,
        NULL
    );

    RETURN v_status;
END;
$function$;

ALTER FUNCTION public.review_organisation_farmer(BIGINT, TEXT, TEXT)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.review_organisation_farmer(BIGINT, TEXT, TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.review_organisation_farmer(BIGINT, TEXT, TEXT)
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
    SELECT organisation_id INTO v_org_id
    FROM public.farmers
    WHERE id = p_farmer_id;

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

    UPDATE public.farmers
    SET
        full_name = btrim(p_full_name),
        phone = NULLIF(btrim(COALESCE(p_phone, '')), ''),
        email = NULLIF(btrim(COALESCE(p_email, '')), ''),
        region = p_region,
        district = p_district,
        village = p_village,
        farm_size_ha = p_farm_size_ha,
        primary_crop = p_primary_crop
    WHERE id = p_farmer_id;
END;
$function$;

ALTER FUNCTION public.update_organisation_farmer(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.update_organisation_farmer(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.update_organisation_farmer(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT)
TO authenticated;

REVOKE INSERT, UPDATE ON public.farmers FROM authenticated;

COMMIT;
