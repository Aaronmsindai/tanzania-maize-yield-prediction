BEGIN;

-- Farmers can correct their own farm and harvest records.
-- Field officers can register farmers, invite them, and record field visits.
-- Auditors remain read-only and cannot record field captures.
-- Organisation administrators still cannot be assigned through join-request approval.

ALTER TABLE public.organisation_members
    DROP CONSTRAINT IF EXISTS organisation_members_role_check;

ALTER TABLE public.organisation_members
    ADD CONSTRAINT organisation_members_role_check
    CHECK (role IN (
        'ORG_ADMIN',
        'CREDIT_OFFICER',
        'LOAN_MANAGER',
        'FIELD_OFFICER',
        'AUDITOR'
    ));

DROP POLICY IF EXISTS farmers_insert ON public.farmers;
CREATE POLICY farmers_insert
ON public.farmers
FOR INSERT TO authenticated
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER']::TEXT[]
    )
);

DROP POLICY IF EXISTS farmers_update ON public.farmers;
CREATE POLICY farmers_update
ON public.farmers
FOR UPDATE TO authenticated
USING (
    public.has_org_role(
        organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER']::TEXT[]
    )
)
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER']::TEXT[]
    )
);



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
           'FIELD_OFFICER',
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

CREATE OR REPLACE FUNCTION public.register_organisation_farmer(p_organisation_id uuid, p_full_name text, p_phone text, p_email text, p_region text, p_district text, p_village text, p_farm_size_ha numeric, p_primary_crop text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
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
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER']::TEXT[]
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

CREATE OR REPLACE FUNCTION public.update_organisation_farmer(p_farmer_id bigint, p_full_name text, p_phone text, p_email text, p_region text, p_district text, p_village text, p_farm_size_ha numeric, p_primary_crop text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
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
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER']::TEXT[]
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

CREATE OR REPLACE FUNCTION public.create_farmer_link_invitation(p_organisation_farmer_id bigint, p_invited_phone text DEFAULT NULL::text, p_expires_in_hours integer DEFAULT 72)
 RETURNS TABLE(invitation_id uuid, invitation_token text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'extensions'
AS $function$
DECLARE
    v_user_id UUID;
    v_org_id UUID;
    v_token TEXT;
    v_invitation_id UUID;
    v_farmer_account_id UUID;
    v_match_count INTEGER;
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
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to invite this farmer.'
            USING ERRCODE = '42501';
    END IF;

    IF p_expires_in_hours IS NULL
       OR p_expires_in_hours < 1
       OR p_expires_in_hours > 168 THEN
        RAISE EXCEPTION 'Invitation expiry must be between 1 and 168 hours.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.farmer_link_invitations
        WHERE organisation_id = v_org_id
          AND organisation_farmer_id = p_organisation_farmer_id
          AND status = 'PENDING'
          AND expires_at > NOW()
    ) THEN
        RAISE EXCEPTION 'A pending invitation already exists for this farmer record.';
    END IF;

    -- Phone matching may address an invitation to exactly one account.
    -- Ambiguous phone matches stay unbound and cannot be approved.
    -- Phone matching never creates an active link.
    IF p_invited_phone IS NOT NULL AND length(btrim(p_invited_phone)) > 0 THEN
        SELECT COUNT(*)
        INTO v_match_count
        FROM public.farmer_accounts
        WHERE phone = btrim(p_invited_phone)
          AND status = 'ACTIVE';

        IF v_match_count = 1 THEN
            SELECT id
            INTO v_farmer_account_id
            FROM public.farmer_accounts
            WHERE phone = btrim(p_invited_phone)
              AND status = 'ACTIVE';
        END IF;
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

    IF v_farmer_account_id IS NOT NULL THEN
        INSERT INTO public.farmer_notifications (
            farmer_account_id,
            title,
            body
        )
        VALUES (
            v_farmer_account_id,
            'Lender invitation',
            'A lending organisation invited you to review an access request. Open Linked lenders to approve or reject it.'
        );

        PERFORM public.record_farmer_consent_event(
            v_farmer_account_id,
            v_org_id,
            NULL,
            v_invitation_id,
            'INVITATION_CREATED',
            NULL
        );
    END IF;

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

CREATE OR REPLACE FUNCTION public.update_own_farm(
    p_farm_id UUID,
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
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_name IS NULL OR length(btrim(p_name)) < 2 THEN
        RAISE EXCEPTION 'Farm name is required.';
    END IF;

    IF p_size_hectares IS NOT NULL AND p_size_hectares <= 0 THEN
        RAISE EXCEPTION 'Farm size must be greater than zero.';
    END IF;

    IF p_latitude IS NOT NULL AND (p_latitude < -90 OR p_latitude > 90) THEN
        RAISE EXCEPTION 'Latitude must be between -90 and 90.';
    END IF;

    IF p_longitude IS NOT NULL AND (p_longitude < -180 OR p_longitude > 180) THEN
        RAISE EXCEPTION 'Longitude must be between -180 and 180.';
    END IF;

    UPDATE public.farmer_farms
    SET
        name = btrim(p_name),
        region = NULLIF(btrim(COALESCE(p_region, '')), ''),
        district = NULLIF(btrim(COALESCE(p_district, '')), ''),
        village = NULLIF(btrim(COALESCE(p_village, '')), ''),
        ward = NULLIF(btrim(COALESCE(p_ward, '')), ''),
        size_hectares = p_size_hectares,
        latitude = p_latitude,
        longitude = p_longitude,
        updated_at = NOW()
    WHERE id = p_farm_id
      AND farmer_account_id = v_account_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Farm record not found.'
            USING ERRCODE = '42501';
    END IF;

    RETURN p_farm_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_own_farm_crop(
    p_crop_id UUID,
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
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_crop IS NULL OR length(btrim(p_crop)) < 2 OR p_season IS NULL OR length(btrim(p_season)) < 2 THEN
        RAISE EXCEPTION 'Crop and season are required.';
    END IF;

    IF p_harvested_on IS NOT NULL AND p_planted_on IS NOT NULL AND p_harvested_on < p_planted_on THEN
        RAISE EXCEPTION 'Harvest date cannot be before the planting date.';
    END IF;

    IF p_yield_kg IS NOT NULL AND p_yield_kg < 0 THEN
        RAISE EXCEPTION 'Yield cannot be negative.';
    END IF;

    IF p_gross_revenue IS NOT NULL AND p_gross_revenue < 0 THEN
        RAISE EXCEPTION 'Revenue cannot be negative.';
    END IF;

    IF p_production_expenses IS NOT NULL AND p_production_expenses < 0 THEN
        RAISE EXCEPTION 'Production expenses cannot be negative.';
    END IF;

    UPDATE public.farmer_farm_crops
    SET
        crop = btrim(p_crop),
        season = btrim(p_season),
        planted_on = p_planted_on,
        harvested_on = p_harvested_on,
        yield_kg = p_yield_kg,
        gross_revenue = p_gross_revenue,
        production_expenses = p_production_expenses,
        updated_at = NOW()
    WHERE id = p_crop_id
      AND farmer_account_id = v_account_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Crop record not found.'
            USING ERRCODE = '42501';
    END IF;

    RETURN p_crop_id;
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
    IF auth.uid() IS NULL OR NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to record a field capture.'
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


ALTER FUNCTION public.review_organisation_join_request(UUID, TEXT, TEXT) OWNER TO postgres;
ALTER FUNCTION public.register_organisation_farmer(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) OWNER TO postgres;
ALTER FUNCTION public.update_organisation_farmer(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) OWNER TO postgres;
ALTER FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER) OWNER TO postgres;
ALTER FUNCTION public.update_own_farm(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT) OWNER TO postgres;
ALTER FUNCTION public.update_own_farm_crop(UUID, TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, NUMERIC) OWNER TO postgres;
ALTER FUNCTION public.record_field_capture(UUID, TEXT, TEXT, JSONB, TIMESTAMPTZ) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.review_organisation_join_request(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.register_organisation_farmer(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_organisation_farmer(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_own_farm(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_own_farm_crop(UUID, TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.record_field_capture(UUID, TEXT, TEXT, JSONB, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.review_organisation_join_request(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_organisation_farmer(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_organisation_farmer(BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_own_farm(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_own_farm_crop(UUID, TEXT, TEXT, DATE, DATE, NUMERIC, NUMERIC, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_field_capture(UUID, TEXT, TEXT, JSONB, TIMESTAMPTZ) TO authenticated;

COMMIT;

