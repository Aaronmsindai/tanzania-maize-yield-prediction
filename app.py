import os

import joblib
import pandas as pd
import streamlit as st
import streamlit_authenticator as stauth
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import OrdinalEncoder

import database


# -------------------------------------------------------------------
# PAGE CONFIGURATION
# -------------------------------------------------------------------
st.set_page_config(
    page_title="AgriCredit Pro",
    page_icon="🏦",
    layout="wide",
)


# -------------------------------------------------------------------
# MODEL TRAINING / LOADING
# -------------------------------------------------------------------
# Versioned filename: this prevents an older model file from being loaded
# after changing the model preprocessing.
MODEL_PATH = "rf_credit_risk_model_v2.pkl"
DATA_PATH = "sample_data.csv"

FEATURES = [
    "AgYearStart",
    "ReportedArea_ha_",
    "GPS_lat",
    "GPS_lon",
    "L1_GID",
    "L2_GID",
    "L3_GID",
]

GEO_COLUMNS = ["L1_GID", "L2_GID", "L3_GID"]

REQUIRED_DATA_COLUMNS = [
    "Yield_ton_ha_",
    "AgYearStart",
    "ReportedArea_ha_",
    "GPS_lat",
    "GPS_lon",
    "L1_GID",
    "L2_GID",
    "L3_GID",
]


@st.cache_resource(show_spinner=False)
def load_and_train_model():
    """
    Load the saved model bundle or train one from sample_data.csv.

    The bundle stores both the Random Forest and the geographic encoder,
    so prediction-time preprocessing matches training-time preprocessing.
    """
    if os.path.exists(MODEL_PATH):
        saved = joblib.load(MODEL_PATH)
        if (
            isinstance(saved, dict)
            and "model" in saved
            and "geo_encoder" in saved
            and "features" in saved
        ):
            return saved
        # Ignore old/incompatible model formats and retrain below.

    if not os.path.exists(DATA_PATH):
        raise FileNotFoundError(
            f"Training data file '{DATA_PATH}' was not found. "
            "Upload sample_data.csv to the same GitHub repository folder "
            "as app.py."
        )

    # Read the CSV once. low_memory=False avoids mixed-type inference issues.
    df = pd.read_csv(DATA_PATH, low_memory=False)

    missing_columns = [
        column for column in REQUIRED_DATA_COLUMNS
        if column not in df.columns
    ]
    if missing_columns:
        raise ValueError(
            "sample_data.csv is missing required columns: "
            + ", ".join(missing_columns)
        )

    # Ensure model inputs and target are numeric where required.
    numeric_columns = [
        "Yield_ton_ha_",
