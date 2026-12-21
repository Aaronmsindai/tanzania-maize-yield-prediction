BEGIN;

SELECT extensions.plan(16);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data)
VALUES
(
    '00000000-0000-0000-0000-00000000e001',
    'authenticated', 'authenticated',
    'privacy-lender@example.invalid',
    '{"full_name":"Privacy Lender"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000e002',
    'authenticated', 'authenticated',
    'privacy-farmer-one@example.invalid',
    '{"full_name":"Privacy Farmer One"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000e003',
    'authenticated', 'authenticated',
    'privacy-farmer-two@example.invalid',
    '{"full_name":"Privacy Farmer Two"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000e004',
    'authenticated', 'authenticated',
    'privacy-officer@example.invalid',
    '{"full_name":"Privacy Officer"}'::jsonb
),
(
    '00000000-0000-0000-0000-00000000e005',
    'authenticated', 'authenticated',
    'privacy-other-lender@example.invalid',
    '{"full_name":"Other Lender"}'::jsonb
);

INSERT INTO public.organisations (id, name, slug, status)
VALUES
(
    '00000000-0000-0000-0000-00000000e101',
    'Privacy Organisation',
    'privacy-org',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e102',
    'Other Privacy Organisation',
    'privacy-org-other',
    'ACTIVE'
);

INSERT INTO public.organisation_members (organisation_id, user_id, role, status)
VALUES
(
    '00000000-0000-0000-0000-00000000e101',
    '00000000-0000-0000-0000-00000000e001',
    'ORG_ADMIN',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e101',
    '00000000-0000-0000-0000-00000000e004',
    'CREDIT_OFFICER',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e102',
    '00000000-0000-0000-0000-00000000e005',
    'ORG_ADMIN',
    'ACTIVE'
);

INSERT INTO public.farmer_accounts (id, user_id, full_name, phone, status)
VALUES
(
    '00000000-0000-0000-0000-00000000e201',
    '00000000-0000-0000-0000-00000000e002',
    'Privacy Farmer One',
    '0711000001',
    'ACTIVE'
),
(
    '00000000-0000-0000-0000-00000000e202',
    '00000000-0000-0000-0000-00000000e003',
    'Privacy Farmer Two',
    '0711000002',
    'ACTIVE'
);

INSERT INTO public.farmers (
    farmer_code, full_name, phone, region, farm_size_ha, primary_crop, status, organisation_id
)
VALUES
(
    'PRIV-FARMER-001',
    'Privacy Farmer One',
    '0711000001',
    'Mbeya',
    2,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000e101'
),
(
    'PRIV-FARMER-002',
    'Second Record',
    '0711000099',
    'Mbeya',
    1,
    'Maize',
    'Active',
    '00000000-0000-0000-0000-00000000e101'
);

INSERT INTO public.loan_applications (
    organisation_id, farmer_id, loan_amount, expected_revenue, review_comment, workflow_status
)
VALUES (
    '00000000-0000-0000-0000-00000000e101',
    (SELECT id FROM public.farmers WHERE farmer_code = 'PRIV-FARMER-001'),
    100000,
    250000,
    'Lender only review note',
    'PENDING_REVIEW'
);

INSERT INTO public.organisation_subscriptions (organisation_id, plan_id, status)
VALUES
(
    '00000000-0000-0000-0000-00000000e101',
    'STARTER',
    'TRIAL'
)
ON CONFLICT (organisation_id) DO NOTHING;

INSERT INTO public.billing_invoices (
    organisation_id, subscription_id, amount_tzs, status, due_date
)
SELECT
    '00000000-0000-0000-0000-00000000e101',
    subscription.id,
    150000,
    'OPEN',
    CURRENT_DATE + 14
FROM public.organisation_subscriptions subscription
WHERE subscription.organisation_id = '00000000-0000-0000-0000-00000000e101';

CREATE TEMP TABLE privacy_tokens (
    label TEXT PRIMARY KEY,
    token TEXT NOT NULL,
    invitation_id UUID
);

GRANT SELECT, INSERT ON privacy_tokens TO authenticated;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e001', true);

