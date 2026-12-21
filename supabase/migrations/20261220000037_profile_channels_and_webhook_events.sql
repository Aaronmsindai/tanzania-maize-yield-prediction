BEGIN;

-- Organisation profile updates, invitation-notice preferences,
-- unconfigured delivery channels, and a webhook event log that
-- cannot mark a subscription payment successful.

CREATE TABLE public.notification_delivery_channels (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL CHECK (channel IN ('IN_APP', 'EMAIL', 'SMS', 'PUSH')),
    status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'UNCONFIGURED')),
    provider TEXT,
    limitations TEXT NOT NULL
);

INSERT INTO public.notification_delivery_channels (
    id, channel, status, provider, limitations
)
VALUES
(
    'in-app',
    'IN_APP',
    'ACTIVE',
    'AgriCredit Pro',
    'In-app notices are stored in the application database and respect notification preferences.'
),
(
    'email-unconfigured',
    'EMAIL',
    'UNCONFIGURED',
    NULL,
    'Email delivery stays disabled until a provider and credentials are configured. No message is sent from this catalogue.'
),
(
    'sms-unconfigured',
    'SMS',
    'UNCONFIGURED',
    NULL,
    'SMS delivery stays disabled until a provider and credentials are configured. No message is sent from this catalogue.'
),
(
    'push-unconfigured',
    'PUSH',
    'UNCONFIGURED',
    NULL,
    'Push delivery stays disabled until a provider and credentials are configured. No message is sent from this catalogue.'
);

CREATE TABLE public.billing_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider TEXT NOT NULL,
    provider_event_id TEXT NOT NULL,
    payload_sha256 TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('REJECTED', 'IGNORED', 'RECORDED')),
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider, provider_event_id)
);

ALTER TABLE public.notification_delivery_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
    public.notification_delivery_channels,
    public.billing_webhook_events
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.notification_delivery_channels TO authenticated;
GRANT SELECT ON public.billing_webhook_events TO authenticated;

CREATE POLICY notification_delivery_channels_select
ON public.notification_delivery_channels
FOR SELECT TO authenticated
USING (TRUE);

CREATE POLICY billing_webhook_events_select_platform
ON public.billing_webhook_events
FOR SELECT TO authenticated
USING (public.is_platform_admin());

CREATE OR REPLACE FUNCTION public.update_organisation_profile(
    p_organisation_id UUID,
    p_name TEXT,
    p_country TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_name TEXT;
    v_country TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.has_org_role(p_organisation_id, ARRAY['ORG_ADMIN']::TEXT[]) THEN
        RAISE EXCEPTION 'Only an organisation administrator can update the organisation profile.'
            USING ERRCODE = '42501';
    END IF;

    v_name := btrim(COALESCE(p_name, ''));
    v_country := btrim(COALESCE(p_country, ''));

    IF length(v_name) < 2 OR length(v_name) > 120 THEN
        RAISE EXCEPTION 'Enter an organisation name between 2 and 120 characters.';
    END IF;

    IF length(v_country) < 2 OR length(v_country) > 80 THEN
        RAISE EXCEPTION 'Enter a country between 2 and 80 characters.';
    END IF;

    UPDATE public.organisations
    SET
        name = v_name,
        country = v_country
    WHERE id = p_organisation_id
      AND status = 'ACTIVE';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation profile not found.';
    END IF;

    PERFORM public.write_audit_event(
        'ORGANISATION_PROFILE_UPDATED',
        'organisations',
        p_organisation_id::TEXT,
        'Organisation profile updated.',
        p_organisation_id,
        NULL
    );

    RETURN p_organisation_id;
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

    IF v_farmer_account_id IS NOT NULL
       AND public.farmer_wants_notification(v_farmer_account_id, 'INVITATION') THEN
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
    END IF;

    IF v_farmer_account_id IS NOT NULL THEN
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

ALTER FUNCTION public.update_organisation_profile(UUID, TEXT, TEXT) OWNER TO postgres;
ALTER FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.update_organisation_profile(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.update_organisation_profile(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_farmer_link_invitation(BIGINT, TEXT, INTEGER) TO authenticated;

COMMIT;
