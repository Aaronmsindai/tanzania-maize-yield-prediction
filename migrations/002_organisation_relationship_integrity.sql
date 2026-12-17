BEGIN;

-- Parent keys: organisation + record ID.
ALTER TABLE public.farmers
    ADD CONSTRAINT farmers_organisation_id_id_key
    UNIQUE (organisation_id, id);

ALTER TABLE public.loan_applications
    ADD CONSTRAINT applications_organisation_id_id_key
    UNIQUE (organisation_id, id);

ALTER TABLE public.loans
    ADD CONSTRAINT loans_organisation_id_id_key
    UNIQUE (organisation_id, id);

ALTER TABLE public.repayment_schedule
    ADD CONSTRAINT schedules_organisation_loan_id_id_key
    UNIQUE (organisation_id, loan_id, id);

-- Loans must reference a farmer in the same organisation.
ALTER TABLE public.loans
    ADD CONSTRAINT loans_organisation_farmer_fkey
    FOREIGN KEY (organisation_id, farmer_id)
    REFERENCES public.farmers (organisation_id, id);

-- Loans must reference an application in the same organisation.
ALTER TABLE public.loans
    ADD CONSTRAINT loans_organisation_application_fkey
    FOREIGN KEY (organisation_id, application_id)
    REFERENCES public.loan_applications (organisation_id, id);

-- Repayment schedules must reference a loan in the same organisation.
ALTER TABLE public.repayment_schedule
    ADD CONSTRAINT schedules_organisation_loan_fkey
    FOREIGN KEY (organisation_id, loan_id)
    REFERENCES public.loans (organisation_id, id);

-- Payments must reference a loan in the same organisation.
ALTER TABLE public.loan_payments
    ADD CONSTRAINT payments_organisation_loan_fkey
    FOREIGN KEY (organisation_id, loan_id)
    REFERENCES public.loans (organisation_id, id);

-- If a payment has a schedule, it must belong to that same loan
-- and organisation. NULL schedule_id remains permitted.
ALTER TABLE public.loan_payments
    ADD CONSTRAINT payments_organisation_loan_schedule_fkey
    FOREIGN KEY (organisation_id, loan_id, schedule_id)
    REFERENCES public.repayment_schedule
        (organisation_id, loan_id, id);

-- Decision history must reference an application in the same organisation.
ALTER TABLE public.application_decision_history
    ADD CONSTRAINT history_organisation_application_fkey
    FOREIGN KEY (organisation_id, application_id)
    REFERENCES public.loan_applications (organisation_id, id);

COMMIT;
