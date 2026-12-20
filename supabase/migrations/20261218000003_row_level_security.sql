BEGIN;

-- =========================================================
-- AGRICREDIT PRO: MIGRATION 003
-- Organisation-level Row Level Security
-- =========================================================

-- 1. Membership helper functions.
-- SECURITY DEFINER avoids recursive RLS checks when policies
-- inspect organisation_members.
-- The migration must be executed by the postgres owner.

CREATE OR REPLACE FUNCTION public.has_active_org_membership(
    p_organisation_id UUID
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.organisation_members om
        JOIN public.organisations o
          ON o.id = om.organisation_id
        WHERE om.organisation_id = p_organisation_id
          AND om.user_id = auth.uid()
          AND om.status = 'ACTIVE'
          AND o.status = 'ACTIVE'
    );
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(
    p_organisation_id UUID,
    p_allowed_roles TEXT[]
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.organisation_members om
        JOIN public.organisations o
          ON o.id = om.organisation_id
        WHERE om.organisation_id = p_organisation_id
          AND om.user_id = auth.uid()
          AND om.status = 'ACTIVE'
          AND o.status = 'ACTIVE'
          AND om.role = ANY(p_allowed_roles)
    );
$$;

REVOKE ALL ON FUNCTION
    public.has_active_org_membership(UUID)
    FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION
    public.has_org_role(UUID, TEXT[])
    FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
    public.has_active_org_membership(UUID)
    TO authenticated;

GRANT EXECUTE ON FUNCTION
    public.has_org_role(UUID, TEXT[])
    TO authenticated;


-- 2. Remove existing API-role table privileges.
-- The table owner retains ownership privileges.

REVOKE ALL PRIVILEGES ON TABLE
    public.organisations,
    public.organisation_members,
    public.farmers,
    public.loan_applications,
    public.loans,
    public.repayment_schedule,
    public.loan_payments,
    public.application_decision_history
FROM anon, authenticated, service_role;

-- 3. Grant authenticated users read access.
-- RLS will determine which rows they can see.

GRANT SELECT ON TABLE
    public.organisations,
    public.organisation_members,
    public.farmers,
    public.loan_applications,
    public.loans,
    public.repayment_schedule,
    public.loan_payments,
    public.application_decision_history
TO authenticated;

-- 4. Grant permitted insert operations.

GRANT INSERT ON TABLE
    public.farmers,
    public.loan_applications,
    public.loans,
    public.repayment_schedule,
    public.loan_payments,
    public.application_decision_history
TO authenticated;

-- 5. Grant permitted update operations.

GRANT UPDATE ON TABLE
    public.farmers,
    public.loan_applications,
    public.loans,
    public.repayment_schedule
TO authenticated;

-- 6. Explicit server-side service_role privileges.
-- NEVER expose the service_role key in browser code.

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.organisations,
    public.organisation_members,
    public.farmers,
    public.loan_applications,
    public.loans,
    public.repayment_schedule,
    public.loan_payments,
    public.application_decision_history
TO service_role;

-- 7. Configure sequence access for generated numeric IDs.

REVOKE ALL PRIVILEGES ON SEQUENCE
    public.application_decision_history_id_seq,
    public.farmers_id_seq,
    public.loan_applications_id_seq,
    public.loan_payments_id_seq,
    public.loans_id_seq,
    public.repayment_schedule_id_seq
FROM PUBLIC, anon, authenticated, service_role;

GRANT USAGE, SELECT ON SEQUENCE
    public.application_decision_history_id_seq,
    public.farmers_id_seq,
    public.loan_applications_id_seq,
    public.loan_payments_id_seq,
    public.loans_id_seq,
    public.repayment_schedule_id_seq
TO authenticated, service_role;


-- 8. Enable RLS on all eight tables.

ALTER TABLE public.organisations
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.organisation_members
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.farmers
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.loan_applications
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.loans
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.repayment_schedule
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.loan_payments
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.application_decision_history
    ENABLE ROW LEVEL SECURITY;


-- 9. Organisations.
-- Members can view their own active organisation.
-- Organisation creation and configuration are server-controlled.

CREATE POLICY organisations_select_member
ON public.organisations
FOR SELECT TO authenticated
USING (
    public.has_active_org_membership(id)
);


-- 10. Organisation memberships.
-- Users can see their own membership.
-- Administrators can see memberships in their organisation.
-- Administrators cannot promote themselves or create another
-- ORG_ADMIN through ordinary browser requests.

CREATE POLICY organisation_members_select
ON public.organisation_members
FOR SELECT TO authenticated
USING (
    user_id = (SELECT auth.uid())
    OR public.has_org_role(
        organisation_id,
        ARRAY['ORG_ADMIN']::TEXT[]
    )
);

-- 11. Farmers.
-- Admin, credit officers and loan managers can manage records.
-- Auditors have read-only access.

CREATE POLICY farmers_select
ON public.farmers
FOR SELECT TO authenticated
USING (
    public.has_active_org_membership(organisation_id)
);

CREATE POLICY farmers_insert
ON public.farmers
FOR INSERT TO authenticated
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'CREDIT_OFFICER',
            'LOAN_MANAGER'
        ]::TEXT[]
    )
);

