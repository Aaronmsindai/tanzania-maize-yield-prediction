import os
import pandas as pd
from datetime import datetime
from sqlalchemy import create_engine, text

# --- CONFIGURATION ---
# Using the IPv4-compatible Session Pooler with SSL
DATABASE_URL = "postgresql://postgres.zqwvgpvzvkglhmainarz:8502TumbusI@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require"

# Create engine with a timeout so it doesn't hang forever
engine = create_engine(DATABASE_URL, connect_args={"connect_timeout": 10})

def init_db():
    with engine.connect() as conn:
        conn.execute(text('''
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
        '''))
        conn.commit()

def save_application(region, area_ha, loan_amount, expected_revenue, interest_rate, prob_high_yield, decision):
    date = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with engine.connect() as conn:
        conn.execute(text('''
            INSERT INTO public.loan_applications (date, region, area_ha, loan_amount, expected_revenue, interest_rate, prob_high_yield, decision)
            VALUES (:date, :region, :area_ha, :loan_amount, :expected_revenue, :interest_rate, :prob_high_yield, :decision)
        '''), {
            "date": date, "region": region, "area_ha": area_ha,
            "loan_amount": loan_amount, "expected_revenue": expected_revenue,
            "interest_rate": interest_rate, "prob_high_yield": prob_high_yield,
            "decision": decision
        })
        conn.commit()

def get_all_applications():
    with engine.connect() as conn:
        df = pd.read_sql_query("SELECT * FROM public.loan_applications ORDER BY id DESC", conn)
    return df

# Initialize the database table when this file is imported
init_db()
