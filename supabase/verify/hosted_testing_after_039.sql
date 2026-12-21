-- Read-only checks for AgriCredit Pro Testing after migrations 025-039.
-- This file does not apply migrations and does not change data.
-- Do not run it against the original hosted project.

-- Run supabase/verify/hosted_testing_after_038.sql first.

SELECT to_regclass('public.farmer_application_submissions') AS farmer_application_submissions;

SELECT to_regprocedure('public.submit_own_loan_application_once(text,uuid,numeric,integer,numeric,numeric,numeric,text,text,text,uuid,uuid,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric)') AS idempotent_submit;

SELECT to_regprocedure('public.list_platform_organisation_overview()') AS platform_organisation_overview;

SELECT to_regprocedure('public.list_platform_users()') AS platform_users;

SELECT relrowsecurity
FROM pg_class
WHERE oid = 'public.farmer_application_submissions'::regclass;
