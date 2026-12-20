BEGIN;

-- 1. Organisations
CREATE TABLE IF NOT EXISTS public.organisations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    country TEXT NOT NULL DEFAULT 'Tanzania',
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'SUSPENDED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Organisation memberships
-- Each membership connects one Supabase Auth user to one organisation.
CREATE TABLE IF NOT EXISTS public.organisation_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL
        CHECK (role IN (
            'ORG_ADMIN',
            'CREDIT_OFFICER',
            'LOAN_MANAGER',
            'AUDITOR'
        )),
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'INVITED', 'SUSPENDED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organisation_id, user_id)
);

-- 3. Create the default organisation for existing records.
INSERT INTO public.organisations (name, slug, country)
VALUES (
    'AgriCredit Pro Demo Organisation',
    'agricredit-pro-demo',
    'Tanzania'
)
ON CONFLICT (slug) DO NOTHING;

-- 4. Add organisation ownership to all existing business tables.
ALTER TABLE public.farmers
    ADD COLUMN IF NOT EXISTS organisation_id UUID;

ALTER TABLE public.loan_applications
    ADD COLUMN IF NOT EXISTS organisation_id UUID;

ALTER TABLE public.loans
    ADD COLUMN IF NOT EXISTS organisation_id UUID;

ALTER TABLE public.repayment_schedule
    ADD COLUMN IF NOT EXISTS organisation_id UUID;

ALTER TABLE public.loan_payments
    ADD COLUMN IF NOT EXISTS organisation_id UUID;

ALTER TABLE public.application_decision_history
    ADD COLUMN IF NOT EXISTS organisation_id UUID;

-- 5. Assign all existing records to the default organisation.
UPDATE public.farmers
SET organisation_id = (
    SELECT id FROM public.organisations
    WHERE slug = 'agricredit-pro-demo'
)
WHERE organisation_id IS NULL;

UPDATE public.loan_applications
SET organisation_id = (
    SELECT id FROM public.organisations
    WHERE slug = 'agricredit-pro-demo'
)
WHERE organisation_id IS NULL;

UPDATE public.loans
SET organisation_id = (
    SELECT id FROM public.organisations
    WHERE slug = 'agricredit-pro-demo'
)
WHERE organisation_id IS NULL;

UPDATE public.repayment_schedule
SET organisation_id = (
    SELECT id FROM public.organisations
    WHERE slug = 'agricredit-pro-demo'
)
WHERE organisation_id IS NULL;

UPDATE public.loan_payments
SET organisation_id = (
    SELECT id FROM public.organisations
    WHERE slug = 'agricredit-pro-demo'
)
WHERE organisation_id IS NULL;

UPDATE public.application_decision_history
SET organisation_id = (
    SELECT id FROM public.organisations
    WHERE slug = 'agricredit-pro-demo'
)
WHERE organisation_id IS NULL;

-- 6. Require organisation ownership.
ALTER TABLE public.farmers
    ALTER COLUMN organisation_id SET NOT NULL;

ALTER TABLE public.loan_applications
    ALTER COLUMN organisation_id SET NOT NULL;

ALTER TABLE public.loans
    ALTER COLUMN organisation_id SET NOT NULL;

ALTER TABLE public.repayment_schedule
    ALTER COLUMN organisation_id SET NOT NULL;

ALTER TABLE public.loan_payments
    ALTER COLUMN organisation_id SET NOT NULL;

ALTER TABLE public.application_decision_history
    ALTER COLUMN organisation_id SET NOT NULL;

-- 7. Enforce valid organisation references.
ALTER TABLE public.farmers
    ADD CONSTRAINT farmers_organisation_id_fkey
    FOREIGN KEY (organisation_id)
    REFERENCES public.organisations(id);

ALTER TABLE public.loan_applications
    ADD CONSTRAINT loan_applications_organisation_id_fkey
    FOREIGN KEY (organisation_id)
    REFERENCES public.organisations(id);

ALTER TABLE public.loans
    ADD CONSTRAINT loans_organisation_id_fkey
    FOREIGN KEY (organisation_id)
    REFERENCES public.organisations(id);

ALTER TABLE public.repayment_schedule
    ADD CONSTRAINT repayment_schedule_organisation_id_fkey
    FOREIGN KEY (organisation_id)
    REFERENCES public.organisations(id);

ALTER TABLE public.loan_payments
    ADD CONSTRAINT loan_payments_organisation_id_fkey
    FOREIGN KEY (organisation_id)
    REFERENCES public.organisations(id);

ALTER TABLE public.application_decision_history
    ADD CONSTRAINT application_decision_history_organisation_id_fkey
    FOREIGN KEY (organisation_id)
    REFERENCES public.organisations(id);

-- 8. Add indexes for organisation-scoped queries.
CREATE INDEX IF NOT EXISTS idx_farmers_organisation
    ON public.farmers(organisation_id);

CREATE INDEX IF NOT EXISTS idx_applications_organisation
    ON public.loan_applications(organisation_id);

CREATE INDEX IF NOT EXISTS idx_loans_organisation
    ON public.loans(organisation_id);

CREATE INDEX IF NOT EXISTS idx_repayment_schedule_organisation
    ON public.repayment_schedule(organisation_id);

CREATE INDEX IF NOT EXISTS idx_loan_payments_organisation
    ON public.loan_payments(organisation_id);

CREATE INDEX IF NOT EXISTS idx_decision_history_organisation
    ON public.application_decision_history(organisation_id);

CREATE INDEX IF NOT EXISTS idx_organisation_members_user
    ON public.organisation_members(user_id);

CREATE INDEX IF NOT EXISTS idx_organisation_members_org
    ON public.organisation_members(organisation_id);

COMMIT;
