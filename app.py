import streamlit as st
import pandas as pd
import numpy as np
import joblib
import os
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder

# --- AUTO-TRAIN FUNCTION ---
@st.cache_resource
def get_model():
    model_path = 'rf_credit_risk_model.pkl'
    if os.path.exists(model_path):
        return joblib.load(model_path)
        
    st.info("Model not found. Training a new model on the sample data...")
    df = pd.read_csv('sample_data.csv')
    df = df.dropna(subset=['Yield_ton_ha_', 'ReportedArea_ha_', 'GPS_lat', 'GPS_lon', 'L1_GID', 'L2_GID', 'L3_GID'])
    df['High_Yield'] = (df['Yield_ton_ha_'] >= 1.0).astype(int)
    
    le = LabelEncoder()
    for col in ['L1_GID', 'L2_GID', 'L3_GID']:
        df[col] = le.fit_transform(df[col].astype(str))
        
    features = ['AgYearStart', 'ReportedArea_ha_', 'GPS_lat', 'GPS_lon', 'L1_GID', 'L2_GID', 'L3_GID']
    X = df[features]
    y = df['High_Yield']
    
    clf = RandomForestClassifier(n_estimators=50, max_depth=5, random_state=42)
    clf.fit(X, y)
    return clf

clf = get_model()

# --- LOAD REGION NAMES ---
@st.cache_data
def load_regions():
    gadm = pd.read_excel('gadm_level1_ecg.xlsx')
    tz_regions = gadm[gadm['GID_0'] == 'TZA']
    return dict(zip(tz_regions['GID'], tz_regions['NAME_1']))

region_dict = load_regions()

# --- STREAMLIT UI ---
st.set_page_config(page_title="Tanzania Agri-Credit Risk", page_icon="🌱", layout="wide")
st.title("🌱 Tanzania Maize Credit Risk Evaluator")
st.markdown("""
This tool uses Machine Learning to predict the likelihood of a **High Maize Yield** and calculates the **Expected Profit** for microfinance institutions.
""")

st.divider()

# Create three columns for a professional layout
col1, col2, col3 = st.columns(3)

with col1:
    st.subheader("📍 Farm Details")
    region_name = st.selectbox("Select Region", list(region_dict.values()))
    area_ha = st.number_input("Farm Area (Hectares)", min_value=0.1, max_value=50.0, value=1.5, step=0.1)
    year = st.number_input("Agricultural Year", min_value=2010, max_value=2026, value=2023)

with col2:
    st.subheader("🗺️ Location (GPS)")
    lat = st.number_input("Latitude", min_value=-12.0, max_value=0.0, value=-6.8, format="%.4f")
    lon = st.number_input("Longitude", min_value=29.0, max_value=41.0, value=39.2, format="%.4f")

with col3:
    st.subheader("💰 Financial Details (TZS)")
    loan_amount = st.number_input("Loan Amount Requested", min_value=10000, max_value=10000000, value=500000, step=50000)
    expected_revenue = st.number_input("Expected Harvest Revenue", min_value=10000, max_value=20000000, value=1200000, step=50000)
    interest_rate = st.slider("Loan Interest Rate (%)", min_value=5, max_value=30, value=15)

st.divider()

if st.button("Evaluate Loan Application", type="primary"):
    selected_gid = [k for k, v in region_dict.items() if v == region_name][0]
    dummy_region_id = 12 
    
    input_data = pd.DataFrame({
        'AgYearStart': [year],
        'ReportedArea_ha_': [area_ha],
        'GPS_lat': [lat],
        'GPS_lon': [lon],
        'L1_GID': [dummy_region_id],
        'L2_GID': [dummy_region_id], 
        'L3_GID': [dummy_region_id]
    })

    prediction = clf.predict(input_data)[0]
    prob_high_yield = clf.predict_proba(input_data)[0][1]
    prob_low_yield = 1 - prob_high_yield

    st.subheader(f"Results for {region_name}")
    
    # --- FINANCIAL MATH ---
    # If the bank gives the loan, they make profit (interest) if yield is high, but lose the principal if yield is low (default)
    expected_profit = (prob_high_yield * (loan_amount * (interest_rate / 100))) - (prob_low_yield * loan_amount)

    # Display probabilities
    col_res1, col_res2 = st.columns(2)
    with col_res1:
        st.metric(label="Probability of High Yield (Repayment)", value=f"{prob_high_yield*100:.1f}%")
    with col_res2:
        st.metric(label="Expected Profit / Loss", value=f"{expected_profit:,.0f} TZS", delta=f"{expected_profit:,.0f} TZS")

    # --- BUSINESS DECISION LOGIC ---
    if expected_profit > 0:
        st.success(f"✅ **APPROVE LOAN** - The expected return (+{expected_profit:,.0f} TZS) is positive based on the risk profile.")
    else:
        st.error(f"❌ **REJECT LOAN** - The expected loss ({expected_profit:,.0f} TZS) is too high. The risk of default outweighs the interest earned.")
        
    st.info("**How this is calculated:** Expected Profit = (Probability of High Yield × Interest Earned) - (Probability of Low Yield × Loan Principal).")