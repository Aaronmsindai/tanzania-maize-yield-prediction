BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Farmer-authorised lender linking.
-- Matching phone numbers may address an invitation.
-- They never activate a lender relationship.

CREATE TABLE public.farmer_link_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    organisation_farmer_id BIGINT NOT NULL,
    farmer_account_id UUID
        REFERENCES public.farmer_accounts(id) ON DELETE SET NULL,
    invited_phone TEXT,
    token_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'REVOKED')),
    expires_at TIMESTAMPTZ NOT NULL,
    created_by UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ,
    CONSTRAINT farmer_link_invitations_farmer_fkey
        FOREIGN KEY (organisation_id, organisation_farmer_id)
        REFERENCES public.farmers (organisation_id, id)
);

CREATE TABLE public.farmer_organisation_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_account_id UUID NOT NULL
        REFERENCES public.farmer_accounts(id) ON DELETE CASCADE,
    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    organisation_farmer_id BIGINT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'REVOKED')),
    approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ,
    UNIQUE (farmer_account_id, organisation_id),
    CONSTRAINT farmer_organisation_links_farmer_fkey
        FOREIGN KEY (organisation_id, organisation_farmer_id)
        REFERENCES public.farmers (organisation_id, id)
);

CREATE TABLE public.farmer_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    link_id UUID NOT NULL
        REFERENCES public.farmer_organisation_links(id) ON DELETE CASCADE,
    scope TEXT NOT NULL
        CHECK (scope IN (
            'PROFILE',
            'FARM_DETAILS',
            'APPLICATION_STATUS',
            'REPAYMENT_HISTORY',
            'CREDIT_PASSPORT'
        )),
    granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ,
    UNIQUE (link_id, scope)
);

ALTER TABLE public.farmer_link_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farmer_organisation_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farmer_consents ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
    public.farmer_link_invitations,
    public.farmer_organisation_links,
    public.farmer_consents
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON
    public.farmer_link_invitations,
    public.farmer_organisation_links,
    public.farmer_consents
TO authenticated;

CREATE POLICY farmer_link_invitations_select
ON public.farmer_link_invitations
FOR SELECT
TO authenticated
USING (
    farmer_account_id = public.current_farmer_account_id()
    OR public.has_org_role(
        organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER']::TEXT[]
    )
);

CREATE POLICY farmer_organisation_links_select
ON public.farmer_organisation_links
FOR SELECT
TO authenticated
USING (
    farmer_account_id = public.current_farmer_account_id()
    OR public.has_active_org_membership(organisation_id)
);

CREATE POLICY farmer_consents_select
ON public.farmer_consents
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.farmer_organisation_links link
        WHERE link.id = farmer_consents.link_id
          AND (
              link.farmer_account_id = public.current_farmer_account_id()
              OR public.has_active_org_membership(link.organisation_id)
          )
    )
);

CREATE OR REPLACE FUNCTION public.create_farmer_link_invitation(
    p_organisation_farmer_id BIGINT,
    p_invited_phone TEXT DEFAULT NULL,
    p_expires_in_hours INTEGER DEFAULT 72
)
RETURNS TABLE (invitation_id UUID, invitation_token TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_user_id UUID;
    v_org_id UUID;
    v_token TEXT;
    v_invitation_id UUID;
    v_farmer_account_id UUID;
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

    -- Phone matching may identify a candidate account.
    -- It does not create or activate a link.
    IF p_invited_phone IS NOT NULL AND length(btrim(p_invited_phone)) > 0 THEN
        SELECT id
        INTO v_farmer_account_id
        FROM public.farmer_accounts
        WHERE phone = btrim(p_invited_phone)
          AND status = 'ACTIVE'
        LIMIT 1;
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
        'REPAYMENT_HISTORY',
        'CREDIT_PASSPORT'
    ]::TEXT[]
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_invitation public.farmer_link_invitations%ROWTYPE;
    v_link_id UUID;
    v_scope TEXT;
    v_decision TEXT;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    v_decision := upper(btrim(p_decision));

    IF v_decision NOT IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION 'Decision must be APPROVED or REJECTED.';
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

        RAISE EXCEPTION 'This invitation has expired.';
    END IF;

    IF v_invitation.farmer_account_id IS NOT NULL
       AND v_invitation.farmer_account_id <> v_account_id THEN
        RAISE EXCEPTION 'This invitation was issued to a different farmer account.'
            USING ERRCODE = '42501';
    END IF;

    IF v_decision = 'REJECTED' THEN
        UPDATE public.farmer_link_invitations
        SET
            status = 'REJECTED',
            farmer_account_id = v_account_id,
            responded_at = NOW()
        WHERE id = v_invitation.id;

        RETURN 'REJECTED';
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
        organisation_farmer_id = EXCLUDED.organisation_farmer_id,
        status = 'ACTIVE',
        approved_at = NOW(),
        revoked_at = NULL
    RETURNING id INTO v_link_id;

    FOREACH v_scope IN ARRAY p_scopes LOOP
        INSERT INTO public.farmer_consents (link_id, scope)
        VALUES (v_link_id, v_scope)
        ON CONFLICT (link_id, scope)
        DO UPDATE SET granted_at = NOW(), revoked_at = NULL;
    END LOOP;

    UPDATE public.farmer_link_invitations
    SET
        status = 'APPROVED',
        farmer_account_id = v_account_id,
        responded_at = NOW()
    WHERE id = v_invitation.id;

    RETURN 'APPROVED';
END;
$function$;

ALTER FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.respond_to_farmer_link_invitation(TEXT, TEXT, TEXT[])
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
      AND status = 'ACTIVE';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active farmer link not found.';
    END IF;

    UPDATE public.farmer_consents
    SET revoked_at = NOW()
    WHERE link_id = p_link_id
      AND revoked_at IS NULL;
END;
$function$;

ALTER FUNCTION public.revoke_farmer_organisation_link(UUID)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.revoke_farmer_organisation_link(UUID)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.revoke_farmer_organisation_link(UUID)
TO authenticated;

COMMIT;
