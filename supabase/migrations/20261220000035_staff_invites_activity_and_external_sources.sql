BEGIN;

-- Organisation staff invitations require the invitee's own sign-in.
-- Farmer registration captures stay idempotent for offline sync.
-- Activity history, repayment reminders, and unconfigured external sources stay tenant-scoped.
-- No weather or climate observations are invented.

CREATE TABLE public.organisation_farmer_captures (
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL,
    farmer_id BIGINT NOT NULL REFERENCES public.farmers(id) ON DELETE CASCADE,
    recorded_by UUID NOT NULL REFERENCES auth.users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (organisation_id, client_id)
);

CREATE TABLE public.organisation_staff_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    invited_email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN (
        'ORG_ADMIN',
        'CREDIT_OFFICER',
        'LOAN_MANAGER',
        'FIELD_OFFICER',
        'AUDITOR'
    )),
    token_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN (
        'PENDING',
        'ACCEPTED',
        'REJECTED',
        'EXPIRED',
        'REVOKED'
    )),
    invited_by UUID NOT NULL REFERENCES auth.users(id),
    accepted_by UUID REFERENCES auth.users(id),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX organisation_staff_invitations_one_pending
ON public.organisation_staff_invitations (organisation_id, invited_email)
WHERE status = 'PENDING';

CREATE TABLE public.organisation_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.repayment_reminder_log (
    organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE CASCADE,
    schedule_id BIGINT NOT NULL REFERENCES public.repayment_schedule(id) ON DELETE CASCADE,
    reminder_on DATE NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('DUE_SOON', 'OVERDUE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (organisation_id, schedule_id, reminder_on, kind)
);

CREATE TABLE public.agricultural_context_sources (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('WEATHER', 'CLIMATE', 'AGRICULTURAL')),
    provider TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('UNCONFIGURED', 'ACTIVE', 'DISABLED')),
    coverage TEXT NOT NULL,
    limitations TEXT NOT NULL
);

CREATE TABLE public.agricultural_context_observations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id TEXT NOT NULL REFERENCES public.agricultural_context_sources(id),
    country_code TEXT NOT NULL,
    region TEXT,
    district TEXT,
    observed_on DATE NOT NULL,
    variable TEXT NOT NULL,
    value NUMERIC NOT NULL,
    unit TEXT NOT NULL,
    quality TEXT NOT NULL CHECK (quality IN ('MEASURED', 'REPORTED', 'ESTIMATED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.agricultural_context_sources (
    id, name, kind, provider, status, coverage, limitations
)
VALUES
(
    'weather-unconfigured',
    'Weather observations',
    'WEATHER',
    'Not selected',
    'UNCONFIGURED',
    'Tanzania, with later African coverage',
    'No weather provider is connected. AgriCredit Pro does not invent rainfall, temperature, or forecast values.'
),
(
    'climate-unconfigured',
    'Climate records',
    'CLIMATE',
    'Not selected',
    'UNCONFIGURED',
    'Tanzania, with later African coverage',
    'No climate archive is connected. Seasonal planning uses farmer-reported and lender-recorded dates until a source is approved.'
),
(
    'agriculture-unconfigured',
    'External agricultural statistics',
    'AGRICULTURAL',
    'Not selected',
    'UNCONFIGURED',
    'Crop and country catalogues can be extended later',
    'No external agricultural statistics feed is connected. File import remains available and does not change farmer master records.'
);

ALTER TABLE public.organisation_farmer_captures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_staff_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repayment_reminder_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agricultural_context_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agricultural_context_observations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.organisation_farmer_captures FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.organisation_staff_invitations FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.organisation_notifications FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.repayment_reminder_log FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.agricultural_context_sources FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.agricultural_context_observations FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.organisation_notifications TO authenticated;
GRANT SELECT ON public.agricultural_context_sources TO authenticated;
GRANT SELECT ON public.agricultural_context_observations TO authenticated;

CREATE POLICY organisation_notifications_select_own
ON public.organisation_notifications
FOR SELECT
TO authenticated
USING (
    user_id = auth.uid()
    AND public.has_org_role(
        organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER', 'AUDITOR']::TEXT[]
    )
);

CREATE POLICY agricultural_context_sources_select
ON public.agricultural_context_sources
FOR SELECT
TO authenticated
USING (TRUE);

CREATE POLICY agricultural_context_observations_select
ON public.agricultural_context_observations
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.agricultural_context_sources source
        WHERE source.id = source_id
          AND source.status = 'ACTIVE'
    )
    AND (
        public.is_platform_admin()
        OR public.current_farmer_account_id() IS NOT NULL
        OR EXISTS (
            SELECT 1
            FROM public.organisation_members member
            WHERE member.user_id = auth.uid()
              AND member.status = 'ACTIVE'
        )
    )
);

