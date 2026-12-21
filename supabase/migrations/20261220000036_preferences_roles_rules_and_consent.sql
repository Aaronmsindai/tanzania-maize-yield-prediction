BEGIN;

-- Notification preferences, permission-checked role changes,
-- configurable review rules, farmer consent updates, and subscription
-- status notices. These rules still require a human lending decision.
-- The experimental yield model is not used to approve or reject a loan.

CREATE TABLE public.farmer_notification_preferences (
    farmer_account_id UUID PRIMARY KEY
        REFERENCES public.farmer_accounts(id) ON DELETE CASCADE,
    application_updates BOOLEAN NOT NULL DEFAULT TRUE,
    repayment_reminders BOOLEAN NOT NULL DEFAULT TRUE,
    invitation_updates BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.organisation_notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    application_updates BOOLEAN NOT NULL DEFAULT TRUE,
    repayment_reminders BOOLEAN NOT NULL DEFAULT TRUE,
    subscription_notices BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.organisation_decision_rules (
    organisation_id UUID PRIMARY KEY
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    minimum_coverage NUMERIC NOT NULL DEFAULT 1.25
        CHECK (minimum_coverage > 0 AND minimum_coverage <= 10),
    review_overdue BOOLEAN NOT NULL DEFAULT TRUE,
    human_review_required BOOLEAN NOT NULL DEFAULT TRUE
        CHECK (human_review_required),
    updated_by UUID REFERENCES auth.users(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.farmer_consent_events
    DROP CONSTRAINT IF EXISTS farmer_consent_events_event_type_check;

ALTER TABLE public.farmer_consent_events
    ADD CONSTRAINT farmer_consent_events_event_type_check
    CHECK (event_type IN (
        'INVITATION_CREATED',
        'INVITATION_APPROVED',
        'INVITATION_REJECTED',
        'INVITATION_EXPIRED',
        'LINK_REVOKED',
        'LINK_REBIND_REJECTED',
        'CONSENT_UPDATED'
    ));

ALTER TABLE public.farmer_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_decision_rules ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
    public.farmer_notification_preferences,
    public.organisation_notification_preferences,
    public.organisation_decision_rules
FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.farmer_wants_notification(
    p_farmer_account_id UUID,
    p_kind TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_preferences public.farmer_notification_preferences%ROWTYPE;
BEGIN
    SELECT * INTO v_preferences
    FROM public.farmer_notification_preferences
    WHERE farmer_account_id = p_farmer_account_id;

    IF NOT FOUND THEN
        RETURN TRUE;
    END IF;

    RETURN CASE p_kind
        WHEN 'APPLICATION' THEN v_preferences.application_updates
        WHEN 'REPAYMENT' THEN v_preferences.repayment_reminders
        WHEN 'INVITATION' THEN v_preferences.invitation_updates
        ELSE TRUE
    END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.user_wants_organisation_notification(
    p_user_id UUID,
    p_kind TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_preferences public.organisation_notification_preferences%ROWTYPE;
BEGIN
    SELECT * INTO v_preferences
    FROM public.organisation_notification_preferences
    WHERE user_id = p_user_id;

    IF NOT FOUND THEN
        RETURN TRUE;
    END IF;

    RETURN CASE p_kind
        WHEN 'APPLICATION' THEN v_preferences.application_updates
        WHEN 'REPAYMENT' THEN v_preferences.repayment_reminders
        WHEN 'SUBSCRIPTION' THEN v_preferences.subscription_notices
        ELSE TRUE
    END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_own_farmer_notification_preferences(
    p_application_updates BOOLEAN,
    p_repayment_reminders BOOLEAN,
    p_invitation_updates BOOLEAN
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

    INSERT INTO public.farmer_notification_preferences (
        farmer_account_id,
        application_updates,
        repayment_reminders,
        invitation_updates,
        updated_at
    )
    VALUES (
        v_account_id,
        COALESCE(p_application_updates, TRUE),
        COALESCE(p_repayment_reminders, TRUE),
        COALESCE(p_invitation_updates, TRUE),
        NOW()
    )
    ON CONFLICT (farmer_account_id) DO UPDATE
    SET
        application_updates = EXCLUDED.application_updates,
        repayment_reminders = EXCLUDED.repayment_reminders,
        invitation_updates = EXCLUDED.invitation_updates,
        updated_at = NOW();
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_own_farmer_notification_preferences()
RETURNS TABLE (
    application_updates BOOLEAN,
    repayment_reminders BOOLEAN,
    invitation_updates BOOLEAN
)
LANGUAGE plpgsql
STABLE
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

    RETURN QUERY
    SELECT
        COALESCE(preferences.application_updates, TRUE),
        COALESCE(preferences.repayment_reminders, TRUE),
        COALESCE(preferences.invitation_updates, TRUE)
    FROM (SELECT v_account_id AS farmer_account_id) account
    LEFT JOIN public.farmer_notification_preferences preferences
      ON preferences.farmer_account_id = account.farmer_account_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_own_organisation_notification_preferences(
    p_application_updates BOOLEAN,
    p_repayment_reminders BOOLEAN,
    p_subscription_notices BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.organisation_members
        WHERE user_id = auth.uid()
          AND status = 'ACTIVE'
    ) THEN
        RAISE EXCEPTION 'An active organisation membership is required.'
            USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.organisation_notification_preferences (
        user_id,
        application_updates,
        repayment_reminders,
        subscription_notices,
        updated_at
    )
    VALUES (
        auth.uid(),
        COALESCE(p_application_updates, TRUE),
        COALESCE(p_repayment_reminders, TRUE),
        COALESCE(p_subscription_notices, TRUE),
        NOW()
    )
    ON CONFLICT (user_id) DO UPDATE
    SET
        application_updates = EXCLUDED.application_updates,
        repayment_reminders = EXCLUDED.repayment_reminders,
        subscription_notices = EXCLUDED.subscription_notices,
        updated_at = NOW();
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_own_organisation_notification_preferences()
RETURNS TABLE (
    application_updates BOOLEAN,
    repayment_reminders BOOLEAN,
    subscription_notices BOOLEAN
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

    RETURN QUERY
    SELECT
        COALESCE(preferences.application_updates, TRUE),
        COALESCE(preferences.repayment_reminders, TRUE),
        COALESCE(preferences.subscription_notices, TRUE)
    FROM (SELECT auth.uid() AS user_id) account
    LEFT JOIN public.organisation_notification_preferences preferences
      ON preferences.user_id = account.user_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_organisation_notification_read(
    p_notification_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.organisation_notifications
    SET read_at = NOW()
    WHERE id = p_notification_id
      AND user_id = auth.uid()
      AND read_at IS NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_linked_farmer_application()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_title TEXT;
    v_body TEXT;
BEGIN
    SELECT link.farmer_account_id
    INTO v_account_id
    FROM public.farmer_organisation_links link
    WHERE link.organisation_id = NEW.organisation_id
      AND link.organisation_farmer_id = NEW.farmer_id
      AND link.status = 'ACTIVE';

    IF v_account_id IS NULL THEN
        RETURN NEW;
    END IF;

    IF NOT public.farmer_wants_notification(v_account_id, 'APPLICATION') THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        v_title := 'Loan application received';
        v_body := 'Your loan application was submitted and is awaiting lender review.';
    ELSIF NEW.workflow_status IS DISTINCT FROM OLD.workflow_status THEN
        v_title := 'Loan application update';
        v_body := CASE NEW.workflow_status
            WHEN 'APPROVED' THEN 'Your lender approved the application. Open Loans to see the authorised status.'
            WHEN 'REJECTED' THEN 'Your lender did not approve the application. Open Loans to see the authorised status.'
            WHEN 'NEEDS_INFORMATION' THEN 'Your lender asked for more information on the application.'
            ELSE 'Your loan application status changed.'
        END;
    ELSE
        RETURN NEW;
    END IF;

    INSERT INTO public.farmer_notifications (
        farmer_account_id,
        title,
        body
    )
    VALUES (
        v_account_id,
        v_title,
        v_body
    );

    RETURN NEW;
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
            IF public.user_wants_organisation_notification(v_member.user_id, 'APPLICATION') THEN
                INSERT INTO public.organisation_notifications (
                    organisation_id, user_id, title, body
                )
                VALUES (
                    NEW.organisation_id,
                    v_member.user_id,
                    CASE WHEN TG_OP = 'INSERT' THEN 'New loan application' ELSE 'Loan application status changed' END,
                    'Open Applications to review the authorised record. Farmer notices do not include review comments.'
                );
            END IF;
        END LOOP;
    END IF;

    RETURN NEW;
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

            IF v_account IS NOT NULL
               AND public.farmer_wants_notification(v_account, 'REPAYMENT') THEN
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
                IF public.user_wants_organisation_notification(v_member.user_id, 'REPAYMENT') THEN
                    INSERT INTO public.organisation_notifications (
                        organisation_id, user_id, title, body
                    )
                    VALUES (
                        p_organisation_id,
                        v_member.user_id,
                        CASE WHEN v_kind = 'OVERDUE' THEN 'Overdue instalment' ELSE 'Upcoming instalment' END,
                        'A repayment instalment needs portfolio follow-up. Invoice records are not included in this notice.'
                    );
                END IF;
            END LOOP;
        END IF;
    END LOOP;

    RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.change_organisation_member_role(
    p_member_id UUID,
    p_role TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_member public.organisation_members%ROWTYPE;
    v_admin_count INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_member
    FROM public.organisation_members
    WHERE id = p_member_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation member not found.';
    END IF;

    IF NOT public.has_org_role(v_member.organisation_id, ARRAY['ORG_ADMIN']::TEXT[]) THEN
        RAISE EXCEPTION 'Only an organisation administrator can change a staff role.'
            USING ERRCODE = '42501';
    END IF;

    IF v_member.user_id = auth.uid() THEN
        RAISE EXCEPTION 'You cannot change your own organisation role.';
    END IF;

    IF v_member.status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Only an active member role can be changed.';
    END IF;

    IF p_role NOT IN ('ORG_ADMIN', 'CREDIT_OFFICER', 'LOAN_MANAGER', 'FIELD_OFFICER', 'AUDITOR') THEN
        RAISE EXCEPTION 'Choose a valid organisation role.';
    END IF;

    IF v_member.role = 'ORG_ADMIN' AND p_role <> 'ORG_ADMIN' THEN
        SELECT COUNT(*)
        INTO v_admin_count
        FROM public.organisation_members
        WHERE organisation_id = v_member.organisation_id
          AND role = 'ORG_ADMIN'
          AND status = 'ACTIVE';

        IF v_admin_count <= 1 THEN
            RAISE EXCEPTION 'The last organisation administrator cannot be removed from that role.';
        END IF;
    END IF;

    UPDATE public.organisation_members
    SET role = p_role
    WHERE id = p_member_id;

    PERFORM public.write_audit_event(
        'ORGANISATION_MEMBER_ROLE_CHANGED',
        'organisation_members',
        p_member_id::TEXT,
        'Organisation staff role changed.',
        v_member.organisation_id,
        NULL
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_organisation_decision_rules(
    p_organisation_id UUID
)
RETURNS TABLE (
    minimum_coverage NUMERIC,
    review_overdue BOOLEAN,
    human_review_required BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF auth.uid() IS NULL OR NOT public.has_active_org_membership(p_organisation_id) THEN
        RAISE EXCEPTION 'Organisation membership is required.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        COALESCE(rules.minimum_coverage, 1.25),
        COALESCE(rules.review_overdue, TRUE),
        TRUE
    FROM (SELECT p_organisation_id AS organisation_id) organisation
    LEFT JOIN public.organisation_decision_rules rules
      ON rules.organisation_id = organisation.organisation_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_organisation_decision_rules(
    p_organisation_id UUID,
    p_minimum_coverage NUMERIC,
    p_review_overdue BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
BEGIN
    IF auth.uid() IS NULL OR NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'Only an organisation administrator can change decision rules.'
            USING ERRCODE = '42501';
    END IF;

    IF p_minimum_coverage IS NULL OR p_minimum_coverage <= 0 OR p_minimum_coverage > 10 THEN
        RAISE EXCEPTION 'Minimum repayment coverage must be greater than 0 and at most 10.';
    END IF;

    INSERT INTO public.organisation_decision_rules (
        organisation_id,
        minimum_coverage,
        review_overdue,
        human_review_required,
        updated_by,
        updated_at
    )
    VALUES (
        p_organisation_id,
        p_minimum_coverage,
        COALESCE(p_review_overdue, TRUE),
        TRUE,
        auth.uid(),
        NOW()
    )
    ON CONFLICT (organisation_id) DO UPDATE
    SET
        minimum_coverage = EXCLUDED.minimum_coverage,
        review_overdue = EXCLUDED.review_overdue,
        human_review_required = TRUE,
        updated_by = auth.uid(),
        updated_at = NOW();

    PERFORM public.write_audit_event(
        'ORGANISATION_DECISION_RULES_UPDATED',
        'organisation_decision_rules',
        p_organisation_id::TEXT,
        'Organisation review rules updated. A human lending decision is still required.',
        p_organisation_id,
        NULL
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_my_farmer_links()
RETURNS TABLE (
    link_id UUID,
    organisation_id UUID,
    organisation_name TEXT,
    status TEXT,
    scopes TEXT[]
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
        link.id,
        link.organisation_id,
        organisation.name,
        link.status,
        COALESCE(
            ARRAY(
                SELECT consent.scope
                FROM public.farmer_consents consent
                WHERE consent.link_id = link.id
                  AND consent.revoked_at IS NULL
                ORDER BY consent.scope
            ),
            ARRAY[]::TEXT[]
        )
    FROM public.farmer_organisation_links link
    JOIN public.organisations organisation
      ON organisation.id = link.organisation_id
    WHERE link.farmer_account_id = public.current_farmer_account_id()
    ORDER BY organisation.name, link.status;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_own_farmer_consent_scopes(
    p_link_id UUID,
    p_scopes TEXT[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_link public.farmer_organisation_links%ROWTYPE;
    v_scope TEXT;
    v_normalised TEXT[];
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_link
    FROM public.farmer_organisation_links
    WHERE id = p_link_id
      AND farmer_account_id = v_account_id
      AND status = 'ACTIVE'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active farmer link not found.';
    END IF;

    SELECT ARRAY(
        SELECT DISTINCT scope
        FROM unnest(COALESCE(p_scopes, ARRAY[]::TEXT[])) AS scope
        WHERE scope IN (
            'PROFILE',
            'FARM_DETAILS',
            'APPLICATION_STATUS',
            'LOAN_DETAILS',
            'REPAYMENT_HISTORY',
            'CREDIT_PASSPORT'
        )
        ORDER BY scope
    )
    INTO v_normalised;

    IF COALESCE(array_length(v_normalised, 1), 0) = 0 THEN
        RAISE EXCEPTION 'Select at least one information type to share.';
    END IF;

    UPDATE public.farmer_consents
    SET revoked_at = NOW()
    WHERE link_id = p_link_id
      AND revoked_at IS NULL
      AND scope <> ALL (v_normalised);

    FOREACH v_scope IN ARRAY v_normalised LOOP
        INSERT INTO public.farmer_consents (link_id, scope, granted_at, revoked_at)
        VALUES (p_link_id, v_scope, NOW(), NULL)
        ON CONFLICT (link_id, scope) DO UPDATE
        SET granted_at = NOW(), revoked_at = NULL;
    END LOOP;

    PERFORM public.record_farmer_consent_event(
        v_account_id,
        v_link.organisation_id,
        p_link_id,
        NULL,
        'CONSENT_UPDATED',
        v_normalised
    );

    PERFORM public.write_audit_event(
        'FARMER_CONSENT_UPDATED',
        'farmer_organisation_links',
        p_link_id::TEXT,
        'Farmer updated the information shared with a lender.',
        v_link.organisation_id,
        v_account_id
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_organisation_subscription(
    p_organisation_id UUID,
    p_title TEXT,
    p_body TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_member RECORD;
BEGIN
    FOR v_member IN
        SELECT user_id
        FROM public.organisation_members
        WHERE organisation_id = p_organisation_id
          AND status = 'ACTIVE'
          AND role = 'ORG_ADMIN'
    LOOP
        IF public.user_wants_organisation_notification(v_member.user_id, 'SUBSCRIPTION') THEN
            INSERT INTO public.organisation_notifications (
                organisation_id, user_id, title, body
            )
            VALUES (
                p_organisation_id,
                v_member.user_id,
                p_title,
                p_body
            );
        END IF;
    END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.request_organisation_subscription_invoice(
    p_organisation_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_subscription public.organisation_subscriptions%ROWTYPE;
    v_amount NUMERIC;
    v_invoice_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.has_org_role(p_organisation_id, ARRAY['ORG_ADMIN']::TEXT[]) THEN
        RAISE EXCEPTION 'Organisation administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT *
    INTO v_subscription
    FROM public.organisation_subscriptions
    WHERE organisation_id = p_organisation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation subscription not found.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.billing_invoices
        WHERE organisation_id = p_organisation_id
          AND status = 'OPEN'
    ) THEN
        RAISE EXCEPTION 'An open subscription invoice already exists.';
    END IF;

    SELECT monthly_amount_tzs
    INTO v_amount
    FROM public.subscription_plans
    WHERE id = v_subscription.plan_id;

    IF v_amount IS NULL THEN
        RAISE EXCEPTION 'Subscription plan amount is not configured.';
    END IF;

    INSERT INTO public.billing_invoices (
        organisation_id, subscription_id, amount_tzs, status, due_date
    )
    VALUES (
        p_organisation_id,
        v_subscription.id,
        v_amount,
        'OPEN',
        CURRENT_DATE + 14
    )
    RETURNING id INTO v_invoice_id;

    PERFORM public.notify_organisation_subscription(
        p_organisation_id,
        'Subscription invoice opened',
        'A platform subscription invoice was opened. This notice is separate from farmer loan disbursements and repayments.'
    );

    RETURN v_invoice_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.refresh_organisation_subscription_status(
    p_organisation_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_subscription public.organisation_subscriptions%ROWTYPE;
    v_grace DATE;
    v_status TEXT;
BEGIN
    IF auth.uid() IS NULL OR NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'Organisation administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_subscription
    FROM public.organisation_subscriptions
    WHERE organisation_id = p_organisation_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Organisation subscription not found.';
    END IF;

    v_status := v_subscription.status;

    IF v_subscription.status IN ('TRIAL', 'ACTIVE', 'PAST_DUE')
       AND v_subscription.current_period_end < CURRENT_DATE THEN
        v_grace := COALESCE(v_subscription.grace_until, v_subscription.current_period_end + 7);

        IF v_grace >= CURRENT_DATE THEN
            v_status := 'PAST_DUE';
        ELSE
            v_status := 'SUSPENDED';
        END IF;

        IF v_status IS DISTINCT FROM v_subscription.status THEN
            UPDATE public.organisation_subscriptions
            SET status = v_status, updated_at = NOW()
            WHERE id = v_subscription.id;

            PERFORM public.notify_organisation_subscription(
                p_organisation_id,
                'Subscription status updated',
                CASE v_status
                    WHEN 'PAST_DUE' THEN 'The organisation subscription is past due and remains inside the existing grace period.'
                    ELSE 'The organisation subscription is suspended after the grace period. Farmer loan records were not changed.'
                END
            );
        END IF;
    END IF;

    RETURN v_status;
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_agricultural_context_observation(
    p_source_id TEXT,
    p_country_code TEXT,
    p_region TEXT,
    p_district TEXT,
    p_observed_on DATE,
    p_variable TEXT,
    p_value NUMERIC,
    p_unit TEXT,
    p_quality TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_status TEXT;
    v_id UUID;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_platform_admin() THEN
        RAISE EXCEPTION 'Platform administrator permission required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT status INTO v_status
    FROM public.agricultural_context_sources
    WHERE id = p_source_id;

    IF v_status IS DISTINCT FROM 'ACTIVE' THEN
        RAISE EXCEPTION 'Agricultural context observations can be recorded only for an active source.';
    END IF;

    IF p_quality NOT IN ('MEASURED', 'REPORTED', 'ESTIMATED') THEN
        RAISE EXCEPTION 'Choose a valid observation quality.';
    END IF;

    INSERT INTO public.agricultural_context_observations (
        source_id, country_code, region, district, observed_on, variable, value, unit, quality
    )
    VALUES (
        p_source_id,
        upper(btrim(p_country_code)),
        NULLIF(btrim(COALESCE(p_region, '')), ''),
        NULLIF(btrim(COALESCE(p_district, '')), ''),
        p_observed_on,
        btrim(p_variable),
        p_value,
        btrim(p_unit),
        p_quality
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

ALTER FUNCTION public.farmer_wants_notification(UUID, TEXT) OWNER TO postgres;
ALTER FUNCTION public.user_wants_organisation_notification(UUID, TEXT) OWNER TO postgres;
ALTER FUNCTION public.save_own_farmer_notification_preferences(BOOLEAN, BOOLEAN, BOOLEAN) OWNER TO postgres;
ALTER FUNCTION public.get_own_farmer_notification_preferences() OWNER TO postgres;
ALTER FUNCTION public.save_own_organisation_notification_preferences(BOOLEAN, BOOLEAN, BOOLEAN) OWNER TO postgres;
ALTER FUNCTION public.get_own_organisation_notification_preferences() OWNER TO postgres;
ALTER FUNCTION public.mark_organisation_notification_read(UUID) OWNER TO postgres;
ALTER FUNCTION public.notify_linked_farmer_application() OWNER TO postgres;
ALTER FUNCTION public.notify_organisation_application() OWNER TO postgres;
ALTER FUNCTION public.create_repayment_reminders(UUID) OWNER TO postgres;
ALTER FUNCTION public.change_organisation_member_role(UUID, TEXT) OWNER TO postgres;
ALTER FUNCTION public.get_organisation_decision_rules(UUID) OWNER TO postgres;
ALTER FUNCTION public.save_organisation_decision_rules(UUID, NUMERIC, BOOLEAN) OWNER TO postgres;
ALTER FUNCTION public.list_my_farmer_links() OWNER TO postgres;
ALTER FUNCTION public.update_own_farmer_consent_scopes(UUID, TEXT[]) OWNER TO postgres;
ALTER FUNCTION public.notify_organisation_subscription(UUID, TEXT, TEXT) OWNER TO postgres;
ALTER FUNCTION public.request_organisation_subscription_invoice(UUID) OWNER TO postgres;
ALTER FUNCTION public.refresh_organisation_subscription_status(UUID) OWNER TO postgres;
ALTER FUNCTION public.record_agricultural_context_observation(TEXT, TEXT, TEXT, TEXT, DATE, TEXT, NUMERIC, TEXT, TEXT) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.farmer_wants_notification(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.user_wants_organisation_notification(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_own_farmer_notification_preferences(BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_own_farmer_notification_preferences() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_own_organisation_notification_preferences(BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_own_organisation_notification_preferences() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.mark_organisation_notification_read(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.notify_linked_farmer_application() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.notify_organisation_application() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_repayment_reminders(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.change_organisation_member_role(UUID, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_organisation_decision_rules(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.save_organisation_decision_rules(UUID, NUMERIC, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_my_farmer_links() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.update_own_farmer_consent_scopes(UUID, TEXT[]) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.notify_organisation_subscription(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.request_organisation_subscription_invoice(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.refresh_organisation_subscription_status(UUID) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.record_agricultural_context_observation(TEXT, TEXT, TEXT, TEXT, DATE, TEXT, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.save_own_farmer_notification_preferences(BOOLEAN, BOOLEAN, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_own_farmer_notification_preferences() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_own_organisation_notification_preferences(BOOLEAN, BOOLEAN, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_own_organisation_notification_preferences() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_organisation_notification_read(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_repayment_reminders(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.change_organisation_member_role(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_organisation_decision_rules(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_organisation_decision_rules(UUID, NUMERIC, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_farmer_links() TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_own_farmer_consent_scopes(UUID, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_organisation_subscription_invoice(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_organisation_subscription_status(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_agricultural_context_observation(TEXT, TEXT, TEXT, TEXT, DATE, TEXT, NUMERIC, TEXT, TEXT) TO authenticated;

COMMIT;
