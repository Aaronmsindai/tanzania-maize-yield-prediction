BEGIN;

-- ============================================================
-- 1. Trusted platform administrator registry
--
-- Accounts are provisioned by a trusted database administrator.
-- There is deliberately no client-facing insert/update function.
-- ============================================================

CREATE TABLE public.platform_admins (
    user_id UUID PRIMARY KEY
        REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.platform_admins
FROM PUBLIC, anon, authenticated, service_role;

-- ============================================================
-- 2. Platform administrator permission helper
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.platform_admins pa
        WHERE pa.user_id = auth.uid()
    );
$function$;

ALTER FUNCTION public.is_platform_admin()
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.is_platform_admin()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.is_platform_admin()
TO authenticated;

-- ============================================================
-- 3. Organisation applications
--
-- This table stores proposed organisations, not active tenants.
-- It intentionally contains no private administrator review notes.
-- ============================================================

CREATE TABLE public.organisation_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    applicant_user_id UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE RESTRICT,

    proposed_name TEXT NOT NULL,
    proposed_slug TEXT NOT NULL,
    proposed_country TEXT NOT NULL DEFAULT 'Tanzania',

    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),

    organisation_id UUID
        REFERENCES public.organisations(id) ON DELETE RESTRICT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ,
    reviewed_by UUID
        REFERENCES auth.users(id) ON DELETE RESTRICT,

    CONSTRAINT organisation_applications_review_state_check
    CHECK (
        (status = 'PENDING'
            AND reviewed_at IS NULL
            AND reviewed_by IS NULL
            AND organisation_id IS NULL)
        OR
        (status = 'APPROVED'
            AND reviewed_at IS NOT NULL
            AND reviewed_by IS NOT NULL
            AND organisation_id IS NOT NULL)
        OR
        (status = 'REJECTED'
            AND reviewed_at IS NOT NULL
            AND reviewed_by IS NOT NULL
            AND organisation_id IS NULL)
    )
);

CREATE UNIQUE INDEX organisation_applications_one_pending_per_applicant
ON public.organisation_applications (applicant_user_id)
WHERE status = 'PENDING';

CREATE UNIQUE INDEX organisation_applications_pending_slug
ON public.organisation_applications (proposed_slug)
WHERE status = 'PENDING';

ALTER TABLE public.organisation_applications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.organisation_applications
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.organisation_applications
TO authenticated;

CREATE POLICY organisation_applications_select_own_or_admin
ON public.organisation_applications
FOR SELECT
TO authenticated
USING (
    applicant_user_id = auth.uid()
    OR public.is_platform_admin()
);

-- ============================================================
-- 4. Submit an organisation application
--
-- The applicant does not create an organisation or membership.
-- ============================================================

CREATE OR REPLACE FUNCTION public.submit_organisation_application(
    p_name TEXT,
    p_slug TEXT,
    p_country TEXT DEFAULT 'Tanzania'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_user_id UUID;
    v_slug TEXT;
    v_application_id UUID;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_name IS NULL
       OR length(btrim(p_name)) < 2
       OR length(btrim(p_name)) > 150 THEN
        RAISE EXCEPTION
            'Organisation name must be between 2 and 150 characters.';
    END IF;

    v_slug := lower(btrim(p_slug));

    IF v_slug IS NULL
       OR v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
       OR length(v_slug) > 80 THEN
        RAISE EXCEPTION 'Invalid organisation slug.';
    END IF;

    IF p_country IS NULL
       OR length(btrim(p_country)) < 2
       OR length(btrim(p_country)) > 100 THEN
        RAISE EXCEPTION 'Invalid country.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.organisations o
        WHERE o.slug = v_slug
    ) THEN
        RAISE EXCEPTION 'This organisation slug is already in use.';
    END IF;

    INSERT INTO public.organisation_applications (
        applicant_user_id,
        proposed_name,
        proposed_slug,
        proposed_country
    )
    VALUES (
        v_user_id,
        btrim(p_name),
        v_slug,
        btrim(p_country)
    )
    RETURNING id INTO v_application_id;

    RETURN v_application_id;
END;
$function$;

ALTER FUNCTION public.submit_organisation_application(text, text, text)
OWNER TO postgres;

REVOKE ALL ON FUNCTION
public.submit_organisation_application(text, text, text)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
public.submit_organisation_application(text, text, text)
TO authenticated;

-- ============================================================
-- 5. Review an organisation application
--
-- Only a trusted platform administrator can approve or reject.
-- Approval creates the organisation and first ORG_ADMIN together.
-- ============================================================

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

    -- Recheck the slug at approval time. A slug may have been
    -- claimed by another approved organisation since submission.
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

REVOKE ALL ON FUNCTION
public.review_organisation_application(uuid, text)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
public.review_organisation_application(uuid, text)
TO authenticated;

-- ============================================================
-- 6. Close the previous self-service organisation-creation path
-- ============================================================

REVOKE ALL ON FUNCTION
public.create_organisation_for_current_user(text, text, text)
FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
