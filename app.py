import streamlit as st
import pandas as pd
import numpy as np
import joblib
import os
import streamlit_authenticator as stauth
import database

# --- PAGE CONFIG ---
st.set_page_config(page_title="AgriCredit Pro", page_icon="🏦", layout="wide")

# --- AUTHENTICATION SETUP ---
# In a real app, you would hash these passwords and store in a DB.
# For this pilot, we are hardcoding a demo user.
names = ["Loan Officer", "Admin"]
usernames = ["officer", "admin"]
passwords = ["password123", "admin123"] # CHANGE THIS IN PRODUCTION

# Just build the credentials dict with plain text passwords
credentials = {"usernames": {}}
for un, name, pw in zip(usernames, names, passwords):
    user_dict = {"name": name, "password": pw}
    credentials["usernames"][un] = user_dict
    
authenticator = stauth.Authenticate(
    credentials,
    "agri_credit_cookie",
    "abcdef", # Random cookie key
    cookie_expiry_days=30
)

# --- LOGIN WIDGET ---
authenticator.login('main')
if st.session_state.get('authentication_status') is not None:
    name = st.session_state['name']
    authentication_status = st.session_state['authentication_status']
    username = st.session_state['username']
else:
    authentication_status = None
    name = None
if authentication_status == False:
    st.error('Username/password is incorrect')
elif authentication_status == None:
    st.warning('Please enter your username and password')
elif authentication_status:
    
    # --- SIDEBAR LOGOUT ---
    authenticator.logout('Logout', 'sidebar')
    st.sidebar.write(f"Logged in as: **{name}**")

    # --- MAIN APP UI ---
    st.title("🏦 AgriCredit Pro: Intelligent Loan Assessor")
    st.markdown("Automated credit risk assessment for Tanzanian smallholder farmers.")

    # Create Tabs for the app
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
            # Note: Dummy prediction for demonstration. In production, load the real model here.
            # prob_high_yield = clf.predict_proba(input_data)[0][1]
            prob_high_yield = 0.65 # Simulated prediction for this demo
            
            prob_low_yield = 1 - prob_high_yield
            expected_profit = (prob_high_yield * (loan_amount * (interest_rate / 100))) - (prob_low_yield * loan_amount)
            
            if expected_profit > 0:
                decision = "APPROVED"
                st.success(f"✅ **APPROVE LOAN** - Expected Profit: {expected_profit:,.0f} TZS")
            else:
                decision = "REJECTED"
                st.error(f"❌ **REJECT LOAN** - Expected Loss: {expected_profit:,.0f} TZS")

            # --- SAVE TO DATABASE ---
            database.save_application(region_name, area_ha, loan_amount, expected_revenue, interest_rate, prob_high_yield, decision)
            st.info("💾 Application saved to database.")

    # --- TAB 2: DATABASE HISTORY ---
    with tab2:
        st.subheader("Loan Application History")
        st.markdown("This data is pulled from the SQLite database and shows a persistent audit trail.")
        
        df_history = database.get_all_applications()
        
        if len(df_history) > 0:
            st.dataframe(df_history, use_container_width=True)
            
            # Download button
            csv = df_history.to_csv(index=False).encode('utf-8')
            st.download_button(
                label="📥 Download History as CSV",
                data=csv,
                file_name='agri_credit_history.csv',
                mime='text/csv',
            )
        else:
            st.info("No loan applications found in the database yet.")