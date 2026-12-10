
import pandas as pd
import streamlit as st
import numpy as np

from datetime import datetime
from sqlalchemy import create_engine, text


# =====================================
# 1. DATABASE CONNECTION
# =====================================

DATABASE_URL = st.secrets["DATABASE_URL"]

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True
)


# =====================================
# 2. DATABASE DIAGNOSTIC
# =====================================

def check_database():

    with engine.connect() as conn:

        result = conn.execute(text("""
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
        """))

        row = result.fetchone()

        return {
            "database": row[0],
            "user": row[1],
            "schema": row[2],
            "available_schemas": row[3],
            "public_schema_exists": row[4],
            "loan_applications_exists": row[5] is not None
        }


# =====================================
# 3. INITIALIZE DATABASE
# =====================================

def init_db():

    with engine.begin() as conn:

        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS public.loan_applications (
                id SERIAL PRIMARY KEY,
                date TEXT,
                region TEXT,
                area_ha FLOAT,
                loan_amount FLOAT,
                expected_revenue FLOAT,
                interest_rate FLOAT,
                prob_high_yield FLOAT,
                decision TEXT
            )
        """))


# =====================================
# 4. SAVE LOAN APPLICATION
# =====================================

def save_application(
    region,
    area_ha,
    loan_amount,
    expected_revenue,
    interest_rate,
    prob_high_yield,
    decision
):

    date = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # Convert NumPy data types to native Python types
    params = {
        "date": date,
        "region": str(region),
        "area_ha": float(area_ha),
        "loan_amount": float(loan_amount),
        "expected_revenue": float(expected_revenue),
        "interest_rate": float(interest_rate),
        "prob_high_yield": float(prob_high_yield),
        "decision": str(decision)
    }

    with engine.begin() as conn:

        conn.execute(text("""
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
        """), params)


# =====================================
# 5. GET ALL LOAN APPLICATIONS
# =====================================

def get_all_applications():

    with engine.connect() as conn:

        df = pd.read_sql_query(
            text("""
                SELECT *
                FROM public.loan_applications
                ORDER BY id DESC
            """),
            conn
        )

    return df
