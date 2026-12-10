import os
from datetime import datetime

import joblib
import pandas as pd
import plotly.express as px
import streamlit as st
import streamlit_authenticator as stauth

import database

from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder


# =====================================
# 1. PAGE CONFIGURATION
# =====================================

st.set_page_config(
    page_title="AgriCredit Pro",
    page_icon="🏦",
    layout="wide"
)


# =====================================
# 2. DATABASE DIAGNOSTICS
# =====================================

st.sidebar.title("System Status")

with st.sidebar.expander("Database Connection Test", expanded=True):
    try:
        db_status = database.check_database()

        st.write("Database:", db_status["database"])
        st.write("Database User:", db_status["user"])
        st.write("Current Schema:", db_status["schema"])
        st.write("Available Schemas:", db_status["available_schemas"])
        st.write("Public Schema Exists:", db_status["public_schema_exists"])
        st.write(
            "Loan Applications Table Exists:",
            db_status["loan_applications_exists"]
        )

        if not db_status["public_schema_exists"]:
            st.error(
                "The public schema is missing in the connected database."
            )
        elif not db_status["loan_applications_exists"]:
            st.warning(
                "Loan applications table not found. "
                "Attempting initialization..."
            )
            database.init_db()
            db_status = database.check_database()

            if db_status["loan_applications_exists"]:
                st.success("Database table created successfully.")
            else:
                st.error("Database table could not be created.")
        else:
            st.success("Database connection successful!")

    except Exception as exc:
        st.error("Database connection failed.")
        st.exception(exc)


# =====================================
# 3. LOAD OR TRAIN MACHINE-LEARNING MODEL
# =====================================

@st.cache_resource
def load_and_train_model():
    model_path = "rf_credit_risk_model.pkl"

    if os.path.exists(model_path):
        return joblib.load(model_path)

    st.info("Training AI Model for the first time. Please wait...")

    data_path = "sample_data.csv"
    if not os.path.exists(data_path):
        raise FileNotFoundError(
            f"Required training data file not found: {data_path}"
        )

    df = pd.read_csv(data_path)

    required_columns = [
        "Yield_ton_ha_",
        "ReportedArea_ha_",
        "GPS_lat",
        "GPS_lon",
