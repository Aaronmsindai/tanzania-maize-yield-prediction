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
