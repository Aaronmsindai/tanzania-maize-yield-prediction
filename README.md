# Tanzania Smallholder Maize Yield Prediction

[![Streamlit App](https://static.streamlit.io/badges/streamlit_badge_black_white.svg)](https://tanzania-maize-yield-prediction-zr3pk7ugiqqsjuxmnzaz4f.streamlit.app/)

## 📌 Project Overview
Access to agricultural credit is a major barrier for smallholder farmers in Tanzania. Financial institutions often lack reliable data to assess yield risks. This project aims to build a predictive machine learning model using the **GROW-Africa Database** to estimate maize yields based on spatial and farm-level features. 

The ultimate goal is to output a "Yield Risk Score" that microfinance institutions can use to make data-driven lending decisions, supporting agricultural development in Tanzania.

## 📊 Dataset
- **Source**: GROW-Africa Database (Living Standards Measurement Study - LSMS survey data).
- **Subset**: Filtered exclusively for **Tanzania** and **Maize** crops.
- **Total valid records**: ~8,000+ (after data cleaning).
- **Target Variable**: `Yield_ton_ha_` (Yield in tons per hectare).

## ⚙️ Methodology
1. **Data Cleaning**: 
   - Removed missing yield values.
   - Removed extreme outliers (filtered yields to be between 0.1 and 10 tons/hectare to prevent data entry errors from skewing the model).
2. **Feature Engineering**:
   - Extracted spatial features: `GPS_lat`, `GPS_lon`.
   - Applied Label Encoding to regional categorical IDs: `L1_GID`, `L2_GID`, `L3_GID`.
   - Applied a Log transformation to the target variable (`Yield_ton_ha_`) to handle agricultural data skewness.

## 📈 Regression Modeling (Yield Prediction)
- **Baseline**: Linear Regression with basic features (Result: R² = -0.102).
- **Upgraded Model**: **Random Forest Regressor** using regional and spatial features.
- **Current Result**: **R² = 0.126** (Model is successfully learning spatial yield variations).

### Feature Importance
Based on the Random Forest model, spatial and regional features (`L1_GID`, `L2_GID`, `GPS_lat`, `GPS_lon`) were the strongest predictors of yield. This highlights the critical role of geography and regional climate in agricultural risk assessment.

![Feature Importance](reports/feature_importance.png)

## 🎯 Classification Model (Credit Risk Assessment)
To simulate a real-world lending scenario, the continuous yield prediction was converted into a binary classification task: predicting whether a farm would achieve a **High Yield (>= 1.0 ton/ha)** or **Low Yield**.
- **Model**: Random Forest Classifier (`class_weight='balanced'`)
- **ROC-AUC Score**: **0.713** (Excellent predictive power for agricultural data)
- **Business Application**: Microfinance institutions can use this probability score to set a lending threshold. By identifying high-probability farms, the bank can confidently approve agricultural loans while minimizing default risk.

![ROC Curve](reports/roc_curve.png)

## 🌐 Interactive Web Application (Live)
To make this model accessible to non-technical users (e.g., loan officers), I built an interactive web application using **Streamlit** and deployed it to the cloud. Users can input farm size, GPS coordinates, and the agricultural year to get a real-time credit risk prediction based on the Random Forest Classifier.

**👉 [Click here to try the Live App](https://tanzania-maize-yield-prediction-zr3pk7ugiqqsjuxmnzaz4f.streamlit.app/)**

*(Add your screenshot here once you take it: `![Web App](reports/web_app_demo.png)`)*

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
- [ ] Add climate data (rainfall/temperature proxies) to improve model accuracy.
- [ ] Try XGBoost and hyperparameter tuning.
- [ ] Map Region IDs to actual Tanzanian region names (e.g., Mbeya, Arusha) in the UI.

## 🛠️ Repository Structure
- `notebooks/`: Jupyter notebooks for EDA and model training.
- `reports/`: Generated charts and final analysis.
- `src/`: Python scripts (future API and data pipelines).
- `app.py`: Streamlit web application code.
- `requirements.txt`: Dependencies required for cloud deployment.
- `data/`: Raw data (ignored in Git due to size).
