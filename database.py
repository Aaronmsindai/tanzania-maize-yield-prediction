import pandas as pd
import streamlit as st

from datetime import datetime
from sqlalchemy import create_engine, text


# -------------------------------------------------------------------
# 1. DATABASE CONNECTION
# -------------------------------------------------------------------
# In Streamlit Cloud, add DATABASE_URL under:
# App -> Settings -> Secrets
#
# Locally, put the same setting in:
# .streamlit/secrets.toml
#
# Example format (replace the password with your real database password):
# DATABASE_URL = "postgresql+psycopg2://postgres:YOUR_PASSWORD@YOUR_HOST:5432/postgres"

try:
    DATABASE_URL = st.secrets["DATABASE_URL"]
except Exception as exc:
    raise RuntimeError(
        "DATABASE_URL is missing. Add it to Streamlit Cloud Secrets "
        "or your local .streamlit/secrets.toml file."
    ) from exc

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
)


# -------------------------------------------------------------------
# 2. DATABASE DIAGNOSTICS
# -------------------------------------------------------------------
def check_database():
    """Return information about the active PostgreSQL connection."""
    with engine.connect() as conn:
        result = conn.execute(
            text(
                """
                SELECT
                    current_database(),
                    current_user,
                    current_schema(),
                    current_schemas(true),
                    EXISTS (
                        SELECT 1
                        FROM information_schema.schemata
                        WHERE schema_name = 'public'
                    ),
                    to_regclass('public.loan_applications')
                """
            )
        )
        row = result.fetchone()

    return {
        "database": row[0],
        "user": row[1],
        "schema": row[2],
        "available_schemas": row[3],
        "public_schema_exists": row[4],
        "loan_applications_exists": row[5] is not None,
    }


# -------------------------------------------------------------------
# 3. INITIALIZE DATABASE TABLE
# -------------------------------------------------------------------
def init_db():
    """Create the loan applications table if it does not already exist."""
    with engine.begin() as conn:
        conn.execute(
            text(
                """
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
                """
            )
        )


# -------------------------------------------------------------------
# 4. SAVE A LOAN APPLICATION
# -------------------------------------------------------------------
def save_application(
    region,
    area_ha,
    loan_amount,
    expected_revenue,
    interest_rate,
    prob_high_yield,
    decision,
):
    """Save one loan assessment to PostgreSQL."""
    init_db()

    params = {
        "date": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "region": str(region),
        "area_ha": float(area_ha),
        "loan_amount": float(loan_amount),
        "expected_revenue": float(expected_revenue),
        "interest_rate": float(interest_rate),
        "prob_high_yield": float(prob_high_yield),
        "decision": str(decision),
    }

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO public.loan_applications (
                    date,
                    region,
                    area_ha,
                    loan_amount,
                    expected_revenue,
                    interest_rate,
                    prob_high_yield,
                    decision
                )
                VALUES (
                    :date,
                    :region,
                    :area_ha,
                    :loan_amount,
                    :expected_revenue,
                    :interest_rate,
                    :prob_high_yield,
                    :decision
                )
                """
            ),
            params,
        )


# -------------------------------------------------------------------
# 5. GET ALL SAVED APPLICATIONS
# -------------------------------------------------------------------
def get_all_applications():
    """Return all saved loan assessments as a pandas DataFrame."""
    init_db()

    query = text(
        """
        SELECT
            id,
            date,
            region,
            area_ha,
            loan_amount,
            expected_revenue,
            interest_rate,
            prob_high_yield,
            decision
        FROM public.loan_applications
        ORDER BY id DESC
        """
    )

    with engine.connect() as conn:
        return pd.read_sql_query(query, conn)
