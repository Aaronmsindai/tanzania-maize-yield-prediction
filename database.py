
import pandas as pd
import streamlit as st

from datetime import datetime
from sqlalchemy import create_engine, text

# -----------------------------
# DATABASE CONFIGURATION
# -----------------------------

DATABASE_URL = st.secrets["DATABASE_URL"]

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True
)


# -----------------------------
# INITIALIZE DATABASE
# -----------------------------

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


# -----------------------------
# SAVE APPLICATION
# -----------------------------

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
        """), {
            "date": date,
            "region": region,
            "area_ha": area_ha,
            "loan_amount": loan_amount,
            "expected_revenue": expected_revenue,
            "interest_rate": interest_rate,
            "prob_high_yield": prob_high_yield,
            "decision": decision
        })


# -----------------------------
# GET ALL APPLICATIONS
# -----------------------------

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


# -----------------------------
# DATABASE CONNECTION CHECK
# -----------------------------

def check_database():

    with engine.connect() as conn:

        return conn.execute(text("""
            SELECT
                current_database(),
                current_schema(),
                current_user,
                to_regclass('public.loan_applications')
        """)).fetchone()


# Initialize database
init_db()
