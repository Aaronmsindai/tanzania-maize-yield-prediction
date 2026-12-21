# AgriCredit Pro release notes

These notes describe the current development branch. They are not a production release announcement.

## Included in this development line

- Independent farmer accounts, farms, crops, harvests, and production-cost records.
- Farmer invitations that require the farmer to sign in and accept.
- Consent review, scope updates, and revocation.
- Organisation staff invitations and permission-checked role changes.
- Loan applications, human review, disbursement, and repayment recording.
- Portfolio reports and exports from organisation records.
- Subscription plan selection, invoice requests, and status refresh, separate from loan payments.
- In-app notifications, read state, and notification preferences.
- Organisation profile updates for administrators.
- Unconfigured email, SMS, and push delivery channels.
- Webhook rejection while the payment provider is unconfigured.
- Experimental yield-class evaluation, including feature importance. The score is not a repayment probability.
- Mobile loan authorisation for organisation administrators and loan managers.
- Offline crop-cycle conflict review, with an explicit choice to keep the server record or apply the device copy.
- Shared farmer navigation across the web farmer pages.

## Not included

- Hosted authenticated testing, until AgriCredit Pro Testing public configuration is supplied.
- A selected payment provider or live subscription charge.
- Configured weather, climate, or agricultural observation feeds.
- A production-signed Android build.
- An iOS simulator or device build.
- Google Play or App Store submission.

## Decision rule

A human lending decision remains required. The experimental yield model does not approve or reject a loan.
