import streamlit as st
import pandas as pd
import numpy as np
import joblib
import os
import streamlit_authenticator as stauth
import database
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder

# --- PAGE CONFIG ---
st.set_page_config(page_title="AgriCredit Pro", page_icon="🏦", layout="wide")

# --- AUTO-TRAIN MODEL (For Cloud) ---
@st.cache_resource
def load_and_train_model():
    model_path = 'rf_credit_risk_model.pkl'
    # If the model exists locally, load it
    if os.path.exists(model_path):
        return joblib.load(model_path)
    
    # If not on cloud, train it using the sample data
    st.info("Training AI Model for the first time. Please wait...")
    df = pd.read_csv('sample_data.csv')
    
    # Preprocess the sample data (Matching your notebook logic)
    df = df.dropna(subset=['Yield_ton_ha_', 'ReportedArea_ha_', 'GPS_lat', 'GPS_lon', 'L1_GID', 'L2_GID', 'L3_GID'])
    df['High_Yield'] = (df['Yield_ton_ha_'] >= 1.0).astype(int)
    
    le = LabelEncoder()
    for col in ['L1_GID', 'L2_GID', 'L3_GID']:
        df[col] = le.fit_transform(df[col].astype(str))
        
    features = ['AgYearStart', 'ReportedArea_ha_', 'GPS_lat', 'GPS_lon', 'L1_GID', 'L2_GID', 'L3_GID']
    X = df[features]
    y = df['High_Yield']
    
    clf = RandomForestClassifier(n_estimators=100, max_depth=10, random_state=42, class_weight='balanced')
    clf.fit(X, y)
    return clf

clf = load_and_train_model()

# --- AUTHENTICATION SETUP ---
names = ["Loan Officer", "Admin"]
usernames = ["officer", "admin"]
passwords = ["password123", "admin123"]

credentials = {"usernames": {}}
for un, name, pw in zip(usernames, names, passwords):
    credentials["usernames"][un] = {"name": name, "password": pw}
    
authenticator = stauth.Authenticate(credentials, "agri_credit_cookie", "abcdef", cookie_expiry_days=30)

# --- LOGIN WIDGET ---
authenticator.login('main')
authentication_status = st.session_state.get('authentication_status')
name = st.session_state.get('name')

if authentication_status == False:
    st.error('Username/password is incorrect')
elif authentication_status == None:
    st.warning('Please enter your username and password')
elif authentication_status:
    authenticator.logout('Logout', 'sidebar')
    st.sidebar.write(f"Logged in as: **{name}**")

    st.title("🏦 AgriCredit Pro: Intelligent Loan Assessor")
    
    tab1, tab2 = st.tabs(["Assess New Loan", "View Loan History (Database)"])

    # --- TAB 1: NEW LOAN ASSESSMENT ---
    with tab1:
        col1, col2, col3 = st.columns(3)
        
        with col1:
            st.subheader("📍 Farm Details")
            region_name = st.selectbox("Select Region", ["Geita", "Mbeya", "Arusha", "Dar es Salaam", "Mwanza"])
            area_ha = st.number_input("Farm Area (Hectares)", min_value=0.1, max_value=50.0, value=1.5, step=0.1)
            year = st.number_input("Agricultural Year", min_value=2010, max_value=2026, value=2023)

        with col2:
            st.subheader("🗺️ Location (GPS)")
            lat = st.number_input("Latitude", min_value=-12.0, max_value=0.0, value=-6.8, format="%.4f")
            lon = st.number_input("Longitude", min_value=29.0, max_value=41.0, value=39.2, format="%.4f")

        with col3:
            st.subheader("💰 Financials (TZS)")
            loan_amount = st.number_input("Loan Amount Requested", min_value=10000, max_value=10000000, value=500000, step=50000)
            expected_revenue = st.number_input("Expected Harvest Revenue", min_value=10000, max_value=20000000, value=1200000, step=50000)
            interest_rate = st.slider("Loan Interest Rate (%)", min_value=5, max_value=30, value=15)

        if st.button("Evaluate Loan Application", type="primary"):
            # --- REAL AI PREDICTION ---
            # We map the region to a dummy ID for the demo. 
            # (In production, you would use the GADM dictionary to map region_name to the actual ID)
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
            
            # Get real probability from the ML model
            prob_high_yield = clf.predict_proba(input_data)[0][1]
            
            prob_low_yield = 1 - prob_high_yield
            expected_profit = (prob_high_yield * (loan_amount * (interest_rate / 100))) - (prob_low_yield * loan_amount)
            
            st.write(f"**AI Probability of High Yield:** {prob_high_yield*100:.1f}%")
            
            if expected_profit > 0:
                decision = "APPROVED"
                st.success(f"✅ **APPROVE LOAN** - Expected Profit: {expected_profit:,.0f} TZS")
            else:
                decision = "REJECTED"
                st.error(f"❌ **REJECT LOAN** - Expected Loss: {expected_profit:,.0f} TZS")

            # Save to database
            database.save_application(region_name, area_ha, loan_amount, expected_revenue, interest_rate, prob_high_yield, decision)
            st.info("💾 Application saved to database.")

    # --- TAB 2: DATABASE HISTORY ---
    with tab2:
        st.subheader("Loan Application History")
        df_history = database.get_all_applications()
        
        if len(df_history) > 0:
            st.dataframe(df_history, use_container_width=True)
            csv = df_history.to_csv(index=False).encode('utf-8')
            st.download_button("📥 Download History as CSV", data=csv, file_name='agri_credit_history.csv', mime='text/csv')
        else:
            st.info("No loan applications found in the database yet.")
