BEGIN;

-- Link applications to farmers within the same organisation.
ALTER TABLE public.loan_applications
    ADD COLUMN farmer_id BIGINT,
    ADD COLUMN term_months INTEGER,
    ADD COLUMN loan_purpose TEXT,
    ADD COLUMN season TEXT,
    ADD COLUMN notes TEXT;

-- Prevent an application from referencing a farmer
-- belonging to another organisation.
ALTER TABLE public.loan_applications
    ADD CONSTRAINT applications_organisation_farmer_fkey
    FOREIGN KEY (organisation_id, farmer_id)
    REFERENCES public.farmers (organisation_id, id);

COMMIT;
