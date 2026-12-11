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
        "AgYearStart",
        "ReportedArea_ha_",
        "GPS_lat",
        "GPS_lon",
    ]
    for column in numeric_columns:
        df[column] = pd.to_numeric(df[column], errors="coerce")

    # Treat empty geography values as missing, then remove unusable rows.
    for column in GEO_COLUMNS:
        df[column] = df[column].astype("string").str.strip()
        df[column] = df[column].replace("", pd.NA)

    df = df.dropna(subset=REQUIRED_DATA_COLUMNS).copy()

    if df.empty:
        raise ValueError(
            "No usable training rows remain after removing missing or "
            "invalid values. Check the required columns in sample_data.csv."
        )

    # The target is high yield (1) versus low yield (0).
    df["High_Yield"] = (df["Yield_ton_ha_"] >= 1.0).astype("int8")

    if df["High_Yield"].nunique() < 2:
        raise ValueError(
            "The training data must contain both high-yield and low-yield "
            "examples. The current CSV contains only one target class."
        )

    X = df[FEATURES].copy()
    y = df["High_Yield"]

    # Fit and save the same encoder used later for manual and bulk predictions.
    geo_encoder = OrdinalEncoder(
        handle_unknown="use_encoded_value",
        unknown_value=-1,
    )
    X[GEO_COLUMNS] = geo_encoder.fit_transform(
        X[GEO_COLUMNS].astype(str)
    )

    # Parallel training uses the available CPU cores on Streamlit Cloud.
    model = RandomForestClassifier(
        n_estimators=60,
        max_depth=12,
        min_samples_leaf=2,
        random_state=42,
        class_weight="balanced",
        n_jobs=-1,
    )
    model.fit(X, y)

    model_bundle = {
        "model": model,
        "geo_encoder": geo_encoder,
        "features": FEATURES,
    }

    # Write atomically so an interrupted deployment does not leave a
    # partially written model file.
    temporary_model_path = MODEL_PATH + ".tmp"
    joblib.dump(model_bundle, temporary_model_path)
    os.replace(temporary_model_path, MODEL_PATH)

    return model_bundle


def prepare_prediction_features(model_bundle, input_data):
    """Apply exactly the same feature ordering and geographic encoding."""
    prediction_data = input_data[FEATURES].copy()

    for column in GEO_COLUMNS:
        prediction_data[column] = prediction_data[column].astype(str)

    prediction_data[GEO_COLUMNS] = model_bundle["geo_encoder"].transform(
        prediction_data[GEO_COLUMNS]
    )

    return prediction_data


def predict_high_yield(model_bundle, input_data):
    """Return the model probability for the High_Yield class."""
    prediction_data = prepare_prediction_features(model_bundle, input_data)
    model = model_bundle["model"]
    probabilities = model.predict_proba(prediction_data)[0]
    class_labels = list(model.classes_)

    if 1 not in class_labels:
        return 0.0

    return float(probabilities[class_labels.index(1)])


try:
    with st.spinner(
        "Preparing the AI model. The first run may take a few minutes..."
    ):
        clf = load_and_train_model()

    st.success("AI model loaded and ready.")

except Exception as exc:
    st.error("The machine-learning model could not be loaded or trained.")
    st.exception(exc)
    st.info(
        "Check that sample_data.csv exists beside app.py and contains all "
        "required columns. If training is still slow, check the CSV file size."
    )
    st.stop()


# -------------------------------------------------------------------
# AUTHENTICATION
# -------------------------------------------------------------------
# Demo credentials. Replace these with securely stored, hashed passwords
# before deploying this application for real users.
names = ["Loan Officer", "Admin"]
usernames = ["officer", "admin"]
passwords = ["password123", "admin123"]

credentials = {"usernames": {}}
for username, name, password in zip(usernames, names, passwords):
    credentials["usernames"][username] = {
        "name": name,
        "password": password,
    }

authenticator = stauth.Authenticate(
    credentials,
    "agri_credit_cookie",
    st.secrets.get("COOKIE_KEY", "replace-this-cookie-key-with-a-long-random-secret-32-chars-minimum"),
    cookie_expiry_days=30,
)

authenticator.login("main")

authentication_status = st.session_state.get("authentication_status")
logged_in_name = st.session_state.get("name")

if authentication_status is False:
    st.error("Username/password is incorrect.")

elif authentication_status is None:
    st.warning("Please enter your username and password.")

