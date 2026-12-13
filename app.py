import calendar
import io
import math
import os
from datetime import date, datetime

import joblib
import pandas as pd
import streamlit as st
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OrdinalEncoder
from sklearn.model_selection import train_test_split

import database


# ============================================================
# PAGE CONFIGURATION
# ============================================================
st.set_page_config(
    page_title="AgriCredit Pro",
    page_icon="🌽",
    layout="wide",
)

MODEL_FILE = "rf_credit_risk_model_v2.pkl"
DATA_FILE = "sample_data.csv"

FEATURES = [
    "AgYearStart",
    "ReportedArea_ha_",
    "GPS_lat",
    "GPS_lon",
    "L1_GID",
    "L2_GID",
    "L3_GID",
]
TARGET_SOURCE = "Yield_ton_ha_"
TARGET = "high_yield"

NUMERIC_FEATURES = [
    "AgYearStart",
    "ReportedArea_ha_",
    "GPS_lat",
    "GPS_lon",
]
CATEGORICAL_FEATURES = ["L1_GID", "L2_GID", "L3_GID"]


# ============================================================
# MODEL HELPERS
# ============================================================
@st.cache_resource
def load_or_train_model():
    """Load the saved crop-yield model or train it from sample_data.csv."""
    if os.path.exists(MODEL_FILE):
        try:
            return joblib.load(MODEL_FILE), None
        except Exception as exc:
            st.warning(f"Saved model could not be loaded. A new model will be trained. ({exc})")

    if not os.path.exists(DATA_FILE):
        return None, (
            f"Could not find {DATA_FILE}. Upload the training CSV to the same "
            "GitHub folder as app.py, or add the trained model file."
        )

    data = pd.read_csv(DATA_FILE)
    missing = [column for column in FEATURES + [TARGET_SOURCE] if column not in data.columns]
    if missing:
        return None, f"The training CSV is missing these required columns: {', '.join(missing)}"

    data = data[FEATURES + [TARGET_SOURCE]].copy()
    data[TARGET_SOURCE] = pd.to_numeric(data[TARGET_SOURCE], errors="coerce")
    data = data.dropna(subset=[TARGET_SOURCE])
    data[TARGET] = (data[TARGET_SOURCE] >= 1.0).astype(int)

    if len(data) < 5 or data[TARGET].nunique() < 2:
        return None, "The training data needs at least five usable rows and examples of both yield classes."

    X = data[FEATURES].copy()
    y = data[TARGET]

    numeric_pipeline = Pipeline(
        steps=[("imputer", SimpleImputer(strategy="median"))]
    )
    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encoder", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1)),
        ]
    )
    preprocessor = ColumnTransformer(
        transformers=[
            ("numeric", numeric_pipeline, NUMERIC_FEATURES),
            ("categorical", categorical_pipeline, CATEGORICAL_FEATURES),
        ]
    )

    classifier = RandomForestClassifier(
        n_estimators=250,
        random_state=42,
        class_weight="balanced",
    )
    model = Pipeline(
        steps=[("preprocessor", preprocessor), ("classifier", classifier)]
    )
    model.fit(X, y)

    try:
        joblib.dump(model, MODEL_FILE)
    except Exception:
        pass

    return model, None


def predict_yield_probability(model, assessment):
    row = pd.DataFrame([{column: assessment[column] for column in FEATURES}])
    probabilities = model.predict_proba(row)[0]
    classes = list(model.named_steps["classifier"].classes_)
    if 1 in classes:
        return float(probabilities[classes.index(1)])
    return 0.0


def money(value):
    return f"TZS {float(value):,.0f}"


