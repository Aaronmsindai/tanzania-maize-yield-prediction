BEGIN;

SELECT extensions.plan(29);

-- ============================================================
-- 1. Isolated users and organisations
-- ============================================================

INSERT INTO auth.users (
    id, aud, role, email, raw_user_meta_data
)
VALUES
(
    '00000000-0000-0000-0000-00000000e301',
    'authenticated', 'authenticated',
    'finance-admin-test@example.invalid',
    '{"full_name":"Finance Admin"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000e302',
    'authenticated', 'authenticated',
    'finance-officer-test@example.invalid',
    '{"full_name":"Finance Officer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000e303',
    'authenticated', 'authenticated',
    'finance-manager-test@example.invalid',
    '{"full_name":"Finance Manager"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000e304',
    'authenticated', 'authenticated',
    'finance-auditor-test@example.invalid',
    '{"full_name":"Finance Auditor"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000e305',
    'authenticated', 'authenticated',
    'finance-other-admin-test@example.invalid',
    '{"full_name":"Other Organisation Admin"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES
(
    '00000000-0000-0000-0000-00000000e401',
    'Financial Test Organisation A',
    'financial-test-org-a',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e402',
    'Financial Test Organisation B',
    'financial-test-org-b',
    'ACTIVE'
);

INSERT INTO public.organisation_members (
    organisation_id, user_id, role, status
)
VALUES
(
    '00000000-0000-0000-0000-00000000e401',
    '00000000-0000-0000-0000-00000000e301',
    'ORG_ADMIN', 'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e401',
    '00000000-0000-0000-0000-00000000e302',
    'CREDIT_OFFICER', 'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e401',
    '00000000-0000-0000-0000-00000000e303',
    'LOAN_MANAGER', 'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e401',
    '00000000-0000-0000-0000-00000000e304',
    'AUDITOR', 'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e402',
    '00000000-0000-0000-0000-00000000e305',
    'ORG_ADMIN', 'ACTIVE'
);

-- ============================================================
-- 2. Farmers and applications
-- ============================================================

INSERT INTO public.farmers (
    id, farmer_code, full_name, region, organisation_id, status
)
VALUES
(
    900301, 'FIN-TEST-A', 'Financial Test Farmer A',
    'Mbeya', '00000000-0000-0000-0000-00000000e401', 'Active'
),
(
    900302, 'FIN-TEST-B', 'Financial Test Farmer B',
    'Geita', '00000000-0000-0000-0000-00000000e402', 'Active'
);

INSERT INTO public.loan_applications (
    id,
    organisation_id,
    farmer_id,
    loan_amount,
    interest_rate,
    term_months,
    workflow_status,
    initial_assessment_decision
)
VALUES
-- Application for an ordinary approval.
(
    900301,
    '00000000-0000-0000-0000-00000000e401',
    900301,
    120000,
    12,
    12,
    'PENDING_REVIEW',
    'APPROVED'
),
-- Application requiring an override.
(
    900302,
    '00000000-0000-0000-0000-00000000e401',
    900301,
    100000,
    10,
    12,
    'PENDING_REVIEW',
    'REJECTED'
),
-- Approved application for disbursement.
(
    900303,
    '00000000-0000-0000-0000-00000000e401',
    900301,
    120000,
    12,
    12,
    'APPROVED',
    'APPROVED'
),
-- Application belonging to organisation B.
(
    900304,
    '00000000-0000-0000-0000-00000000e402',
    900302,
    100000,
    10,
    12,
    'PENDING_REVIEW',
    'APPROVED'
);

SET LOCAL ROLE authenticated;

-- ============================================================
-- 3. Application review
-- ============================================================

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000e302',
    true
);

SELECT public.review_loan_application(
    900301, 'APPROVED', 'Assessment verified.', NULL
);

SELECT extensions.is(
    (
        SELECT workflow_status
        FROM public.loan_applications
        WHERE id = 900301
    ),
    'APPROVED'::text,
    'Credit officer can approve a pending application'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.application_decision_history
        WHERE application_id = 900301
          AND new_status = 'APPROVED'
          AND organisation_id = '00000000-0000-0000-0000-00000000e401'
    ),
    1::bigint,
    'Application approval creates organisation-scoped decision history'
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_loan_application(
        900302, 'REJECTED', '', NULL
    ) $$,
    'P0001',
    'A comment is required for this decision.',
    'Rejecting an application without a comment is prevented'
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_loan_application(
        900302, 'APPROVED', 'Reviewed.', NULL
    ) $$,
    'P0001',
    'A justification is required when overriding the initial assessment.',
    'Overriding the initial assessment requires justification'
);

SELECT public.review_loan_application(
    900302,
    'APPROVED',
    'Additional evidence supports approval.',
    'The original model assessment was based on incomplete yield data.'
);

