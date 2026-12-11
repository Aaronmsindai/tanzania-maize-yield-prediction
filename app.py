import os
from io import BytesIO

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

    tab1, tab2, tab3, tab4 = st.tabs(
        [
            "Manual Assessment",
            "Bulk Assessment (CSV)",
            "Database History",
            "Credit Officer Dashboard",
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


    # ----------------------------------------------------------------
    # TAB 4: CREDIT OFFICER DASHBOARD
    # ----------------------------------------------------------------
    with tab4:
        st.subheader("📊 Credit Officer Dashboard")
        st.caption(
            "Portfolio indicators are calculated from saved applications. "
            "They are management summaries, not validated credit-risk predictions."
        )

        try:
            dashboard_df = database.get_all_applications()

            if dashboard_df is None or dashboard_df.empty:
                st.info(
                    "There are no saved applications yet. Complete a manual "
                    "assessment first, then return here to view the portfolio."
                )
            else:
                df_dash = dashboard_df.copy()

                # Normalize values for safe filtering and aggregation.
                for col in [
                    "loan_amount", "expected_revenue", "total_expenses",
                    "net_farm_income", "estimated_repayment",
                    "repayment_coverage", "prob_high_yield", "area_ha",
                ]:
                    if col in df_dash.columns:
                        df_dash[col] = pd.to_numeric(
                            df_dash[col], errors="coerce"
                        )

                df_dash["decision"] = (
                    df_dash["decision"].fillna("UNKNOWN").astype(str).str.upper()
                )
                df_dash["region"] = (
                    df_dash["region"].fillna("Unknown").astype(str)
                )

                # Filters apply to every metric, chart, table, and export below.
                filter_col1, filter_col2 = st.columns(2)
                with filter_col1:
                    region_options = ["All regions"] + sorted(
                        df_dash["region"].dropna().unique().tolist()
                    )
                    selected_region = st.selectbox(
                        "Filter by region",
                        region_options,
                        key="dashboard_region_filter",
                    )
                with filter_col2:
                    decision_options = ["All decisions"] + sorted(
                        df_dash["decision"].dropna().unique().tolist()
                    )
                    selected_decision = st.selectbox(
                        "Filter by decision",
                        decision_options,
                        key="dashboard_decision_filter",
                    )

                filtered = df_dash.copy()
                if selected_region != "All regions":
                    filtered = filtered[
                        filtered["region"] == selected_region
                    ]
                if selected_decision != "All decisions":
                    filtered = filtered[
                        filtered["decision"] == selected_decision
                    ]

                total_apps = len(filtered)
                total_requested = filtered["loan_amount"].fillna(0).sum()
                average_loan = (
                    filtered["loan_amount"].mean()
                    if total_apps else 0
                )
                review_count = int(
                    filtered["decision"].isin(
                        ["REVIEW", "REQUIRES_MANUAL_FINANCIAL_REVIEW"]
                    ).sum()
                )
                approved_count = int(
                    filtered["decision"].isin(
                        ["APPROVED", "PRELIMINARY PASS"]
                    ).sum()
                )
                rejected_count = int(
                    (filtered["decision"] == "REJECTED").sum()
                )

                st.markdown("#### Portfolio overview")
                k1, k2, k3, k4 = st.columns(4)
                k1.metric("Applications", f"{total_apps:,}")
                k2.metric("Loan amount requested", f"TZS {total_requested:,.0f}")
                k3.metric("Average loan", f"TZS {average_loan:,.0f}")
                k4.metric("Needs review", f"{review_count:,}")

                k5, k6, k7 = st.columns(3)
                k5.metric("Preliminary approvals", f"{approved_count:,}")
                k6.metric("Rejected", f"{rejected_count:,}")
                k7.metric(
                    "Average repayment coverage",
                    (
                        f"{filtered['repayment_coverage'].dropna().mean():.2f}x"
                        if filtered["repayment_coverage"].notna().any()
                        else "N/A"
                    ),
                )

                st.divider()
                chart_col1, chart_col2 = st.columns(2)

                with chart_col1:
                    st.markdown("#### Applications by decision")
                    decision_counts = (
                        filtered["decision"].value_counts()
                        .rename_axis("Decision")
                        .reset_index(name="Applications")
                    )
                    if not decision_counts.empty:
                        st.bar_chart(
                            decision_counts.set_index("Decision"),
                            y="Applications",
                        )
                    else:
                        st.info("No decision data for these filters.")

                with chart_col2:
                    st.markdown("#### Applications by region")
                    region_counts = (
                        filtered["region"].value_counts()
                        .rename_axis("Region")
                        .reset_index(name="Applications")
                    )
                    if not region_counts.empty:
                        st.bar_chart(
                            region_counts.set_index("Region"),
                            y="Applications",
                        )
                    else:
                        st.info("No regional data for these filters.")

                st.markdown("#### Repayment coverage distribution")
                coverage_data = filtered[
                    ["repayment_coverage"]
                ].dropna()
                if not coverage_data.empty:
                    st.caption(
                        "Coverage below 1.00x means recorded net farm income "
                        "is below the estimated repayment. Coverage is only "
                        "meaningful when both values use the same time period."
                    )
                    st.bar_chart(coverage_data.reset_index(drop=True))
                else:
                    st.info(
                        "Repayment coverage is not available for the selected records."
                    )

                st.divider()
                st.markdown("#### Application portfolio")
                searchable = filtered.copy()
                search_text = st.text_input(
                    "Search by region, decision, or application ID",
                    key="dashboard_search",
                )
                if search_text.strip():
                    term = search_text.strip().lower()
                    mask = (
                        searchable.astype(str)
                        .apply(lambda col: col.str.lower().str.contains(term, na=False))
                        .any(axis=1)
                    )
                    searchable = searchable[mask]

                st.dataframe(searchable, width="stretch", hide_index=True)

                # Prepare Excel workbook in memory.
                excel_buffer = BytesIO()
                try:
                    with pd.ExcelWriter(
                        excel_buffer, engine="openpyxl"
                    ) as writer:
                        filtered.to_excel(
                            writer, sheet_name="Applications", index=False
                        )
                        summary = pd.DataFrame(
                            {
                                "Metric": [
                                    "Applications",
                                    "Loan amount requested (TZS)",
                                    "Average loan (TZS)",
                                    "Preliminary approvals",
                                    "Needs review",
                                    "Rejected",
                                    "Average repayment coverage (x)",
                                ],
                                "Value": [
                                    total_apps,
                                    total_requested,
                                    average_loan,
                                    approved_count,
                                    review_count,
                                    rejected_count,
                                    (
                                        filtered["repayment_coverage"].dropna().mean()
                                        if filtered["repayment_coverage"].notna().any()
                                        else None
                                    ),
                                ],
                            }
                        )
                        summary.to_excel(
                            writer, sheet_name="Summary", index=False
                        )
                    st.download_button(
                        "📥 Download filtered portfolio (Excel)",
                        data=excel_buffer.getvalue(),
                        file_name="agricredit_portfolio_report.xlsx",
                        mime=(
                            "application/vnd.openxmlformats-officedocument."
                            "spreadsheetml.sheet"
                        ),
                        key="dashboard_excel_download",
                    )
                except ImportError:
                    st.warning(
                        "Excel export needs openpyxl. Add `openpyxl` to requirements.txt "
                        "and redeploy."
                    )

                # Build a compact PDF summary using ReportLab.
                try:
                    from reportlab.lib import colors
                    from reportlab.lib.pagesizes import A4, landscape
                    from reportlab.lib.styles import getSampleStyleSheet
                    from reportlab.platypus import (
                        SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
                    )

                    pdf_buffer = BytesIO()
                    pdf_doc = SimpleDocTemplate(
                        pdf_buffer,
                        pagesize=landscape(A4),
                        rightMargin=28,
                        leftMargin=28,
                        topMargin=28,
                        bottomMargin=28,
                    )
                    styles = getSampleStyleSheet()
                    story = [
                        Paragraph("AgriCredit Pro — Portfolio Report", styles["Title"]),
                        Spacer(1, 12),
                        Paragraph(
                            f"Applications included: {total_apps:,}",
                            styles["Normal"],
                        ),
                        Spacer(1, 10),
                    ]
                    pdf_rows = [[
                        "ID", "Date", "Region", "Loan (TZS)",
                        "Net income (TZS)", "Repayment (TZS)",
                        "Coverage", "Decision"
                    ]]
                    for _, record in filtered.head(500).iterrows():
                        coverage = record.get("repayment_coverage")
                        pdf_rows.append([
                            str(record.get("id", "")),
                            str(record.get("date", ""))[:19],
                            str(record.get("region", ""))[:18],
                            f"{record.get('loan_amount', 0) or 0:,.0f}",
                            f"{record.get('net_farm_income', 0) or 0:,.0f}",
                            f"{record.get('estimated_repayment', 0) or 0:,.0f}",
                            f"{coverage:.2f}x" if pd.notna(coverage) else "N/A",
                            str(record.get("decision", ""))[:24],
                        ])
                    pdf_table = Table(
                        pdf_rows,
                        repeatRows=1,
                        colWidths=[35, 85, 75, 85, 95, 95, 55, 125],
                    )
                    pdf_table.setStyle(TableStyle([
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#263746")),
                        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                        ("GRID", (0, 0), (-1, -1), 0.35, colors.grey),
                        ("FONTSIZE", (0, 0), (-1, -1), 7),
                        ("ROWBACKGROUNDS", (0, 1), (-1, -1),
                         [colors.white, colors.HexColor("#EEF2F5")]),
                        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                        ("TOPPADDING", (0, 0), (-1, -1), 5),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ]))
                    story.append(pdf_table)
                    if len(filtered) > 500:
                        story.extend([
                            Spacer(1, 8),
                            Paragraph(
                                "PDF table limited to the first 500 filtered records. "
                                "Use Excel for the complete filtered portfolio.",
                                styles["Italic"],
                            ),
                        ])
                    story.extend([
                        Spacer(1, 12),
                        Paragraph(
                            "Note: Decisions shown are preliminary rule-based "
                            "affordability outcomes, not validated credit-risk predictions.",
                            styles["Italic"],
                        ),
                    ])
                    pdf_doc.build(story)
                    st.download_button(
                        "📄 Download filtered portfolio (PDF)",
                        data=pdf_buffer.getvalue(),
                        file_name="agricredit_portfolio_report.pdf",
                        mime="application/pdf",
                        key="dashboard_pdf_download",
                    )
                except ImportError:
                    st.warning(
                        "PDF export needs reportlab. Add `reportlab` to requirements.txt "
                        "and redeploy."
                    )

        except Exception as exc:
            st.error("Could not load the credit officer dashboard.")
            st.exception(exc)

