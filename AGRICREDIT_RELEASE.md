# AgriCredit Pro release preparation

This document prepares web, Android and iOS release work. It does not authorise deployment, store submission, or database migration.

## Current readiness

- Source implementation is in progress toward a first commercial release.
- Migrations `014`–`024` are prepared and unapplied.
- Hosted Supabase has not been contacted.
- Production readiness requires migration approval, database test execution, and live verification.

## Web deployment configuration

1. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the hosting environment.
2. Keep service-role keys off the web client.
3. Build with `npm run build` in `frontend/` after environment variables are available.
4. Do not deploy until the owner approves.

## Mobile build configuration

- Shared Expo codebase: `mobile/`
- Android package: `com.agricreditpro.mobile`
- iOS bundle identifier: `com.agricreditpro.mobile`
- EAS profiles: `mobile/eas.json`
- Environment template: `mobile/.env.example`

Production Android and iOS builds require Expo/EAS credentials and owner approval. No store submission has been made.

## Google Play listing draft

- Title: AgriCredit Pro
- Short description: Agricultural lending, farmer consent and repayment tracking.
- Full description: AgriCredit Pro helps lenders manage farmer records, loan applications, repayments and subscriptions, and lets farmers control lender access through explicit consent.
- Category: Finance
- Contact and privacy policy URLs must be supplied by the owner before submission.

## Apple App Store listing draft

- Name: AgriCredit Pro
- Subtitle: Farm credit and consent
- Description: Manage agricultural lending workflows and farmer-authorised credit information.
- Privacy nutrition labels must be completed by the owner before submission.

## Approvals still required

- Apply migrations `014`–`024` to a chosen database.
- Run SQL tests `001`–`011`.
- Provide production hosting, EAS, Play Console and App Store Connect access.
- Approve any deploy or store submission.
