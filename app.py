
import streamlit as st
import pandas as pd
import numpy as np
import joblib
import os
import streamlit_authenticator as stauth
import database

from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder
import io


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

        st.write(
            "Available Schemas:",
            db_status["available_schemas"]
        )

        st.write(
            "Public Schema Exists:",
            db_status["public_schema_exists"]
        )

        st.write(
            "Loan Applications Table Exists:",
            db_status["loan_applications_exists"]
        )

        if not db_status["public_schema_exists"]:

            st.error(
                "The public schema is missing "
                "in the connected database."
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

    except Exception as e:

        st.error("Database connection failed.")

        st.exception(e)


# =====================================
# 3. AUTO-TRAIN MACHINE LEARNING MODEL
# =====================================

@st.cache_resource
def load_and_train_model():

    model_path = 'rf_credit_risk_model.pkl'

    if os.path.exists(model_path):
        return joblib.load(model_path)

    st.info(
        "Training AI Model for the first time. Please wait..."
    )

    df = pd.read_csv('sample_data.csv')

    df = df.dropna(
        subset=[
            'Yield_ton_ha_',
            'ReportedArea_ha_',
            'GPS_lat',
            'GPS_lon',
            'L1_GID',
            'L2_GID',
            'L3_GID'
        ]
    )

    df['High_Yield'] = (
        df['Yield_ton_ha_'] >= 1.0
    ).astype(int)

    le = LabelEncoder()

    for col in ['L1_GID', 'L2_GID', 'L3_GID']:

        df[col] = le.fit_transform(
            df[col].astype(str)
        )

    features = [
        'AgYearStart',
        'ReportedArea_ha_',
        'GPS_lat',
        'GPS_lon',
        'L1_GID',
        'L2_GID',
        'L3_GID'
    ]

    X = df[features]
    y = df['High_Yield']

    clf = RandomForestClassifier(
        n_estimators=100,
        max_depth=10,
        random_state=42,
        class_weight='balanced'
    )

    clf.fit(X, y)

    return clf


clf = load_and_train_model()


# =====================================
# 4. USER AUTHENTICATION
# =====================================

names = ["Loan Officer", "Admin"]

usernames = ["officer", "admin"]

passwords = ["password123", "admin123"]

credentials = {"usernames": {}}

for un, name, pw in zip(usernames, names, passwords):

    credentials["usernames"][un] = {
        "name": name,
        "password": pw
    }


authenticator = stauth.Authenticate(
    credentials,
    "agri_credit_cookie",
    "abcdef",
    cookie_expiry_days=30
)


# =====================================
# 5. LOGIN
# =====================================

authenticator.login('main')

authentication_status = st.session_state.get(
    'authentication_status'
)

name = st.session_state.get('name')


if authentication_status == False:

    st.error('Username/password is incorrect')


elif authentication_status == None:

    st.warning('Please enter your username and password')


elif authentication_status:

    authenticator.logout('Logout', 'sidebar')

    st.sidebar.write(
        f"Logged in as: **{name}**"
    )

    st.title(
        "🏦 AgriCredit Pro: Intelligent Loan Assessor"
    )


    # =====================================
    # 6. APPLICATION TABS
    # =====================================

    tab1, tab2, tab3 = st.tabs([
        "Manual Assessment",
        "Bulk Assessment (CSV)",
        "Database History"
    ])


    # =====================================
    # TAB 1: MANUAL ASSESSMENT
    # =====================================

    with tab1:

        col1, col2, col3 = st.columns(3)


        with col1:

            st.subheader("📍 Farm Details")

            region_name = st.selectbox(
                "Select Region",
                [
                    "Geita",
                    "Mbeya",
                    "Arusha",
                    "Dar es Salaam",
                    "Mwanza"
                ]
            )

            area_ha = st.number_input(
                "Farm Area (Hectares)",
                min_value=0.1,
                max_value=50.0,
                value=1.5,
                step=0.1
            )

            year = st.number_input(
                "Agricultural Year",
                min_value=2010,
                max_value=2026,
                value=2023
            )


        with col2:

            st.subheader("🗺️ Location (GPS)")

            lat = st.number_input(
                "Latitude",
                min_value=-12.0,
                max_value=0.0,
                value=-6.8,
                format="%.4f"
            )

            lon = st.number_input(
                "Longitude",
                min_value=29.0,
                max_value=41.0,
                value=39.2,
                format="%.4f"
            )


        with col3:

            st.subheader("💰 Financials (TZS)")

            loan_amount = st.number_input(
                "Loan Amount Requested",
                min_value=10000,
                max_value=10000000,
                value=500000,
                step=50000
            )

            expected_revenue = st.number_input(
                "Expected Harvest Revenue",
                min_value=10000,
                max_value=20000000,
                value=1200000,
                step=50000
            )

            interest_rate = st.slider(
                "Loan Interest Rate (%)",
                min_value=5,
                max_value=30,
                value=15
            )


        if st.button(
            "Evaluate Loan Application",
            type="primary"
        ):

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


            prob_high_yield = clf.predict_proba(
                input_data
            )[0][1]


            prob_low_yield = 1 - prob_high_yield


            expected_profit = (
                prob_high_yield *
                (loan_amount * (interest_rate / 100))
            ) - (
                prob_low_yield * loan_amount
            )


            st.write(
                f"**AI Probability of High Yield:** "
                f"{prob_high_yield*100:.1f}%"
            )


            if expected_profit > 0:

                decision = "APPROVED"

                st.success(
                    f"✅ **APPROVE LOAN** - "
                    f"Expected Profit: {expected_profit:,.0f} TZS"
                )

            else:

                decision = "REJECTED"

                st.error(
                    f"❌ **REJECT LOAN** - "
                    f"Expected Loss: {expected_profit:,.0f} TZS"
                )


            # SAVE TO DATABASE

            try:

                database.save_application(
                    region_name,
                    area_ha,
                    loan_amount,
                    expected_revenue,
                    interest_rate,
                    prob_high_yield,
                    decision
                )

                st.success(
                    "💾 Application saved to database."
                )

            except Exception as e:

                st.error(
                    "Unable to save application to database."
                )

                st.exception(e)


    # =====================================
    # TAB 2: BULK ASSESSMENT
    # =====================================

    with tab2:

        st.subheader("📁 Bulk Loan Assessment")

        st.markdown("""
        Upload a CSV file with multiple farmers to assess them all at once.

        **Required columns in your CSV:**

        `Farm_Name`, `Region`, `Area_ha`, `GPS_lat`,
        `GPS_lon`, `Loan_Amount`, `Expected_Revenue`,
        `Interest_Rate`
        """)


        uploaded_file = st.file_uploader(
            "Upload Farmer Portfolio (CSV)",
            type=["csv"]
        )


        if uploaded_file is not None:

            df_bulk = pd.read_csv(uploaded_file)

            st.write(
                "Preview of uploaded data:",
                df_bulk.head()
            )


            if st.button("Run Bulk AI Assessment"):

                results = []

                progress_bar = st.progress(0)


                for index, row in df_bulk.iterrows():

                    area = row.get('Area_ha', 1.5)

                    lat = row.get('GPS_lat', -6.8)

                    lon = row.get('GPS_lon', 39.2)

                    loan = row.get('Loan_Amount', 500000)

                    revenue = row.get(
                        'Expected_Revenue',
                        1200000
                    )

                    rate = row.get('Interest_Rate', 15)

                    region = row.get('Region', 'Unknown')


                    input_data = pd.DataFrame({

                        'AgYearStart': [2023],

                        'ReportedArea_ha_': [area],

                        'GPS_lat': [lat],

                        'GPS_lon': [lon],

                        'L1_GID': [12],

                        'L2_GID': [12],

                        'L3_GID': [12]

                    })


                    prob = clf.predict_proba(
                        input_data
                    )[0][1]


                    exp_profit = (
                        prob * (loan * (rate / 100))
                    ) - (
                        (1 - prob) * loan
                    )


                    decision = (
                        "APPROVED"
                        if exp_profit > 0
                        else "REJECTED"
                    )


                    row_dict = row.to_dict()

                    row_dict['AI_Probability'] = round(
                        prob, 3
                    )

                    row_dict['Expected_Profit_TZS'] = round(
                        exp_profit, 0
                    )

                    row_dict['Decision'] = decision

                    results.append(row_dict)


                    progress_bar.progress(
                        (index + 1) / len(df_bulk)
                    )


                df_results = pd.DataFrame(results)

                st.success(
                    "✅ Bulk assessment complete!"
                )

                st.dataframe(
                    df_results,
                    use_container_width=True
                )


                csv_output = df_results.to_csv(
                    index=False
                ).encode('utf-8')


                st.download_button(
                    label="📥 Download Results (CSV)",
                    data=csv_output,
                    file_name='bulk_loan_assessment_results.csv',
                    mime='text/csv'
                )


    # =====================================
    # TAB 3: DATABASE HISTORY
    # =====================================

    with tab3:

        st.subheader("Database History")


        try:

            df_history = database.get_all_applications()


            if len(df_history) > 0:

                st.dataframe(
                    df_history,
                    use_container_width=True
                )


                csv = df_history.to_csv(
                    index=False
                ).encode('utf-8')


                st.download_button(
                    "📥 Download History as CSV",

                    data=csv,

                    file_name='agri_credit_history.csv',

                    mime='text/csv'
                )


            else:

                st.info(
                    "No loan applications found in the database yet."
                )


        except Exception as e:

            st.error(
                "Unable to retrieve database history."
            )

            st.exception(e)
