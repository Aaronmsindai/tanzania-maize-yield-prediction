-- Read-only checks for AgriCredit Pro Testing after migrations 025-038.
-- This file does not apply migrations and does not change data.
-- Do not run it against the original hosted project.

SELECT to_regclass('public.farmer_consent_events') AS farmer_consent_events;
SELECT to_regclass('public.farmer_farms') AS farmer_farms;
SELECT to_regclass('public.application_documents') AS application_documents;
SELECT to_regclass('public.organisation_staff_invitations') AS staff_invitations;
SELECT to_regclass('public.organisation_decision_rules') AS decision_rules;
SELECT to_regclass('public.notification_delivery_channels') AS delivery_channels;
SELECT to_regclass('public.payment_webhook_events') AS payment_webhook_events;
SELECT to_regclass('public.billing_webhook_events') AS duplicate_billing_webhook_events;

SELECT id, status
FROM public.agricultural_context_sources
ORDER BY id;

SELECT count(*) AS agricultural_context_observations
FROM public.agricultural_context_observations;

SELECT id, channel, status
FROM public.notification_delivery_channels
ORDER BY id;

SELECT provider_key, enabled, mode
FROM public.payment_provider_configs
ORDER BY provider_key;

SELECT relname, relrowsecurity
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relname IN (
    'farmer_consent_events',
    'farmer_farms',
    'application_documents',
    'organisation_staff_invitations',
    'organisation_decision_rules',
    'notification_delivery_channels',
    'payment_webhook_events'
  )
ORDER BY relname;

SELECT CASE
    WHEN to_regclass('storage.buckets') IS NULL THEN 'storage schema absent'
    ELSE 'storage schema present'
END AS storage_schema;

-- On hosted Supabase, also run:
-- SELECT id, public, file_size_limit
-- FROM storage.buckets
-- WHERE id = 'application-documents';
