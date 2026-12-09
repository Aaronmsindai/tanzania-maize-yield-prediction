import streamlit as st
import pandas as pd
import numpy as np
import joblib

# Load the trained model
@st.cache_resource
def load_model():
    return joblib.load('rf_credit_risk_model.pkl')

clf = load_model()

# Set up the page layout
st.set_page_config(page_title="Tanzania Agri-Credit Risk", page_icon="🌱")
st.title("🌱 Tanzania Maize Credit Risk Evaluator")
st.markdown("""
This tool uses Machine Learning to predict the likelihood of a **High Maize Yield**.
Microfinance institutions can use this to assess the credit risk of smallholder farmers before approving agricultural loans.
""")

st.divider()

# Create two columns for the user inputs
col1, col2 = st.columns(2)

with col1:
    st.subheader("Farm Details")
    # We need to simulate the Label Encoded Region IDs. Let's use a simplified slider for the demo.
    # In a real app, you would have a dropdown of actual Tanzanian regions.
    region_id = st.slider("Region ID (L1_GID)", min_value=0, max_value=26, value=12, help="Simulated region ID code")
    area_ha = st.number_input("Farm Area (Hectares)", min_value=0.1, max_value=50.0, value=1.5, step=0.1)
    year = st.number_input("Agricultural Year", min_value=2010, max_value=2026, value=2023)

with col2:
    st.subheader("Location (GPS)")
    lat = st.number_input("Latitude", min_value=-12.0, max_value=0.0, value=-6.8, format="%.4f")
    lon = st.number_input("Longitude", min_value=29.0, max_value=41.0, value=39.2, format="%.4f")

st.divider()

# Prediction Button
if st.button("Predict Credit Risk", type="primary"):
    # Create a dataframe from the user inputs (must match the features order of your model)
    # Note: L2_GID and L3_GID are missing from the UI, so we will just pass the L1_GID value to them for this demo.
    input_data = pd.DataFrame({
        'AgYearStart': [year],
        'ReportedArea_ha_': [area_ha],
        'GPS_lat': [lat],
        'GPS_lon': [lon],
        'L1_GID': [region_id],
        'L2_GID': [region_id], 
        'L3_GID': [region_id]
    })

    # Make prediction
    prediction = clf.predict(input_data)[0]
    probability = clf.predict_proba(input_data)[0][1]

    st.subheader("Results")
    
    if prediction == 1:
        st.success(f"✅ **APPROVED (Low Risk)** - {probability*100:.1f}% probability of High Yield.")
        st.write("This farm is likely to produce >= 1.0 ton/hectare. It is a safe candidate for an agricultural loan.")
    else:
        st.error(f"⚠️ **HIGH RISK (Low Yield)** - { (1-probability)*100:.1f}% probability of Low Yield.")
        st.write("This farm may produce < 1.0 ton/hectare. The bank should consider requiring collateral or providing additional agricultural training.")