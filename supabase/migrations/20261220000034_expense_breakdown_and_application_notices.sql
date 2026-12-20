BEGIN;

-- Farmer-reported production costs stay separate from a single expense total.
-- Loan applications can name the farmer's own farm and crop.
-- Linked farmers receive status notices. Review comments stay lender-only.

ALTER TABLE public.farmer_farm_crops
    ADD COLUMN IF NOT EXISTS seeds_cost NUMERIC CHECK (seeds_cost IS NULL OR seeds_cost >= 0),
    ADD COLUMN IF NOT EXISTS fertilizer_cost NUMERIC CHECK (fertilizer_cost IS NULL OR fertilizer_cost >= 0),
    ADD COLUMN IF NOT EXISTS pesticide_cost NUMERIC CHECK (pesticide_cost IS NULL OR pesticide_cost >= 0),
    ADD COLUMN IF NOT EXISTS labour_cost NUMERIC CHECK (labour_cost IS NULL OR labour_cost >= 0),
    ADD COLUMN IF NOT EXISTS machinery_cost NUMERIC CHECK (machinery_cost IS NULL OR machinery_cost >= 0),
    ADD COLUMN IF NOT EXISTS irrigation_cost NUMERIC CHECK (irrigation_cost IS NULL OR irrigation_cost >= 0),
    ADD COLUMN IF NOT EXISTS transport_cost NUMERIC CHECK (transport_cost IS NULL OR transport_cost >= 0),
    ADD COLUMN IF NOT EXISTS other_cost NUMERIC CHECK (other_cost IS NULL OR other_cost >= 0);

ALTER TABLE public.loan_applications
    ADD COLUMN IF NOT EXISTS farmer_farm_id UUID REFERENCES public.farmer_farms(id),
    ADD COLUMN IF NOT EXISTS farmer_crop_id UUID REFERENCES public.farmer_farm_crops(id);

CREATE OR REPLACE FUNCTION public.save_own_crop_cost_breakdown(
    p_crop_id UUID,
    p_seeds_cost NUMERIC,
    p_fertilizer_cost NUMERIC,
    p_pesticide_cost NUMERIC,
    p_labour_cost NUMERIC,
    p_machinery_cost NUMERIC,
    p_irrigation_cost NUMERIC,
    p_transport_cost NUMERIC,
    p_other_cost NUMERIC
)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_total NUMERIC;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    IF COALESCE(p_seeds_cost, 0) < 0
       OR COALESCE(p_fertilizer_cost, 0) < 0
       OR COALESCE(p_pesticide_cost, 0) < 0
       OR COALESCE(p_labour_cost, 0) < 0
       OR COALESCE(p_machinery_cost, 0) < 0
       OR COALESCE(p_irrigation_cost, 0) < 0
       OR COALESCE(p_transport_cost, 0) < 0
       OR COALESCE(p_other_cost, 0) < 0 THEN
        RAISE EXCEPTION 'Production costs cannot be negative.';
    END IF;

    v_total := COALESCE(p_seeds_cost, 0)
        + COALESCE(p_fertilizer_cost, 0)
        + COALESCE(p_pesticide_cost, 0)
        + COALESCE(p_labour_cost, 0)
        + COALESCE(p_machinery_cost, 0)
        + COALESCE(p_irrigation_cost, 0)
        + COALESCE(p_transport_cost, 0)
        + COALESCE(p_other_cost, 0);

    UPDATE public.farmer_farm_crops
    SET
        seeds_cost = p_seeds_cost,
        fertilizer_cost = p_fertilizer_cost,
        pesticide_cost = p_pesticide_cost,
        labour_cost = p_labour_cost,
        machinery_cost = p_machinery_cost,
        irrigation_cost = p_irrigation_cost,
        transport_cost = p_transport_cost,
        other_cost = p_other_cost,
        production_expenses = v_total,
        updated_at = NOW()
    WHERE id = p_crop_id
      AND farmer_account_id = v_account_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Crop record not found.'
            USING ERRCODE = '42501';
    END IF;

    RETURN v_total;
END;
$function$;

