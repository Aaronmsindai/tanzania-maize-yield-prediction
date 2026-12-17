BEGIN;

REVOKE INSERT, UPDATE, DELETE
ON public.loan_applications
FROM authenticated;

REVOKE INSERT, UPDATE, DELETE
ON public.loans
FROM authenticated;

REVOKE INSERT, UPDATE, DELETE
ON public.repayment_schedule
FROM authenticated;

REVOKE INSERT, UPDATE, DELETE
ON public.loan_payments
FROM authenticated;

REVOKE INSERT, UPDATE, DELETE
ON public.application_decision_history
FROM authenticated;

GRANT INSERT
ON public.loan_applications
TO authenticated;

GRANT INSERT, UPDATE
ON public.farmers
TO authenticated;

GRANT USAGE, SELECT
ON SEQUENCE public.loan_applications_id_seq,
             public.farmers_id_seq
TO authenticated;

DROP POLICY IF EXISTS applications_update
ON public.loan_applications;

DROP POLICY IF EXISTS loans_insert
ON public.loans;

DROP POLICY IF EXISTS loans_update
ON public.loans;

DROP POLICY IF EXISTS repayment_schedule_insert
ON public.repayment_schedule;

DROP POLICY IF EXISTS repayment_schedule_update
ON public.repayment_schedule;

DROP POLICY IF EXISTS loan_payments_insert
ON public.loan_payments;

DROP POLICY IF EXISTS decision_history_insert
ON public.application_decision_history;

CREATE OR REPLACE FUNCTION
public.enforce_new_loan_application_pending_review()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
    NEW.workflow_status := 'PENDING_REVIEW';
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.review_comment := NULL;

    RETURN NEW;
END;
$function$;

ALTER FUNCTION
public.enforce_new_loan_application_pending_review()
OWNER TO postgres;

REVOKE ALL ON FUNCTION
public.enforce_new_loan_application_pending_review()
FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS
loan_applications_enforce_initial_review
ON public.loan_applications;

CREATE TRIGGER
loan_applications_enforce_initial_review
BEFORE INSERT ON public.loan_applications
FOR EACH ROW
EXECUTE FUNCTION
public.enforce_new_loan_application_pending_review();

COMMIT;
