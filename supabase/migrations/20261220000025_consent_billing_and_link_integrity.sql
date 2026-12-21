BEGIN;

-- Forward-only corrections after migration 024.
-- Does not rewrite historical farmer relationships.
-- Does not invent missing farmer links.
-- Hosted databases must not receive this file without explicit approval.

-- Authoritative farmer-lender relationship: farmer_organisation_links.
-- farmers.farmer_account_id is a maintained pointer to that relationship.
-- It is not a second linking model.

COMMENT ON COLUMN public.farmers.farmer_account_id IS
    'Pointer maintained from an active farmer_organisation_links row. Not an independent relationship.';

CREATE UNIQUE INDEX IF NOT EXISTS farmer_link_invitations_one_pending_per_farmer
ON public.farmer_link_invitations (organisation_id, organisation_farmer_id)
WHERE status = 'PENDING';

CREATE TABLE IF NOT EXISTS public.farmer_consent_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_account_id UUID NOT NULL
        REFERENCES public.farmer_accounts(id) ON DELETE CASCADE,
    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    link_id UUID
        REFERENCES public.farmer_organisation_links(id) ON DELETE SET NULL,
    invitation_id UUID
        REFERENCES public.farmer_link_invitations(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'INVITATION_CREATED',
            'INVITATION_APPROVED',
            'INVITATION_REJECTED',
            'INVITATION_EXPIRED',
            'LINK_REVOKED',
            'LINK_REBIND_REJECTED'
        )),
    scopes TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.farmer_consent_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.farmer_consent_events
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.farmer_consent_events TO authenticated;

DROP POLICY IF EXISTS farmer_consent_events_select ON public.farmer_consent_events;

CREATE POLICY farmer_consent_events_select
ON public.farmer_consent_events
FOR SELECT
TO authenticated
USING (
    farmer_account_id = public.current_farmer_account_id()
    OR public.has_org_role(
        organisation_id,
        ARRAY['ORG_ADMIN', 'AUDITOR']::TEXT[]
    )
    OR public.is_platform_admin()
);

