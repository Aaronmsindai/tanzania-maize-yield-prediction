BEGIN;

SELECT extensions.plan(16);

CREATE TEMP TABLE ready_tokens (
    label TEXT PRIMARY KEY,
    token TEXT NOT NULL
);

GRANT SELECT, INSERT, UPDATE ON ready_tokens TO authenticated;

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000d001',
    'authenticated', 'authenticated',
    'link-lender@example.invalid',
    '{"full_name":"Link Lender"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000d002',
    'authenticated', 'authenticated',
    'link-farmer-one@example.invalid',
    '{"full_name":"Link Farmer One"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000d003',
    'authenticated', 'authenticated',
    'link-farmer-two@example.invalid',
    '{"full_name":"Link Farmer Two"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES
(
    '00000000-0000-0000-0000-00000000d101',
    'Shared Name Organisation',
    'link-org-one',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000d102',
    'Shared Name Organisation',
    'link-org-two',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES
(
    '00000000-0000-0000-0000-00000000d101',
    '00000000-0000-0000-0000-00000000d001',
    'ORG_ADMIN',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000d102',
    '00000000-0000-0000-0000-00000000d001',
    'ORG_ADMIN',
    'ACTIVE'
);

INSERT INTO public.farmers (
    farmer_code, full_name, region, farm_size_ha, primary_crop, status, organisation_id
)
VALUES
(
    'LINK-FARMER-001',
    'Link Farmer Record One',
    'Mbeya',
    2,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000d101'
),
(
    'LINK-FARMER-002',
    'Link Farmer Record Two',
    'Mbeya',
    2,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000d102'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, status)
VALUES
(
    '00000000-0000-0000-0000-00000000d201',
    '00000000-0000-0000-0000-00000000d002',
    'Link Farmer One',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000d202',
    '00000000-0000-0000-0000-00000000d003',
    'Link Farmer Two',
    'ACTIVE'
);

INSERT INTO public.loan_applications (
    organisation_id, farmer_id, date, region, area_ha, loan_amount,
    expected_revenue, interest_rate, total_expenses, term_months
)
VALUES
(
    '00000000-0000-0000-0000-00000000d101',
    (SELECT id FROM public.farmers WHERE farmer_code = 'LINK-FARMER-001'),
    NOW(), 'Mbeya', 2, 100000, 200000, 10, 50000, 6
),
(
    '00000000-0000-0000-0000-00000000d101',
    (SELECT id FROM public.farmers WHERE farmer_code = 'LINK-FARMER-001'),
    NOW(), 'Mbeya', 2, 100000, 200000, 10, 50000, 6
),
(
    '00000000-0000-0000-0000-00000000d102',
    (SELECT id FROM public.farmers WHERE farmer_code = 'LINK-FARMER-002'),
    NOW(), 'Mbeya', 2, 50000, 100000, 10, 25000, 6
);

INSERT INTO public.loans (
    application_id, organisation_id, farmer_id, principal, interest_rate,
    total_repayment, repayment_plan, start_date, status
)
SELECT
    application.id,
    application.organisation_id,
    application.farmer_id,
    application.loan_amount,
    10,
    application.loan_amount * 1.1,
    'Monthly',
    CURRENT_DATE,
    'ACTIVE'
FROM public.loan_applications application
WHERE application.organisation_id IN (
    '00000000-0000-0000-0000-00000000d101',
    '00000000-0000-0000-0000-00000000d102'
);

INSERT INTO public.loan_payments (organisation_id, loan_id, amount, payment_date)
SELECT
    '00000000-0000-0000-0000-00000000d101',
    loan.id,
    10000,
    CURRENT_DATE
FROM public.loans loan
WHERE loan.organisation_id = '00000000-0000-0000-0000-00000000d101';

INSERT INTO public.loan_payments (organisation_id, loan_id, amount, payment_date)
SELECT
    '00000000-0000-0000-0000-00000000d101',
    loan.id,
    5000,
    CURRENT_DATE
FROM public.loans loan
WHERE loan.organisation_id = '00000000-0000-0000-0000-00000000d101'
LIMIT 1;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d001', true);

INSERT INTO ready_tokens (label, token)
SELECT 'targeted', invitation_token
FROM public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'LINK-FARMER-001'),
    NULL,
    72
);