CREATE POLICY farmers_update
ON public.farmers
FOR UPDATE TO authenticated
USING (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'CREDIT_OFFICER',
            'LOAN_MANAGER'
        ]::TEXT[]
    )
)
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'CREDIT_OFFICER',
            'LOAN_MANAGER'
        ]::TEXT[]
    )
);


-- 12. Loan applications.
-- Credit officers and administrators can create and update.
-- Other active members can read.

CREATE POLICY applications_select
ON public.loan_applications
FOR SELECT TO authenticated
USING (
    public.has_active_org_membership(organisation_id)
);

CREATE POLICY applications_insert
ON public.loan_applications
FOR INSERT TO authenticated
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'CREDIT_OFFICER'
        ]::TEXT[]
    )
);

CREATE POLICY applications_update
ON public.loan_applications
FOR UPDATE TO authenticated
USING (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'CREDIT_OFFICER'
        ]::TEXT[]
    )
)
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'CREDIT_OFFICER'
        ]::TEXT[]
    )
);


-- 13. Loans.
-- Administrators and loan managers can create and update.

CREATE POLICY loans_select
ON public.loans
FOR SELECT TO authenticated
USING (
    public.has_active_org_membership(organisation_id)
);

CREATE POLICY loans_insert
ON public.loans
FOR INSERT TO authenticated
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'LOAN_MANAGER'
        ]::TEXT[]
    )
);

CREATE POLICY loans_update
ON public.loans
FOR UPDATE TO authenticated
USING (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'LOAN_MANAGER'
        ]::TEXT[]
    )
)
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'LOAN_MANAGER'
        ]::TEXT[]
    )
);


-- 14. Repayment schedules.

CREATE POLICY repayment_schedule_select
ON public.repayment_schedule
FOR SELECT TO authenticated
USING (
    public.has_active_org_membership(organisation_id)
);

CREATE POLICY repayment_schedule_insert
ON public.repayment_schedule
FOR INSERT TO authenticated
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'LOAN_MANAGER'
        ]::TEXT[]
    )
);

CREATE POLICY repayment_schedule_update
ON public.repayment_schedule
FOR UPDATE TO authenticated
USING (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'LOAN_MANAGER'
        ]::TEXT[]
    )
)
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'LOAN_MANAGER'
        ]::TEXT[]
    )
);


-- 15. Loan payments.
-- Payments can be recorded but not edited or deleted through
-- ordinary authenticated browser requests.

CREATE POLICY loan_payments_select
ON public.loan_payments
FOR SELECT TO authenticated
USING (
    public.has_active_org_membership(organisation_id)
);

CREATE POLICY loan_payments_insert
ON public.loan_payments
FOR INSERT TO authenticated
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'LOAN_MANAGER'
        ]::TEXT[]
    )
);


-- 16. Decision history.
-- History entries are readable by organisation members.
-- Administrators and credit officers can append entries.
-- Existing history cannot be edited or deleted through the frontend.

CREATE POLICY decision_history_select
ON public.application_decision_history
FOR SELECT TO authenticated
USING (
    public.has_active_org_membership(organisation_id)
);

CREATE POLICY decision_history_insert
ON public.application_decision_history
FOR INSERT TO authenticated
WITH CHECK (
    public.has_org_role(
        organisation_id,
        ARRAY[
            'ORG_ADMIN',
            'CREDIT_OFFICER'
        ]::TEXT[]
    )
);



-- 17. Prevent records from being transferred between organisations.
-- Organisation ownership is immutable after record creation.

CREATE OR REPLACE FUNCTION public.prevent_organisation_transfer()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
    IF NEW.organisation_id IS DISTINCT FROM OLD.organisation_id THEN
        RAISE EXCEPTION 'Changing organisation_id is not permitted.'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER farmers_organisation_immutable
BEFORE UPDATE ON public.farmers
FOR EACH ROW EXECUTE FUNCTION public.prevent_organisation_transfer();

CREATE TRIGGER applications_organisation_immutable
BEFORE UPDATE ON public.loan_applications
FOR EACH ROW EXECUTE FUNCTION public.prevent_organisation_transfer();

CREATE TRIGGER loans_organisation_immutable
BEFORE UPDATE ON public.loans
FOR EACH ROW EXECUTE FUNCTION public.prevent_organisation_transfer();

CREATE TRIGGER repayment_schedule_organisation_immutable
BEFORE UPDATE ON public.repayment_schedule
FOR EACH ROW EXECUTE FUNCTION public.prevent_organisation_transfer();

CREATE TRIGGER loan_payments_organisation_immutable
BEFORE UPDATE ON public.loan_payments
FOR EACH ROW EXECUTE FUNCTION public.prevent_organisation_transfer();

CREATE TRIGGER decision_history_organisation_immutable
BEFORE UPDATE ON public.application_decision_history
FOR EACH ROW EXECUTE FUNCTION public.prevent_organisation_transfer();

CREATE TRIGGER organisation_members_organisation_immutable
BEFORE UPDATE ON public.organisation_members
FOR EACH ROW EXECUTE FUNCTION public.prevent_organisation_transfer();


COMMIT;
