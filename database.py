import os
import pandas as pd
from datetime import datetime
from sqlalchemy import create_engine, text

# --- CONFIGURATION ---
# Paste your Supabase URI here (replace [YOUR-DATABASE-PASSWORD])
DATABASE_URL = "postgresql://postgres.[YOUR-PROJECT-REF]:[8502TumbusI]@aws-0-[YOUR-REGION].pooler.supabase.com:5432/postgres"
# For Streamlit Cloud, you should use st.secrets in production
# But for this pilot, we will hardcode it.

engine = create_engine(DATABASE_URL)

def init_db():
    # Create the table if it doesn't exist
    with engine.connect() as conn:
        conn.execute(text('''
            CREATE TABLE IF NOT EXISTS loan_applications (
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
            INSERT INTO loan_applications (date, region, area_ha, loan_amount, expected_revenue, interest_rate, prob_high_yield, decision)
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
        df = pd.read_sql_query("SELECT * FROM loan_applications ORDER BY id DESC", conn)
    return df

# Initialize the database table when this file is imported
init_db()