RESET ROLE;

UPDATE public.farmer_link_invitations
SET farmer_account_id = '00000000-0000-0000-0000-00000000d201'
WHERE organisation_id = '00000000-0000-0000-0000-00000000d101'
  AND status = 'PENDING';

SET LOCAL ROLE authenticated;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.respond_to_farmer_link_invitation(
        (SELECT token FROM ready_tokens WHERE label = 'targeted'),
        'APPROVED',
        ARRAY['PROFILE', 'CREDIT_PASSPORT']::TEXT[]
    ) $$,
    '42501',
    'This invitation was issued to a different farmer account.',
    'A different farmer account cannot approve a targeted invitation'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d002', true);

SELECT extensions.throws_ok(
    $$ SELECT public.respond_to_farmer_link_invitation(
        (SELECT token FROM ready_tokens WHERE label = 'targeted'),
        'APPROVED',
        ARRAY[NULL]::TEXT[]
    ) $$,
    'P0001',
    'Invalid consent scope.',
    'NULL consent scopes are rejected'
);

SELECT extensions.throws_ok(
    $$ SELECT public.respond_to_farmer_link_invitation(
        (SELECT token FROM ready_tokens WHERE label = 'targeted'),
        'APPROVED',
        ARRAY['UNDERWRITING']::TEXT[]
    ) $$,
    'P0001',
    'Invalid consent scope.',
    'Unsupported consent scopes are rejected'
);

SELECT extensions.throws_ok(
    $$ SELECT public.respond_to_farmer_link_invitation(
        (SELECT token FROM ready_tokens WHERE label = 'targeted'),
        'APPROVED',
        ARRAY['PROFILE', 'PROFILE']::TEXT[]
    ) $$,
    'P0001',
    'Duplicate consent scopes are not allowed.',
    'Duplicate consent scopes are rejected'
);

SELECT public.respond_to_farmer_link_invitation(
    (SELECT token FROM ready_tokens WHERE label = 'targeted'),
    'APPROVED',
    ARRAY['PROFILE', 'LOAN_DETAILS', 'REPAYMENT_HISTORY', 'CREDIT_PASSPORT']::TEXT[]
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d001', true);

INSERT INTO ready_tokens (label, token)
SELECT 'narrow', invitation_token
FROM public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'LINK-FARMER-001'),
    NULL,
    72
);

RESET ROLE;

UPDATE public.farmer_link_invitations
SET farmer_account_id = '00000000-0000-0000-0000-00000000d201'
WHERE organisation_id = '00000000-0000-0000-0000-00000000d101'
  AND status = 'PENDING';

SET LOCAL ROLE authenticated;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d002', true);

SELECT public.respond_to_farmer_link_invitation(
    (SELECT token FROM ready_tokens WHERE label = 'narrow'),
    'APPROVED',
    ARRAY['PROFILE']::TEXT[]
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.farmer_consents consent
        JOIN public.farmer_organisation_links link ON link.id = consent.link_id
        WHERE link.farmer_account_id = '00000000-0000-0000-0000-00000000d201'
          AND consent.scope = 'CREDIT_PASSPORT'
          AND consent.revoked_at IS NULL
    ),
    0::bigint,
    'Omitted scopes from a later approval are revoked'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d001', true);

INSERT INTO ready_tokens (label, token)
SELECT 'restore', invitation_token
FROM public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'LINK-FARMER-001'),
    NULL,
    72
);

INSERT INTO ready_tokens (label, token)
SELECT 'second-org', invitation_token
FROM public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'LINK-FARMER-002'),
    NULL,
    72
);

RESET ROLE;

UPDATE public.farmer_link_invitations
SET farmer_account_id = '00000000-0000-0000-0000-00000000d201'
WHERE status = 'PENDING'
  AND organisation_farmer_id IN (
      SELECT id FROM public.farmers
      WHERE farmer_code IN ('LINK-FARMER-001', 'LINK-FARMER-002')
  );

SET LOCAL ROLE authenticated;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d002', true);

