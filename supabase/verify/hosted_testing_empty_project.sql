-- Read-only checks for an empty AgriCredit Pro Testing project before any apply.
-- This file does not create tables and does not change data.
-- Do not run it against the original hosted project.

SELECT current_database() AS database_name;

SELECT count(*) AS public_base_tables
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE';

SELECT to_regclass('public.farmers') AS farmers;
SELECT to_regclass('public.loan_applications') AS loan_applications;
SELECT to_regclass('public.organisations') AS organisations;

SELECT CASE
    WHEN to_regclass('supabase_migrations.schema_migrations') IS NULL
        THEN 'migration history schema absent'
    ELSE 'migration history schema present'
END AS migration_history;

SELECT CASE
    WHEN to_regclass('auth.users') IS NULL THEN 'auth schema absent'
    ELSE 'auth schema present'
END AS auth_schema;

SELECT CASE
    WHEN to_regclass('storage.buckets') IS NULL THEN 'storage schema absent'
    ELSE 'storage schema present'
END AS storage_schema;
