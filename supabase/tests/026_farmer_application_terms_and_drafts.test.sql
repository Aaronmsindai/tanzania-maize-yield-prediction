BEGIN;

SELECT plan(11);

SELECT extensions.has_function(
  'public',
  'get_farmer_portal_applications',
  'farmer application status function exists'
);

SELECT extensions.has_function(
  'public',
  'submit_own_loan_application_once',
  ARRAY['text', 'uuid', 'numeric', 'integer', 'numeric', 'numeric', 'numeric', 'text', 'text', 'text', 'uuid', 'uuid', 'numeric', 'numeric', 'numeric', 'numeric', 'numeric', 'numeric', 'numeric', 'numeric'],
  'idempotent farmer application submit exists'
);

SELECT extensions.ok(
  NOT has_function_privilege('anon', 'public.get_farmer_portal_applications()', 'EXECUTE'),
  'anonymous users cannot read farmer application terms'
);

SELECT extensions.ok(
  has_function_privilege('authenticated', 'public.get_farmer_portal_applications()', 'EXECUTE'),
  'authenticated farmers can read their application terms'
);

SELECT extensions.ok(
  NOT has_function_privilege('anon', 'public.submit_own_loan_application_once(text,uuid,numeric,integer,numeric,numeric,numeric,text,text,text,uuid,uuid,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric)', 'EXECUTE'),
  'anonymous users cannot submit a farmer application'
);

SELECT extensions.ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.farmer_application_submissions'::regclass),
  'application submission identifiers stay behind row level security'
);

SELECT extensions.ok(
  NOT has_table_privilege('authenticated', 'public.farmer_application_submissions', 'SELECT'),
  'clients cannot read application submission identifiers directly'
);

SELECT extensions.ok(
  NOT has_function_privilege('anon', 'public.list_platform_organisation_overview()', 'EXECUTE'),
  'anonymous users cannot read the platform organisation overview'
);

SELECT extensions.ok(
  NOT has_function_privilege('anon', 'public.list_platform_users()', 'EXECUTE'),
  'anonymous users cannot list platform users'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000aa01', true);

SELECT extensions.throws_ok(
  $$SELECT * FROM public.list_platform_organisation_overview()$$,
  '42501',
  'Platform administrator access is required.',
  'a non-admin cannot read the platform organisation overview'
);

SELECT extensions.throws_ok(
  $$SELECT * FROM public.list_platform_users()$$,
  '42501',
  'Platform administrator access is required.',
  'a non-admin cannot list platform users'
);

SELECT * FROM finish();

ROLLBACK;
