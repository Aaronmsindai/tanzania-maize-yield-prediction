BEGIN;

-- Explainable agricultural risk assessments support human decisions.
-- They do not approve or reject loans.

CREATE TABLE public.risk_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE CASCADE,
    farmer_id BIGINT NOT NULL,
    application_id INTEGER,
    score NUMERIC NOT NULL,
    recommendation TEXT NOT NULL,
    factors JSONB NOT NULL DEFAULT '[]'::JSONB,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT risk_assessments_farmer_fkey
        FOREIGN KEY (organisation_id, farmer_id)
        REFERENCES public.farmers (organisation_id, id)
);

ALTER TABLE public.risk_assessments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.risk_assessments
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.risk_assessments TO authenticated;

CREATE POLICY risk_assessments_select
ON public.risk_assessments
FOR SELECT
TO authenticated
USING (public.has_active_org_membership(organisation_id));

CREATE OR REPLACE FUNCTION public.record_explainable_risk_assessment(
    p_organisation_id UUID,
    p_farmer_id BIGINT,
    p_application_id INTEGER,
    p_score NUMERIC,
    p_recommendation TEXT,
    p_factors JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_id UUID;
BEGIN
    IF NOT public.has_org_role(
        p_organisation_id,
        ARRAY['ORG_ADMIN', 'CREDIT_OFFICER']::TEXT[]
    ) THEN
        RAISE EXCEPTION 'You are not authorised to record risk assessments.'
            USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.risk_assessments (
        organisation_id,
        farmer_id,
        application_id,
        score,
        recommendation,
        factors,
        created_by
    )
    VALUES (
        p_organisation_id,
        p_farmer_id,
        p_application_id,
        p_score,
        p_recommendation,
        COALESCE(p_factors, '[]'::JSONB),
        auth.uid()
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

ALTER FUNCTION public.record_explainable_risk_assessment(UUID, BIGINT, INTEGER, NUMERIC, TEXT, JSONB)
OWNER TO postgres;

REVOKE ALL ON FUNCTION public.record_explainable_risk_assessment(UUID, BIGINT, INTEGER, NUMERIC, TEXT, JSONB)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.record_explainable_risk_assessment(UUID, BIGINT, INTEGER, NUMERIC, TEXT, JSONB)
TO authenticated;

COMMIT;
