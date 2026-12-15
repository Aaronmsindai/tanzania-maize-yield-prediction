import os
from datetime import date, datetime

import pandas as pd
import streamlit as st
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url


def _get_database_url():
    """Read the PostgreSQL URL from Streamlit secrets or environment."""
    database_url = None
    try:
        database_url = st.secrets.get("DATABASE_URL")
    except Exception:
        pass
    if not database_url:
        database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise RuntimeError(
            "DATABASE_URL is missing. Add it under Streamlit Cloud -> "
            "App settings -> Secrets, or in .streamlit/secrets.toml locally."
        )
    try:
        url = make_url(str(database_url).strip())
    except Exception as exc:
        raise RuntimeError("DATABASE_URL is not a valid PostgreSQL URL.") from exc
    if url.drivername in ("postgres", "postgresql", "postgresql+psycopg2"):
        url = url.set(drivername="postgresql+psycopg")
    if not url.drivername.startswith("postgresql"):
        raise RuntimeError("DATABASE_URL must use PostgreSQL.")
    return url


DATABASE_URL = _get_database_url()
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=300,
    connect_args={"connect_timeout": 15},
)


def init_db():
    """Create Phase 3 and Phase 4 tables additively; never delete old records."""
    with engine.begin() as conn:
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS public.loan_applications (
                id SERIAL PRIMARY KEY,
                date TEXT,
                region TEXT,
                area_ha DOUBLE PRECISION,
                loan_amount DOUBLE PRECISION,
                expected_revenue DOUBLE PRECISION,
                interest_rate DOUBLE PRECISION,
                prob_high_yield DOUBLE PRECISION,
                decision TEXT
            )
        """))
        new_columns = {
            "seeds_cost": "DOUBLE PRECISION",
            "fertilizer_cost": "DOUBLE PRECISION",
            "pesticide_cost": "DOUBLE PRECISION",
            "labour_cost": "DOUBLE PRECISION",
            "machinery_cost": "DOUBLE PRECISION",
            "irrigation_cost": "DOUBLE PRECISION",
            "transport_cost": "DOUBLE PRECISION",
            "other_cost": "DOUBLE PRECISION",
            "total_expenses": "DOUBLE PRECISION",
            "net_farm_income": "DOUBLE PRECISION",
            "estimated_repayment": "DOUBLE PRECISION",
            "repayment_coverage": "DOUBLE PRECISION",
            "decision_reason": "TEXT",
        }
        for name, sql_type in new_columns.items():
            conn.execute(text(
                f"ALTER TABLE public.loan_applications "
                f"ADD COLUMN IF NOT EXISTS {name} {sql_type}"
            ))

        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS public.farmers (
                id BIGSERIAL PRIMARY KEY,
                farmer_code TEXT UNIQUE NOT NULL,
                full_name TEXT NOT NULL,
                phone TEXT,
                village TEXT,
                region TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """))

        conn.execute(text("""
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
            )
        """))

        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS public.repayment_schedule (
                id BIGSERIAL PRIMARY KEY,
                loan_id BIGINT NOT NULL REFERENCES public.loans(id)
                    ON DELETE CASCADE,
                installment_no INTEGER NOT NULL,
                due_date DATE NOT NULL,
                amount_due DOUBLE PRECISION NOT NULL CHECK (amount_due > 0),
                amount_paid DOUBLE PRECISION NOT NULL DEFAULT 0
                    CHECK (amount_paid >= 0),
                status TEXT NOT NULL DEFAULT 'PENDING',
                UNIQUE (loan_id, installment_no)
            )
        """))

        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS public.loan_payments (
                id BIGSERIAL PRIMARY KEY,
                loan_id BIGINT NOT NULL REFERENCES public.loans(id),
                schedule_id BIGINT REFERENCES public.repayment_schedule(id),
                amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
                payment_date DATE NOT NULL,
                reference TEXT,
                notes TEXT,
                recorded_by TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """))

        # Phase 9: formal application review workflow. Additive only; existing
        # applications are retained and queued for an officer's formal review.
        conn.execute(text("""
            ALTER TABLE public.loan_applications
            ADD COLUMN IF NOT EXISTS initial_assessment_decision TEXT
        """))
        conn.execute(text("""
            UPDATE public.loan_applications
            SET initial_assessment_decision = decision
            WHERE initial_assessment_decision IS NULL
        """))
        conn.execute(text("""
            ALTER TABLE public.loan_applications
            ADD COLUMN IF NOT EXISTS workflow_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW'
        """))
        conn.execute(text("""
            ALTER TABLE public.loan_applications
            ADD COLUMN IF NOT EXISTS reviewed_by TEXT
        """))
        conn.execute(text("""
            ALTER TABLE public.loan_applications
            ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ
        """))
        conn.execute(text("""
            ALTER TABLE public.loan_applications
            ADD COLUMN IF NOT EXISTS review_comment TEXT
        """))
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS public.application_decision_history (
                id BIGSERIAL PRIMARY KEY,
                application_id INTEGER NOT NULL REFERENCES public.loan_applications(id),
                previous_status TEXT,
                new_status TEXT NOT NULL,
                officer TEXT NOT NULL,
                comment TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """))
        # Additive audit fields: preserve all existing decision-history rows.
        conn.execute(text("""
            ALTER TABLE public.application_decision_history
            ADD COLUMN IF NOT EXISTS initial_assessment_decision TEXT
        """))
        conn.execute(text("""
            ALTER TABLE public.application_decision_history
            ADD COLUMN IF NOT EXISTS override_justification TEXT
        """))
        conn.execute(text("""
            CREATE INDEX IF NOT EXISTS idx_applications_workflow_status
            ON public.loan_applications(workflow_status)
        """))
        conn.execute(text("""
            CREATE INDEX IF NOT EXISTS idx_application_decision_history_app
            ON public.application_decision_history(application_id, created_at DESC)
        """))

        # Phase 5: add payment method without changing or deleting old payments.
        conn.execute(text("""
            ALTER TABLE public.loan_payments
            ADD COLUMN IF NOT EXISTS payment_method TEXT
        """))

        conn.execute(text("""
            CREATE INDEX IF NOT EXISTS idx_repayment_schedule_due_date
            ON public.repayment_schedule(due_date)
        """))
        conn.execute(text("""
            CREATE INDEX IF NOT EXISTS idx_loan_payments_loan_id
            ON public.loan_payments(loan_id)
        """))


def check_database():
    init_db()
    with engine.connect() as conn:
        row = conn.execute(text("""
            SELECT current_database(), current_user, current_schema(),
                   current_schemas(true),
                   EXISTS (
                       SELECT 1 FROM information_schema.schemata
                       WHERE schema_name = 'public'
                   ),
                   to_regclass('public.loan_applications')
        """)).fetchone()
    return {
        "database": row[0],
        "user": row[1],
        "schema": row[2],
        "available_schemas": row[3],
        "public_schema_exists": row[4],
        "loan_applications_exists": row[5] is not None,
    }


def save_application(
    region, area_ha, loan_amount, expected_revenue, interest_rate,
    prob_high_yield, decision, seeds_cost=0, fertilizer_cost=0,
    pesticide_cost=0, labour_cost=0, machinery_cost=0, irrigation_cost=0,
    transport_cost=0, other_cost=0, total_expenses=None,
    net_farm_income=None, estimated_repayment=None,
    repayment_coverage=None, decision_reason=None,
):
    """Save a Phase 3 application and its financial assessment."""
    init_db()
    expenses = [
        seeds_cost, fertilizer_cost, pesticide_cost, labour_cost,
        machinery_cost, irrigation_cost, transport_cost, other_cost,
    ]
    total_expenses = (
        sum(float(v or 0) for v in expenses)
        if total_expenses is None else float(total_expenses)
    )
    net_farm_income = (
        float(expected_revenue) - total_expenses
        if net_farm_income is None else float(net_farm_income)
    )
    estimated_repayment = (
        float(loan_amount) * (1 + float(interest_rate) / 100)
        if estimated_repayment is None else float(estimated_repayment)
    )
    repayment_coverage = (
        net_farm_income / estimated_repayment if estimated_repayment > 0 else 0.0
    ) if repayment_coverage is None else float(repayment_coverage)

    params = {
        "date": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "region": str(region),
        "area_ha": float(area_ha),
        "loan_amount": float(loan_amount),
        "expected_revenue": float(expected_revenue),
        "interest_rate": float(interest_rate),
        "prob_high_yield": float(prob_high_yield),
        "decision": str(decision),
        "seeds_cost": float(seeds_cost or 0),
        "fertilizer_cost": float(fertilizer_cost or 0),
        "pesticide_cost": float(pesticide_cost or 0),
        "labour_cost": float(labour_cost or 0),
        "machinery_cost": float(machinery_cost or 0),
        "irrigation_cost": float(irrigation_cost or 0),
        "transport_cost": float(transport_cost or 0),
        "other_cost": float(other_cost or 0),
        "total_expenses": total_expenses,
        "net_farm_income": net_farm_income,
        "estimated_repayment": estimated_repayment,
        "repayment_coverage": repayment_coverage,
        "decision_reason": decision_reason,
    }
    with engine.begin() as conn:
        result = conn.execute(text("""
            INSERT INTO public.loan_applications (
                date, region, area_ha, loan_amount, expected_revenue,
                interest_rate, prob_high_yield, decision,
                seeds_cost, fertilizer_cost, pesticide_cost, labour_cost,
                machinery_cost, irrigation_cost, transport_cost, other_cost,
                total_expenses, net_farm_income, estimated_repayment,
                repayment_coverage, decision_reason
            ) VALUES (
                :date, :region, :area_ha, :loan_amount, :expected_revenue,
                :interest_rate, :prob_high_yield, :decision,
                :seeds_cost, :fertilizer_cost, :pesticide_cost, :labour_cost,
                :machinery_cost, :irrigation_cost, :transport_cost, :other_cost,
                :total_expenses, :net_farm_income, :estimated_repayment,
                :repayment_coverage, :decision_reason
            )
            RETURNING id
        """), params)
        return int(result.scalar_one())


def get_all_applications():
    """Return saved assessments, including itemized expense fields."""
    init_db()
    query = text("""
        SELECT id, date, region, area_ha, loan_amount, expected_revenue,
               interest_rate, prob_high_yield, decision,
               seeds_cost, fertilizer_cost, pesticide_cost, labour_cost,
               machinery_cost, irrigation_cost, transport_cost, other_cost,
               total_expenses, net_farm_income, estimated_repayment,
               repayment_coverage, decision_reason, initial_assessment_decision,
               workflow_status, reviewed_by, reviewed_at, review_comment
        FROM public.loan_applications
        ORDER BY id DESC
    """)
    with engine.connect() as conn:
        return pd.read_sql_query(query, conn)


# ---------------------------------------------------------------------
# PHASE 4: FARMER PROFILES
# ---------------------------------------------------------------------
def create_farmer(farmer_code, full_name, phone, village, region):
    init_db()
    with engine.begin() as conn:
        result = conn.execute(text("""
            INSERT INTO public.farmers
                (farmer_code, full_name, phone, village, region)
            VALUES
                (:farmer_code, :full_name, :phone, :village, :region)
            RETURNING id
        """), {
            "farmer_code": str(farmer_code).strip(),
            "full_name": str(full_name).strip(),
            "phone": str(phone or "").strip() or None,
            "village": str(village or "").strip() or None,
            "region": str(region).strip(),
        })
        return int(result.scalar_one())


def get_all_farmers():
    init_db()
    with engine.connect() as conn:
        return pd.read_sql_query(text("""
            SELECT id, farmer_code, full_name, phone, village, region, created_at
            FROM public.farmers
            ORDER BY full_name
        """), conn)


# ---------------------------------------------------------------------
# PHASE 4: LOANS AND CUSTOM REPAYMENT SCHEDULES
# ---------------------------------------------------------------------
def create_loan(application_id, farmer_id, principal, interest_rate,
                repayment_plan, start_date, installments):
    """
    Create a loan and its custom schedule in one transaction.

    installments is a list of dictionaries:
    [{"due_date": date(...), "amount_due": 100000}, ...]
    """
    init_db()
    principal = float(principal)
    interest_rate = float(interest_rate)
    total_repayment = principal * (1 + interest_rate / 100.0)

    if principal <= 0 or interest_rate < 0:
        raise ValueError("Principal must be positive and interest cannot be negative.")
    if not installments:
        raise ValueError("Add at least one repayment instalment.")

    normalized = []
    for item in installments:
        due = item["due_date"]
        if isinstance(due, str):
            due = date.fromisoformat(due)
        amount = float(item["amount_due"])
        if amount <= 0:
            raise ValueError("Every instalment amount must be greater than zero.")
        normalized.append({"due_date": due, "amount_due": amount})

    if abs(sum(x["amount_due"] for x in normalized) - total_repayment) > 0.01:
        raise ValueError(
            f"Schedule total must equal the loan repayment total "
            f"(TZS {total_repayment:,.2f})."
        )
    normalized.sort(key=lambda x: x["due_date"])

    with engine.begin() as conn:
        app = conn.execute(text("""
            SELECT id, decision, workflow_status, loan_amount, interest_rate
            FROM public.loan_applications
            WHERE id = :application_id
            FOR UPDATE
        """), {"application_id": int(application_id)}).mappings().first()
        if not app:
            raise ValueError("The selected application does not exist.")
        if str(app["decision"]).upper() != "APPROVED" or str(app["workflow_status"]).upper() != "APPROVED":
            raise ValueError(
                "A loan can only be created after an officer formally approves the application in Loan Decisions."
            )
        if abs(float(app["loan_amount"]) - principal) > 0.01:
            raise ValueError("Loan principal must match the approved application amount.")
        if abs(float(app["interest_rate"]) - interest_rate) > 0.01:
            raise ValueError("Interest rate must match the approved application.")
        farmer_exists = conn.execute(text("""
            SELECT id FROM public.farmers WHERE id = :farmer_id
        """), {"farmer_id": int(farmer_id)}).first()
        if not farmer_exists:
            raise ValueError("The selected farmer profile does not exist.")

        loan_id = conn.execute(text("""
            INSERT INTO public.loans (
                application_id, farmer_id, principal, interest_rate,
                total_repayment, repayment_plan, start_date
            ) VALUES (
                :application_id, :farmer_id, :principal, :interest_rate,
                :total_repayment, :repayment_plan, :start_date
            )
            RETURNING id
        """), {
            "application_id": int(application_id),
            "farmer_id": int(farmer_id),
            "principal": principal,
            "interest_rate": interest_rate,
            "total_repayment": total_repayment,
            "repayment_plan": str(repayment_plan),
            "start_date": start_date,
        }).scalar_one()

        for number, item in enumerate(normalized, start=1):
            conn.execute(text("""
                INSERT INTO public.repayment_schedule
                    (loan_id, installment_no, due_date, amount_due)
                VALUES
                    (:loan_id, :installment_no, :due_date, :amount_due)
            """), {
                "loan_id": int(loan_id),
                "installment_no": number,
                "due_date": item["due_date"],
                "amount_due": item["amount_due"],
            })
        return int(loan_id)


def get_all_loans():
    init_db()
    with engine.connect() as conn:
        return pd.read_sql_query(text("""
            SELECT
                l.id AS loan_id,
                l.application_id,
                f.farmer_code,
                f.full_name,
                f.phone,
                f.village,
                f.region,
                l.principal,
                l.interest_rate,
                l.total_repayment,
                l.repayment_plan,
                l.start_date,
                l.status,
                COALESCE(SUM(s.amount_paid), 0) AS amount_paid,
                GREATEST(l.total_repayment - COALESCE(SUM(s.amount_paid), 0), 0)
                    AS outstanding_balance,
                MIN(s.due_date) FILTER (
                    WHERE s.amount_paid < s.amount_due
                ) AS next_due_date
            FROM public.loans l
            JOIN public.farmers f ON f.id = l.farmer_id
            LEFT JOIN public.repayment_schedule s ON s.loan_id = l.id
            GROUP BY l.id, f.id
            ORDER BY l.id DESC
        """), conn)


def get_portfolio_schedule():
    """Return all installment rows with farmer and loan details for reporting."""
    init_db()
    with engine.connect() as conn:
        return pd.read_sql_query(text("""
            SELECT
                s.id AS schedule_id,
                s.loan_id,
                s.installment_no,
                s.due_date,
                s.amount_due,
                s.amount_paid,
                GREATEST(s.amount_due - s.amount_paid, 0) AS remaining,
                CASE
                    WHEN s.amount_paid >= s.amount_due THEN 'PAID'
                    WHEN s.due_date < CURRENT_DATE THEN 'OVERDUE'
                    WHEN s.amount_paid > 0 THEN 'PARTIALLY PAID'
                    ELSE 'PENDING'
                END AS current_status,
                f.farmer_code,
                f.full_name,
                f.region,
                l.status AS loan_status
            FROM public.repayment_schedule s
            JOIN public.loans l ON l.id = s.loan_id
            JOIN public.farmers f ON f.id = l.farmer_id
            ORDER BY s.due_date, s.loan_id, s.installment_no
        """), conn)


def get_loan_schedule(loan_id):
    init_db()
    with engine.connect() as conn:
        return pd.read_sql_query(text("""
            SELECT id, loan_id, installment_no, due_date, amount_due,
                   amount_paid,
                   GREATEST(amount_due - amount_paid, 0) AS remaining,
                   CASE
                       WHEN amount_paid >= amount_due THEN 'PAID'
                       WHEN due_date < CURRENT_DATE THEN 'OVERDUE'
                       WHEN amount_paid > 0 THEN 'PARTIALLY PAID'
                       ELSE 'PENDING'
                   END AS current_status
            FROM public.repayment_schedule
            WHERE loan_id = :loan_id
            ORDER BY due_date, installment_no
        """), conn, params={"loan_id": int(loan_id)})


def record_payment(loan_id, amount, payment_date, reference=None,
                   notes=None, recorded_by=None, payment_method="Not specified"):
    """Record a payment and allocate it to the oldest unpaid instalments."""
    init_db()
    amount = float(amount)
    if amount <= 0:
        raise ValueError("Payment amount must be greater than zero.")
    if isinstance(payment_date, str):
        payment_date = date.fromisoformat(payment_date)

    with engine.begin() as conn:
        loan = conn.execute(text("""
            SELECT id, total_repayment, status
            FROM public.loans
            WHERE id = :loan_id
            FOR UPDATE
        """), {"loan_id": int(loan_id)}).mappings().first()
        if not loan:
            raise ValueError("Loan not found.")
        if loan["status"] != "ACTIVE":
            raise ValueError("Payments can only be recorded against ACTIVE loans.")

        schedules = conn.execute(text("""
            SELECT id, amount_due, amount_paid
            FROM public.repayment_schedule
            WHERE loan_id = :loan_id
              AND amount_paid < amount_due
            ORDER BY due_date, installment_no
            FOR UPDATE
        """), {"loan_id": int(loan_id)}).mappings().all()

        outstanding = sum(
            float(row["amount_due"]) - float(row["amount_paid"])
            for row in schedules
        )
        if amount > outstanding + 0.01:
            raise ValueError(
                f"Payment exceeds the outstanding balance of TZS {outstanding:,.2f}."
            )

        remaining = amount
        first_schedule_id = None
        for row in schedules:
            due_remaining = float(row["amount_due"]) - float(row["amount_paid"])
            allocation = min(remaining, due_remaining)
            if allocation > 0:
                conn.execute(text("""
                    UPDATE public.repayment_schedule
                    SET amount_paid = amount_paid + :allocation,
                        status = CASE
                            WHEN amount_paid + :allocation >= amount_due
                                THEN 'PAID'
                            ELSE 'PARTIALLY PAID'
                        END
                    WHERE id = :schedule_id
                """), {
                    "allocation": allocation,
                    "schedule_id": int(row["id"]),
                })
                if first_schedule_id is None:
                    first_schedule_id = int(row["id"])
                remaining -= allocation
            if remaining <= 0.000001:
                break

        conn.execute(text("""
            INSERT INTO public.loan_payments (
                loan_id, schedule_id, amount, payment_date,
                payment_method, reference, notes, recorded_by
            ) VALUES (
                :loan_id, :schedule_id, :amount, :payment_date,
                :payment_method, :reference, :notes, :recorded_by
            )
        """), {
            "loan_id": int(loan_id),
            "schedule_id": first_schedule_id,
            "amount": amount,
            "payment_date": payment_date,
            "payment_method": str(payment_method or "Not specified").strip(),
            "reference": str(reference or "").strip() or None,
            "notes": str(notes or "").strip() or None,
            "recorded_by": str(recorded_by or "").strip() or None,
        })

        remaining_after = max(outstanding - amount, 0)
        if remaining_after <= 0.01:
            conn.execute(text("""
                UPDATE public.loans SET status = 'PAID'
                WHERE id = :loan_id
            """), {"loan_id": int(loan_id)})


def get_loan_payments(loan_id=None):
    init_db()
    query = """
        SELECT p.id, p.loan_id, f.farmer_code, f.full_name,
               p.amount, p.payment_date, p.payment_method, p.reference,
               p.notes, p.recorded_by, p.created_at
        FROM public.loan_payments p
        JOIN public.loans l ON l.id = p.loan_id
        JOIN public.farmers f ON f.id = l.farmer_id
    """
    params = {}
    if loan_id is not None:
        query += " WHERE p.loan_id = :loan_id"
        params["loan_id"] = int(loan_id)
    query += " ORDER BY p.payment_date DESC, p.id DESC"
    with engine.connect() as conn:
        return pd.read_sql_query(text(query), conn, params=params)


def refresh_loan_statuses():
    """Mark loans paid when all schedule instalments have been settled."""
    init_db()
    with engine.begin() as conn:
        conn.execute(text("""
            UPDATE public.loans l
            SET status = 'PAID'
            WHERE l.status = 'ACTIVE'
              AND NOT EXISTS (
                  SELECT 1
                  FROM public.repayment_schedule s
                  WHERE s.loan_id = l.id
                    AND s.amount_paid < s.amount_due
              )
        """))


def get_loan_risk_snapshot():
    """Return operational early-warning indicators without changing loan data.

    This is a rule-based monitoring view, not a prediction of default.
    """
    init_db()
    with engine.connect() as conn:
        return pd.read_sql_query(text("""
            SELECT
                l.id AS loan_id,
                l.application_id,
                f.farmer_code,
                f.full_name,
                f.phone,
                f.village,
                f.region,
                l.principal,
                l.total_repayment,
                l.status AS loan_status,
                l.start_date,
                COALESCE(SUM(s.amount_paid), 0) AS total_paid,
                GREATEST(l.total_repayment - COALESCE(SUM(s.amount_paid), 0), 0) AS outstanding_balance,
                COALESCE(SUM(
                    CASE WHEN s.due_date < CURRENT_DATE AND s.amount_paid < s.amount_due
                         THEN s.amount_due - s.amount_paid ELSE 0 END
                ), 0) AS overdue_amount,
                COUNT(*) FILTER (
                    WHERE s.due_date < CURRENT_DATE AND s.amount_paid < s.amount_due
                ) AS overdue_installments,
                MAX(CURRENT_DATE - s.due_date) FILTER (
                    WHERE s.due_date < CURRENT_DATE AND s.amount_paid < s.amount_due
                ) AS max_days_overdue,
                MIN(s.due_date) FILTER (
                    WHERE s.due_date >= CURRENT_DATE AND s.amount_paid < s.amount_due
                ) AS next_due_date,
                COALESCE(SUM(
                    CASE WHEN s.due_date >= CURRENT_DATE
                               AND s.due_date <= CURRENT_DATE + 7
                               AND s.amount_paid < s.amount_due
                         THEN s.amount_due - s.amount_paid ELSE 0 END
                ), 0) AS due_next_7_days
            FROM public.loans l
            JOIN public.farmers f ON f.id = l.farmer_id
            LEFT JOIN public.repayment_schedule s ON s.loan_id = l.id
            GROUP BY l.id, f.id
            ORDER BY overdue_amount DESC, next_due_date NULLS LAST, l.id DESC
        """), conn)


def get_farmer_credit_intelligence():
    """Read-only farmer and loan aggregates for transparent credit review.

    Historical payment timing is not inferred: the legacy payment schema does
    not reliably allocate every payment to each installment. The result uses
    recorded amounts, current schedule arrears, and closed-loan status only.
    """
    init_db()
    with engine.connect() as conn:
        return pd.read_sql_query(text("""
            WITH loan_totals AS (
                SELECT
                    l.id AS loan_id,
                    l.farmer_id,
                    l.principal,
                    l.total_repayment,
                    l.status AS loan_status,
                    COALESCE(SUM(s.amount_due), 0) AS scheduled_amount,
                    COALESCE(SUM(s.amount_paid), 0) AS schedule_paid,
                    COALESCE(SUM(
                        CASE WHEN s.due_date < CURRENT_DATE
                                  AND s.amount_paid < s.amount_due
                             THEN s.amount_due - s.amount_paid ELSE 0 END
                    ), 0) AS overdue_amount,
                    COUNT(s.id) AS installment_count,
                    COUNT(s.id) FILTER (
                        WHERE s.amount_paid >= s.amount_due
                    ) AS settled_installments,
                    COUNT(s.id) FILTER (
                        WHERE s.due_date < CURRENT_DATE
                          AND s.amount_paid < s.amount_due
                    ) AS overdue_installments
                FROM public.loans l
                LEFT JOIN public.repayment_schedule s ON s.loan_id = l.id
                GROUP BY l.id
            )
            SELECT
                f.id AS farmer_id,
                f.farmer_code,
                f.full_name,
                f.phone,
                f.village,
                f.region,
                f.created_at AS farmer_since,
                COUNT(lt.loan_id) AS total_loans,
                COUNT(lt.loan_id) FILTER (
                    WHERE UPPER(COALESCE(lt.loan_status, '')) IN ('PAID', 'COMPLETED')
                ) AS completed_loans,
                COUNT(lt.loan_id) FILTER (
                    WHERE UPPER(COALESCE(lt.loan_status, '')) = 'ACTIVE'
                ) AS active_loans,
                COALESCE(SUM(lt.principal), 0) AS total_principal,
                COALESCE(SUM(lt.total_repayment), 0) AS total_scheduled,
                COALESCE(SUM(lt.schedule_paid), 0) AS total_paid,
                COALESCE(SUM(GREATEST(lt.total_repayment - lt.schedule_paid, 0)), 0)
                    AS outstanding_balance,
                COALESCE(SUM(lt.overdue_amount), 0) AS overdue_amount,
                COALESCE(SUM(lt.installment_count), 0) AS installment_count,
                COALESCE(SUM(lt.settled_installments), 0) AS settled_installments,
                COALESCE(SUM(lt.overdue_installments), 0) AS overdue_installments
            FROM public.farmers f
            LEFT JOIN loan_totals lt ON lt.farmer_id = f.id
            GROUP BY f.id
            ORDER BY f.region, f.full_name
        """), conn)


def get_monthly_repayment_trends():
    """Return monthly recorded payment totals for portfolio trend reporting."""
    init_db()
    with engine.connect() as conn:
        return pd.read_sql_query(text("""
            SELECT DATE_TRUNC('month', payment_date)::date AS payment_month,
                   COUNT(*) AS payment_count,
                   COALESCE(SUM(amount), 0) AS amount_collected
            FROM public.loan_payments
            GROUP BY DATE_TRUNC('month', payment_date)
            ORDER BY payment_month
        """), conn)


# ---------------------------------------------------------------------
# PHASE 9: FORMAL LOAN APPLICATION DECISIONS
# ---------------------------------------------------------------------
def record_application_decision(
    application_id,
    new_status,
    officer,
    comment=None,
    override_justification=None,
):
    """
    Save a formal decision and its audit record in one database transaction.

    Final decisions cannot be overwritten. Applications returned for more
    information may be reviewed again. An approval that reverses an initial
    REJECTED assessment requires a separate evidence-based justification.
    """
    init_db()
    allowed = {"APPROVED", "REJECTED", "NEEDS_INFORMATION"}
    status = str(new_status or "").strip().upper()
    officer = str(officer or "").strip()
    comment = str(comment or "").strip() or None
    override_justification = str(override_justification or "").strip() or None

    if status not in allowed:
        raise ValueError("Decision must be APPROVED, REJECTED, or NEEDS_INFORMATION.")
    if not officer:
        raise ValueError("The reviewing officer is required.")
    if status in {"REJECTED", "NEEDS_INFORMATION"} and not comment:
        raise ValueError("Please provide a reason or explanation for this decision.")

    with engine.begin() as conn:
        app = conn.execute(text("""
            SELECT id, decision, initial_assessment_decision, workflow_status
            FROM public.loan_applications
            WHERE id = :application_id
            FOR UPDATE
        """), {"application_id": int(application_id)}).mappings().first()

        if not app:
            raise ValueError("The selected application does not exist.")

        existing_loan = conn.execute(text("""
            SELECT id FROM public.loans WHERE application_id = :application_id
        """), {"application_id": int(application_id)}).first()
        if existing_loan:
            raise ValueError(
                "This application already has a loan account; its decision cannot be changed here."
            )

        previous = str(app["workflow_status"] or "PENDING_REVIEW").strip().upper()
        if previous not in {"PENDING_REVIEW", "NEEDS_INFORMATION"}:
            raise ValueError(
                f"This application is already in the final '{previous}' state. "
                "A final decision cannot be overwritten through this review screen."
            )

        initial_decision = str(
            app["initial_assessment_decision"] or app["decision"] or "NOT_AVAILABLE"
        ).strip().upper()

        if status == "APPROVED" and initial_decision == "REJECTED":
            if not override_justification:
                raise ValueError(
                    "An evidence-based override justification is required to approve "
                    "an application initially assessed as REJECTED."
                )
        elif override_justification:
            # Keep override records meaningful and prevent an unexplained
            # override note being attached to an unrelated decision.
            if status != "APPROVED" or initial_decision != "REJECTED":
                raise ValueError(
                    "Override justification is only accepted when approving an "
                    "application initially assessed as REJECTED."
                )

        decision_value = (
            "APPROVED" if status == "APPROVED"
            else "REJECTED" if status == "REJECTED"
            else "REVIEW"
        )

        conn.execute(text("""
            UPDATE public.loan_applications
            SET decision = :decision,
                workflow_status = :workflow_status,
                reviewed_by = :officer,
                reviewed_at = NOW(),
                review_comment = :comment
            WHERE id = :application_id
        """), {
            "decision": decision_value,
            "workflow_status": status,
            "officer": officer,
            "comment": comment,
            "application_id": int(application_id),
        })

        conn.execute(text("""
            INSERT INTO public.application_decision_history (
                application_id, previous_status, new_status, officer,
                comment, initial_assessment_decision, override_justification
            ) VALUES (
                :application_id, :previous_status, :new_status, :officer,
                :comment, :initial_assessment_decision, :override_justification
            )
        """), {
            "application_id": int(application_id),
            "previous_status": previous,
            "new_status": status,
            "officer": officer,
            "comment": comment,
            "initial_assessment_decision": initial_decision,
            "override_justification": override_justification,
        })

    return status


def get_application_decision_history(application_id=None):
    """Return the audit trail for officer application decisions."""
    init_db()
    query = """
        SELECT h.id, h.application_id, h.previous_status, h.new_status,
               h.officer, h.comment, h.initial_assessment_decision,
               h.override_justification, h.created_at
        FROM public.application_decision_history h
    """
    params = {}
    if application_id is not None:
        query += " WHERE h.application_id = :application_id"
        params["application_id"] = int(application_id)
    query += " ORDER BY h.created_at DESC, h.id DESC"
    with engine.connect() as conn:
        return pd.read_sql_query(text(query), conn, params=params)
