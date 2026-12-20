-- Migration 013: Remove redundant installment loop variable declaration.
-- PostgreSQL implicitly declares the integer variable used by a FOR loop.
-- Preserve all existing loan disbursement and repayment calculations.

BEGIN;

CREATE OR REPLACE FUNCTION public.disburse_approved_application(
    p_application_id INTEGER,
    p_start_date DATE DEFAULT CURRENT_DATE
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
    v_user_id UUID;
    v_org_id UUID;
    v_farmer_id BIGINT;
    v_principal NUMERIC;
    v_interest_rate NUMERIC;
    v_term_months INTEGER;
    v_workflow_status TEXT;
    v_initial_decision TEXT;
    v_total_repayment NUMERIC;
    v_monthly_amount NUMERIC;
    v_installment_amount NUMERIC;
    v_loan_id BIGINT;
    v_due_date DATE;
    v_updated_rows INTEGER;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF p_start_date IS NULL THEN
        RAISE EXCEPTION 'A loan start date is required.';
    END IF;

    SELECT
        organisation_id,
        farmer_id,
        loan_amount,
        interest_rate,
        term_months,
        workflow_status,
        initial_assessment_decision
    INTO
        v_org_id,
        v_farmer_id,
        v_principal,
        v_interest_rate,
        v_term_months,
        v_workflow_status,
        v_initial_decision
    FROM public.loan_applications
    WHERE id = p_application_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Application not found.';
    END IF;

    IF NOT public.has_org_role(
        v_org_id,
        ARRAY['ORG_ADMIN', 'LOAN_MANAGER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to create loans.';
    END IF;

    IF v_workflow_status <> 'APPROVED' THEN
        RAISE EXCEPTION 'Only approved applications can be disbursed.';
    END IF;

    IF v_farmer_id IS NULL THEN
        RAISE EXCEPTION 'The application must be linked to a registered farmer.';
    END IF;

    IF v_principal IS NULL OR v_principal <= 0 THEN
        RAISE EXCEPTION 'The application has an invalid loan amount.';
    END IF;

    IF v_interest_rate IS NULL OR v_interest_rate < 0 THEN
        RAISE EXCEPTION 'The application has an invalid interest rate.';
    END IF;

    IF v_term_months IS NULL OR v_term_months < 1 OR v_term_months > 120 THEN
        RAISE EXCEPTION 'The repayment term must be between 1 and 120 months.';
    END IF;

    v_total_repayment := ROUND(
        v_principal * (
            1 + (v_interest_rate / 100) * (v_term_months::NUMERIC / 12)
        ),
        2
    );

    v_monthly_amount := ROUND(
        v_total_repayment / v_term_months,
        2
    );

    INSERT INTO public.loans (
        application_id,
        farmer_id,
        principal,
        interest_rate,
        total_repayment,
        repayment_plan,
        start_date,
        status,
        organisation_id
    )
    VALUES (
        p_application_id,
        v_farmer_id,
        v_principal,
        v_interest_rate,
        v_total_repayment,
        'Monthly',
        p_start_date,
        'ACTIVE',
        v_org_id
    )
    RETURNING id INTO v_loan_id;

    FOR v_installment IN 1..v_term_months LOOP
        v_due_date := (
            p_start_date + make_interval(months => v_installment)
        )::DATE;

        IF v_installment = v_term_months THEN
            v_installment_amount := v_total_repayment
                - (v_monthly_amount * (v_term_months - 1));
        ELSE
            v_installment_amount := v_monthly_amount;
        END IF;

        INSERT INTO public.repayment_schedule (
            loan_id,
            installment_no,
            due_date,
            amount_due,
            amount_paid,
            status,
            organisation_id
        )
        VALUES (
            v_loan_id,
            v_installment,
            v_due_date,
            v_installment_amount,
            0,
            'PENDING',
            v_org_id
        );
    END LOOP;

    UPDATE public.loan_applications
    SET workflow_status = 'DISBURSED'
    WHERE id = p_application_id
      AND organisation_id = v_org_id;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;

    IF v_updated_rows <> 1 THEN
        RAISE EXCEPTION 'Application organisation mismatch during disbursement.';
    END IF;

    INSERT INTO public.application_decision_history (
        application_id,
        organisation_id,
        previous_status,
        new_status,
        officer,
        comment,
        initial_assessment_decision
    )
    VALUES (
        p_application_id,
        v_org_id,
        'APPROVED',
        'DISBURSED',
        v_user_id::TEXT,
        'Loan authorised and monthly repayment schedule created.',
        v_initial_decision
    );

    RETURN v_loan_id;
END;
$function$;

COMMIT;
