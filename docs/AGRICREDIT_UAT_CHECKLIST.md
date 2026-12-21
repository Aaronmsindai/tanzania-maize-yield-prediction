# AgriCredit Pro user acceptance testing checklist

Use this checklist on AgriCredit Pro Testing after the public URL and publishable or anon key are configured. Do not use the original hosted project. Do not paste credentials into chat.

Mark each item only after a signed-in walkthrough. A successful build is not acceptance.

## Farmer

- Register an independent farmer account and sign in.
- Complete the farmer profile and change the password.
- Register a farm, capture GPS, and record a crop cycle, harvest, and production costs.
- Receive a lender invitation, review the requested permissions, approve or reject it, and later revoke access.
- Submit a loan application only to an approved lender and track the status.
- Confirm that lender review comments and yield assessments are not visible.
- Upload an application document and open notifications.

## Lender

- An organisation administrator invites staff. Membership starts only after the invitee signs in and accepts or rejects the invitation.
- A field officer can register a farmer and record a field visit, and cannot approve a loan or record a repayment.
- A credit officer reviews an application. Approval remains a human decision.
- A loan manager or administrator authorises an approved application and records a repayment.
- Authorised farm records appear only when the farmer granted farm-details consent.
- Subscription invoices stay separate from loan disbursements and repayments. Requesting an invoice does not mark it paid.

## Mobile

- The same farmer and lender accounts work on Android and iOS.
- Offline farm, crop, and field records sync after connectivity returns.
- A newer server crop record is shown as a conflict. The farmer can keep the server record or explicitly apply the device copy.
- Signing out hides the previous user's unsynchronised queue.

## Platform

- A platform administrator can review organisation applications.
- Payment webhooks stay rejected while the provider is unconfigured.

## Not part of this checklist

- Production deployment
- Live payments
- Store publication
- Hosted migration apply without approval of `docs/AGRICREDIT_MIGRATION_PLAN.md`