SELECT public.respond_to_farmer_link_invitation(
    (SELECT token FROM ready_tokens WHERE label = 'restore'),
    'APPROVED',
    ARRAY['LOAN_DETAILS', 'REPAYMENT_HISTORY', 'CREDIT_PASSPORT']::TEXT[]
);

SELECT public.respond_to_farmer_link_invitation(
    (SELECT token FROM ready_tokens WHERE label = 'second-org'),
    'APPROVED',
    ARRAY['CREDIT_PASSPORT']::TEXT[]
);

SELECT extensions.is(
    (
        SELECT loan_count
        FROM public.get_farmer_credit_passport()
        WHERE organisation_id = '00000000-0000-0000-0000-00000000d101'
    ),
    2::bigint,
    'Two loans with identical principal values are both counted'
);

SELECT extensions.is(
    (
        SELECT total_principal
        FROM public.get_farmer_credit_passport()
        WHERE organisation_id = '00000000-0000-0000-0000-00000000d101'
    ),
    200000::numeric,
    'Identical loan principals are summed without DISTINCT collapse'
);

SELECT extensions.is(
    (
        SELECT total_repaid
        FROM public.get_farmer_credit_passport()
        WHERE organisation_id = '00000000-0000-0000-0000-00000000d101'
    ),
    25000::numeric,
    'Multiple repayments are summed without join inflation'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.get_farmer_credit_passport()
    ),
    2::bigint,
    'Two organisations with identical names remain separate'
);

SELECT public.revoke_farmer_organisation_link(
    (
        SELECT id
        FROM public.farmer_organisation_links
        WHERE organisation_id = '00000000-0000-0000-0000-00000000d102'
    )
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.get_farmer_credit_passport()
        WHERE organisation_id = '00000000-0000-0000-0000-00000000d102'
    ),
    0::bigint,
    'Revoked consent and links exclude Credit Passport data'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.get_farmer_portal_loans()
        WHERE organisation_id = '00000000-0000-0000-0000-00000000d102'
    ),
    0::bigint,
    'Revoked links cannot expose farmer portal loan data'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d001', true);

INSERT INTO ready_tokens (label, token)
SELECT 'expired', invitation_token
FROM public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'LINK-FARMER-002'),
    NULL,
    1
);

RESET ROLE;

UPDATE public.farmer_link_invitations
SET expires_at = NOW() - INTERVAL '1 hour'
WHERE id = (
    SELECT id
    FROM public.farmer_link_invitations
    WHERE organisation_farmer_id = (SELECT id FROM public.farmers WHERE farmer_code = 'LINK-FARMER-002')
      AND status = 'PENDING'
    ORDER BY created_at DESC
    LIMIT 1
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d002', true);

SELECT extensions.is(
    public.respond_to_farmer_link_invitation(
        (SELECT token FROM ready_tokens WHERE label = 'expired'),
        'APPROVED',
        ARRAY['PROFILE']::TEXT[]
    ),
    'EXPIRED',
    'Expired invitations return EXPIRED'
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT status
        FROM public.farmer_link_invitations
        WHERE token_hash = encode(
            digest((SELECT token FROM ready_tokens WHERE label = 'expired'), 'sha256'),
            'hex'
        )
    ),
    'EXPIRED',
    'Expired invitation status persists'
);

SELECT extensions.ok(
    NOT EXISTS (
        SELECT 1
        FROM public.farmer_organisation_links
        WHERE farmer_account_id = '00000000-0000-0000-0000-00000000d201'
          AND organisation_id = '00000000-0000-0000-0000-00000000d102'
          AND status = 'ACTIVE'
    ),
    'An expired invitation does not create an active link'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d002', true);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.get_farmer_portal_applications()
    ),
    0::bigint,
    'Application status consent is required before application rows are returned'
);

SELECT extensions.is(
    (
        SELECT count(*)
        FROM public.get_farmer_portal_loans()
        WHERE organisation_id = '00000000-0000-0000-0000-00000000d101'
    ),
    2::bigint,
    'LOAN_DETAILS consent returns financial loan rows for the authorised organisation'
);

SELECT * FROM extensions.finish();

ROLLBACK;
