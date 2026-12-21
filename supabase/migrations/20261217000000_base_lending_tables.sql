BEGIN;

-- Prerequisite lending tables for an empty Supabase project.
-- Migration 001 alters these tables. It does not create them.
-- This file creates missing tables only. It does not drop or rewrite rows.
-- Do not apply bootstrap/local_auth_stub.sql to hosted Supabase.

CREATE TABLE IF NOT EXISTS public.loan_applications (
    id SERIAL PRIMARY KEY,
    date TEXT,
    region TEXT,
    area_ha DOUBLE PRECISION,
    loan_amount DOUBLE PRECISION,
    expected_revenue DOUBLE PRECISION,
    interest_rate DOUBLE PRECISION,
    prob_high_yield DOUBLE PRECISION,
    decision TEXT,
    seeds_cost DOUBLE PRECISION,
    fertilizer_cost DOUBLE PRECISION,
    pesticide_cost DOUBLE PRECISION,
    labour_cost DOUBLE PRECISION,
    machinery_cost DOUBLE PRECISION,
    irrigation_cost DOUBLE PRECISION,
    transport_cost DOUBLE PRECISION,
    other_cost DOUBLE PRECISION,
    total_expenses DOUBLE PRECISION,
    net_farm_income DOUBLE PRECISION,
    estimated_repayment DOUBLE PRECISION,
    repayment_coverage DOUBLE PRECISION,
    decision_reason TEXT,
    initial_assessment_decision TEXT,
    workflow_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    review_comment TEXT
);

CREATE TABLE IF NOT EXISTS public.farmers (
    id BIGSERIAL PRIMARY KEY,
    farmer_code TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    village TEXT,
    district TEXT,
    region TEXT NOT NULL,
    farm_size_ha DOUBLE PRECISION,
    primary_crop TEXT,
    status TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.loans (
    id BIGSERIAL PRIMARY KEY,
    application_id INTEGER NOT NULL UNIQUE
        REFERENCES public.loan_applications(id),
    farmer_id BIGINT NOT NULL REFERENCES public.farmers(id),
    principal DOUBLE PRECISION NOT NULL CHECK (principal > 0),
    interest_rate DOUBLE PRECISION NOT NULL CHECK (interest_rate >= 0),
    total_repayment DOUBLE PRECISION NOT NULL CHECK (total_repayment > 0),
    repayment_plan TEXT NOT NULL,
    start_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.repayment_schedule (
    id BIGSERIAL PRIMARY KEY,
    loan_id BIGINT NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
    installment_no INTEGER NOT NULL,
    due_date DATE NOT NULL,
    amount_due DOUBLE PRECISION NOT NULL CHECK (amount_due > 0),
    amount_paid DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
    status TEXT NOT NULL DEFAULT 'PENDING',
    UNIQUE (loan_id, installment_no)
);

CREATE TABLE IF NOT EXISTS public.loan_payments (
    id BIGSERIAL PRIMARY KEY,
    loan_id BIGINT NOT NULL REFERENCES public.loans(id),
    schedule_id BIGINT REFERENCES public.repayment_schedule(id),
    amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
    payment_date DATE NOT NULL,
    payment_method TEXT,
    reference TEXT,
    notes TEXT,
    recorded_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.application_decision_history (
    id BIGSERIAL PRIMARY KEY,
    application_id INTEGER NOT NULL REFERENCES public.loan_applications(id),
    previous_status TEXT,
    new_status TEXT NOT NULL,
    officer TEXT NOT NULL,
    comment TEXT,
    initial_assessment_decision TEXT,
    override_justification TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
