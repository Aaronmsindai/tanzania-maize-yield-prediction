import sqlite3
from datetime import datetime

def init_db():
    conn = sqlite3.connect('agri_credit.db')
    c = conn.cursor()
    # Create table for loan applications
    c.execute('''
        CREATE TABLE IF NOT EXISTS loan_applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT,
            region TEXT,
            area_ha REAL,
            loan_amount REAL,
            expected_revenue REAL,
            interest_rate REAL,
            prob_high_yield REAL,
            decision TEXT
        )
    ''')
    conn.commit()
    conn.close()

def save_application(region, area_ha, loan_amount, expected_revenue, interest_rate, prob_high_yield, decision):
    conn = sqlite3.connect('agri_credit.db')
    c = conn.cursor()
    date = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    c.execute('''
        INSERT INTO loan_applications (date, region, area_ha, loan_amount, expected_revenue, interest_rate, prob_high_yield, decision)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', (date, region, area_ha, loan_amount, expected_revenue, interest_rate, prob_high_yield, decision))
    conn.commit()
    conn.close()

def get_all_applications():
    import pandas as pd
    conn = sqlite3.connect('agri_credit.db')
    df = pd.read_sql_query("SELECT * FROM loan_applications", conn)
    conn.close()
    return df

# Initialize the database when this file is run
init_db()