-- Migration 012: Financial payment concurrency and balance integrity
-- Serialise payment recording against loan status changes.
-- Enforce repayment schedule balance integrity at database level.

BEGIN;

-- 1. Prevent a repayment instalment from being overpaid.
ALTER TABLE public.repayment_schedule
ADD CONSTRAINT repayment_schedule_amount_paid_not_exceed_due_check
CHECK (amount_paid <= amount_due);


-- 2. Harden payment recording.
CREATE OR REPLACE FUNCTION public.record_loan_payment(
    p_schedule_id BIGINT,
    p_amount DOUBLE PRECISION,
    p_payment_date DATE,
    p_payment_method TEXT,
    p_reference TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
    v_user_id UUID;
    v_loan_id BIGINT;
    v_org_id UUID;
    v_loan_status TEXT;
    v_schedule RECORD;
    v_payment_amount NUMERIC;
    v_due NUMERIC;
    v_paid NUMERIC;
    v_remaining NUMERIC;
    v_new_paid NUMERIC;
    v_new_status TEXT;
    v_payment_id BIGINT;
    v_updated_rows INTEGER;
BEGIN
    -- Require an authenticated user.
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    -- Validate payment details.
    IF p_schedule_id IS NULL THEN
        RAISE EXCEPTION 'Select a repayment instalment.';
    END IF;

    IF p_amount IS NULL
       OR p_amount::TEXT IN ('NaN', 'Infinity', '-Infinity')
       OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be a valid positive number.';
    END IF;

    v_payment_amount := ROUND(p_amount::NUMERIC, 2);

    IF v_payment_amount <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be at least TZS 0.01.';
    END IF;

    IF p_payment_date IS NULL THEN
        RAISE EXCEPTION 'Payment date is required.';
    END IF;

    IF p_payment_method IS NULL
       OR p_payment_method NOT IN (
           'Mobile money',
           'Bank transfer',
           'Cash',
           'Other'
       ) THEN
        RAISE EXCEPTION 'Invalid payment method.';
    END IF;

    -- Read the instalment's loan and organisation identifiers.
    -- This initial lookup deliberately does not acquire a row lock.
    SELECT
        rs.loan_id,
        rs.organisation_id
    INTO
        v_loan_id,
        v_org_id
    FROM public.repayment_schedule rs
    WHERE rs.id = p_schedule_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Repayment instalment not found.';
    END IF;

    -- Verify the user's organisation role before acquiring financial locks.
    IF NOT public.has_org_role(
        v_org_id,
        ARRAY['ORG_ADMIN', 'LOAN_MANAGER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You do not have permission to record payments.';
    END IF;

    -- Lock the loan first. This serialises payment recording against
    -- concurrent changes to the loan's status.
    SELECT l.status
    INTO v_loan_status
    FROM public.loans l
    WHERE l.id = v_loan_id
      AND l.organisation_id = v_org_id
    FOR UPDATE;

    IF NOT FOUND OR v_loan_status IS DISTINCT FROM 'ACTIVE' THEN
        RAISE EXCEPTION 'Payments can only be recorded against active loans.';
    END IF;

    -- Lock the instalment second and revalidate its relationship.
    SELECT
        rs.id,
        rs.loan_id,
        rs.organisation_id,
        rs.amount_due,
        rs.amount_paid
    INTO v_schedule
    FROM public.repayment_schedule rs
    WHERE rs.id = p_schedule_id
      AND rs.loan_id = v_loan_id
      AND rs.organisation_id = v_org_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Repayment instalment changed or no longer exists.';
    END IF;

    -- Calculate outstanding balance using two-decimal precision.
    v_due := ROUND(v_schedule.amount_due::NUMERIC, 2);
    v_paid := ROUND(v_schedule.amount_paid::NUMERIC, 2);
    v_remaining := ROUND(v_due - v_paid, 2);

    IF v_remaining <= 0 THEN
        RAISE EXCEPTION 'This instalment has already been fully paid.';
    END IF;

    IF v_payment_amount > v_remaining THEN
        RAISE EXCEPTION
            'Payment exceeds the outstanding balance of %.',
            v_remaining;
    END IF;

    v_new_paid := v_paid + v_payment_amount;

    v_new_status := CASE
        WHEN v_new_paid >= v_due THEN 'PAID'
        WHEN v_new_paid > 0 THEN 'PARTIAL'
        ELSE 'PENDING'
    END;

    -- Insert the payment ledger entry.
    INSERT INTO public.loan_payments (
        organisation_id,
        loan_id,
        schedule_id,
        amount,
        payment_date,
        payment_method,
        reference,
        notes,
        recorded_by
    )
    VALUES (
        v_schedule.organisation_id,
        v_schedule.loan_id,
        v_schedule.id,
        v_payment_amount::DOUBLE PRECISION,
        p_payment_date,
        p_payment_method,
        NULLIF(BTRIM(p_reference), ''),
        NULLIF(BTRIM(p_notes), ''),
        v_user_id::TEXT
    )
    RETURNING id INTO v_payment_id;

    -- Update the instalment balance and status.
    UPDATE public.repayment_schedule
    SET
        amount_paid = v_new_paid::DOUBLE PRECISION,
        status = v_new_status
    WHERE id = v_schedule.id
      AND loan_id = v_schedule.loan_id
      AND organisation_id = v_schedule.organisation_id;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;

    IF v_updated_rows <> 1 THEN
        RAISE EXCEPTION
            'Repayment schedule update failed; payment transaction cancelled.';
    END IF;

    RETURN v_payment_id;
END;
$function$;

COMMIT;
