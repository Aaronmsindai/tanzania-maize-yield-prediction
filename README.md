# Tanzania Smallholder Maize Yield Prediction

[![Streamlit App](https://static.streamlit.io/badges/streamlit_badge_black_white.svg)](https://tanzania-maize-yield-prediction-zr3pk7ugiqqsjuxmnzaz4f.streamlit.app/)

## 📌 Project Overview
Access to agricultural credit is a major barrier for smallholder farmers in Tanzania. Financial institutions often lack reliable data to assess yield risks. This project aims to build a predictive machine learning model using the **GROW-Africa Database** to estimate maize yields based on spatial, farm-level, and climate features. 

The ultimate goal is to output a "Yield Risk Score" that microfinance institutions can use to make data-driven lending decisions, supporting agricultural development in Tanzania.

## 📊 Dataset
- **Source**: GROW-Africa Database (Living Standards Measurement Study - LSMS survey data).
- **Subset**: Filtered exclusively for **Tanzania** and **Maize** crops.
- **Total valid records**: ~7,000+ (after data cleaning and rainfall integration).
- **Target Variable**: `Yield_ton_ha_` (Yield in tons per hectare).

## ⚙️ Methodology
1. **Data Cleaning**: 
   - Removed missing yield values.
   - Removed extreme outliers (filtered yields to be between 0.1 and 10 tons/hectare to prevent data entry errors from skewing the model).
2. **Feature Engineering**:
   - Extracted spatial features: `GPS_lat`, `GPS_lon`.
   - Applied Label Encoding to regional categorical IDs: `L1_GID`, `L2_GID`, `L3_GID`.
   - **Climate Integration**: Merged historical rainfall data (`Annual_Rainfall_mm`) based on GPS coordinates and Agricultural Year.
   - Applied a Log transformation to the target variable (`Yield_ton_ha_`) to handle agricultural data skewness.

## 📈 Regression Modeling (Yield Prediction)
- **Baseline**: Linear Regression with basic features (Result: R² = -0.102).
- **Upgraded Model**: **Random Forest Regressor** using regional, spatial, and climate features.
- **Current Result**: **R² = 0.126** (Model is successfully learning spatial yield variations).

## 🎯 Classification Model (Credit Risk Assessment)
To simulate a real-world lending scenario, the continuous yield prediction was converted into a binary classification task: predicting whether a farm would achieve a **High Yield (>= 1.0 ton/ha)** or **Low Yield**.
- **Model**: Random Forest Classifier (`class_weight='balanced'`)
- **ROC-AUC Score**: **0.713** (Excellent predictive power for agricultural data)
- **Business Application**: Microfinance institutions can use this probability score to set a lending threshold. By identifying high-probability farms, the bank can confidently approve agricultural loans while minimizing default risk.

![ROC Curve](reports/roc_curve.png)

## 🌧️ Feature Importance (The Impact of Climate Data)
I evaluated the model's feature importance to understand the key drivers of maize yield. While spatial features (GPS and Region) were strong predictors, **integrating historical rainfall data proved to be the most critical factor**. As shown below, `Annual_Rainfall_mm` is the #1 predictor of yield, highlighting the vulnerability of Tanzanian agriculture to climate change and the importance of weather data in financial risk models.

![Feature Importance with Rainfall](reports/feature_importance_rain.png)

## 🌐 Interactive Web Application & ROI Calculator (Live)
To make this model accessible to non-technical users (e.g., loan officers), I built an interactive web application using **Streamlit** and deployed it to the cloud. 

**Key Features:**
- **Region Dropdown:** Maps real Tanzanian region names (e.g., Geita, Mbeya) to the model's encoded IDs.
- **Financial ROI Engine:** The app does not just predict yield; it calculates the **Expected Profit** for the bank. 
  - *Formula:* `Expected Profit = (Probability of High Yield × Interest Earned) - (Probability of Low Yield × Loan Principal)`
  - The app explicitly recommends **APPROVE LOAN** (green) or **REJECT LOAN** (red) based on financial risk.

![Web App Demo](reports/web_app_demo.png)

**👉 [Click here to try the Live App](https://tanzania-maize-yield-prediction-zr3pk7ugiqqsjuxmnzaz4f.streamlit.app/)**

## 💻 How to Run This Project Locally
1. Clone this repository:
   `git clone https://github.com/Aaronmsindai/tanzania-maize-yield-prediction.git`
2. Install the required dependencies:
   `pip install -r requirements.txt`
3. Run the Jupyter Notebook (`01_maize_yield_baseline.ipynb`) to train the model. This will generate the `rf_credit_risk_model.pkl` file.
4. Launch the interactive web app:
   `streamlit run app.py`

## 🚀 Future Work
- [x] Deploy the Streamlit app to the cloud (Streamlit Community Cloud) for public access.
- [x] Add climate data (rainfall proxies) to improve model accuracy.
- [x] Map Region IDs to actual Tanzanian region names (e.g., Mbeya, Arusha) in the UI.
- [x] Integrate a Financial ROI Calculator for automated loan approvals.
- [ ] Try XGBoost and hyperparameter tuning for potentially higher accuracy.
- [ ] Integrate real-time satellite data for live drought monitoring.

## 🛠️ Repository Structure
- `notebooks/`: Jupyter notebooks for EDA and model training.
- `reports/`: Generated charts, screenshots, and final analysis.
- `src/`: Python scripts (future API and data pipelines).
- `app.py`: Streamlit web application code.
- `requirements.txt`: Dependencies required for cloud deployment.
- `gadm_level1_ecg.xlsx`: Lookup table for mapping Region IDs to names.
- `data/`: Raw data (ignored in Git due to size).