DROP FUNCTION IF EXISTS public.submit_own_loan_application(UUID, NUMERIC, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.submit_own_loan_application(
    p_organisation_id UUID,
    p_loan_amount NUMERIC,
    p_term_months INTEGER,
    p_interest_rate NUMERIC,
    p_expected_revenue NUMERIC,
    p_total_expenses NUMERIC,
    p_loan_purpose TEXT,
    p_season TEXT,
    p_notes TEXT,
    p_farm_id UUID DEFAULT NULL,
    p_crop_id UUID DEFAULT NULL,
    p_seeds_cost NUMERIC DEFAULT NULL,
    p_fertilizer_cost NUMERIC DEFAULT NULL,
    p_pesticide_cost NUMERIC DEFAULT NULL,
    p_labour_cost NUMERIC DEFAULT NULL,
    p_machinery_cost NUMERIC DEFAULT NULL,
    p_irrigation_cost NUMERIC DEFAULT NULL,
    p_transport_cost NUMERIC DEFAULT NULL,
    p_other_cost NUMERIC DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_farmer public.farmers%ROWTYPE;
    v_farm public.farmer_farms%ROWTYPE;
    v_crop public.farmer_farm_crops%ROWTYPE;
    v_expenses NUMERIC;
    v_net NUMERIC;
    v_interest NUMERIC;
    v_repayment NUMERIC;
    v_coverage NUMERIC;
    v_application_id INTEGER;
    v_breakdown NUMERIC;
BEGIN
    v_account_id := public.current_farmer_account_id();

    IF v_account_id IS NULL THEN
        RAISE EXCEPTION 'An authenticated farmer account is required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT farmer.*
    INTO v_farmer
    FROM public.farmer_organisation_links link
    JOIN public.farmers farmer
      ON farmer.id = link.organisation_farmer_id
     AND farmer.organisation_id = link.organisation_id
    WHERE link.farmer_account_id = v_account_id
      AND link.organisation_id = p_organisation_id
      AND link.status = 'ACTIVE';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'An approved lender link is required before applying.'
            USING ERRCODE = '42501';
    END IF;

    IF p_farm_id IS NOT NULL THEN
        SELECT *
        INTO v_farm
        FROM public.farmer_farms
        WHERE id = p_farm_id
          AND farmer_account_id = v_account_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Farm record not found.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    IF p_crop_id IS NOT NULL THEN
        SELECT *
        INTO v_crop
        FROM public.farmer_farm_crops
        WHERE id = p_crop_id
          AND farmer_account_id = v_account_id
          AND (p_farm_id IS NULL OR farm_id = p_farm_id);

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Crop record not found.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    v_breakdown := COALESCE(p_seeds_cost, 0)
        + COALESCE(p_fertilizer_cost, 0)
        + COALESCE(p_pesticide_cost, 0)
        + COALESCE(p_labour_cost, 0)
        + COALESCE(p_machinery_cost, 0)
        + COALESCE(p_irrigation_cost, 0)
        + COALESCE(p_transport_cost, 0)
        + COALESCE(p_other_cost, 0);

    IF p_seeds_cost IS NOT NULL
       OR p_fertilizer_cost IS NOT NULL
       OR p_pesticide_cost IS NOT NULL
       OR p_labour_cost IS NOT NULL
       OR p_machinery_cost IS NOT NULL
       OR p_irrigation_cost IS NOT NULL
       OR p_transport_cost IS NOT NULL
       OR p_other_cost IS NOT NULL THEN
        IF COALESCE(p_seeds_cost, 0) < 0
           OR COALESCE(p_fertilizer_cost, 0) < 0
           OR COALESCE(p_pesticide_cost, 0) < 0
           OR COALESCE(p_labour_cost, 0) < 0
           OR COALESCE(p_machinery_cost, 0) < 0
           OR COALESCE(p_irrigation_cost, 0) < 0
           OR COALESCE(p_transport_cost, 0) < 0
           OR COALESCE(p_other_cost, 0) < 0 THEN
            RAISE EXCEPTION 'Production costs cannot be negative.';
        END IF;
        v_expenses := v_breakdown;
    ELSE
        v_expenses := p_total_expenses;
    END IF;

    IF p_loan_amount IS NULL OR p_loan_amount <= 0
       OR p_term_months IS NULL OR p_term_months <= 0
       OR p_interest_rate IS NULL OR p_interest_rate < 0 OR p_interest_rate > 100
       OR p_expected_revenue IS NULL OR p_expected_revenue < 0
       OR v_expenses IS NULL OR v_expenses < 0 THEN
        RAISE EXCEPTION 'Enter valid loan amounts and farm figures.';
    END IF;

    IF v_expenses > p_expected_revenue THEN
        RAISE EXCEPTION 'Farm operating expenses cannot exceed expected gross revenue.';
    END IF;

    IF p_loan_purpose IS NULL OR length(btrim(p_loan_purpose)) < 3 THEN
        RAISE EXCEPTION 'Loan purpose is required.';
    END IF;

    v_net := p_expected_revenue - v_expenses;
    v_interest := p_loan_amount * (p_interest_rate / 100) * (p_term_months / 12.0);
    v_repayment := p_loan_amount + v_interest;
    v_coverage := CASE WHEN v_repayment > 0 THEN v_net / v_repayment ELSE 0 END;

    INSERT INTO public.loan_applications (
        organisation_id,
        farmer_id,
        date,
        region,
        area_ha,
        loan_amount,
        expected_revenue,
        interest_rate,
        seeds_cost,
        fertilizer_cost,
        pesticide_cost,
        labour_cost,
        machinery_cost,
        irrigation_cost,
        transport_cost,
        other_cost,
        total_expenses,
        net_farm_income,
        estimated_repayment,
        repayment_coverage,
        term_months,
        loan_purpose,
        season,
        notes,
        workflow_status,
        decision_reason,
        farmer_farm_id,
        farmer_crop_id
    )
    VALUES (
        p_organisation_id,
        v_farmer.id,
        NOW()::TEXT,
        COALESCE(v_farm.region, v_farmer.region),
        COALESCE(v_farm.size_hectares, v_farmer.farm_size_ha),
        p_loan_amount,
        p_expected_revenue,
        p_interest_rate,
        p_seeds_cost,
        p_fertilizer_cost,
        p_pesticide_cost,
        p_labour_cost,
        p_machinery_cost,
        p_irrigation_cost,
        p_transport_cost,
        p_other_cost,
        v_expenses,
        v_net,
        v_repayment,
        v_coverage,
        p_term_months,
        btrim(p_loan_purpose),
        NULLIF(btrim(COALESCE(p_season, v_crop.season, '')), ''),
        NULLIF(btrim(COALESCE(p_notes, '')), ''),
        'PENDING_REVIEW',
        'Submitted by the farmer and awaiting officer review.',
        p_farm_id,
        p_crop_id
    )
    RETURNING id INTO v_application_id;

    RETURN v_application_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_linked_farmer_application()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
    v_account_id UUID;
    v_title TEXT;
    v_body TEXT;
BEGIN
    SELECT link.farmer_account_id
    INTO v_account_id
    FROM public.farmer_organisation_links link
    WHERE link.organisation_id = NEW.organisation_id
      AND link.organisation_farmer_id = NEW.farmer_id
      AND link.status = 'ACTIVE';

    IF v_account_id IS NULL THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        v_title := 'Loan application received';
        v_body := 'Your loan application was submitted and is awaiting lender review.';
    ELSIF NEW.workflow_status IS DISTINCT FROM OLD.workflow_status THEN
        v_title := 'Loan application update';
        v_body := CASE NEW.workflow_status
            WHEN 'APPROVED' THEN 'Your lender approved the application. Open Loans to see the authorised status.'
            WHEN 'REJECTED' THEN 'Your lender did not approve the application. Open Loans to see the authorised status.'
            WHEN 'NEEDS_INFORMATION' THEN 'Your lender asked for more information on the application.'
            ELSE 'Your loan application status changed.'
        END;
    ELSE
        RETURN NEW;
    END IF;

    INSERT INTO public.farmer_notifications (
        farmer_account_id,
        title,
        body
    )
    VALUES (
        v_account_id,
        v_title,
        v_body
    );

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS loan_applications_notify_farmer ON public.loan_applications;
CREATE TRIGGER loan_applications_notify_farmer
AFTER INSERT OR UPDATE OF workflow_status ON public.loan_applications
FOR EACH ROW
EXECUTE FUNCTION public.notify_linked_farmer_application();

ALTER FUNCTION public.save_own_crop_cost_breakdown(UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC) OWNER TO postgres;
ALTER FUNCTION public.submit_own_loan_application(UUID, NUMERIC, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, UUID, UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC) OWNER TO postgres;
ALTER FUNCTION public.notify_linked_farmer_application() OWNER TO postgres;

REVOKE ALL ON FUNCTION public.save_own_crop_cost_breakdown(UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.submit_own_loan_application(UUID, NUMERIC, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, UUID, UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.notify_linked_farmer_application() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.save_own_crop_cost_breakdown(UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_own_loan_application(UUID, NUMERIC, INTEGER, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, UUID, UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC) TO authenticated;

COMMIT;
