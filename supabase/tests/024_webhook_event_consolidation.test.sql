BEGIN;

SELECT extensions.plan(4);

SELECT extensions.is(
    to_regclass('public.billing_webhook_events'),
    NULL,
    'The duplicate billing webhook table is removed'
);

SELECT extensions.ok(
    to_regclass('public.payment_webhook_events') IS NOT NULL,
    'The original payment webhook event table remains'
);

SELECT extensions.is(
    (
        SELECT COUNT(*)::INTEGER
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'payment_webhook_events'
          AND policyname = 'payment_webhook_events_select_platform'
    ),
    1,
    'Platform administrators have a read policy on payment webhook events'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a099', true);

SELECT extensions.throws_ok(
    $$ INSERT INTO public.payment_webhook_events (
        provider_key, idempotency_key, payload_sha256, verified
    ) VALUES (
        'unconfigured',
        'evt-2',
        'def',
        TRUE
    ) $$,
    '42501',
    NULL,
    'An authenticated user cannot insert a payment webhook event'
);

SELECT * FROM extensions.finish();

ROLLBACK;