elif authentication_status:
    authenticator.logout("Logout", "sidebar")
    st.sidebar.write(f"Logged in as: **{logged_in_name}**")

    st.title("🏦 AgriCredit Pro: Intelligent Loan Assessor")

    tab1, tab2, tab3 = st.tabs(
        [
            "Manual Assessment",
            "Bulk Assessment (CSV)",
            "Database History",
        ]
    )

    # ----------------------------------------------------------------
    # TAB 1: MANUAL LOAN ASSESSMENT
    # ----------------------------------------------------------------
    with tab1:
        st.subheader("📍 Farmer and Farm Details")
        col1, col2, col3 = st.columns(3)

        with col1:
            region_name = st.selectbox(
                "Select Region",
                ["Geita", "Mbeya", "Arusha", "Dar es Salaam", "Mwanza"],
            )
            area_ha = st.number_input(
                "Farm Area (Hectares)", min_value=0.1,
                max_value=50.0, value=1.5, step=0.1,
            )
            year = st.number_input(
                "Agricultural Year", min_value=2010,
                max_value=2026, value=2023,
            )

        with col2:
            lat = st.number_input(
                "Latitude", min_value=-12.0, max_value=0.0,
                value=-6.8, format="%.4f",
            )
            lon = st.number_input(
                "Longitude", min_value=29.0, max_value=41.0,
                value=39.2, format="%.4f",
            )

        with col3:
            loan_amount = st.number_input(
                "Loan Amount Requested (TZS)", min_value=10000,
                max_value=10000000, value=500000, step=50000,
            )
            expected_revenue = st.number_input(
                "Expected Gross Harvest Revenue (TZS)",
                min_value=0, max_value=20000000,
                value=1200000, step=50000,
            )
            interest_rate = st.slider(
                "Loan Interest Rate (%)", min_value=0,
                max_value=30, value=15,
            )

        st.divider()
        st.subheader("🌱 Itemized Farming Expenses (TZS)")
        st.caption(
            "Enter the estimated costs for this same harvest/loan repayment period. "
            "Gross revenue is before these expenses are deducted."
        )

        expense_col1, expense_col2, expense_col3, expense_col4 = st.columns(4)
        with expense_col1:
            seeds_cost = st.number_input("Seeds & planting materials", min_value=0, value=100000, step=10000)
            fertilizer_cost = st.number_input("Fertilizers", min_value=0, value=150000, step=10000)
        with expense_col2:
            pesticide_cost = st.number_input("Pesticides & herbicides", min_value=0, value=50000, step=10000)
            labour_cost = st.number_input("Farm labour", min_value=0, value=100000, step=10000)
        with expense_col3:
            machinery_cost = st.number_input("Land preparation & machinery", min_value=0, value=50000, step=10000)
            irrigation_cost = st.number_input("Irrigation & water", min_value=0, value=0, step=10000)
        with expense_col4:
            transport_cost = st.number_input("Transportation & storage", min_value=0, value=50000, step=10000)
            other_cost = st.number_input("Other farming expenses", min_value=0, value=0, step=10000)

        total_expenses = (
            seeds_cost + fertilizer_cost + pesticide_cost + labour_cost
            + machinery_cost + irrigation_cost + transport_cost + other_cost
        )
        net_farm_income = expected_revenue - total_expenses
        interest_amount = loan_amount * (interest_rate / 100.0)
        total_repayment = loan_amount + interest_amount
        repayment_coverage = (
            net_farm_income / total_repayment if total_repayment > 0 else 0.0
        )

        st.divider()
        st.subheader("📊 Financial Summary")
        metric1, metric2, metric3, metric4 = st.columns(4)
        metric1.metric("Gross revenue", f"TZS {expected_revenue:,.0f}")
        metric2.metric("Total expenses", f"TZS {total_expenses:,.0f}")
        metric3.metric("Net farm income", f"TZS {net_farm_income:,.0f}")
        metric4.metric("Estimated repayment", f"TZS {total_repayment:,.0f}")

        if total_expenses > expected_revenue:
            st.warning("Farming expenses exceed gross harvest revenue. Review the figures before assessing repayment capacity.")

        if st.button("Evaluate Loan Application", type="primary"):
            default_region_id = 12
            input_data = pd.DataFrame(
                {
                    "AgYearStart": [year],
                    "ReportedArea_ha_": [area_ha],
                    "GPS_lat": [lat],
                    "GPS_lon": [lon],
                    "L1_GID": [default_region_id],
                    "L2_GID": [default_region_id],
                    "L3_GID": [default_region_id],
                },
                columns=FEATURES,
            )

            # Yield probability is displayed as an agricultural indicator only.
            prob_high_yield = predict_high_yield(clf, input_data)

            # Transparent preliminary affordability rules; not a validated
            # credit-risk model or a substitute for lender policy.
            if net_farm_income <= 0 or repayment_coverage < 1.0:
                decision = "REJECTED"
                decision_reason = "Net farm income does not cover the estimated loan repayment."
            elif repayment_coverage < 1.25:
                decision = "REVIEW"
                decision_reason = "Repayment is covered, but the safety margin is below 1.25x."
            else:
                decision = "APPROVED"
                decision_reason = "Net farm income covers the estimated repayment with at least a 1.25x margin."

            st.write(f"**AI probability of high crop yield:** {prob_high_yield * 100:.1f}%")
            st.caption("This is a crop-yield indicator, not a probability of loan repayment.")

            result1, result2 = st.columns(2)
            result1.metric("Net farm income", f"TZS {net_farm_income:,.0f}")
            result2.metric("Repayment coverage", f"{repayment_coverage:.2f}x")

            if decision == "APPROVED":
                st.success(f"**PRELIMINARY PASS** — {decision_reason}")
            elif decision == "REVIEW":
                st.warning(f"**MANUAL REVIEW REQUIRED** — {decision_reason}")
            else:
                st.error(f"**DOES NOT MEET AFFORDABILITY RULES** — {decision_reason}")

            try:
                database.save_application(
                    region=region_name,
                    area_ha=area_ha,
                    loan_amount=loan_amount,
                    expected_revenue=expected_revenue,
                    interest_rate=interest_rate,
                    prob_high_yield=prob_high_yield,
                    decision=decision,
                    seeds_cost=seeds_cost,
                    fertilizer_cost=fertilizer_cost,
                    pesticide_cost=pesticide_cost,
                    labour_cost=labour_cost,
                    machinery_cost=machinery_cost,
                    irrigation_cost=irrigation_cost,
                    transport_cost=transport_cost,
                    other_cost=other_cost,
                    total_expenses=total_expenses,
                    net_farm_income=net_farm_income,
                    estimated_repayment=total_repayment,
                    repayment_coverage=repayment_coverage,
                    decision_reason=decision_reason,
                )
                st.success("Application and itemized expenses saved to Supabase.")
            except Exception as exc:
                st.error("Assessment completed, but saving to the database failed.")
                st.exception(exc)

    # ----------------------------------------------------------------
    # TAB 2: BULK ASSESSMENT FROM CSV
    # ----------------------------------------------------------------
    with tab2:
        st.subheader("📁 Bulk Loan Assessment")
        st.markdown("Upload a CSV file containing multiple farmers.")

        uploaded_file = st.file_uploader(
            "Upload Farmer Portfolio (CSV)",
            type=["csv"],
        )

        if uploaded_file is not None:
            try:
                df_bulk = pd.read_csv(uploaded_file)
                st.write("Preview of uploaded data:")
                st.dataframe(df_bulk.head(), width="stretch")

                if df_bulk.empty:
                    st.warning("The uploaded CSV contains no rows.")

                elif st.button("Run Bulk AI Assessment"):
                    results = []
                    progress_bar = st.progress(0.0)

                    for row_number, (_, row) in enumerate(
                        df_bulk.iterrows(), start=1
                    ):
                        area = float(row.get("Area_ha", 1.5))
                        farmer_lat = float(row.get("GPS_lat", -6.8))
                        farmer_lon = float(row.get("GPS_lon", 39.2))
                        loan = float(row.get("Loan_Amount", 500000))
                        revenue = float(
                            row.get("Expected_Revenue", 1200000)
                        )
                        rate = float(row.get("Interest_Rate", 15))

                        input_data = pd.DataFrame(
                            {
                                "AgYearStart": [2023],
                                "ReportedArea_ha_": [area],
                                "GPS_lat": [farmer_lat],
                                "GPS_lon": [farmer_lon],
                                "L1_GID": [12],
                                "L2_GID": [12],
                                "L3_GID": [12],
                            },
                            columns=FEATURES,
                        )

                        probability = predict_high_yield(clf, input_data)

                        # Bulk file does not yet contain itemized expenses,
                        # so this output is an agricultural-yield indicator only.
                        expected_profit = None
                        decision = "REQUIRES_MANUAL_FINANCIAL_REVIEW"

                        result_row = row.to_dict()
                        result_row["AI_Probability"] = round(
                            probability, 3
                        )
                        result_row["Expected_Revenue_TZS"] = round(
                            revenue, 0
                        )
                        result_row["Financial_Assessment"] = (
                            "Itemized expenses required for repayment assessment"
                        )
                        result_row["Decision"] = decision
                        results.append(result_row)

                        progress_bar.progress(
                            row_number / len(df_bulk)
                        )

                    df_results = pd.DataFrame(results)
                    st.success("✅ Bulk assessment complete!")
                    st.dataframe(
                        df_results,
                        width="stretch",
                    )

                    csv_output = df_results.to_csv(
                        index=False
                    ).encode("utf-8")

                    st.download_button(
                        label="📥 Download Results (CSV)",
                        data=csv_output,
                        file_name="bulk_loan_assessment_results.csv",
                        mime="text/csv",
                    )

            except Exception as exc:
                st.error("Could not process the uploaded CSV file.")
                st.exception(exc)

    # ----------------------------------------------------------------
    # TAB 3: DATABASE HISTORY
    # ----------------------------------------------------------------
    with tab3:
        st.subheader("Database History")
        st.caption("New applications include itemized farming expenses and repayment-capacity calculations. Existing records remain unchanged.")

        try:
            df_history = database.get_all_applications()

            if df_history is not None and not df_history.empty:
                st.dataframe(
                    df_history,
                    width="stretch",
                )

                history_csv = df_history.to_csv(
                    index=False
                ).encode("utf-8")

                st.download_button(
                    "📥 Download History as CSV",
                    data=history_csv,
                    file_name="agri_credit_history.csv",
                    mime="text/csv",
                )
            else:
                st.info(
                    "No loan applications found in the database yet."
                )

        except Exception as exc:
            st.error("Could not retrieve database history.")
            st.exception(exc)
