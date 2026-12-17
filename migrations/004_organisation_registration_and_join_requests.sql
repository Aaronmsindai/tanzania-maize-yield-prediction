
BEGIN;

-- ============================================================
-- 004: ORGANISATION REGISTRATION AND JOIN REQUESTS
-- ============================================================

-- 1. Enforce one active organisation membership per user.
-- Existing duplicate memberships were checked before this migration.

CREATE UNIQUE INDEX organisation_members_one_active_org_per_user
ON public.organisation_members (user_id)
WHERE status = 'ACTIVE';


-- 2. Create organisation join requests.

CREATE TABLE public.organisation_join_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,

    user_id UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE CASCADE,

    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (
            status IN ('PENDING', 'APPROVED', 'REJECTED')
        ),

    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    reviewed_at TIMESTAMPTZ,

    reviewed_by UUID
        REFERENCES auth.users(id) ON DELETE SET NULL
);

-- A user can have only one pending request per organisation.
CREATE UNIQUE INDEX organisation_join_requests_one_pending
ON public.organisation_join_requests (
    organisation_id,
    user_id
)
WHERE status = 'PENDING';

-- A user can have only one pending organisation request at a time.
CREATE UNIQUE INDEX organisation_join_requests_one_pending_per_user
ON public.organisation_join_requests (user_id)
WHERE status = 'PENDING';

CREATE INDEX organisation_join_requests_user_idx
ON public.organisation_join_requests (user_id);

CREATE INDEX organisation_join_requests_org_status_idx
ON public.organisation_join_requests (
    organisation_id,
    status
);


-- 3. Enable RLS and restrict direct writes.

ALTER TABLE public.organisation_join_requests
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.organisation_join_requests
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.organisation_join_requests
TO authenticated;

-- Applicants can see their own requests.
-- Active organisation administrators can see requests
-- belonging to their organisation.

CREATE POLICY organisation_join_requests_select
ON public.organisation_join_requests
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    OR public.has_org_role(
        organisation_id,
        ARRAY['ORG_ADMIN']::TEXT[]
    )
);


-- 4. Create an organisation and its first administrator.
-- The organisation and membership are created atomically.

CREATE OR REPLACE FUNCTION public.create_organisation_for_current_user(
    p_name TEXT,
    p_slug TEXT,
    p_country TEXT DEFAULT 'Tanzania'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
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

    IF EXISTS (
        SELECT 1
        FROM public.organisation_members
        WHERE user_id = v_user_id
          AND status = 'ACTIVE'
    ) THEN
        RAISE EXCEPTION
            'You already belong to an active organisation.';
    END IF;

    IF p_name IS NULL
       OR length(btrim(p_name)) < 2
       OR length(btrim(p_name)) > 150 THEN
        RAISE EXCEPTION 'Organisation name must be between 2 and 150 characters.';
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


-- 5. Submit a request to join an existing organisation.
-- The organisation is identified by its exact slug.
-- No membership is granted at this stage.

CREATE OR REPLACE FUNCTION public.request_organisation_access(
    p_slug TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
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

    IF EXISTS (
        SELECT 1
        FROM public.organisation_members
        WHERE user_id = v_user_id
          AND status = 'ACTIVE'
    ) THEN
        RAISE EXCEPTION
            'You already belong to an active organisation.';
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


-- 6. Allow an active ORG_ADMIN to approve or reject requests.
-- ORG_ADMIN cannot be assigned through this approval function.
-- Approved users receive only the role explicitly selected by
-- the administrator.

CREATE OR REPLACE FUNCTION public.review_organisation_join_request(
    p_request_id UUID,
    p_decision TEXT,
    p_role TEXT DEFAULT 'CREDIT_OFFICER'
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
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
        WHERE user_id = v_request.user_id
          AND status = 'ACTIVE'
    ) THEN
        RAISE EXCEPTION
            'This applicant already belongs to an active organisation.';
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


-- 7. Restrict RPC execution to authenticated users.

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
