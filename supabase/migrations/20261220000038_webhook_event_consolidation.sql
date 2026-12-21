BEGIN;

-- Migration 025 already created payment_webhook_events for subscription
-- provider idempotency. Migration 037 added a second webhook log.
-- Keep the original table, allow platform administrators to read it,
-- and remove the duplicate. Clients still cannot insert webhook events
-- or mark a subscription payment successful.

GRANT SELECT ON public.payment_webhook_events TO authenticated;

DROP POLICY IF EXISTS payment_webhook_events_select_platform
ON public.payment_webhook_events;

CREATE POLICY payment_webhook_events_select_platform
ON public.payment_webhook_events
FOR SELECT
TO authenticated
USING (public.is_platform_admin());

DROP TABLE IF EXISTS public.billing_webhook_events;

COMMIT;
