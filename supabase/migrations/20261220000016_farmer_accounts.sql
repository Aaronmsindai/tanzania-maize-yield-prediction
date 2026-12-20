BEGIN;

-- Independent farmer accounts.
-- Farmers are not organisation members.
-- Prepared for review only. Do not apply without explicit approval.

CREATE TABLE public.farmer_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE
        REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    preferred_language TEXT NOT NULL DEFAULT 'en'
        CHECK (preferred_language IN ('en', 'sw')),
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'SUSPENDED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.farmer_kyc (
    farmer_account_id UUID PRIMARY KEY
        REFERENCES public.farmer_accounts(id) ON DELETE CASCADE,
    national_id TEXT,
    date_of_birth DATE,
    region TEXT,
    district TEXT,
    village TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.farmer_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farmer_kyc ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.farmer_accounts, public.farmer_kyc
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.farmer_accounts, public.farmer_kyc
TO authenticated;

CREATE OR REPLACE FUNCTION public.current_farmer_account_id()
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
    SELECT fa.id
    FROM public.farmer_accounts fa
    WHERE fa.user_id = auth.uid()
      AND fa.status = 'ACTIVE';
$function$;

ALTER FUNCTION public.current_farmer_account_id() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.current_farmer_account_id()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.current_farmer_account_id()
TO authenticated;

CREATE POLICY farmer_accounts_select_own
ON public.farmer_accounts
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

CREATE POLICY farmer_kyc_select_own
ON public.farmer_kyc
FOR SELECT
TO authenticated
USING (farmer_account_id = public.current_farmer_account_id());

CREATE OR REPLACE FUNCTION public.register_farmer_account(
    p_full_name TEXT,
    p_phone TEXT DEFAULT NULL,
    p_preferred_language TEXT DEFAULT 'en'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_user_id UUID;
    v_account_id UUID;
    v_email TEXT;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_full_name IS NULL
       OR length(btrim(p_full_name)) < 2
       OR length(btrim(p_full_name)) > 150 THEN
        RAISE EXCEPTION 'Full name must be between 2 and 150 characters.';
    END IF;

    IF p_preferred_language IS NULL
       OR p_preferred_language NOT IN ('en', 'sw') THEN
        RAISE EXCEPTION 'Preferred language must be en or sw.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.farmer_accounts WHERE user_id = v_user_id
    ) THEN
        RAISE EXCEPTION 'A farmer account already exists for this user.';
    END IF;

    SELECT email INTO v_email FROM auth.users WHERE id = v_user_id;

    INSERT INTO public.farmer_accounts (
        user_id, full_name, phone, email, preferred_language
    )
    VALUES (
        v_user_id,
        btrim(p_full_name),
        NULLIF(btrim(COALESCE(p_phone, '')), ''),
        v_email,
        p_preferred_language
    )
    RETURNING id INTO v_account_id;

    INSERT INTO public.farmer_kyc (farmer_account_id)
    VALUES (v_account_id);

    RETURN v_account_id;
END;
$function$;

ALTER FUNCTION public.register_farmer_account(TEXT, TEXT, TEXT)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.register_farmer_account(TEXT, TEXT, TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.register_farmer_account(TEXT, TEXT, TEXT)
TO authenticated;

CREATE OR REPLACE FUNCTION public.update_own_farmer_profile(
    p_full_name TEXT,
    p_phone TEXT,
    p_preferred_language TEXT,
    p_national_id TEXT DEFAULT NULL,
    p_date_of_birth DATE DEFAULT NULL,
    p_region TEXT DEFAULT NULL,
    p_district TEXT DEFAULT NULL,
    p_village TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An active farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_full_name IS NULL
       OR length(btrim(p_full_name)) < 2
       OR length(btrim(p_full_name)) > 150 THEN
        RAISE EXCEPTION 'Full name must be between 2 and 150 characters.';
    END IF;

    IF p_preferred_language IS NULL
       OR p_preferred_language NOT IN ('en', 'sw') THEN
        RAISE EXCEPTION 'Preferred language must be en or sw.';
    END IF;

    UPDATE public.farmer_accounts
    SET
        full_name = btrim(p_full_name),
        phone = NULLIF(btrim(COALESCE(p_phone, '')), ''),
        preferred_language = p_preferred_language,
        updated_at = NOW()
    WHERE id = v_account_id;

    UPDATE public.farmer_kyc
    SET
        national_id = NULLIF(btrim(COALESCE(p_national_id, '')), ''),
        date_of_birth = p_date_of_birth,
        region = NULLIF(btrim(COALESCE(p_region, '')), ''),
        district = NULLIF(btrim(COALESCE(p_district, '')), ''),
        village = NULLIF(btrim(COALESCE(p_village, '')), ''),
        updated_at = NOW()
    WHERE farmer_account_id = v_account_id;
END;
$function$;

ALTER FUNCTION public.update_own_farmer_profile(TEXT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.update_own_farmer_profile(TEXT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.update_own_farmer_profile(TEXT, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT)
TO authenticated;

COMMIT;
