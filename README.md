# AgriCredit Pro

Agricultural Credit Intelligence & Portfolio Management for African Financial Institutions.

AgriCredit Pro is a Tanzania-first lending and portfolio platform for farmers, microfinance institutions, banks, SACCOs, loan officers, credit managers, and field officers. The web app is in `frontend/`. The Android and iOS app is in `mobile/`. Both use the same Supabase backend, organisation memberships, and consent rules.

## What the platform does

- Independent farmer accounts, with lender access only after the farmer approves an invitation.
- Farm, crop, harvest, and seasonal records owned by the farmer.
- Loan applications, human credit review, disbursement, and repayment recording.
- Portfolio stress testing, seasonal repayment alignment, monitoring, and file import.
- Organisation administration, field-officer workflows, subscriptions, and invoices kept separate from loan money.

## Experimental yield model

The original `rf_credit_risk_model_v2.pkl` file is not in this repository. The web app uses a random forest retrained from `sample_data.csv`.

On a stratified holdout split of that 500-row Tanzania maize sample, the forest scored about 60% accuracy and ROC AUC 0.558. Five-fold stratified cross-validation accuracy was 61.6%. A majority-class baseline on the holdout split scored 70%. Those figures are experimental. The output is a high-yield class estimate, not a repayment probability, and it must not automatically approve or reject a loan.

The older Streamlit prototype in `app.py` remains historical research code. Its earlier claims about automated approval are not part of AgriCredit Pro.

## Local setup

1. Copy `frontend/.env.example` to `frontend/.env.local` and set the testing project's public URL and publishable or anon key. Do not put a service-role key in the client.
2. In `frontend/`, run `npm install`, `npm test`, and `npm run dev`.
3. Copy `mobile/.env.example` and set the same testing project URL and anon key.
4. Install the local database as described in `supabase/README.md`. An empty project needs `20261217000000_base_lending_tables.sql` before migration `001`.

Authenticated workflows require a non-production Supabase project. This repository does not include hosted credentials.

## Documentation

- Development status: `AGRICREDIT_DEVELOPMENT_STATUS.md`
- Release preparation: `AGRICREDIT_RELEASE.md`
- Database migrations and tests: `supabase/README.md`
- Hosted migration approval plan: `docs/AGRICREDIT_MIGRATION_PLAN.md`
- User guide: `docs/AGRICREDIT_USER_GUIDE.md`
- Administrator guide: `docs/AGRICREDIT_ADMIN_GUIDE.md`
- Model evaluation: `docs/AGRICREDIT_MODEL_EVALUATION.md`
- Agricultural data integrations: `docs/AGRICREDIT_AGRICULTURAL_DATA.md`
- Backup and recovery: `docs/AGRICREDIT_BACKUP_AND_RECOVERY.md`
- User acceptance checklist: `docs/AGRICREDIT_UAT_CHECKLIST.md`
- Production release checklist: `docs/AGRICREDIT_PRODUCTION_RELEASE_CHECKLIST.md`
- Final completion report: `docs/AGRICREDIT_FINAL_COMPLETION_REPORT.md`

## Release boundaries

Do not apply production migrations, deploy production, activate live payments, or publish mobile store builds without explicit approval.
