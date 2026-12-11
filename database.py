import os
from datetime import datetime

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
    """Create table and add new columns without deleting existing records."""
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
    """Save a loan application and its itemized expense/affordability data."""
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
        conn.execute(text("""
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
        """), params)


def get_all_applications():
    """Return saved assessments, including itemized expense fields."""
    init_db()
    query = text("""
        SELECT id, date, region, area_ha, loan_amount, expected_revenue,
               interest_rate, prob_high_yield, decision,
               seeds_cost, fertilizer_cost, pesticide_cost, labour_cost,
               machinery_cost, irrigation_cost, transport_cost, other_cost,
               total_expenses, net_farm_income, estimated_repayment,
               repayment_coverage, decision_reason
        FROM public.loan_applications
        ORDER BY id DESC
    """)
    with engine.connect() as conn:
        return pd.read_sql_query(query, conn)
