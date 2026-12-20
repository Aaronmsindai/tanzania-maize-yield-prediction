BEGIN;

-- Allow one pending join request per organisation, not globally.
DROP INDEX IF EXISTS public.organisation_join_requests_one_pending_per_user;

-- Farmers must not read lender underwriting tables directly.
-- Existing organisation-member policies remain unchanged.

COMMIT;