CREATE OR REPLACE FUNCTION public.register_organisation_farmer_capture(
    p_organisation_id UUID,
    p_client_id TEXT,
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
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_client_id IS NULL OR length(btrim(p_client_id)) < 8 THEN
        RAISE EXCEPTION 'A client record identifier is required.';
    END IF;

    SELECT farmer_id
    INTO v_farmer_id
    FROM public.organisation_farmer_captures
    WHERE organisation_id = p_organisation_id
      AND client_id = btrim(p_client_id);

    IF FOUND THEN
        IF NOT public.has_org_role(
            p_organisation_id,
            ARRAY['ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER']::TEXT[]
        ) THEN
            RAISE EXCEPTION 'You are not authorised to register farmers.'
                USING ERRCODE = '42501';
        END IF;
        RETURN v_farmer_id;
    END IF;

    v_farmer_id := public.register_organisation_farmer(
        p_organisation_id,
        p_full_name,
        p_phone,
        p_email,
        p_region,
        p_district,
        p_village,
        p_farm_size_ha,
        p_primary_crop
    );

    INSERT INTO public.organisation_farmer_captures (
        organisation_id, client_id, farmer_id, recorded_by
    )
    VALUES (
        p_organisation_id, btrim(p_client_id), v_farmer_id, auth.uid()
    )
    ON CONFLICT (organisation_id, client_id) DO NOTHING;

    SELECT farmer_id
    INTO v_farmer_id
    FROM public.organisation_farmer_captures
    WHERE organisation_id = p_organisation_id
      AND client_id = btrim(p_client_id);

    RETURN v_farmer_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_organisation_staff_invitation(
    p_organisation_id UUID,
    p_invited_email TEXT,
    p_role TEXT,
    p_expires_in_hours INTEGER DEFAULT 72
)
RETURNS TABLE (invitation_id UUID, invitation_token TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, extensions
AS $function$
DECLARE
    v_email TEXT;
    v_token TEXT;
    v_id UUID;
BEGIN
    IF auth.uid() IS NULL OR NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'Only an organisation administrator can invite staff.'
            USING ERRCODE = '42501';
    END IF;

    v_email := lower(btrim(COALESCE(p_invited_email, '')));
    IF v_email !~ '^[^@]+@[^@]+\.[^@]+$' THEN
        RAISE EXCEPTION 'Enter a valid staff email address.';
    END IF;

    IF p_role NOT IN ('ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER', 'AUDITOR') THEN
        RAISE EXCEPTION 'Choose a valid organisation role.';
    END IF;

    IF p_expires_in_hours IS NULL OR p_expires_in_hours < 1 OR p_expires_in_hours > 168 THEN
        RAISE EXCEPTION 'Invitation expiry must be between 1 and 168 hours.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.farmer_accounts account
        JOIN auth.users users ON users.id = account.user_id
        WHERE lower(users.email) = v_email
    ) THEN
        RAISE EXCEPTION 'A farmer account cannot be invited as organisation staff.';
    END IF;

    UPDATE public.organisation_staff_invitations
    SET status = 'EXPIRED', responded_at = NOW()
    WHERE organisation_id = p_organisation_id
      AND invited_email = v_email
      AND status = 'PENDING'
      AND expires_at <= NOW();

    IF EXISTS (
        SELECT 1
        FROM public.organisation_staff_invitations
        WHERE organisation_id = p_organisation_id
          AND invited_email = v_email
          AND status = 'PENDING'
    ) THEN
        RAISE EXCEPTION 'A pending staff invitation already exists for this email.';
    END IF;

    v_token := encode(gen_random_bytes(24), 'hex');

    INSERT INTO public.organisation_staff_invitations (
        organisation_id,
        invited_email,
        role,
        token_hash,
        invited_by,
        expires_at
    )
    VALUES (
        p_organisation_id,
        v_email,
        p_role,
        encode(digest(v_token, 'sha256'), 'hex'),
        auth.uid(),
        NOW() + make_interval(hours => p_expires_in_hours)
    )
    RETURNING id INTO v_id;

    PERFORM public.write_audit_event(
        'STAFF_INVITATION_CREATED',
        'organisation_staff_invitations',
        v_id::TEXT,
        'Staff invitation created.',
        p_organisation_id,
        NULL
    );

    invitation_id := v_id;
    invitation_token := v_token;
    RETURN NEXT;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_organisation_staff_invitations(
    p_organisation_id UUID
)
RETURNS TABLE (
    invitation_id UUID,
    invited_email TEXT,
    role TEXT,
    status TEXT,
    expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF auth.uid() IS NULL OR NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'Only an organisation administrator can list staff invitations.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        invitation.id,
        invitation.invited_email,
        invitation.role,
        CASE
            WHEN invitation.status = 'PENDING' AND invitation.expires_at <= NOW() THEN 'EXPIRED'
            ELSE invitation.status
        END,
        invitation.expires_at
    FROM public.organisation_staff_invitations invitation
    WHERE invitation.organisation_id = p_organisation_id
    ORDER BY invitation.created_at DESC;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_my_staff_invitations()
RETURNS TABLE (
    invitation_id UUID,
    organisation_id UUID,
    organisation_name TEXT,
    role TEXT,
    expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_email TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT lower(email)
    INTO v_email
    FROM auth.users
    WHERE id = auth.uid();

    RETURN QUERY
    SELECT
        invitation.id,
        invitation.organisation_id,
        organisation.name,
        invitation.role,
        invitation.expires_at
    FROM public.organisation_staff_invitations invitation
    JOIN public.organisations organisation
      ON organisation.id = invitation.organisation_id
    WHERE invitation.invited_email = v_email
      AND invitation.status = 'PENDING'
      AND invitation.expires_at > NOW();
END;
$function$;

CREATE OR REPLACE FUNCTION public.respond_to_staff_invitation(
    p_invitation_id UUID,
    p_decision TEXT,
    p_invitation_token TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, extensions
AS $function$
DECLARE
    v_invitation public.organisation_staff_invitations%ROWTYPE;
    v_email TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_decision NOT IN ('ACCEPTED', 'REJECTED') THEN
        RAISE EXCEPTION 'Choose accept or reject.';
    END IF;

    SELECT lower(email)
    INTO v_email
    FROM auth.users
    WHERE id = auth.uid();

    SELECT *
    INTO v_invitation
    FROM public.organisation_staff_invitations
    WHERE id = p_invitation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Staff invitation not found.'
            USING ERRCODE = '42501';
    END IF;

    IF v_invitation.invited_email IS DISTINCT FROM v_email
       AND (
            p_invitation_token IS NULL
            OR v_invitation.token_hash IS DISTINCT FROM encode(digest(p_invitation_token, 'sha256'), 'hex')
       ) THEN
        RAISE EXCEPTION 'This staff invitation was not issued to your account.'
            USING ERRCODE = '42501';
    END IF;

    IF v_invitation.status <> 'PENDING' OR v_invitation.expires_at <= NOW() THEN
        UPDATE public.organisation_staff_invitations
        SET status = CASE WHEN status = 'PENDING' THEN 'EXPIRED' ELSE status END,
            responded_at = COALESCE(responded_at, NOW())
        WHERE id = v_invitation.id;
        RAISE EXCEPTION 'This staff invitation is no longer open.';
    END IF;

    IF public.current_farmer_account_id() IS NOT NULL THEN
        RAISE EXCEPTION 'A farmer account cannot accept an organisation staff invitation.';
    END IF;

    IF p_decision = 'REJECTED' THEN
        UPDATE public.organisation_staff_invitations
        SET status = 'REJECTED', responded_at = NOW()
        WHERE id = v_invitation.id;
        RETURN;
    END IF;

    INSERT INTO public.organisation_members (
        organisation_id, user_id, role, status
    )
    VALUES (
        v_invitation.organisation_id,
        auth.uid(),
        v_invitation.role,
        'ACTIVE'
    )
    ON CONFLICT (organisation_id, user_id) DO UPDATE
    SET role = EXCLUDED.role,
        status = 'ACTIVE';

    UPDATE public.organisation_staff_invitations
    SET status = 'ACCEPTED',
        accepted_by = auth.uid(),
        responded_at = NOW()
    WHERE id = v_invitation.id;

    PERFORM public.write_audit_event(
        'STAFF_INVITATION_ACCEPTED',
        'organisation_staff_invitations',
        v_invitation.id::TEXT,
        'Staff invitation accepted by the invited account.',
        v_invitation.organisation_id,
        NULL
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_own_farmer_activity()
RETURNS TABLE (
    created_at TIMESTAMPTZ,
    action TEXT,
    summary TEXT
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
    SELECT event.created_at, event.action,
        CASE event.action
            WHEN 'FARMER_INVITATION_APPROVED' THEN 'You approved a lender invitation.'
            WHEN 'FARMER_INVITATION_REJECTED' THEN 'You rejected a lender invitation.'
            WHEN 'FARMER_LINK_REVOKED' THEN 'You revoked a lender link.'
            WHEN 'FARMER_INVITATION_CREATED' THEN 'A lender invitation was issued for your review.'
            ELSE 'Your farmer account activity was recorded.'
        END
    FROM public.audit_events event
    WHERE event.farmer_account_id = public.current_farmer_account_id()
       OR event.actor_user_id = auth.uid()
    ORDER BY event.created_at DESC
    LIMIT 50;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_organisation_activity(
    p_organisation_id UUID
)
RETURNS TABLE (
    created_at TIMESTAMPTZ,
    action TEXT,
    entity_type TEXT,
    summary TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF auth.uid() IS NULL OR NOT (
        public.has_org_role(p_organisation_id, ARRAY['ORG_ADMIN', 'AUDITOR']::TEXT[])
        OR public.is_platform_admin()
    ) THEN
        RAISE EXCEPTION 'Organisation activity is limited to administrators and auditors.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT event.created_at, event.action, event.entity_type, event.summary
    FROM public.audit_events event
    WHERE event.organisation_id = p_organisation_id
    ORDER BY event.created_at DESC
    LIMIT 100;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_repayment_reminders(
    p_organisation_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_count INTEGER := 0;
    v_row RECORD;
    v_kind TEXT;
    v_account UUID;
    v_member RECORD;
    v_inserted BIGINT;
BEGIN
    IF auth.uid() IS NULL OR NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN', 'LOAN_MANAGER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'Only an organisation administrator or loan manager can create repayment reminders.'
            USING ERRCODE = '42501';
    END IF;

    FOR v_row IN
        SELECT
            schedule.id,
            schedule.due_date,
            loan.farmer_id
        FROM public.repayment_schedule schedule
        JOIN public.loans loan
          ON loan.id = schedule.loan_id
         AND loan.organisation_id = schedule.organisation_id
        WHERE schedule.organisation_id = p_organisation_id
          AND schedule.amount_paid < schedule.amount_due
          AND schedule.due_date <= CURRENT_DATE + 7
    LOOP
        v_kind := CASE WHEN v_row.due_date < CURRENT_DATE THEN 'OVERDUE' ELSE 'DUE_SOON' END;

        INSERT INTO public.repayment_reminder_log (
            organisation_id, schedule_id, reminder_on, kind
        )
        VALUES (
            p_organisation_id, v_row.id, CURRENT_DATE, v_kind
        )
        ON CONFLICT DO NOTHING
        RETURNING schedule_id INTO v_inserted;

        IF v_inserted IS NOT NULL THEN
            v_inserted := NULL;
            v_count := v_count + 1;

            SELECT link.farmer_account_id
            INTO v_account
            FROM public.farmer_organisation_links link
            WHERE link.organisation_id = p_organisation_id
              AND link.organisation_farmer_id = v_row.farmer_id
              AND link.status = 'ACTIVE';

            IF v_account IS NOT NULL THEN
                INSERT INTO public.farmer_notifications (
                    farmer_account_id, title, body
                )
                VALUES (
                    v_account,
                    CASE WHEN v_kind = 'OVERDUE' THEN 'Repayment overdue' ELSE 'Repayment reminder' END,
                    CASE
                        WHEN v_kind = 'OVERDUE' THEN 'A loan instalment is overdue. Open Loans to see the authorised repayment schedule.'
                        ELSE 'A loan instalment is due within 7 days. Open Loans to see the authorised repayment schedule.'
                    END
                );
            END IF;

            FOR v_member IN
                SELECT user_id
                FROM public.organisation_members
                WHERE organisation_id = p_organisation_id
                  AND status = 'ACTIVE'
                  AND role IN ('ORG_ADMIN', 'LOAN_MANAGER')
            LOOP
                INSERT INTO public.organisation_notifications (
                    organisation_id, user_id, title, body
                )
                VALUES (
                    p_organisation_id,
                    v_member.user_id,
                    CASE WHEN v_kind = 'OVERDUE' THEN 'Overdue instalment' ELSE 'Upcoming instalment' END,
                    'A repayment instalment needs portfolio follow-up. Invoice records are not included in this notice.'
                );
            END LOOP;
        END IF;
    END LOOP;

    RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_organisation_application()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_member RECORD;
BEGIN
    IF TG_OP = 'INSERT' OR NEW.workflow_status IS DISTINCT FROM OLD.workflow_status THEN
        FOR v_member IN
            SELECT user_id
            FROM public.organisation_members
            WHERE organisation_id = NEW.organisation_id
              AND status = 'ACTIVE'
              AND role IN ('ORG_ADMIN', 'CREDIT_OFFICER')
        LOOP
            INSERT INTO public.organisation_notifications (
                organisation_id, user_id, title, body
            )
            VALUES (
                NEW.organisation_id,
                v_member.user_id,
                CASE WHEN TG_OP = 'INSERT' THEN 'New loan application' ELSE 'Loan application status changed' END,
                'Open Applications to review the authorised record. Farmer notices do not include review comments.'
            );
        END LOOP;
    END IF;

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS loan_applications_notify_organisation ON public.loan_applications;
CREATE TRIGGER loan_applications_notify_organisation
AFTER INSERT OR UPDATE OF workflow_status ON public.loan_applications
FOR EACH ROW
EXECUTE FUNCTION public.notify_organisation_application();

ALTER FUNCTION public.register_organisation_farmer_capture(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) OWNER TO postgres;
ALTER FUNCTION public.create_organisation_staff_invitation(UUID, TEXT, TEXT, INTEGER) OWNER TO postgres;
ALTER FUNCTION public.list_organisation_staff_invitations(UUID) OWNER TO postgres;
ALTER FUNCTION public.list_my_staff_invitations() OWNER TO postgres;
ALTER FUNCTION public.respond_to_staff_invitation(UUID, TEXT, TEXT) OWNER TO postgres;
ALTER FUNCTION public.get_own_farmer_activity() OWNER TO postgres;
ALTER FUNCTION public.list_organisation_activity(UUID) OWNER TO postgres;
ALTER FUNCTION public.create_repayment_reminders(UUID) OWNER TO postgres;
ALTER FUNCTION public.notify_organisation_application() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.register_organisation_farmer_capture(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_organisation_staff_invitation(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_organisation_staff_invitations(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_my_staff_invitations() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.respond_to_staff_invitation(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_own_farmer_activity() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_organisation_activity(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_repayment_reminders(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.notify_organisation_application() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.register_organisation_farmer_capture(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_organisation_staff_invitation(UUID, TEXT, TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_organisation_staff_invitations(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_staff_invitations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_staff_invitation(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_own_farmer_activity() TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_organisation_activity(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_repayment_reminders(UUID) TO authenticated;

COMMIT;
