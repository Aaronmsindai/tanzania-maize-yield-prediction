import os
import pandas as pd
from datetime import datetime
from sqlalchemy import create_engine, text, MetaData, Table, Column, Integer, String, Float
from sqlalchemy.orm import sessionmaker

# --- CONFIGURATION ---
# Using the exact string you provided (no extra options needed)
DATABASE_URL = "postgresql://postgres.zqwvgpvzvkglhmainarz:8502TumbusI@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres"

engine = create_engine(DATABASE_URL)

def init_db():
    # Explicitly define the table with the public schema
    metadata = MetaData()
    loan_applications = Table(
        'loan_applications', metadata,
        Column('id', Integer, primary_key=True, autoincrement=True),
        Column('date', String),
        Column('region', String),
        Column('area_ha', Float),
        Column('loan_amount', Float),
        Column('expected_revenue', Float),
        Column('interest_rate', Float),
        Column('prob_high_yield', Float),
        Column('decision', String),
        schema='public'  # <--- THIS IS THE KEY FIX
    )
    metadata.create_all(engine)

def save_application(region, area_ha, loan_amount, expected_revenue, interest_rate, prob_high_yield, decision):
    date = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    # Explicitly use public.loan_applications in the INSERT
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
        # Explicitly use public.loan_applications in the SELECT
        df = pd.read_sql_query("SELECT * FROM public.loan_applications ORDER BY id DESC", conn)
    return df

# Initialize the database table when this file is imported
init_db()
