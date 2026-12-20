BEGIN;

-- 1. Allow a user to have multiple active organisation memberships.
-- The UNIQUE (organisation_id, user_id) table constraint remains intact.

DROP INDEX IF EXISTS
    public.organisation_members_one_active_org_per_user;


-- 2. Allow users to create additional organisations.
-- Each organisation creator becomes its first ORG_ADMIN.

CREATE OR REPLACE FUNCTION public.create_organisation_for_current_user(
    p_name TEXT,
    p_slug TEXT,
    p_country TEXT DEFAULT 'Tanzania'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id UUID;
    v_organisation_id UUID;
    v_slug TEXT;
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

    INSERT INTO public.organisations (
        name,
        slug,
        country,
        status
    )
    VALUES (
        btrim(p_name),
        v_slug,
        btrim(p_country),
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
        v_user_id,
        'ORG_ADMIN',
        'ACTIVE'
    );

    RETURN v_organisation_id;
END;
$$;


-- 3. Allow a user to request membership in another organisation.
-- Existing membership checks are scoped to the target organisation.

CREATE OR REPLACE FUNCTION public.request_organisation_access(
    p_slug TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id UUID;
    v_organisation_id UUID;
    v_request_id UUID;
    v_slug TEXT;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    v_slug := lower(btrim(p_slug));

    SELECT id
    INTO v_organisation_id
    FROM public.organisations
    WHERE slug = v_slug
      AND status = 'ACTIVE';

    IF v_organisation_id IS NULL THEN
        RAISE EXCEPTION 'Active organisation not found.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.organisation_members
        WHERE organisation_id = v_organisation_id
          AND user_id = v_user_id
    ) THEN
        RAISE EXCEPTION
            'A membership already exists for this organisation.';
    END IF;

    INSERT INTO public.organisation_join_requests (
        organisation_id,
        user_id,
        status
    )
    VALUES (
        v_organisation_id,
        v_user_id,
        'PENDING'
    )
    ON CONFLICT (organisation_id, user_id)
    WHERE status = 'PENDING'
    DO UPDATE SET
        requested_at = EXCLUDED.requested_at
    RETURNING id INTO v_request_id;

    RETURN v_request_id;
END;
$$;


-- 4. Allow approval when the applicant is not already a member
-- of the organisation receiving the request.
-- Only an ORG_ADMIN of that organisation can review it.
-- ORG_ADMIN remains unavailable as an approval role.

CREATE OR REPLACE FUNCTION public.review_organisation_join_request(
    p_request_id UUID,
    p_decision TEXT,
    p_role TEXT DEFAULT 'CREDIT_OFFICER'
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_admin_id UUID;
    v_request public.organisation_join_requests%ROWTYPE;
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
$$;


-- 5. Preserve authenticated-only RPC execution.

REVOKE ALL ON FUNCTION
    public.create_organisation_for_current_user(TEXT, TEXT, TEXT)
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION
    public.request_organisation_access(TEXT)
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION
    public.review_organisation_join_request(UUID, TEXT, TEXT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
    public.create_organisation_for_current_user(TEXT, TEXT, TEXT)
TO authenticated;

GRANT EXECUTE ON FUNCTION
    public.request_organisation_access(TEXT)
TO authenticated;

GRANT EXECUTE ON FUNCTION
    public.review_organisation_join_request(UUID, TEXT, TEXT)
TO authenticated;

COMMIT;