def add_months(source_date, months):
    """Add calendar months without overflowing short months."""
    month_index = source_date.month - 1 + months
    year = source_date.year + month_index // 12
    month = month_index % 12 + 1
    day = min(source_date.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def safe_dataframe(data):
    if data is None:
        return pd.DataFrame()
    if isinstance(data, pd.DataFrame):
        return data
    return pd.DataFrame(data)


# ============================================================
# LOGIN
# ============================================================
if "authenticated" not in st.session_state:
    st.session_state.authenticated = False
if "username" not in st.session_state:
    st.session_state.username = ""

if not st.session_state.authenticated:
    st.title("🌽 AgriCredit Pro")
    st.subheader("Agricultural Credit Risk Assessment")
    st.info("Demo sign-in credentials are provided below. Replace demo authentication before using this system for real lending.")

    with st.form("login_form"):
        username = st.text_input("Username")
        password = st.text_input("Password", type="password")
        submitted = st.form_submit_button("Log in", use_container_width=True)

    if submitted:
        demo_users = {
            "officer": "password123",
            "admin": "admin123",
        }
        if username in demo_users and password == demo_users[username]:
            st.session_state.authenticated = True
            st.session_state.username = username
            st.rerun()
        else:
            st.error("Incorrect username or password.")

    st.caption("Demo accounts: officer / password123  |  admin / admin123")
    st.stop()


# ============================================================
# DATABASE INITIALIZATION
# ============================================================
st.title("🌽 AgriCredit Pro")
st.caption(f"Signed in as {st.session_state.username}")

top_left, top_right = st.columns([5, 1])
with top_right:
    if st.button("Log out"):
        st.session_state.authenticated = False
        st.session_state.username = ""
        st.rerun()

try:
    database.init_db()
except Exception as exc:
    st.error("The database could not be initialized. Check DATABASE_URL in Streamlit Secrets.")
    st.code(str(exc))
    st.stop()

model, model_error = load_or_train_model()
if model_error:
    st.warning(f"Crop-yield model unavailable: {model_error}")
    st.info("Farmer registration, loan management, and repayment tracking can still be used. Manual and bulk crop-yield assessments require the model.")

tabs = st.tabs(
    [
        "Manual Assessment",
        "Bulk Assessment",
        "Database History",
        "Credit Officer Dashboard",
        "Farmer Registration",
        "Loan Creation",
        "Repayments",
        "Loan Portfolio",
        "Payment History",
        "Risk & Early Warnings",
        "Credit Intelligence",
        "Loan Decisions",
    ]
)


# ============================================================
# TAB 1: MANUAL ASSESSMENT
# ============================================================
with tabs[0]:
    st.header("Manual Credit Assessment")
    st.write("Assess crop-yield potential and repayment capacity. Crop-yield probability is not the same as probability of repayment.")

    with st.form("manual_assessment_form"):
        st.subheader("Farmer and farm details")
        col1, col2, col3 = st.columns(3)
        with col1:
            region = st.text_input("Region", placeholder="e.g. Dodoma")
            area_ha = st.number_input("Farm area (hectares)", min_value=0.01, value=1.0, step=0.1)
            ag_year = st.number_input("Agricultural year start", min_value=2000, max_value=2100, value=date.today().year, step=1)
        with col2:
            gps_lat = st.number_input("GPS latitude", min_value=-90.0, max_value=90.0, value=-6.0, format="%.6f")
            gps_lon = st.number_input("GPS longitude", min_value=-180.0, max_value=180.0, value=35.0, format="%.6f")
            l1_gid = st.text_input("L1 geographic code", value="Unknown")
        with col3:
            l2_gid = st.text_input("L2 geographic code", value="Unknown")
            l3_gid = st.text_input("L3 geographic code", value="Unknown")
            loan_amount = st.number_input("Loan principal requested (TZS)", min_value=0.0, value=500000.0, step=10000.0)

        st.subheader("Expected income and expenses")
        c1, c2, c3 = st.columns(3)
        with c1:
            expected_revenue = st.number_input("Expected crop revenue (TZS)", min_value=0.0, value=900000.0, step=10000.0)
            seed_cost = st.number_input("Seeds (TZS)", min_value=0.0, value=50000.0, step=1000.0)
            fertilizer_cost = st.number_input("Fertilizer (TZS)", min_value=0.0, value=100000.0, step=1000.0)
        with c2:
            pesticide_cost = st.number_input("Pesticides (TZS)", min_value=0.0, value=30000.0, step=1000.0)
            labour_cost = st.number_input("Labour (TZS)", min_value=0.0, value=120000.0, step=1000.0)
            transport_cost = st.number_input("Transport (TZS)", min_value=0.0, value=40000.0, step=1000.0)
        with c3:
            other_cost = st.number_input("Other expenses (TZS)", min_value=0.0, value=10000.0, step=1000.0)
            interest_rate = st.number_input("Annual simple interest rate (%)", min_value=0.0, max_value=100.0, value=12.0, step=0.5)

        assess = st.form_submit_button("Assess application", use_container_width=True)

    if assess:
        if not region.strip():
            st.error("Please enter the farmer's region.")
        else:
            total_expenses = seed_cost + fertilizer_cost + pesticide_cost + labour_cost + transport_cost + other_cost
            net_farm_income = expected_revenue - total_expenses
            # Phase 4 loan creation uses the one-year simple-interest total.
            estimated_repayment = loan_amount * (1 + interest_rate / 100)
            repayment_coverage = net_farm_income / estimated_repayment if estimated_repayment > 0 else 0.0

            probability = None
            if model is not None:
                try:
                    probability = predict_yield_probability(
                        model,
                        {
                            "AgYearStart": ag_year,
                            "ReportedArea_ha_": area_ha,
                            "GPS_lat": gps_lat,
                            "GPS_lon": gps_lon,
                            "L1_GID": l1_gid,
                            "L2_GID": l2_gid,
                            "L3_GID": l3_gid,
                        },
                    )
                except Exception as exc:
                    st.warning(f"Yield prediction could not be completed: {exc}")

            if net_farm_income <= 0 or repayment_coverage < 1.0:
                decision = "REJECTED"
                reason = "Net farm income is not positive or does not cover the estimated repayment."
            elif repayment_coverage < 1.25:
                decision = "REVIEW"
                reason = "Repayment coverage is between 1.00x and 1.25x; officer review is required."
            else:
                decision = "APPROVED"
                reason = "Repayment coverage is at least 1.25x and net farm income is positive."

            st.session_state.last_assessment = {
                "region": region.strip(),
                "area_ha": area_ha,
                "loan_amount": loan_amount,
                "expected_revenue": expected_revenue,
                "interest_rate": interest_rate,
                "prob_high_yield": probability,
                "decision": decision,
                "seeds_cost": seed_cost,
                "fertilizer_cost": fertilizer_cost,
                "pesticide_cost": pesticide_cost,
                "labour_cost": labour_cost,
                "transport_cost": transport_cost,
                "other_cost": other_cost,
                "total_expenses": total_expenses,
                "net_farm_income": net_farm_income,
                "estimated_repayment": estimated_repayment,
                "repayment_coverage": repayment_coverage,
                "decision_reason": reason,
            }

    if "last_assessment" in st.session_state:
        result = st.session_state.last_assessment
        st.divider()
        st.subheader("Assessment result")
        k1, k2, k3, k4 = st.columns(4)
        k1.metric("Decision", result["decision"])
        k2.metric("Net farm income", money(result["net_farm_income"]))
        k3.metric("Estimated repayment", money(result["estimated_repayment"]))
        k4.metric("Repayment coverage", f'{result["repayment_coverage"]:.2f}x')

        if result["prob_high_yield"] is not None:
            st.metric("Estimated high-yield probability", f'{result["prob_high_yield"]:.1%}')
        st.write(f"**Decision reason:** {result['decision_reason']}")
        st.caption("Yield probability estimates crop-yield class only. It must not be interpreted as the probability that the farmer will repay.")

        if st.button("Save assessment to database", key="save_manual_assessment"):
            try:
                application_id = database.save_application(**result)
                st.success(f"Application saved successfully. Application ID: {application_id}")
            except Exception as exc:
                st.error(f"Could not save the assessment: {exc}")


# ============================================================
# TAB 2: BULK ASSESSMENT
# ============================================================
with tabs[1]:
    st.header("Bulk Crop Assessment")
    st.write("Upload a CSV containing the crop-yield model features. Bulk results are yield indicators only; itemized financial review is still required.")
    st.download_button(
        "Download CSV template",
        data=pd.DataFrame(
            [{
                "AgYearStart": date.today().year,
                "ReportedArea_ha_": 1.0,
                "GPS_lat": -6.0,
                "GPS_lon": 35.0,
                "L1_GID": "Unknown",
                "L2_GID": "Unknown",
                "L3_GID": "Unknown",
            }]
        ).to_csv(index=False).encode("utf-8"),
        file_name="agricredit_bulk_template.csv",
        mime="text/csv",
    )
    uploaded_csv = st.file_uploader("Upload assessment CSV", type=["csv"], key="bulk_csv")
    if uploaded_csv is not None:
        try:
            bulk_df = pd.read_csv(uploaded_csv)
            missing = [column for column in FEATURES if column not in bulk_df.columns]
            if missing:
                st.error(f"CSV is missing required columns: {', '.join(missing)}")
            elif model is None:
                st.error("The crop-yield model is not available. Add sample_data.csv or the trained model file.")
            else:
                predictions = model.predict_proba(bulk_df[FEATURES])[ :, list(model.named_steps["classifier"].classes_).index(1)]
                output = bulk_df.copy()
                output["prob_high_yield"] = predictions
                output["yield_indicator"] = ["HIGH_YIELD_INDICATOR" if p >= 0.5 else "LOW_YIELD_INDICATOR" for p in predictions]
                output["credit_status"] = "REQUIRES_MANUAL_FINANCIAL_REVIEW"
                st.dataframe(output, use_container_width=True)
                st.download_button(
                    "Download bulk results",
                    data=output.to_csv(index=False).encode("utf-8"),
                    file_name="agricredit_bulk_results.csv",
                    mime="text/csv",
                )
        except Exception as exc:
            st.error(f"Could not process the CSV: {exc}")


# ============================================================
# TAB 3: DATABASE HISTORY
# ============================================================
with tabs[2]:
    st.header("Application Database History")
    try:
        history = safe_dataframe(database.get_all_applications())
        if history.empty:
            st.info("No saved applications are available yet.")
        else:
            st.dataframe(history, use_container_width=True, hide_index=True)
            st.download_button(
                "Export application history to CSV",
                data=history.to_csv(index=False).encode("utf-8"),
                file_name="agricredit_application_history.csv",
                mime="text/csv",
            )
            excel_buffer = io.BytesIO()
            with pd.ExcelWriter(excel_buffer, engine="openpyxl") as writer:
                history.to_excel(writer, index=False, sheet_name="Applications")
            st.download_button(
                "Export application history to Excel",
                data=excel_buffer.getvalue(),
                file_name="agricredit_application_history.xlsx",
                mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
    except Exception as exc:
        st.error(f"Could not load application history: {exc}")


# ============================================================
# TAB 4: CREDIT OFFICER DASHBOARD
# ============================================================
with tabs[3]:
    st.header("Credit Officer Dashboard")
    try:
        dashboard_df = safe_dataframe(database.get_all_applications())
        if dashboard_df.empty:
            st.info("Save applications to see portfolio statistics.")
        else:
            filtered = dashboard_df.copy()
            if "decision" in filtered.columns:
                decisions = ["All"] + sorted(filtered["decision"].dropna().astype(str).unique().tolist())
                chosen_decision = st.selectbox("Filter by decision", decisions, key="dashboard_decision")
                if chosen_decision != "All":
                    filtered = filtered[filtered["decision"].astype(str) == chosen_decision]
            if "region" in filtered.columns:
                regions = ["All"] + sorted(filtered["region"].dropna().astype(str).unique().tolist())
                chosen_region = st.selectbox("Filter by region", regions, key="dashboard_region")
                if chosen_region != "All":
                    filtered = filtered[filtered["region"].astype(str) == chosen_region]

            total_apps = len(filtered)
            approved_count = int((filtered["decision"].astype(str).str.upper() == "APPROVED").sum()) if "decision" in filtered else 0
            rejected_count = int((filtered["decision"].astype(str).str.upper() == "REJECTED").sum()) if "decision" in filtered else 0
            review_count = int((filtered["decision"].astype(str).str.upper() == "REVIEW").sum()) if "decision" in filtered else 0
            amount_sum = pd.to_numeric(filtered.get("loan_amount", pd.Series(dtype=float)), errors="coerce").fillna(0).sum()

            m1, m2, m3, m4, m5 = st.columns(5)
            m1.metric("Applications", f"{total_apps:,}")
            m2.metric("Approved", f"{approved_count:,}")
            m3.metric("Review", f"{review_count:,}")
            m4.metric("Rejected", f"{rejected_count:,}")
            m5.metric("Requested loans", money(amount_sum))

            chart_col1, chart_col2 = st.columns(2)
            with chart_col1:
                if "decision" in filtered.columns:
                    st.subheader("Applications by decision")
                    st.bar_chart(filtered["decision"].astype(str).value_counts())
            with chart_col2:
                if "region" in filtered.columns:
                    st.subheader("Applications by region")
                    st.bar_chart(filtered["region"].astype(str).value_counts())

            if "repayment_coverage" in filtered.columns:
                st.subheader("Repayment coverage")
                coverage = pd.to_numeric(filtered["repayment_coverage"], errors="coerce").dropna()
                if not coverage.empty:
                    st.line_chart(coverage.reset_index(drop=True))

            st.subheader("Filtered applications")
            st.dataframe(filtered, use_container_width=True, hide_index=True)
            st.download_button(
                "Download dashboard data",
                data=filtered.to_csv(index=False).encode("utf-8"),
                file_name="agricredit_dashboard.csv",
                mime="text/csv",
            )
    except Exception as exc:
        st.error(f"Could not build dashboard: {exc}")


# ============================================================
# TAB 5: FARMER REGISTRATION
# ============================================================
with tabs[4]:
    st.header("Farmer Registration")
    st.write("Register each farmer once. The farmer profile can then be linked to an approved loan application.")
    with st.form("farmer_registration_form"):
        f1, f2 = st.columns(2)
        with f1:
            farmer_code = st.text_input("Farmer ID / Code", placeholder="e.g. DOD-0001")
            full_name = st.text_input("Full name")
            phone = st.text_input("Phone number")
        with f2:
            village = st.text_input("Village")
            farmer_region = st.text_input("Region")
        register_farmer = st.form_submit_button("Register farmer", use_container_width=True)

    if register_farmer:
        if not farmer_code.strip() or not full_name.strip():
            st.error("Farmer ID/code and full name are required.")
        else:
            try:
                farmer_id = database.create_farmer(
                    farmer_code=farmer_code.strip(),
                    full_name=full_name.strip(),
                    phone=phone.strip() or None,
                    village=village.strip() or None,
                    region=farmer_region.strip() or None,
                )
                st.success(f"Farmer registered successfully. Farmer database ID: {farmer_id}")
            except Exception as exc:
                st.error(f"Could not register farmer. Check that the farmer code is unique. Details: {exc}")

    st.subheader("Registered farmers")
    try:
        farmers_df = safe_dataframe(database.get_all_farmers())
        if farmers_df.empty:
            st.info("No farmer profiles have been registered yet.")
        else:
            st.dataframe(farmers_df, use_container_width=True, hide_index=True)
            st.download_button(
                "Download farmer list",
                data=farmers_df.to_csv(index=False).encode("utf-8"),
                file_name="agricredit_farmers.csv",
                mime="text/csv",
            )
    except Exception as exc:
        st.error(f"Could not load farmers: {exc}")


# ============================================================
# TAB 6: LOAN CREATION
# ============================================================
with tabs[5]:
    st.header("Create Loan Account")
    st.warning("Only applications with the decision APPROVED can be converted into active loans. REVIEW applications must first be formally approved by an authorized officer.")

    try:
        applications_df = safe_dataframe(database.get_all_applications())
        farmers_df = safe_dataframe(database.get_all_farmers())
        loans_df = safe_dataframe(database.get_all_loans())

        if applications_df.empty:
            st.info("There are no applications yet.")
        elif farmers_df.empty:
            st.info("Register a farmer before creating a loan.")
        else:
            if "decision" not in applications_df.columns or "id" not in applications_df.columns:
                st.error("Application data must include id and decision columns.")
            else:
                approved = applications_df[
                    (applications_df["decision"].astype(str).str.upper() == "APPROVED")
                    & (applications_df.get("workflow_status", pd.Series("PENDING_REVIEW", index=applications_df.index)).astype(str).str.upper() == "APPROVED")
                ].copy()
                already_linked = set()
                if not loans_df.empty and "application_id" in loans_df.columns:
                    already_linked = set(pd.to_numeric(loans_df["application_id"], errors="coerce").dropna().astype(int))
                approved = approved[~pd.to_numeric(approved["id"], errors="coerce").isin(already_linked)]

                if approved.empty:
                    st.info("No unused APPROVED applications are available for loan creation.")
                else:
                    app_ids = approved["id"].astype(int).tolist()
                    app_lookup = approved.set_index(approved["id"].astype(int)).to_dict("index")
                    selected_app_id = st.selectbox(
                        "Select approved application",
                        app_ids,
                        format_func=lambda app_id: (
                            f"Application #{app_id} | "
                            f"{app_lookup[app_id].get('region', 'Unknown region')} | "
                            f"{money(app_lookup[app_id].get('loan_amount', 0))}"
                        ),
                    )
                    selected_app = app_lookup[selected_app_id]
                    st.write(
                        f"**Approved principal:** {money(selected_app.get('loan_amount', 0))}  |  "
                        f"**Interest rate:** {float(selected_app.get('interest_rate', 0)):.2f}%"
                    )
                    farmer_options = farmers_df.to_dict("records")
                    farmer_ids = [int(row["id"]) for row in farmer_options]
                    farmer_lookup = {int(row["id"]): row for row in farmer_options}
                    selected_farmer_id = st.selectbox(
                        "Link loan to farmer",
                        farmer_ids,
                        format_func=lambda farmer_id: (
                            f"{farmer_lookup[farmer_id].get('farmer_code', '')} — "
                            f"{farmer_lookup[farmer_id].get('full_name', '')}"
                        ),
                    )

                    plan = st.selectbox(
                        "Repayment plan",
                        ["Monthly", "Quarterly", "After harvest", "Custom"],
                    )
                    start_date = st.date_input("Loan start date", value=date.today())
                    total_repayment = float(selected_app.get("estimated_repayment", 0) or 0)
                    if total_repayment <= 0:
                        principal_preview = float(selected_app.get("loan_amount", 0) or 0)
                        rate_preview = float(selected_app.get("interest_rate", 0) or 0)
                        total_repayment = principal_preview * (1 + rate_preview / 100)

                    st.metric("Total scheduled repayment", money(total_repayment))
                    st.caption("This prototype uses the simple-interest repayment total stored on the approved application.")

                    installments = []
                    if plan in ["Monthly", "Quarterly"]:
                        count = st.number_input("Number of installments", min_value=1, max_value=36, value=6, step=1)
                        interval = 1 if plan == "Monthly" else 3
                        base_amount = round(total_repayment / int(count), 2)
                        for index in range(int(count)):
                            due = add_months(start_date, interval * (index + 1))
                            amount = round(total_repayment - base_amount * (int(count) - 1), 2) if index == int(count) - 1 else base_amount
                            installments.append({"due_date": due, "amount_due": amount})
                    elif plan == "After harvest":
                        harvest_date = st.date_input("Expected harvest repayment date", value=add_months(start_date, 6))
                        installments = [{"due_date": harvest_date, "amount_due": round(total_repayment, 2)}]
                    else:
                        custom_count = st.number_input("Number of custom installments", min_value=1, max_value=36, value=3, step=1)
                        default_amount = round(total_repayment / int(custom_count), 2)
                        st.caption("Enter each due date and amount. The total must equal the total scheduled repayment.")
                        for index in range(int(custom_count)):
                            st.markdown(f"**Installment {index + 1}**")
                            dcol, acol = st.columns(2)
                            with dcol:
                                due_date = st.date_input(
                                    f"Due date {index + 1}",
                                    value=add_months(start_date, index + 1),
                                    key=f"custom_due_{index}",
                                )
                            with acol:
                                default_for_row = round(total_repayment - default_amount * (int(custom_count) - 1), 2) if index == int(custom_count) - 1 else default_amount
                                amount_due = st.number_input(
                                    f"Amount due {index + 1} (TZS)",
                                    min_value=0.01,
                                    value=max(0.01, default_for_row),
                                    step=1000.0,
                                    key=f"custom_amount_{index}",
                                )
                            installments.append({"due_date": due_date, "amount_due": float(amount_due)})

                    schedule_total = sum(float(item["amount_due"]) for item in installments)
                    st.write(f"**Schedule total:** {money(schedule_total)}")
                    create_loan_button = st.button("Create active loan", type="primary", use_container_width=True)

                    if create_loan_button:
                        if any(item["due_date"] < start_date for item in installments):
                            st.error("Every repayment due date must be on or after the loan start date.")
                        elif any(float(item["amount_due"]) <= 0 for item in installments):
                            st.error("Every installment amount must be greater than zero.")
                        elif abs(schedule_total - total_repayment) > 0.02:
                            st.error("The installment amounts must add up to the total scheduled repayment.")
                        elif len({item["due_date"] for item in installments}) != len(installments):
                            st.error("Each installment must have a different due date.")
                        else:
                            try:
                                loan_id = database.create_loan(
                                    application_id=int(selected_app_id),
                                    farmer_id=int(selected_farmer_id),
                                    principal=float(selected_app.get("loan_amount", 0)),
                                    interest_rate=float(selected_app.get("interest_rate", 0)),
                                    repayment_plan=plan,
                                    start_date=start_date,
                                    installments=installments,
                                )
                                st.success(f"Loan account created successfully. Loan ID: {loan_id}")
                            except Exception as exc:
                                st.error(f"Could not create loan: {exc}")
    except Exception as exc:
        st.error(f"Could not load information needed for loan creation: {exc}")


# ============================================================
# TAB 7: REPAYMENTS
# ============================================================
with tabs[6]:
    st.header("Record Loan Repayment")
    try:
        loans_df = safe_dataframe(database.get_all_loans())
        if loans_df.empty:
            st.info("No loan accounts are available yet.")
        else:
            active_loans = loans_df.copy()
            if "status" in active_loans.columns:
                active_loans = active_loans[active_loans["status"].astype(str).str.upper() != "PAID"]

            if active_loans.empty:
                st.success("There are no outstanding loans.")
            else:
                loan_records = active_loans.to_dict("records")
                loan_ids = [int(row["loan_id"]) for row in loan_records]
                loan_lookup = {
                    int(row["loan_id"]): row
                    for row in loan_records
                }
                selected_loan_id = st.selectbox(
                    "Select loan account",
                    loan_ids,
                    format_func=lambda loan_id: (
                        f"Loan #{loan_id} | {loan_lookup[loan_id].get('full_name', 'Farmer')} | "
                        f"Outstanding {money(loan_lookup[loan_id].get('outstanding_balance', 0))}"
                    ),
                )
                selected_loan = loan_lookup[selected_loan_id]
                st.metric("Outstanding balance", money(selected_loan.get("outstanding_balance", 0)))

                schedule_df = safe_dataframe(database.get_loan_schedule(int(selected_loan_id)))
                st.subheader("Repayment schedule")
                if not schedule_df.empty:
                    st.dataframe(schedule_df, use_container_width=True, hide_index=True)
                else:
                    st.info("No repayment schedule rows were returned for this loan.")

                with st.form("record_payment_form"):
                    payment_amount = st.number_input(
                        "Payment amount (TZS)",
                        min_value=0.01,
                        value=max(0.01, min(10000.0, float(selected_loan.get("outstanding_balance", 0) or 0))),
                        step=1000.0,
                    )
                    payment_date = st.date_input("Payment date", value=date.today())
                    payment_method = st.selectbox(
                        "Payment method",
                        ["Cash", "Mobile money", "Bank transfer", "Cheque", "Other"],
                    )
                    payment_reference = st.text_input(
                        "Transaction reference (optional)",
                        help="Enter the mobile-money transaction ID, bank reference, or receipt number.",
                    )
                    payment_notes = st.text_area("Payment notes (optional)")
                    record_payment_button = st.form_submit_button("Record payment", use_container_width=True)

                if record_payment_button:
                    try:
                        payment_id = database.record_payment(
                            loan_id=int(selected_loan_id),
                            amount=float(payment_amount),
                            payment_date=payment_date,
                            payment_method=payment_method,
                            reference=payment_reference.strip() or None,
                            notes=payment_notes.strip() or None,
                            recorded_by=st.session_state.username,
                        )
                        database.refresh_loan_statuses()
                        st.success(f"Payment recorded successfully. Payment ID: {payment_id}")
                        st.rerun()
                    except Exception as exc:
                        st.error(f"Could not record payment: {exc}")
    except Exception as exc:
        st.error(f"Could not load loan repayment details: {exc}")


# ============================================================
# TAB 8: LOAN PORTFOLIO — PHASE 6 DASHBOARD
# ============================================================
with tabs[7]:
    st.header("Professional Loan Portfolio Dashboard")
    st.caption("Portfolio-level monitoring of lending, collections, outstanding balances, and overdue installments.")
    try:
        database.refresh_loan_statuses()
        portfolio_df = safe_dataframe(database.get_all_loans())
        schedule_df = safe_dataframe(database.get_portfolio_schedule())
        payments_df = safe_dataframe(database.get_loan_payments())

        if portfolio_df.empty:
            st.info("No loans have been created yet. Create an approved loan to populate the portfolio dashboard.")
        else:
            portfolio_df = portfolio_df.copy()
            for col in ["principal", "total_repayment", "amount_paid", "outstanding_balance"]:
                if col in portfolio_df.columns:
                    portfolio_df[col] = pd.to_numeric(portfolio_df[col], errors="coerce").fillna(0.0)
            if "status" not in portfolio_df.columns:
                portfolio_df["status"] = "UNKNOWN"
            if "region" not in portfolio_df.columns:
                portfolio_df["region"] = "Unknown"
            if "full_name" not in portfolio_df.columns:
                portfolio_df["full_name"] = "Unknown farmer"

            # Portfolio filters
            filter_a, filter_b = st.columns(2)
            status_values = ["All"] + sorted(portfolio_df["status"].fillna("UNKNOWN").astype(str).unique().tolist())
            region_values = ["All"] + sorted(portfolio_df["region"].fillna("Unknown").astype(str).unique().tolist())
            selected_status = filter_a.selectbox("Filter by loan status", status_values, key="p6_loan_status")
            selected_region = filter_b.selectbox("Filter by region", region_values, key="p6_loan_region")

            filtered_loans = portfolio_df.copy()
            if selected_status != "All":
                filtered_loans = filtered_loans[filtered_loans["status"].astype(str) == selected_status]
            if selected_region != "All":
                filtered_loans = filtered_loans[filtered_loans["region"].fillna("Unknown").astype(str) == selected_region]

            loan_ids = set(pd.to_numeric(filtered_loans["loan_id"], errors="coerce").dropna().astype(int)) if "loan_id" in filtered_loans else set()
            filtered_schedule = schedule_df[schedule_df["loan_id"].isin(loan_ids)].copy() if not schedule_df.empty and "loan_id" in schedule_df else pd.DataFrame()

            total_principal = float(filtered_loans["principal"].sum())
            total_scheduled = float(filtered_loans["total_repayment"].sum())
            total_collected = float(filtered_loans["amount_paid"].sum())
            total_outstanding = float(filtered_loans["outstanding_balance"].sum())
            active_count = int((filtered_loans["status"].astype(str).str.upper() == "ACTIVE").sum())
            paid_count = int((filtered_loans["status"].astype(str).str.upper().isin(["PAID", "COMPLETED"])).sum())
            collection_rate = (total_collected / total_scheduled * 100) if total_scheduled > 0 else 0.0

            overdue_rows = pd.DataFrame()
            overdue_amount = 0.0
            overdue_count = 0
            if not filtered_schedule.empty:
                filtered_schedule["due_date"] = pd.to_datetime(filtered_schedule["due_date"], errors="coerce")
                filtered_schedule["remaining"] = pd.to_numeric(filtered_schedule["remaining"], errors="coerce").fillna(0.0)
                overdue_rows = filtered_schedule[
                    (filtered_schedule["due_date"].dt.date < date.today()) &
                    (filtered_schedule["remaining"] > 0.01)
                ].copy()
                overdue_amount = float(overdue_rows["remaining"].sum())
                overdue_count = len(overdue_rows)

            st.subheader("Portfolio at a glance")
            k1, k2, k3, k4 = st.columns(4)
            k1.metric("Loan accounts", f"{len(filtered_loans):,}")
            k2.metric("Active loans", f"{active_count:,}")
            k3.metric("Total principal issued", money(total_principal))
            k4.metric("Total scheduled repayment", money(total_scheduled))
            k5, k6, k7, k8 = st.columns(4)
            k5.metric("Collected", money(total_collected))
            k6.metric("Outstanding", money(total_outstanding))
            k7.metric("Collection rate", f"{collection_rate:.1f}%")
            k8.metric("Completed loans", f"{paid_count:,}")

            st.subheader("Overdue monitoring")
            o1, o2, o3 = st.columns(3)
            o1.metric("Overdue installments", f"{overdue_count:,}")
            o2.metric("Overdue amount", money(overdue_amount))
            o3.metric("Loans with overdue installments", f"{overdue_rows['loan_id'].nunique() if not overdue_rows.empty else 0:,}")
            if overdue_rows.empty:
                st.success("No overdue installments in the selected portfolio.")
            else:
                st.warning("Some installments are past due and still have an unpaid balance.")
                st.dataframe(
                    overdue_rows[[c for c in ["loan_id", "farmer_code", "full_name", "region", "installment_no", "due_date", "amount_due", "amount_paid", "remaining"] if c in overdue_rows.columns]],
                    use_container_width=True,
                    hide_index=True,
                )

            left, right = st.columns(2)
            with left:
                st.subheader("Loan status distribution")
                status_chart = filtered_loans["status"].fillna("UNKNOWN").astype(str).value_counts().rename_axis("Loan status").reset_index(name="Loans")
                st.bar_chart(status_chart.set_index("Loan status"))
            with right:
                st.subheader("Collections by month")
                if not payments_df.empty:
                    payments_view = payments_df.copy()
                    payments_view["payment_date"] = pd.to_datetime(payments_view["payment_date"], errors="coerce")
                    payments_view["amount"] = pd.to_numeric(payments_view["amount"], errors="coerce").fillna(0.0)
                    if "loan_id" in payments_view:
                        payments_view = payments_view[pd.to_numeric(payments_view["loan_id"], errors="coerce").isin(loan_ids)]
                    payments_view = payments_view.dropna(subset=["payment_date"])
                    if not payments_view.empty:
                        payments_view["month"] = payments_view["payment_date"].dt.to_period("M").astype(str)
                        monthly = payments_view.groupby("month", as_index=False)["amount"].sum().sort_values("month")
                        st.line_chart(monthly.set_index("month"))
                    else:
                        st.info("No dated payments are available for this filter.")
                else:
                    st.info("No repayment transactions have been recorded yet.")

            st.subheader("Farmer-level loan performance")
            farmer_report = filtered_loans.groupby(["farmer_code", "full_name", "region"], dropna=False).agg(
                loan_accounts=("loan_id", "count"),
                principal_issued=("principal", "sum"),
                total_collected=("amount_paid", "sum"),
                outstanding=("outstanding_balance", "sum"),
            ).reset_index()
            st.dataframe(farmer_report, use_container_width=True, hide_index=True)

            st.subheader("Loan account register")
            st.dataframe(filtered_loans, use_container_width=True, hide_index=True)

            # One workbook with portfolio, overdue, and farmer-level sheets.
            csv_bytes = filtered_loans.to_csv(index=False).encode("utf-8")
            st.download_button(
                "Download filtered portfolio (CSV)",
                data=csv_bytes,
                file_name="agricredit_loan_portfolio.csv",
                mime="text/csv",
            )
            excel_buffer = io.BytesIO()
            with pd.ExcelWriter(excel_buffer, engine="openpyxl") as writer:
                filtered_loans.to_excel(writer, index=False, sheet_name="Loan Portfolio")
                farmer_report.to_excel(writer, index=False, sheet_name="Farmer Performance")
                (overdue_rows if not overdue_rows.empty else pd.DataFrame(columns=["No overdue installments"])).to_excel(writer, index=False, sheet_name="Overdue Installments")
                if not filtered_schedule.empty:
                    filtered_schedule.to_excel(writer, index=False, sheet_name="Repayment Schedule")
            st.download_button(
                "Download portfolio report (Excel)",
                data=excel_buffer.getvalue(),
                file_name="agricredit_portfolio_report.xlsx",
                mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
    except Exception as exc:
        st.error(f"Could not load loan portfolio dashboard: {exc}")


# ============================================================
# TAB 9: PAYMENT HISTORY
# ============================================================
with tabs[8]:
    st.header("Payment History")
    try:
        payments_df = safe_dataframe(database.get_loan_payments())
        if payments_df.empty:
            st.info("No repayment transactions have been recorded yet.")
        else:
            payments_df = payments_df.copy()
            payments_df["payment_date"] = pd.to_datetime(
                payments_df["payment_date"], errors="coerce"
            )
            st.subheader("Payment summary")
            total_collected = pd.to_numeric(
                payments_df["amount"], errors="coerce"
            ).fillna(0).sum()
            c1, c2, c3 = st.columns(3)
            c1.metric("Transactions", f"{len(payments_df):,}")
            c2.metric("Total collected", money(total_collected))
            c3.metric("Payment methods", str(payments_df["payment_method"].fillna("Not specified").nunique()))

            filter_col1, filter_col2 = st.columns(2)
            methods = ["All"] + sorted(
                payments_df["payment_method"].fillna("Not specified").astype(str).unique().tolist()
            )
            chosen_method = filter_col1.selectbox(
                "Filter by payment method", methods, key="payment_history_method"
            )
            farmer_names = ["All"] + sorted(
                payments_df["full_name"].dropna().astype(str).unique().tolist()
            )
            chosen_farmer = filter_col2.selectbox(
                "Filter by farmer", farmer_names, key="payment_history_farmer"
            )
            filtered_payments = payments_df.copy()
            if chosen_method != "All":
                filtered_payments = filtered_payments[
                    filtered_payments["payment_method"].fillna("Not specified").astype(str) == chosen_method
                ]
            if chosen_farmer != "All":
                filtered_payments = filtered_payments[
                    filtered_payments["full_name"].astype(str) == chosen_farmer
                ]
            st.subheader("Transactions")
            st.dataframe(filtered_payments, use_container_width=True, hide_index=True)
            st.download_button(
                "Export filtered payment history (CSV)",
                data=filtered_payments.to_csv(index=False).encode("utf-8"),
                file_name="agricredit_payment_history.csv",
                mime="text/csv",
            )
            # Excel cannot store timezone-aware datetimes. Convert any such
            # columns to UTC and remove timezone metadata in the export copy.
            excel_payments = filtered_payments.copy()
            for column in excel_payments.columns:
                if isinstance(excel_payments[column].dtype, pd.DatetimeTZDtype):
                    excel_payments[column] = (
                        excel_payments[column]
                        .dt.tz_convert("UTC")
                        .dt.tz_localize(None)
                    )

            excel_buffer = io.BytesIO()
            with pd.ExcelWriter(excel_buffer, engine="openpyxl") as writer:
                excel_payments.to_excel(writer, index=False, sheet_name="Payments")
            st.download_button(
                "Export filtered payment history (Excel)",
                data=excel_buffer.getvalue(),
                file_name="agricredit_payment_history.xlsx",
                mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
    except Exception as exc:
        st.error(f"Could not load payment history: {exc}")


st.divider()
st.caption(
    "AgriCredit Pro is a decision-support prototype. Verify farmer information, "
    "cash-flow assumptions, repayment schedules, and all officer decisions before "
    "issuing credit. Demo login credentials are not suitable for production."
)


# ============================================================
# TAB 10: RISK & EARLY WARNINGS — PHASE 7
# ============================================================
with tabs[9]:
    st.header("Loan Risk & Early-Warning Monitor")
    st.caption("Rule-based operational alerts from repayment schedules and recorded payments. These indicators are not a machine-learning default prediction or a probability of repayment.")
    try:
        risk_df = safe_dataframe(database.get_loan_risk_snapshot())
        if risk_df.empty:
            st.info("No loans are available for risk monitoring yet.")
        else:
            risk_df = risk_df.copy()
            numeric_columns = [
                "principal", "total_repayment", "total_paid",
                "outstanding_balance", "overdue_amount",
                "overdue_installments", "max_days_overdue", "due_next_7_days",
            ]
            for column in numeric_columns:
                if column in risk_df.columns:
                    risk_df[column] = pd.to_numeric(risk_df[column], errors="coerce").fillna(0)

            risk_df["next_due_date"] = pd.to_datetime(risk_df["next_due_date"], errors="coerce")
            risk_df["risk_level"] = "ON TRACK"
            risk_df["risk_reason"] = "No overdue balance; no installment due within the next 7 days."
            overdue_mask = risk_df["overdue_amount"] > 0.01
            due_soon_mask = (~overdue_mask) & (risk_df["due_next_7_days"] > 0.01)
            risk_df.loc[due_soon_mask, "risk_level"] = "WATCH"
            risk_df.loc[due_soon_mask, "risk_reason"] = "An unpaid installment is due within 7 days."
            risk_df.loc[overdue_mask, "risk_level"] = "HIGH"
            risk_df.loc[overdue_mask, "risk_reason"] = risk_df.loc[overdue_mask].apply(
                lambda row: (
                    f"{int(row['overdue_installments'])} overdue installment(s); "
                    f"{int(row['max_days_overdue'])} day(s) late."
                ), axis=1
            )
            risk_df.loc[risk_df["loan_status"].astype(str).str.upper().isin(["PAID", "COMPLETED"]), "risk_level"] = "CLOSED"
            risk_df.loc[risk_df["loan_status"].astype(str).str.upper().isin(["PAID", "COMPLETED"]), "risk_reason"] = "Loan is fully repaid."

            st.subheader("Portfolio alert summary")
            high_count = int((risk_df["risk_level"] == "HIGH").sum())
            watch_count = int((risk_df["risk_level"] == "WATCH").sum())
            on_track_count = int((risk_df["risk_level"] == "ON TRACK").sum())
            total_overdue = float(risk_df["overdue_amount"].sum())
            m1, m2, m3, m4 = st.columns(4)
            m1.metric("High-risk loans", f"{high_count:,}")
            m2.metric("Watch-list loans", f"{watch_count:,}")
            m3.metric("On-track loans", f"{on_track_count:,}")
            m4.metric("Total overdue amount", money(total_overdue))

            if high_count:
                st.error(f"{high_count} loan(s) have unpaid installments past their due dates. Prioritize follow-up with the responsible credit officers.")
            elif watch_count:
                st.warning(f"{watch_count} loan(s) have installments due within the next 7 days. Consider a reminder before the due date.")
            else:
                st.success("No active overdue or 7-day due-date alerts were identified.")

            st.subheader("Filter the monitoring list")
            fc1, fc2 = st.columns(2)
            risk_options = ["All"] + [x for x in ["HIGH", "WATCH", "ON TRACK", "CLOSED"] if x in risk_df["risk_level"].unique()]
            region_options = ["All"] + sorted(risk_df["region"].fillna("Unknown").astype(str).unique().tolist())
            chosen_risk = fc1.selectbox("Alert level", risk_options, key="p7_risk_level")
            chosen_region = fc2.selectbox("Region", region_options, key="p7_region")
            filtered_risk = risk_df.copy()
            if chosen_risk != "All":
                filtered_risk = filtered_risk[filtered_risk["risk_level"] == chosen_risk]
            if chosen_region != "All":
                filtered_risk = filtered_risk[filtered_risk["region"].fillna("Unknown").astype(str) == chosen_region]

            st.subheader("Loan-level early warnings")
            display_columns = [
                "loan_id", "farmer_code", "full_name", "phone", "region",
                "principal", "total_repayment", "total_paid", "outstanding_balance",
                "overdue_amount", "overdue_installments", "max_days_overdue",
                "next_due_date", "due_next_7_days", "risk_level", "risk_reason",
            ]
            display_columns = [c for c in display_columns if c in filtered_risk.columns]
            display_risk = filtered_risk[display_columns].copy()
            if "next_due_date" in display_risk.columns:
                display_risk["next_due_date"] = display_risk["next_due_date"].dt.strftime("%Y-%m-%d")
            st.dataframe(display_risk, use_container_width=True, hide_index=True)

            st.subheader("Where follow-up is needed")
            chart_df = risk_df[risk_df["risk_level"].isin(["HIGH", "WATCH"])].copy()
            if chart_df.empty:
                st.info("There are no loans currently on the follow-up list.")
            else:
                chart_df["alert_amount"] = chart_df["overdue_amount"] + chart_df["due_next_7_days"]
                chart_df["farmer_loan"] = chart_df.apply(lambda row: f"#{int(row['loan_id'])} — {row['full_name']}", axis=1)
                st.bar_chart(chart_df.set_index("farmer_loan")["alert_amount"])

            csv_data = display_risk.to_csv(index=False).encode("utf-8")
            st.download_button(
                "Download early-warning report (CSV)",
                data=csv_data,
                file_name="agricredit_early_warning_report.csv",
                mime="text/csv",
            )
            excel_buffer = io.BytesIO()
            excel_risk = display_risk.copy()
            for column in excel_risk.columns:
                if isinstance(excel_risk[column].dtype, pd.DatetimeTZDtype):
                    excel_risk[column] = excel_risk[column].dt.tz_convert("UTC").dt.tz_localize(None)
            with pd.ExcelWriter(excel_buffer, engine="openpyxl") as writer:
                excel_risk.to_excel(writer, index=False, sheet_name="Early Warnings")
                risk_summary = risk_df.groupby("risk_level", dropna=False).agg(
                    loans=("loan_id", "count"),
                    overdue_amount=("overdue_amount", "sum"),
                    due_next_7_days=("due_next_7_days", "sum"),
                ).reset_index()
                risk_summary.to_excel(writer, index=False, sheet_name="Alert Summary")
            st.download_button(
                "Download early-warning report (Excel)",
                data=excel_buffer.getvalue(),
                file_name="agricredit_early_warning_report.xlsx",
                mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
            st.caption("Alert definitions: HIGH = any unpaid installment past due; WATCH = no overdue balance but an unpaid installment is due within 7 days; ON TRACK = neither condition applies; CLOSED = loan marked PAID or COMPLETED. Recheck actual borrower circumstances before taking lending or collection action.")
    except Exception as exc:
        st.error(f"Could not load the risk and early-warning monitor: {exc}")


# ============================================================
# TAB 11: ADVANCED CREDIT INTELLIGENCE — PHASE 8
# ============================================================
with tabs[10]:
    st.header("Farmer Credit Intelligence")
    st.caption(
        "Transparent, history-based decision support using recorded loan amounts, "
        "repayment completion, current arrears, and completed-loan history. "
        "Scores are screening indicators, not default probabilities or automatic lending decisions."
    )
    try:
        intelligence = safe_dataframe(database.get_farmer_credit_intelligence())
        monthly = safe_dataframe(database.get_monthly_repayment_trends())
        if intelligence.empty:
            st.info("No registered farmers are available yet. Register farmers and record loan activity to build credit histories.")
        else:
            intelligence = intelligence.copy()
            numeric_cols = [
                "total_loans", "completed_loans", "active_loans", "total_principal",
                "total_scheduled", "total_paid", "outstanding_balance", "overdue_amount",
                "installment_count", "settled_installments", "overdue_installments",
            ]
            for col in numeric_cols:
                if col in intelligence.columns:
                    intelligence[col] = pd.to_numeric(intelligence[col], errors="coerce").fillna(0)

            def _ratio(numerator, denominator):
                return (numerator / denominator) if denominator and denominator > 0 else 0.0

            intelligence["repayment_completion_pct"] = intelligence.apply(
                lambda r: 100 * _ratio(r["total_paid"], r["total_scheduled"]), axis=1
            ).clip(0, 100)
            intelligence["completed_loan_pct"] = intelligence.apply(
                lambda r: 100 * _ratio(r["completed_loans"], r["total_loans"]), axis=1
            ).clip(0, 100)
            intelligence["overdue_installment_pct"] = intelligence.apply(
                lambda r: 100 * _ratio(r["overdue_installments"], r["installment_count"]), axis=1
            ).clip(0, 100)
            intelligence["overdue_amount_pct"] = intelligence.apply(
                lambda r: 100 * _ratio(r["overdue_amount"], r["total_scheduled"]), axis=1
            ).clip(0, 100)

            # Score range 300–850. Weights are explicit and shown to officers.
            # No numeric score is assigned where a farmer has no loan history.
            def _credit_score(r):
                if r["total_loans"] <= 0 or r["total_scheduled"] <= 0:
                    return pd.NA
                completion = min(max(r["repayment_completion_pct"] / 100, 0), 1)
                closed = min(max(r["completed_loan_pct"] / 100, 0), 1)
                arrears_control = 1 - min(max(r["overdue_amount_pct"] / 100, 0), 1)
                score = 300 + 550 * (0.45 * completion + 0.25 * closed + 0.30 * arrears_control)
                return int(round(score))

            intelligence["credit_score"] = intelligence.apply(_credit_score, axis=1).astype("Int64")
            intelligence["score_band"] = intelligence["credit_score"].apply(
                lambda x: "INSUFFICIENT HISTORY" if pd.isna(x) else
                "STRONG HISTORY" if x >= 750 else
                "POSITIVE HISTORY" if x >= 650 else
                "CAUTION" if x >= 500 else "HIGH ATTENTION"
            )
            intelligence["behaviour"] = intelligence.apply(
                lambda r: "No loan history" if r["total_loans"] == 0 else
                "Current arrears" if r["overdue_amount"] > 0.01 else
                "All loans completed" if r["completed_loans"] == r["total_loans"] else
                "Active — no current arrears", axis=1
            )

            k1, k2, k3, k4 = st.columns(4)
            k1.metric("Registered farmers", f"{len(intelligence):,}")
            k2.metric("Farmers with loan history", f"{int((intelligence['total_loans'] > 0).sum()):,}")
            k3.metric("Loans completed", f"{int(intelligence['completed_loans'].sum()):,}")
            k4.metric("Current overdue", money(intelligence["overdue_amount"].sum()))

            st.subheader("Farmer credit-score register")
            f1, f2 = st.columns(2)
            regions = ["All"] + sorted(intelligence["region"].fillna("Unknown").astype(str).unique().tolist())
            bands = ["All"] + [x for x in ["STRONG HISTORY", "POSITIVE HISTORY", "CAUTION", "HIGH ATTENTION", "INSUFFICIENT HISTORY"] if x in intelligence["score_band"].unique()]
            region_filter = f1.selectbox("Region", regions, key="p8_region")
            band_filter = f2.selectbox("Credit history band", bands, key="p8_band")
            filtered = intelligence.copy()
            if region_filter != "All":
                filtered = filtered[filtered["region"].fillna("Unknown").astype(str) == region_filter]
            if band_filter != "All":
                filtered = filtered[filtered["score_band"] == band_filter]

            score_columns = [
                "farmer_code", "full_name", "region", "total_loans", "completed_loans",
                "credit_score", "score_band", "repayment_completion_pct",
                "overdue_amount", "outstanding_balance", "behaviour",
            ]
            score_view = filtered[[c for c in score_columns if c in filtered.columns]].copy()
            if "repayment_completion_pct" in score_view.columns:
                score_view["repayment_completion_pct"] = score_view["repayment_completion_pct"].round(1)
            st.dataframe(score_view, use_container_width=True, hide_index=True)

            st.subheader("Repayment behaviour analysis")
            behaviour_summary = intelligence.groupby("behaviour", dropna=False).agg(
                farmers=("farmer_code", "count"),
                total_scheduled=("total_scheduled", "sum"),
                total_paid=("total_paid", "sum"),
                overdue_amount=("overdue_amount", "sum"),
            ).reset_index()
            b1, b2 = st.columns(2)
            b1.dataframe(behaviour_summary, use_container_width=True, hide_index=True)
            b2.bar_chart(behaviour_summary.set_index("behaviour")[["farmers"]])

            st.subheader("Portfolio repayment trends")
            if monthly.empty:
                st.info("Monthly collection trends will appear after payments are recorded.")
            else:
                monthly["payment_month"] = pd.to_datetime(monthly["payment_month"], errors="coerce")
                monthly["amount_collected"] = pd.to_numeric(monthly["amount_collected"], errors="coerce").fillna(0)
                monthly_chart = monthly.dropna(subset=["payment_month"]).copy()
                monthly_chart["month"] = monthly_chart["payment_month"].dt.strftime("%Y-%m")
                st.line_chart(monthly_chart.set_index("month")["amount_collected"])

            st.subheader("Individual farmer review")
            farmer_options = {
                f"{r.farmer_code} — {r.full_name}": int(r.farmer_id)
                for r in intelligence.itertuples()
            }
            selected_farmer_label = st.selectbox("Select farmer", list(farmer_options.keys()), key="p8_farmer")
            selected = intelligence[intelligence["farmer_id"] == farmer_options[selected_farmer_label]].iloc[0]
            if pd.isna(selected["credit_score"]):
                st.info("Insufficient history: no completed loan/repayment record is available to calculate a meaningful score.")
            else:
                st.metric("Indicative credit history score", f"{int(selected['credit_score'])} / 850", selected["score_band"])
            st.write(f"**Observed behaviour:** {selected['behaviour']}")
            st.write(
                f"Repayment completion: {selected['repayment_completion_pct']:.1f}% · "
                f"Completed loans: {int(selected['completed_loans'])} of {int(selected['total_loans'])} · "
                f"Current overdue: {money(selected['overdue_amount'])} · "
                f"Outstanding balance: {money(selected['outstanding_balance'])}."
            )

            st.subheader("Eligibility insights for officer review")
            st.write("Use these evidence checks alongside the existing farm-income and repayment-coverage assessment. They are not automatic approval rules.")
            if selected["total_loans"] == 0:
                st.warning("No prior loan history. Review income, farm records, references, and affordability; do not treat missing history as a poor score.")
            elif selected["overdue_amount"] > 0.01:
                st.warning("Current arrears exist. Review the overdue installments, reason for delay, and a realistic repayment plan before making a decision.")
            elif selected["completed_loans"] > 0:
                st.success("At least one loan is fully repaid and no current schedule arrears are recorded. Verify the history and current affordability.")
            else:
                st.info("Loan history exists but no completed loan is recorded yet. Review active obligations and repayment capacity.")

            csv_data = filtered.to_csv(index=False).encode("utf-8")
            st.download_button(
                "Download credit intelligence report (CSV)", data=csv_data,
                file_name="agricredit_credit_intelligence.csv", mime="text/csv",
            )
            excel_buffer = io.BytesIO()
            excel_farmer_report = filtered.copy()
            for column in excel_farmer_report.columns:
                if isinstance(excel_farmer_report[column].dtype, pd.DatetimeTZDtype):
                    excel_farmer_report[column] = (
                        excel_farmer_report[column].dt.tz_convert("UTC").dt.tz_localize(None)
                    )
            excel_monthly_report = monthly.copy()
            for column in excel_monthly_report.columns:
                if isinstance(excel_monthly_report[column].dtype, pd.DatetimeTZDtype):
                    excel_monthly_report[column] = (
                        excel_monthly_report[column].dt.tz_convert("UTC").dt.tz_localize(None)
                    )
            with pd.ExcelWriter(excel_buffer, engine="openpyxl") as writer:
                excel_farmer_report.to_excel(writer, index=False, sheet_name="Farmer Scores")
                behaviour_summary.to_excel(writer, index=False, sheet_name="Behaviour Summary")
                excel_monthly_report.to_excel(writer, index=False, sheet_name="Monthly Collections")
            st.download_button(
                "Download management report (Excel)", data=excel_buffer.getvalue(),
                file_name="agricredit_management_report.xlsx",
                mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )

            with st.expander("How the indicative score is calculated"):
                st.markdown(
                    "- Score range: **300–850**; higher means stronger recorded repayment history.\n"
                    "- **45%** repayment completion ratio (amount paid ÷ scheduled repayment).\n"
                    "- **25%** share of loans fully completed.\n"
                    "- **30%** control of current overdue amount relative to scheduled repayment.\n"
                    "- Farmers with no loan history receive **Insufficient History**, not a zero score.\n"
                    "- This is a transparent prototype heuristic, not a statistically validated credit bureau score or probability of default.\n"
                    "- The current database cannot reliably reconstruct historical installment payment dates for every payment; therefore this version does not label borrowers as historically on-time or late based on unsupported assumptions."
                )
    except Exception as exc:
        st.error(f"Could not load credit intelligence: {exc}")



# ============================================================
# TAB 12: FORMAL LOAN DECISIONS — PHASE 9
# ============================================================
with tabs[11]:
    st.header("Loan Application Review & Decisions")
    st.caption(
        "Review the financial assessment, record an officer decision, and retain an audit trail. "
        "A loan cannot be created until an officer formally approves its application here."
    )

    # The current sign-in is a demo login. Use its authenticated session identity
    # rather than allowing the reviewer name to be typed or changed in this form.
    reviewer = str(st.session_state.get("username") or "").strip()
    reviewer_is_authenticated = (
        bool(st.session_state.get("authenticated"))
        and reviewer in {"officer", "admin"}
    )
    if not reviewer_is_authenticated:
        st.error("A valid signed-in officer or administrator session is required to review applications.")
    else:
        st.info(f"Reviewing officer: **{reviewer}**")
        try:
            applications = safe_dataframe(database.get_all_applications())
            loans_for_review = safe_dataframe(database.get_all_loans())
            if applications.empty:
                st.info("There are no saved applications to review yet.")
            else:
                applications = applications.copy()
                if "workflow_status" not in applications.columns:
                    applications["workflow_status"] = "PENDING_REVIEW"
                applications["workflow_status"] = (
                    applications["workflow_status"].fillna("PENDING_REVIEW").astype(str).str.upper()
                )
                linked_ids = set()
                if not loans_for_review.empty and "application_id" in loans_for_review.columns:
                    linked_ids = set(
                        pd.to_numeric(loans_for_review["application_id"], errors="coerce")
                        .dropna().astype(int)
                    )
                pending = applications[
                    applications["workflow_status"].isin(["PENDING_REVIEW", "NEEDS_INFORMATION"])
                    & ~pd.to_numeric(applications["id"], errors="coerce").isin(linked_ids)
                ].copy()
                approved_count = int((applications["workflow_status"] == "APPROVED").sum())
                rejected_count = int((applications["workflow_status"] == "REJECTED").sum())
                pending_count = len(pending)
                m1, m2, m3 = st.columns(3)
                m1.metric("Awaiting review / information", pending_count)
                m2.metric("Formally approved", approved_count)
                m3.metric("Formally rejected", rejected_count)

                st.subheader("Applications awaiting an officer decision")
                if pending.empty:
                    st.success("There are no applications awaiting a decision.")
                else:
                    pending_ids = (
                        pd.to_numeric(pending["id"], errors="coerce").dropna().astype(int).tolist()
                    )
                    pending_lookup = {
                        int(row["id"]): row for row in pending.to_dict("records")
                    }
                    selected_id = st.selectbox(
                        "Select application to review",
                        pending_ids,
                        format_func=lambda app_id: (
                            f"Application #{app_id} | "
                            f"{pending_lookup[app_id].get('region', 'Unknown region')} | "
                            f"{money(pending_lookup[app_id].get('loan_amount', 0))} | "
                            f"{pending_lookup[app_id].get('workflow_status', 'PENDING_REVIEW')}"
                        ),
                        key="p9_selected_application",
                    )
                    selected_app = pending_lookup[selected_id]
                    st.markdown(
                        f"**Application #{selected_id} — "
                        f"{selected_app.get('region', 'Unknown region')}**"
                    )
                    original_decision = str(
                        selected_app.get(
                            "initial_assessment_decision",
                            selected_app.get("decision", "Not available"),
                        ) or "Not available"
                    ).strip().upper()
                    st.write(f"**Initial system assessment:** {original_decision}")
                    st.write(
                        f"**System assessment reason:** "
                        f"{selected_app.get('decision_reason') or 'No reason recorded.'}"
                    )
                    c1, c2, c3, c4 = st.columns(4)
                    c1.metric("Requested loan", money(selected_app.get("loan_amount", 0)))
                    c2.metric("Net farm income", money(selected_app.get("net_farm_income", 0)))
                    c3.metric("Estimated repayment", money(selected_app.get("estimated_repayment", 0)))
                    coverage = pd.to_numeric(
                        pd.Series([selected_app.get("repayment_coverage")]), errors="coerce"
                    ).iloc[0]
                    c4.metric(
                        "Repayment coverage",
                        f"{coverage:.2f}x" if pd.notna(coverage) else "Not available",
                    )
                    st.write(
                        f"**Expected revenue:** {money(selected_app.get('expected_revenue', 0))}  ·  "
                        f"**Total expenses:** {money(selected_app.get('total_expenses', 0))}  ·  "
                        f"**Interest rate:** "
                        f"{float(selected_app.get('interest_rate', 0) or 0):.2f}%"
                    )
                    st.caption(
                        "The crop-yield model estimates yield class, not the probability of loan repayment. "
                        "Verify identity, affordability, supporting documents, and local circumstances before deciding."
                    )
                    if original_decision == "REJECTED":
                        st.warning(
                            "The initial assessment rejected this application. An officer may still approve it, "
                            "but must record a specific evidence-based override justification."
                        )

                    with st.form("p9_decision_form"):
                        decision_options = ["", "APPROVED", "REJECTED", "NEEDS_INFORMATION"]
                        decision_choice = st.selectbox(
                            "Officer decision",
                            decision_options,
                            index=0,
                            format_func=lambda value: {
                                "": "Select a decision...",
                                "APPROVED": "Approve application",
                                "REJECTED": "Reject application",
                                "NEEDS_INFORMATION": "Request more information",
                            }[value],
                        )
                        decision_comment = st.text_area(
                            "Officer reason / comments",
                            placeholder=(
                                "Explain the evidence reviewed and the reason for your decision. "
                                "Required for rejection and information requests."
                            ),
                        )
                        override_justification = st.text_area(
                            "Override justification (required only when approving an application "
                            "initially assessed as REJECTED)",
                            placeholder=(
                                "Describe the additional verified evidence that supports approval "
                                "despite the initial rejection."
                            ),
                        )
                        st.caption(
                            "Rejection and information requests require a reason. Approval of an initially "
                            "rejected application requires a separate override justification."
                        )
                        submit_decision = st.form_submit_button(
                            "Save officer decision",
                            type="primary",
                            use_container_width=True,
                        )

                    if submit_decision:
                        try:
                            if not decision_choice:
                                raise ValueError("Select a decision before saving.")
                            if decision_choice in {"REJECTED", "NEEDS_INFORMATION"} and not decision_comment.strip():
                                raise ValueError(
                                    "Enter a reason for rejecting the application or requesting more information."
                                )
                            if (
                                decision_choice == "APPROVED"
                                and original_decision == "REJECTED"
                                and not override_justification.strip()
                            ):
                                raise ValueError(
                                    "An evidence-based override justification is required to approve an application "
                                    "that the initial assessment rejected."
                                )
                            status = database.record_application_decision(
                                application_id=int(selected_id),
                                new_status=decision_choice,
                                officer=reviewer,
                                comment=decision_comment,
                                override_justification=override_justification,
                            )
                            st.success(f"Decision saved for Application #{selected_id}: {status}.")
                            st.rerun()
                        except Exception as exc:
                            st.error(f"Could not save the officer decision: {exc}")

                st.divider()
                st.subheader("Application decision register")
                register_columns = [
                    "id", "date", "region", "loan_amount", "initial_assessment_decision",
                    "decision", "workflow_status", "reviewed_by", "reviewed_at", "review_comment",
                ]
                register = applications[
                    [column for column in register_columns if column in applications.columns]
                ].copy()
                st.dataframe(register, use_container_width=True, hide_index=True)
                st.download_button(
                    "Download decision register (CSV)",
                    data=register.to_csv(index=False).encode("utf-8"),
                    file_name="agricredit_application_decisions.csv",
                    mime="text/csv",
                )

                st.subheader("Officer decision audit trail")
                history = safe_dataframe(database.get_application_decision_history())
                if history.empty:
                    st.info("Officer decisions will appear here after the first review is saved.")
                else:
                    st.dataframe(history, use_container_width=True, hide_index=True)
                    st.download_button(
                        "Download decision audit trail (CSV)",
                        data=history.to_csv(index=False).encode("utf-8"),
                        file_name="agricredit_decision_audit_trail.csv",
                        mime="text/csv",
                    )
        except Exception as exc:
            st.error(f"Could not load the loan decision workflow: {exc}")