CREATE OR REPLACE FUNCTION public.record_farmer_consent_event(
    p_farmer_account_id UUID,
    p_organisation_id UUID,
    p_link_id UUID,
    p_invitation_id UUID,
    p_event_type TEXT,
    p_scopes TEXT[] DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF p_farmer_account_id IS NULL OR p_organisation_id IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO public.farmer_consent_events (
        farmer_account_id,
        organisation_id,
        link_id,
        invitation_id,
        event_type,
        scopes
    )
    VALUES (
        p_farmer_account_id,
        p_organisation_id,
        p_link_id,
        p_invitation_id,
        p_event_type,
        p_scopes
    );
END;
$function$;

ALTER FUNCTION public.record_farmer_consent_event(UUID, UUID, UUID, UUID, TEXT, TEXT[])
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.record_farmer_consent_event(UUID, UUID, UUID, UUID, TEXT, TEXT[])
FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_farmer_link_invitation(
    p_organisation_farmer_id BIGINT,
    p_invited_phone TEXT DEFAULT NULL,
    p_expires_in_hours INTEGER DEFAULT 72
)
RETURNS TABLE (invitation_id UUID, invitation_token TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, extensions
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
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER']::TEXT[]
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

ALTER FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER)
TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_to_farmer_link_invitation(
    p_invitation_token TEXT,
    p_decision TEXT,
    p_scopes TEXT[] DEFAULT ARRAY[
        'PROFILE',
        'FARM_DETAILS',
        'APPLICATION_STATUS',
        'LOAN_DETAILS',
        'REPAYMENT_HISTORY',
        'CREDIT_PASSPORT'
    ]::TEXT[]
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, extensions
AS $function$
DECLARE
    v_account_id UUID;
    v_invitation public.farmer_link_invitations%ROWTYPE;
    v_link public.farmer_organisation_links%ROWTYPE;
    v_link_id UUID;
    v_scope TEXT;
    v_decision TEXT;
    v_normalised TEXT[];
    v_existing_account UUID;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_decision IS NULL OR length(btrim(p_decision)) = 0 THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
    END IF;

    v_decision := upper(btrim(p_decision));

    IF v_decision NOT IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
    END IF;

    IF p_invitation_token IS NULL OR length(btrim(p_invitation_token)) = 0 THEN
        RAISE EXCEPTION 'Invitation not found.';
    END IF;

    SELECT *
    INTO v_invitation
    FROM public.farmer_link_invitations
    WHERE token_hash = encode(digest(p_invitation_token, 'sha256'), 'hex')
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invitation not found.';
    END IF;

    IF v_invitation.status <> 'PENDING' THEN
        RAISE EXCEPTION 'This invitation is no longer pending.';
    END IF;

    IF v_invitation.expires_at <= NOW() THEN
        UPDATE public.farmer_link_invitations
        SET status = 'EXPIRED', responded_at = NOW()
        WHERE id = v_invitation.id;

        IF v_invitation.farmer_account_id IS NOT NULL THEN
            PERFORM public.record_farmer_consent_event(
                v_invitation.farmer_account_id,
                v_invitation.organisation_id,
                NULL,
                v_invitation.id,
                'INVITATION_EXPIRED',
                NULL
            );
        END IF;

        RETURN 'EXPIRED';
    END IF;

    -- Unbound invitations cannot be approved by whichever farmer holds the token.
    IF v_invitation.farmer_account_id IS NULL
       OR v_invitation.farmer_account_id <> v_account_id THEN
        RAISE EXCEPTION 'This invitation was issued to a different farmer account.'
            USING ERRCODE = '42501';
    END IF;

    IF v_decision = 'REJECTED' THEN
        UPDATE public.farmer_link_invitations
        SET
            status = 'REJECTED',
            responded_at = NOW()
        WHERE id = v_invitation.id;

        PERFORM public.record_farmer_consent_event(
            v_account_id,
            v_invitation.organisation_id,
            NULL,
            v_invitation.id,
            'INVITATION_REJECTED',
            NULL
        );

        PERFORM public.write_audit_event(
            'FARMER_INVITATION_REJECTED',
            'farmer_link_invitations',
            v_invitation.id::TEXT,
            'Farmer rejected a lender invitation.',
            v_invitation.organisation_id,
            v_account_id
        );

        RETURN 'REJECTED';
    END IF;

    IF p_scopes IS NULL OR COALESCE(array_length(p_scopes, 1), 0) = 0 THEN
        RAISE EXCEPTION 'At least one consent scope is required.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM unnest(p_scopes) AS scope
        WHERE scope IS NULL
           OR length(btrim(scope)) = 0
           OR scope NOT IN (
                'PROFILE',
                'FARM_DETAILS',
                'APPLICATION_STATUS',
                'LOAN_DETAILS',
                'REPAYMENT_HISTORY',
                'CREDIT_PASSPORT'
           )
    ) THEN
        RAISE EXCEPTION 'Invalid consent scope.';
    END IF;

    SELECT ARRAY(
        SELECT DISTINCT scope
        FROM unnest(p_scopes) AS scope
    )
    INTO v_normalised;

    IF COALESCE(array_length(v_normalised, 1), 0) <> array_length(p_scopes, 1) THEN
        RAISE EXCEPTION 'Duplicate consent scopes are not allowed.';
    END IF;

    SELECT *
    INTO v_link
    FROM public.farmer_organisation_links
    WHERE farmer_account_id = v_account_id
      AND organisation_id = v_invitation.organisation_id
    FOR UPDATE;

    IF FOUND
       AND v_link.status = 'ACTIVE'
       AND v_link.organisation_farmer_id <> v_invitation.organisation_farmer_id THEN
        PERFORM public.record_farmer_consent_event(
            v_account_id,
            v_invitation.organisation_id,
            v_link.id,
            v_invitation.id,
            'LINK_REBIND_REJECTED',
            v_normalised
        );

        RAISE EXCEPTION 'An active link already exists for this organisation. Revoke it before approving a different farmer record.'
            USING ERRCODE = '42501';
    END IF;

    SELECT farmer_account_id
    INTO v_existing_account
    FROM public.farmers
    WHERE id = v_invitation.organisation_farmer_id
      AND organisation_id = v_invitation.organisation_id
    FOR UPDATE;

    IF v_existing_account IS NOT NULL
       AND v_existing_account <> v_account_id THEN
        RAISE EXCEPTION 'This farmer record is already linked to a different farmer account.'
            USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.farmer_organisation_links (
        farmer_account_id,
        organisation_id,
        organisation_farmer_id,
        status
    )
    VALUES (
        v_account_id,
        v_invitation.organisation_id,
        v_invitation.organisation_farmer_id,
        'ACTIVE'
    )
    ON CONFLICT (farmer_account_id, organisation_id)
    DO UPDATE SET
        status = 'ACTIVE',
        approved_at = NOW(),
        revoked_at = NULL
    WHERE public.farmer_organisation_links.organisation_farmer_id
        = EXCLUDED.organisation_farmer_id
    RETURNING id INTO v_link_id;

    IF v_link_id IS NULL THEN
        RAISE EXCEPTION 'An active link already exists for this organisation. Revoke it before approving a different farmer record.'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.farmer_consents
    SET revoked_at = NOW()
    WHERE link_id = v_link_id
      AND revoked_at IS NULL
      AND scope <> ALL (v_normalised);

    FOREACH v_scope IN ARRAY v_normalised LOOP
        INSERT INTO public.farmer_consents (link_id, scope)
        VALUES (v_link_id, v_scope)
        ON CONFLICT (link_id, scope)
        DO UPDATE SET granted_at = NOW(), revoked_at = NULL;
    END LOOP;

    UPDATE public.farmers
    SET farmer_account_id = v_account_id
    WHERE id = v_invitation.organisation_farmer_id
      AND organisation_id = v_invitation.organisation_id
      AND (farmer_account_id IS NULL OR farmer_account_id = v_account_id);

    UPDATE public.farmer_link_invitations
    SET
        status = 'APPROVED',
        responded_at = NOW()
    WHERE id = v_invitation.id;

    PERFORM public.record_farmer_consent_event(
        v_account_id,
        v_invitation.organisation_id,
        v_link_id,
        v_invitation.id,
        'INVITATION_APPROVED',
        v_normalised
    );

    PERFORM public.write_audit_event(
        'FARMER_INVITATION_APPROVED',
        'farmer_organisation_links',
        v_link_id::TEXT,
        'Farmer approved a lender invitation.',
        v_invitation.organisation_id,
        v_account_id
    );

    RETURN 'APPROVED';
END;
$function$;

ALTER FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_to_bound_farmer_invitation(
    p_invitation_id UUID,
    p_decision TEXT,
    p_scopes TEXT[] DEFAULT ARRAY[
        'PROFILE',
        'FARM_DETAILS',
        'APPLICATION_STATUS',
        'LOAN_DETAILS',
        'REPAYMENT_HISTORY',
        'CREDIT_PASSPORT'
    ]::TEXT[]
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, extensions
AS $function$
DECLARE
    v_account_id UUID;
    v_token_hash TEXT;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT token_hash
    INTO v_token_hash
    FROM public.farmer_link_invitations
    WHERE id = p_invitation_id
      AND farmer_account_id = v_account_id
      AND status = 'PENDING';

    IF v_token_hash IS NULL THEN
        RAISE EXCEPTION 'Invitation not found.';
    END IF;

    -- Bound invitations are approved from the farmer inbox.
    -- The raw token is not required after the invitation is addressed
    -- to this authenticated farmer account.
    RETURN public.respond_to_bound_farmer_invitation_internal(
        p_invitation_id,
        p_decision,
        p_scopes
    );
END;
$function$;

-- The inbox path reuses the same consent rules without exposing token hashes
-- through a second approval implementation.
CREATE OR REPLACE FUNCTION public.respond_to_bound_farmer_invitation_internal(
    p_invitation_id UUID,
    p_decision TEXT,
    p_scopes TEXT[]
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_invitation public.farmer_link_invitations%ROWTYPE;
    v_link public.farmer_organisation_links%ROWTYPE;
    v_link_id UUID;
    v_scope TEXT;
    v_decision TEXT;
    v_normalised TEXT[];
    v_existing_account UUID;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_decision IS NULL OR length(btrim(p_decision)) = 0 THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
    END IF;

    v_decision := upper(btrim(p_decision));

    IF v_decision NOT IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
    END IF;

    SELECT *
    INTO v_invitation
    FROM public.farmer_link_invitations
    WHERE id = p_invitation_id
    FOR UPDATE;

    IF NOT FOUND OR v_invitation.farmer_account_id IS DISTINCT FROM v_account_id THEN
        RAISE EXCEPTION 'Invitation not found.';
    END IF;

    IF v_invitation.status <> 'PENDING' THEN
        RAISE EXCEPTION 'This invitation is no longer pending.';
    END IF;

    IF v_invitation.expires_at <= NOW() THEN
        UPDATE public.farmer_link_invitations
        SET status = 'EXPIRED', responded_at = NOW()
        WHERE id = v_invitation.id;

        PERFORM public.record_farmer_consent_event(
            v_account_id,
            v_invitation.organisation_id,
            NULL,
            v_invitation.id,
            'INVITATION_EXPIRED',
            NULL
        );

        RETURN 'EXPIRED';
    END IF;

    IF v_decision = 'REJECTED' THEN
        UPDATE public.farmer_link_invitations
        SET status = 'REJECTED', responded_at = NOW()
        WHERE id = v_invitation.id;

        PERFORM public.record_farmer_consent_event(
            v_account_id,
            v_invitation.organisation_id,
            NULL,
            v_invitation.id,
            'INVITATION_REJECTED',
            NULL
        );

        RETURN 'REJECTED';
    END IF;

    IF p_scopes IS NULL OR COALESCE(array_length(p_scopes, 1), 0) = 0 THEN
        RAISE EXCEPTION 'At least one consent scope is required.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM unnest(p_scopes) AS scope
        WHERE scope IS NULL
           OR length(btrim(scope)) = 0
           OR scope NOT IN (
                'PROFILE',
                'FARM_DETAILS',
                'APPLICATION_STATUS',
                'LOAN_DETAILS',
                'REPAYMENT_HISTORY',
                'CREDIT_PASSPORT'
           )
    ) THEN
        RAISE EXCEPTION 'Invalid consent scope.';
    END IF;

    SELECT ARRAY(
        SELECT DISTINCT scope
        FROM unnest(p_scopes) AS scope
    )
    INTO v_normalised;

    IF COALESCE(array_length(v_normalised, 1), 0) <> array_length(p_scopes, 1) THEN
        RAISE EXCEPTION 'Duplicate consent scopes are not allowed.';
    END IF;

    SELECT *
    INTO v_link
    FROM public.farmer_organisation_links
    WHERE farmer_account_id = v_account_id
      AND organisation_id = v_invitation.organisation_id
    FOR UPDATE;

    IF FOUND
       AND v_link.status = 'ACTIVE'
       AND v_link.organisation_farmer_id <> v_invitation.organisation_farmer_id THEN
        PERFORM public.record_farmer_consent_event(
            v_account_id,
            v_invitation.organisation_id,
            v_link.id,
            v_invitation.id,
            'LINK_REBIND_REJECTED',
            v_normalised
        );

        RAISE EXCEPTION 'An active link already exists for this organisation. Revoke it before approving a different farmer record.'
            USING ERRCODE = '42501';
    END IF;

    SELECT farmer_account_id
    INTO v_existing_account
    FROM public.farmers
    WHERE id = v_invitation.organisation_farmer_id
      AND organisation_id = v_invitation.organisation_id
    FOR UPDATE;

    IF v_existing_account IS NOT NULL
       AND v_existing_account <> v_account_id THEN
        RAISE EXCEPTION 'This farmer record is already linked to a different farmer account.'
            USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.farmer_organisation_links (
        farmer_account_id,
        organisation_id,
        organisation_farmer_id,
        status
    )
    VALUES (
        v_account_id,
        v_invitation.organisation_id,
        v_invitation.organisation_farmer_id,
        'ACTIVE'
    )
    ON CONFLICT (farmer_account_id, organisation_id)
    DO UPDATE SET
        status = 'ACTIVE',
        approved_at = NOW(),
        revoked_at = NULL
    WHERE public.farmer_organisation_links.organisation_farmer_id
        = EXCLUDED.organisation_farmer_id
    RETURNING id INTO v_link_id;

    IF v_link_id IS NULL THEN
        RAISE EXCEPTION 'An active link already exists for this organisation. Revoke it before approving a different farmer record.'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.farmer_consents
    SET revoked_at = NOW()
    WHERE link_id = v_link_id
      AND revoked_at IS NULL
      AND scope <> ALL (v_normalised);

    FOREACH v_scope IN ARRAY v_normalised LOOP
        INSERT INTO public.farmer_consents (link_id, scope)
        VALUES (v_link_id, v_scope)
        ON CONFLICT (link_id, scope)
        DO UPDATE SET granted_at = NOW(), revoked_at = NULL;
    END LOOP;

    UPDATE public.farmers
    SET farmer_account_id = v_account_id
    WHERE id = v_invitation.organisation_farmer_id
      AND organisation_id = v_invitation.organisation_id
      AND (farmer_account_id IS NULL OR farmer_account_id = v_account_id);

    UPDATE public.farmer_link_invitations
    SET status = 'APPROVED', responded_at = NOW()
    WHERE id = v_invitation.id;

    PERFORM public.record_farmer_consent_event(
        v_account_id,
        v_invitation.organisation_id,
        v_link_id,
        v_invitation.id,
        'INVITATION_APPROVED',
        v_normalised
    );

    RETURN 'APPROVED';
END;
$function$;

ALTER FUNCTION public.respond_to_bound_farmer_invitation(UUID, TEXT, TEXT[])
OWNER TO postgres;

ALTER FUNCTION public.respond_to_bound_farmer_invitation_internal(UUID, TEXT, TEXT[])
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.respond_to_bound_farmer_invitation(UUID, TEXT, TEXT[])
FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.respond_to_bound_farmer_invitation_internal(UUID, TEXT, TEXT[])
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.respond_to_bound_farmer_invitation(UUID, TEXT, TEXT[])
TO authenticated;

CREATE OR REPLACE FUNCTION public.list_my_farmer_invitations()
RETURNS TABLE (
    invitation_id UUID,
    organisation_id UUID,
    organisation_name TEXT,
    status TEXT,
    expires_at TIMESTAMPTZ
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
        invitation.id,
        invitation.organisation_id,
        organisation.name,
        invitation.status,
        invitation.expires_at
    FROM public.farmer_link_invitations invitation
    JOIN public.organisations organisation
      ON organisation.id = invitation.organisation_id
    WHERE invitation.farmer_account_id = public.current_farmer_account_id()
      AND invitation.status = 'PENDING'
      AND invitation.expires_at > NOW()
    ORDER BY invitation.created_at DESC;
END;
$function$;

ALTER FUNCTION public.list_my_farmer_invitations() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.list_my_farmer_invitations()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.list_my_farmer_invitations()
TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_farmer_organisation_link(
    p_link_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_org_id UUID;
    v_farmer_id BIGINT;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.farmer_organisation_links
    SET status = 'REVOKED', revoked_at = NOW()
    WHERE id = p_link_id
      AND farmer_account_id = v_account_id
      AND status = 'ACTIVE'
    RETURNING organisation_id, organisation_farmer_id
    INTO v_org_id, v_farmer_id;

    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'Active farmer link not found.';
    END IF;

    UPDATE public.farmer_consents
    SET revoked_at = NOW()
    WHERE link_id = p_link_id
      AND revoked_at IS NULL;

    UPDATE public.farmers
    SET farmer_account_id = NULL
    WHERE id = v_farmer_id
      AND organisation_id = v_org_id
      AND farmer_account_id = v_account_id;

    PERFORM public.record_farmer_consent_event(
        v_account_id,
        v_org_id,
        p_link_id,
        NULL,
        'LINK_REVOKED',
        NULL
    );

    PERFORM public.write_audit_event(
        'FARMER_LINK_REVOKED',
        'farmer_organisation_links',
        p_link_id::TEXT,
        'Farmer revoked a lender link.',
        v_org_id,
        v_account_id
    );
END;
$function$;

ALTER FUNCTION public.revoke_farmer_organisation_link(UUID)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.revoke_farmer_organisation_link(UUID)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.revoke_farmer_organisation_link(UUID)
TO authenticated;

-- Least-privilege subscription visibility.
DROP POLICY IF EXISTS organisation_subscriptions_select
ON public.organisation_subscriptions;

CREATE POLICY organisation_subscriptions_select
ON public.organisation_subscriptions
FOR SELECT
TO authenticated
USING (
    public.has_org_role(organisation_id, ARRAY['ORG_ADMIN']::TEXT[])
    OR public.is_platform_admin()
);

CREATE OR REPLACE FUNCTION public.get_my_organisation_entitlements(
    p_organisation_id UUID
)
RETURNS TABLE (
    plan_id TEXT,
    status TEXT,
    feature_key TEXT,
    limit_value INTEGER,
    enabled BOOLEAN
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

    IF NOT public.has_active_org_membership(p_organisation_id)
       AND NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'You are not authorised to view this organisation subscription.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        subscription.plan_id,
        subscription.status,
        entitlement.feature_key,
        entitlement.limit_value,
        entitlement.enabled
    FROM public.organisation_subscriptions subscription
    JOIN public.plan_entitlements entitlement
      ON entitlement.plan_id = subscription.plan_id
    WHERE subscription.organisation_id = p_organisation_id;
END;
$function$;

ALTER FUNCTION public.get_my_organisation_entitlements(UUID)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.get_my_organisation_entitlements(UUID)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_my_organisation_entitlements(UUID)
TO authenticated;

-- Configurable billing intervals. Existing monthly amounts are preserved.
ALTER TABLE public.subscription_plans
    ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'TZS',
    ADD COLUMN IF NOT EXISTS billing_interval TEXT NOT NULL DEFAULT 'MONTHLY',
    ADD COLUMN IF NOT EXISTS annual_amount NUMERIC,
    ADD COLUMN IF NOT EXISTS trial_days INTEGER NOT NULL DEFAULT 30;

ALTER TABLE public.subscription_plans
    DROP CONSTRAINT IF EXISTS subscription_plans_billing_interval_check;

ALTER TABLE public.subscription_plans
    ADD CONSTRAINT subscription_plans_billing_interval_check
    CHECK (billing_interval IN ('MONTHLY', 'ANNUAL'));

ALTER TABLE public.subscription_plans
    DROP CONSTRAINT IF EXISTS subscription_plans_annual_amount_check;

ALTER TABLE public.subscription_plans
    ADD CONSTRAINT subscription_plans_annual_amount_check
    CHECK (annual_amount IS NULL OR annual_amount >= 0);

CREATE TABLE IF NOT EXISTS public.payment_provider_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_key TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    mode TEXT NOT NULL DEFAULT 'UNCONFIGURED'
        CHECK (mode IN ('UNCONFIGURED', 'TEST', 'LIVE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_key TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    payload_sha256 TEXT NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider_key, idempotency_key)
);

ALTER TABLE public.payment_provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.payment_provider_configs, public.payment_webhook_events
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.payment_provider_configs TO authenticated;

DROP POLICY IF EXISTS payment_provider_configs_select
ON public.payment_provider_configs;

CREATE POLICY payment_provider_configs_select
ON public.payment_provider_configs
FOR SELECT
TO authenticated
USING (public.is_platform_admin());

INSERT INTO public.payment_provider_configs (
    provider_key,
    display_name,
    enabled,
    mode
)
VALUES (
    'manual',
    'Manual bank or mobile money',
    TRUE,
    'UNCONFIGURED'
)
ON CONFLICT (provider_key) DO NOTHING;

-- Do not backfill farmers.farmer_account_id for historical rows.
-- Existing links remain authoritative in farmer_organisation_links.

COMMIT;
