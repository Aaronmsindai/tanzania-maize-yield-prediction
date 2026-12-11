import os
from datetime import datetime

import pandas as pd
import streamlit as st
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url


# -------------------------------------------------------------------
# 1. DATABASE CONNECTION
# -------------------------------------------------------------------
# Streamlit Community Cloud:
#   App -> Settings -> Secrets
#
# Add:
# DATABASE_URL = "postgresql://postgres.PROJECT_REF:YOUR_PASSWORD@HOST:5432/postgres"
#
# Local development:
#   .streamlit/secrets.toml
#
# Do not put your real database password in this file or commit secrets.toml.

def _get_database_url():
    """Read the database URL from Streamlit secrets or an environment variable."""
    database_url = None

    try:
        database_url = st.secrets.get("DATABASE_URL")
    except Exception:
        # st.secrets may not be configured when running outside Streamlit.
        database_url = None

    if not database_url:
        database_url = os.getenv("DATABASE_URL")

    if not database_url:
        raise RuntimeError(
            "DATABASE_URL is missing. Add it under Streamlit Cloud -> "
            "App settings -> Secrets, or set it in your local "
            ".streamlit/secrets.toml file."
        )

    try:
        url = make_url(str(database_url).strip())
    except Exception as exc:
        raise RuntimeError(
            "DATABASE_URL is not a valid PostgreSQL connection URL. "
            "Check the username, password, host, port, and database name."
        ) from exc

    if url.drivername in ("postgres", "postgresql"):
        url = url.set(drivername="postgresql+psycopg")

    if url.drivername == "postgresql+psycopg2":
        # This project uses Psycopg 3 (psycopg[binary]).
        url = url.set(drivername="postgresql+psycopg")

    if not url.drivername.startswith("postgresql"):
        raise RuntimeError(
            "DATABASE_URL must use PostgreSQL, for example "
            "postgresql://username:password@host:5432/postgres."
        )

    return url


DATABASE_URL = _get_database_url()

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=300,
    connect_args={"connect_timeout": 15},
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
