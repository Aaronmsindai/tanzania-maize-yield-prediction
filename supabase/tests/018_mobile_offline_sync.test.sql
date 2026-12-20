BEGIN;

SELECT plan(6);

SELECT extensions.has_function(
  'public',
  'register_own_farm_capture',
  ARRAY['text', 'text', 'text', 'text', 'text', 'numeric', 'numeric', 'numeric', 'text'],
  'idempotent farm capture function exists'
);

SELECT extensions.has_function(
  'public',
  'add_own_farm_crop_capture',
  ARRAY['text', 'uuid', 'text', 'text', 'date', 'date', 'numeric', 'numeric', 'numeric'],
  'idempotent crop capture function exists'
);

SELECT extensions.has_function(
  'public',
  'save_own_crop_cycle_checked',
  ARRAY['uuid', 'integer', 'integer', 'date', 'date', 'numeric', 'numeric', 'text', 'timestamp with time zone'],
  'conflict-aware crop cycle save exists'
);

SELECT extensions.ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.farmer_farms'::regclass),
  'farmer farms remain protected by row level security'
);

SELECT extensions.ok(
  NOT has_function_privilege('anon', 'public.register_own_farm_capture(text,text,text,text,text,numeric,numeric,numeric,text)', 'EXECUTE'),
  'anonymous users cannot register a farm capture'
);

SELECT extensions.ok(
  has_function_privilege('authenticated', 'public.save_own_crop_cycle_checked(uuid,integer,integer,date,date,numeric,numeric,text,timestamp with time zone)', 'EXECUTE'),
  'authenticated farmers can call the checked crop cycle save'
);

SELECT * FROM finish();

ROLLBACK;