SELECT extensions.is(
    (
        SELECT workflow_status
        FROM public.loan_applications
        WHERE id = 900302
    ),
    'APPROVED'::text,
    'A justified assessment override can be approved'
);

SELECT extensions.throws_ok(
    $$ SELECT public.review_loan_application(
        900304, 'APPROVED', 'Cross-organisation attempt.', NULL
    ) $$,
    'P0001',
    'You are not authorised to review applications.',
    'Credit officer cannot review another organisation application'
);

-- ============================================================
-- 4. Loan disbursement
-- ============================================================

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000e302',
    true
);

-- Approve the application through the authorised review workflow.
SELECT public.review_loan_application(
    900303,
    'APPROVED',
    'Approved for disbursement testing.',
    NULL
);

SELECT extensions.throws_ok(
    $$ SELECT public.disburse_approved_application(
        900303, DATE '2026-12-18'
    ) $$,
    'P0001',
    'You are not authorised to create loans.',
    'Credit officer cannot disburse an approved loan'
);

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000e303',
    true
);

SELECT extensions.ok(
    public.disburse_approved_application(
        900303, DATE '2026-12-18'
    ) > 0,
    'Loan manager can disburse an approved application'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.loans
        WHERE application_id = 900303
          AND organisation_id = '00000000-0000-0000-0000-00000000e401'
    ),
    1::bigint,
    'Disbursement creates exactly one organisation-scoped loan'
);

SELECT extensions.is(
    (
        SELECT total_repayment
        FROM public.loans
        WHERE application_id = 900303
    ),
    134400::double precision,
    'Loan repayment total uses the expected simple-interest calculation'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.repayment_schedule rs
        JOIN public.loans l ON l.id = rs.loan_id
        WHERE l.application_id = 900303
    ),
    12::bigint,
    'Disbursement creates twelve monthly repayment instalments'
);

SELECT extensions.is(
    (
        SELECT sum(rs.amount_due)
        FROM public.repayment_schedule rs
        JOIN public.loans l ON l.id = rs.loan_id
        WHERE l.application_id = 900303
    ),
    134400::double precision,
    'Repayment instalments sum to the total loan repayment'
);

SELECT extensions.is(
    (
        SELECT workflow_status
        FROM public.loan_applications
        WHERE id = 900303
    ),
    'DISBURSED'::text,
    'Successful disbursement changes application status to DISBURSED'
);

SELECT extensions.throws_ok(
    $$ SELECT public.disburse_approved_application(
        900303, DATE '2026-12-18'
    ) $$,
    'P0001',
    'Only approved applications can be disbursed.',
    'An already disbursed application cannot be disbursed again'
);

SELECT extensions.throws_ok(
    $$ SELECT public.disburse_approved_application(
        900304, DATE '2026-12-18'
    ) $$,
    'P0001',
    'You are not authorised to create loans.',
    'Loan manager cannot disburse another organisation application'
);

-- ============================================================
-- 5. Partial and full repayments
-- ============================================================

SELECT extensions.ok(
    public.record_loan_payment(
        (
            SELECT rs.id
            FROM public.repayment_schedule rs
            JOIN public.loans l ON l.id = rs.loan_id
            WHERE l.application_id = 900303
              AND rs.installment_no = 1
        ),
        5000,
        DATE '2027-01-18',
        'Mobile money',
        'FIN-TEST-PARTIAL',
        'First partial payment'
    ) > 0,
    'Loan manager can record a valid partial payment'
);

SELECT extensions.is(
    (
        SELECT rs.amount_paid
        FROM public.repayment_schedule rs
        JOIN public.loans l ON l.id = rs.loan_id
        WHERE l.application_id = 900303
          AND rs.installment_no = 1
    ),
    5000::double precision,
    'Partial payment updates the amount paid'
);

SELECT extensions.is(
    (
        SELECT rs.status
        FROM public.repayment_schedule rs
        JOIN public.loans l ON l.id = rs.loan_id
        WHERE l.application_id = 900303
          AND rs.installment_no = 1
    ),
    'PARTIAL'::text,
    'Partial payment changes instalment status to PARTIAL'
);

SELECT extensions.ok(
    public.record_loan_payment(
        (
            SELECT rs.id
            FROM public.repayment_schedule rs
            JOIN public.loans l ON l.id = rs.loan_id
            WHERE l.application_id = 900303
              AND rs.installment_no = 1
        ),
        6200,
        DATE '2027-01-19',
        'Bank transfer',
        'FIN-TEST-FULL',
        'Remaining instalment balance'
    ) > 0,
    'Loan manager can record the remaining instalment balance'
);

SELECT extensions.is(
    (
        SELECT rs.amount_paid
        FROM public.repayment_schedule rs
        JOIN public.loans l ON l.id = rs.loan_id
        WHERE l.application_id = 900303
          AND rs.installment_no = 1
    ),
    11200::double precision,
    'Full repayment records the complete instalment amount'
);

