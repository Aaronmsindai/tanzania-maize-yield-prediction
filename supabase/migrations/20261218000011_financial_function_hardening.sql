-- Migration 011: Financial function hardening
-- Explicitly scope application updates to their organisation.
-- Preserve existing role restrictions and financial logic.

BEGIN;

-- 1. Harden loan disbursement.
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
    v_installment INTEGER;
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


-- 2. Harden application review.
CREATE OR REPLACE FUNCTION public.review_loan_application(
    p_application_id INTEGER,
    p_decision TEXT,
    p_comment TEXT,
    p_override_justification TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
    v_user_id UUID;
    v_org_id UUID;
    v_previous_status TEXT;
    v_initial_decision TEXT;
    v_decision TEXT;
    v_comment TEXT;
    v_updated_rows INTEGER;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    v_decision := UPPER(TRIM(p_decision));
    v_comment := NULLIF(TRIM(p_comment), '');

    IF v_decision IS NULL OR v_decision NOT IN (
        'APPROVED',
        'REJECTED',
        'NEEDS_INFORMATION'
    ) THEN
        RAISE EXCEPTION 'Invalid application decision.';
    END IF;

    IF v_decision IN ('REJECTED', 'NEEDS_INFORMATION')
       AND v_comment IS NULL THEN
        RAISE EXCEPTION 'A comment is required for this decision.';
    END IF;

    SELECT
        organisation_id,
        workflow_status,
        initial_assessment_decision
    INTO
        v_org_id,
        v_previous_status,
        v_initial_decision
    FROM public.loan_applications
    WHERE id = p_application_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Application not found.';
    END IF;

    IF NOT public.has_org_role(
        v_org_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to review applications.';
    END IF;

    IF v_previous_status NOT IN (
        'PENDING_REVIEW',
        'UNDER_REVIEW',
        'NEEDS_INFORMATION'
    ) THEN
        RAISE EXCEPTION 'This application cannot be reviewed in its current status.';
    END IF;

    IF v_initial_decision IS NOT NULL
       AND UPPER(v_initial_decision) <> v_decision
       AND NULLIF(TRIM(p_override_justification), '') IS NULL THEN
        RAISE EXCEPTION 'A justification is required when overriding the initial assessment.';
    END IF;

    UPDATE public.loan_applications
    SET
        workflow_status = v_decision,
        reviewed_by = v_user_id::TEXT,
        reviewed_at = NOW(),
        review_comment = v_comment
    WHERE id = p_application_id
      AND organisation_id = v_org_id;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;

    IF v_updated_rows <> 1 THEN
        RAISE EXCEPTION 'Application organisation mismatch during review.';
    END IF;

    INSERT INTO public.application_decision_history (
        application_id,
        organisation_id,
        previous_status,
        new_status,
        officer,
        comment,
        initial_assessment_decision,
        override_justification
    )
    VALUES (
        p_application_id,
        v_org_id,
        v_previous_status,
        v_decision,
        v_user_id::TEXT,
        v_comment,
        v_initial_decision,
        NULLIF(TRIM(p_override_justification), '')
    );
END;
$function$;

COMMIT;
