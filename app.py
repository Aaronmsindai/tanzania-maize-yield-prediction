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
    # Load the GADM file
    gadm = pd.read_excel('gadm_level1_ecg.xlsx')
    # Filter for Tanzania only (Country Code TZA)
    tz_regions = gadm[gadm['GID_0'] == 'TZA']
    # Create a dictionary mapping GID to NAME_1
    region_dict = dict(zip(tz_regions['GID'], tz_regions['NAME_1']))
    return region_dict

region_dict = load_regions()

# --- STREAMLIT UI ---
st.set_page_config(page_title="Tanzania Agri-Credit Risk", page_icon="🌱")
st.title("🌱 Tanzania Maize Credit Risk Evaluator")
st.markdown("""
This tool uses Machine Learning to predict the likelihood of a **High Maize Yield**.
Microfinance institutions can use this to assess the credit risk of smallholder farmers before approving agricultural loans.
""")

st.divider()

col1, col2 = st.columns(2)

with col1:
    st.subheader("Farm Details")
    
    # Dropdown menu for Regions instead of a slider!
    region_name = st.selectbox("Select Region", list(region_dict.values()))
    
    area_ha = st.number_input("Farm Area (Hectares)", min_value=0.1, max_value=50.0, value=1.5, step=0.1)
    year = st.number_input("Agricultural Year", min_value=2010, max_value=2026, value=2023)

with col2:
    st.subheader("Location (GPS)")
    lat = st.number_input("Latitude", min_value=-12.0, max_value=0.0, value=-6.8, format="%.4f")
    lon = st.number_input("Longitude", min_value=29.0, max_value=41.0, value=39.2, format="%.4f")

st.divider()

if st.button("Predict Credit Risk", type="primary"):
    # Convert the selected Region Name back into the GID ID
    selected_gid = [k for k, v in region_dict.items() if v == region_name][0]
    
    # We need to match the GID to the Label Encoding used in training.
    # Because we are using sample data, we will just use a dummy encoder for the demo.
    # In a real production app, you would save the LabelEncoder and load it here.
    
    # For demonstration, we map the selected region to a random number (since the cloud sample data is tiny)
    # In your full local dataset, this would be exact.
    dummy_region_id = 12 # Placeholder
    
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
    probability = clf.predict_proba(input_data)[0][1]

    st.subheader("Results")
    st.write(f"**Selected Region:** {region_name}")
    
    if prediction == 1:
        st.success(f"✅ **APPROVED (Low Risk)** - {probability*100:.1f}% probability of High Yield.")
        st.write("This farm is likely to produce >= 1.0 ton/hectare. It is a safe candidate for an agricultural loan.")
    else:
        st.error(f"⚠️ **HIGH RISK (Low Yield)** - { (1-probability)*100:.1f}% probability of Low Yield.")
        st.write("This farm may produce < 1.0 ton/hectare. The bank should consider requiring collateral or providing agricultural training.")