SELECT extensions.is(
    (
        SELECT rs.status
        FROM public.repayment_schedule rs
        JOIN public.loans l ON l.id = rs.loan_id
        WHERE l.application_id = 900303
          AND rs.installment_no = 1
    ),
    'PAID'::text,
    'Fully repaid instalment changes status to PAID'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.loan_payments lp
        JOIN public.loans l ON l.id = lp.loan_id
        WHERE l.application_id = 900303
          AND lp.organisation_id = '00000000-0000-0000-0000-00000000e401'
    ),
    2::bigint,
    'Both payment transactions are recorded in the ledger'
);

-- ============================================================
-- 6. Payment overrun and database balance integrity
-- ============================================================

-- Record a partial payment against the second instalment.
SELECT extensions.ok(
    public.record_loan_payment(
        (
            SELECT rs.id
            FROM public.repayment_schedule rs
            JOIN public.loans l ON l.id = rs.loan_id
            WHERE l.application_id = 900303
              AND rs.installment_no = 2
        ),
        5000,
        DATE '2027-01-20',
        'Cash',
        'FIN-TEST-SECOND-PARTIAL',
        'Partial payment for overpayment test'
    ) > 0,
    'A partial payment can be recorded against the second instalment'
);

-- The remaining balance is 6,200. Reject a payment of 6,201.
SELECT extensions.throws_ok(
    $$ SELECT public.record_loan_payment(
        (
            SELECT rs.id
            FROM public.repayment_schedule rs
            JOIN public.loans l ON l.id = rs.loan_id
            WHERE l.application_id = 900303
              AND rs.installment_no = 2
        ),
        6201,
        DATE '2027-01-21',
        'Cash',
        NULL,
        NULL
    ) $$,
    'P0001',
    'Payment exceeds the outstanding balance of 6200.00.',
    'Payment exceeding a partially paid instalment balance is rejected'
);

-- Temporarily use the database owner to test the CHECK constraint
-- independently of authenticated-role table permissions.
RESET ROLE;

SELECT extensions.throws_ok(
    $$ UPDATE public.repayment_schedule
       SET amount_paid = amount_due + 1
       WHERE loan_id = (
           SELECT id
           FROM public.loans
           WHERE application_id = 900303
       )
       AND installment_no = 2 $$,
    '23514',
    'new row for relation "repayment_schedule" violates check constraint "repayment_schedule_amount_paid_not_exceed_due_check"',
    'Database constraint prevents amount paid from exceeding amount due'
);

-- Restore the authenticated role for the remaining security tests.
SET LOCAL ROLE authenticated;

SELECT extensions.throws_ok(
    $$ SELECT public.record_loan_payment(
        (
            SELECT rs.id
            FROM public.repayment_schedule rs
            JOIN public.loans l ON l.id = rs.loan_id
            WHERE l.application_id = 900303
              AND rs.installment_no = 1
        ),
        1,
        DATE '2027-01-20',
        'Cash',
        NULL,
        NULL
    ) $$,
    'P0001',
    'This instalment has already been fully paid.',
    'An additional payment against a fully paid instalment is rejected'
);

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000e302',
    true
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_loan_payment(
        (
            SELECT rs.id
            FROM public.repayment_schedule rs
            JOIN public.loans l ON l.id = rs.loan_id
            WHERE l.application_id = 900303
              AND rs.installment_no = 2
        ),
        100,
        DATE '2027-01-20',
        'Cash',
        NULL,
        NULL
    ) $$,
    'P0001',
    'You do not have permission to record payments.',
    'Credit officer cannot record loan repayments'
);

SELECT set_config(
    'request.jwt.claim.sub',
    '00000000-0000-0000-0000-00000000e303',
    true
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_loan_payment(
        (
            SELECT rs.id
            FROM public.repayment_schedule rs
            JOIN public.loans l ON l.id = rs.loan_id
            WHERE l.application_id = 900303
              AND rs.installment_no = 2
        ),
        100,
        DATE '2027-01-20',
        'Cryptocurrency',
        NULL,
        NULL
    ) $$,
    'P0001',
    'Invalid payment method.',
    'Unsupported payment methods are rejected'
);

SELECT set_config(
    'request.jwt.claim.sub',
    '',
    true
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_loan_payment(
        (
            SELECT rs.id
            FROM public.repayment_schedule rs
            JOIN public.loans l ON l.id = rs.loan_id
            WHERE l.application_id = 900303
              AND rs.installment_no = 2
        ),
        100,
        DATE '2027-01-20',
        'Cash',
        NULL,
        NULL
    ) $$,
    'P0001',
    'Authentication required.',
    'Unauthenticated users cannot record repayments'
);

SELECT * FROM extensions.finish();

ROLLBACK;
