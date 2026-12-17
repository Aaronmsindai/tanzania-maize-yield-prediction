BEGIN;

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
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_user_id UUID;
    v_schedule RECORD;
    v_loan_status TEXT;
    v_payment_amount NUMERIC;
    v_due NUMERIC;
    v_paid NUMERIC;
    v_remaining NUMERIC;
    v_new_paid NUMERIC;
    v_new_status TEXT;
    v_payment_id BIGINT;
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

    -- Lock the instalment to prevent concurrent overpayments.
    SELECT
        rs.id,
        rs.loan_id,
        rs.organisation_id,
        rs.amount_due,
        rs.amount_paid
    INTO v_schedule
    FROM public.repayment_schedule rs
    WHERE rs.id = p_schedule_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Repayment instalment not found.';
    END IF;

    -- Check organisation membership and permitted role.
    IF NOT public.has_org_role(
        v_schedule.organisation_id,
        ARRAY['ORG_ADMIN', 'LOAN_MANAGER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You do not have permission to record payments.';
    END IF;

    -- Confirm that the associated loan belongs to this organisation
    -- and is still active.
    SELECT l.status
    INTO v_loan_status
    FROM public.loans l
    WHERE l.id = v_schedule.loan_id
      AND l.organisation_id = v_schedule.organisation_id;

    IF NOT FOUND OR v_loan_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Payments can only be recorded against active loans.';
    END IF;

    -- Calculate outstanding balance using two-decimal precision.
    v_due := ROUND(v_schedule.amount_due::NUMERIC, 2);
    v_paid := ROUND(COALESCE(v_schedule.amount_paid, 0)::NUMERIC, 2);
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
      AND organisation_id = v_schedule.organisation_id;

    RETURN v_payment_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.record_loan_payment(
    BIGINT,
    DOUBLE PRECISION,
    DATE,
    TEXT,
    TEXT,
    TEXT
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.record_loan_payment(
    BIGINT,
    DOUBLE PRECISION,
    DATE,
    TEXT,
    TEXT,
    TEXT
) TO authenticated;

COMMIT;
