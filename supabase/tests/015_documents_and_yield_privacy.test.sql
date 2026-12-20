BEGIN;

SELECT extensions.plan(8);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000d001',
    'authenticated', 'authenticated',
    'doc-officer@example.invalid',
    '{"full_name":"Doc Officer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000d002',
    'authenticated', 'authenticated',
    'doc-farmer@example.invalid',
    '{"full_name":"Doc Farmer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000d003',
    'authenticated', 'authenticated',
    'doc-other@example.invalid',
    '{"full_name":"Other Farmer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000d004',
    'authenticated', 'authenticated',
    'doc-auditor@example.invalid',
    '{"full_name":"Doc Auditor"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES
(
    '00000000-0000-0000-0000-00000000d101',
    'Document Organisation',
    'document-org',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000d102',
    'Other Organisation',
    'other-document-org',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES
(
    '00000000-0000-0000-0000-00000000d101',
    '00000000-0000-0000-0000-00000000d001',
    'CREDIT_OFFICER',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000d101',
    '00000000-0000-0000-0000-00000000d004',
    'AUDITOR',
    'ACTIVE'
);

INSERT INTO public.organisation_subscriptions (organisation_id, plan_id, status)
VALUES
(
    '00000000-0000-0000-0000-00000000d101',
    'STARTER',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000d102',
    'STARTER',
    'ACTIVE'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, phone, status)
VALUES
(
    '00000000-0000-0000-0000-00000000d201',
    '00000000-0000-0000-0000-00000000d002',
    'Doc Farmer',
    '0733000002',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000d202',
    '00000000-0000-0000-0000-00000000d003',
    'Other Farmer',
    '0733000003',
    'ACTIVE'
);

INSERT INTO public.farmers (
    farmer_code, full_name, region, farm_size_ha, primary_crop, status, organisation_id
)
VALUES (
    'DOC-FARMER-001',
    'Doc Farmer Record',
    'Mbeya',
    1.5,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000d101'
);

INSERT INTO public.farmer_organisation_links (
    farmer_account_id, organisation_id, organisation_farmer_id, status
)
SELECT
    '00000000-0000-0000-0000-00000000d201',
    '00000000-0000-0000-0000-00000000d101',
    id,
    'ACTIVE'
FROM public.farmers
WHERE farmer_code = 'DOC-FARMER-001';

INSERT INTO public.loan_applications (
    organisation_id, farmer_id, loan_purpose, workflow_status, date
)
SELECT
    '00000000-0000-0000-0000-00000000d101',
    id,
    'Document application',
    'PENDING_REVIEW',
    NOW()::TEXT
FROM public.farmers
WHERE farmer_code = 'DOC-FARMER-001';

CREATE TEMP TABLE doc_fixture AS
SELECT id AS application_id
FROM public.loan_applications
WHERE loan_purpose = 'Document application';

GRANT SELECT ON doc_fixture TO authenticated;

SELECT extensions.is(
    (SELECT count(*) FROM public.list_public_plan_catalogue()),
    3::bigint,
    'The public plan catalogue lists the three organisation plans'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d002', true);

SELECT public.register_application_document(
    (SELECT application_id FROM doc_fixture),
    'FARM_RECORD',
    'farm-record.pdf',
    'application/pdf',
    1200,
    '00000000-0000-0000-0000-00000000d101/' ||
        (SELECT application_id FROM doc_fixture)::TEXT ||
        '/farm-record.pdf'
);

RESET ROLE;

SELECT extensions.is(
    (SELECT count(*) FROM public.application_documents),
    1::bigint,
    'A linked farmer can register a document on their own application'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.register_application_document(
        (SELECT application_id FROM doc_fixture),
        'OTHER',
        'other.pdf',
        'application/pdf',
        800,
        '00000000-0000-0000-0000-00000000d101/1/other.pdf'
    ) $$,
    '42501',
    'You are not authorised to attach documents to this application.',
    'Another farmer cannot attach a document to someone else''s application'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d004', true);

SELECT extensions.throws_ok(
    $$ SELECT public.record_yield_assessment(
        (SELECT application_id FROM doc_fixture),
        2026, 1.5, -8.9, 33.4, 'L1', 'L2', 'L3', 0.61, 'rf-high-yield-sample-v2', 'sample_data.csv'
    ) $$,
    '42501',
    'You are not authorised to record yield assessments.',
    'An auditor cannot record a yield assessment'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d001', true);

SELECT public.record_yield_assessment(
    (SELECT application_id FROM doc_fixture),
    2026, 1.5, -8.9, 33.4, 'L1', 'L2', 'L3', 0.61, 'rf-high-yield-sample-v2', 'sample_data.csv'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.yield_assessments),
    1::bigint,
    'A credit officer can read the organisation yield assessment'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d002', true);

SELECT extensions.is(
    (SELECT count(*) FROM public.yield_assessments),
    0::bigint,
    'A farmer cannot read yield assessments'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.list_application_documents(
            (SELECT application_id FROM doc_fixture)
        )
    ),
    1::bigint,
    'A farmer can list documents on their own application'
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT prob_high_yield
        FROM public.loan_applications
        WHERE loan_purpose = 'Document application'
    ),
    NULL::double precision,
    'Recording a yield assessment does not write a repayment-style probability onto the application'
);

SELECT * FROM extensions.finish();

ROLLBACK;