INSERT INTO privacy_tokens (label, token, invitation_id)
SELECT 'unbound', invitation_token, invitation_id
FROM public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'PRIV-FARMER-002'),
    NULL,
    72
);

INSERT INTO privacy_tokens (label, token, invitation_id)
SELECT 'bound', invitation_token, invitation_id
FROM public.create_farmer_link_invitation(
    (SELECT id FROM public.farmers WHERE farmer_code = 'PRIV-FARMER-001'),
    '0711000001',
    72
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e003', true);

SELECT extensions.throws_ok(
    $$ SELECT public.respond_to_farmer_link_invitation(
        (SELECT token FROM privacy_tokens WHERE label = 'unbound'),
        'APPROVED',
        ARRAY['PROFILE']::TEXT[]
    ) $$,
    '42501',
    'This invitation was issued to a different farmer account.',
    'An unbound invitation cannot be approved by an unrelated farmer'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e002', true);

SELECT extensions.is(
    (SELECT count(*) FROM public.loan_applications),
    0::bigint,
    'A farmer without membership cannot read loan applications'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.risk_assessments),
    0::bigint,
    'A farmer without membership cannot read risk assessments'
);

SELECT extensions.throws_ok(
    $$ UPDATE public.loan_applications
       SET review_comment = 'farmer overwrite' $$,
    '42501',
    NULL,
    'A farmer cannot update lender underwriting decisions'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmer_accounts),
    1::bigint,
    'A farmer can read only their own farmer account'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.list_my_farmer_invitations()),
    1::bigint,
    'A bound farmer can list the invitation addressed to them'
);

SELECT extensions.is(
    public.respond_to_bound_farmer_invitation(
        (SELECT invitation_id FROM privacy_tokens WHERE label = 'bound'),
        'APPROVED',
        ARRAY['PROFILE', 'LOAN_DETAILS']::TEXT[]
    ),
    'APPROVED',
    'The addressed farmer can approve a bound invitation'
);

RESET ROLE;

SELECT extensions.is(
    (
        SELECT farmer_account_id
        FROM public.farmers
        WHERE farmer_code = 'PRIV-FARMER-001'
    ),
    '00000000-0000-0000-0000-00000000e201'::uuid,
    'Approval maintains the farmer record pointer from the authoritative link'
);

SET LOCAL ROLE authenticated;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e005', true);

SELECT extensions.is(
    (SELECT count(*) FROM public.farmers WHERE farmer_code = 'PRIV-FARMER-001'),
    0::bigint,
    'Another organisation cannot read this farmer record'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000e004', true);

SELECT extensions.is(
    (SELECT count(*) FROM public.organisation_subscriptions),
    0::bigint,
    'An ordinary member cannot read the subscription row directly'
);

SELECT extensions.is(
    (SELECT count(*) FROM public.billing_invoices),
    0::bigint,
    'An ordinary member cannot read subscription invoices'
);

SELECT extensions.ok(
    EXISTS (
        SELECT 1
        FROM public.get_my_organisation_entitlements(
            '00000000-0000-0000-0000-00000000e101'
        )
        WHERE feature_key = 'farmer_records'
    ),
    'An ordinary member can read the entitlements needed for their role'
);

SELECT extensions.throws_ok(
    $$ SELECT public.record_subscription_payment(
        (SELECT id FROM public.billing_invoices LIMIT 1),
        150000,
        'MANUAL_BANK',
        'ref'
    ) $$,
    '42501',
    'Platform administrator permission required.',
    'An ordinary member cannot record a subscription payment'
);

RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);

SELECT extensions.throws_ok(
    $$ SELECT count(*) FROM public.farmers $$,
    '42501',
    NULL,
    'Anonymous users cannot read farmer records'
);

SELECT extensions.is(
    has_table_privilege('anon', 'public.loan_applications', 'SELECT'),
    false,
    'Anonymous users have no select privilege on loan applications'
);

SELECT extensions.is(
    has_table_privilege('authenticated', 'public.billing_payments', 'INSERT'),
    false,
    'Authenticated users cannot insert subscription payments directly'
);

SELECT * FROM extensions.finish();

ROLLBACK;
