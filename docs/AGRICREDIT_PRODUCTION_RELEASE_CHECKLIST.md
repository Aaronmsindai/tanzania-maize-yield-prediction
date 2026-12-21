# AgriCredit Pro production release checklist

This checklist prepares a release decision. It does not authorise production deployment, hosted migration, live payments, or store publication.

## Required before a production decision

1. AgriCredit Pro Testing public URL and publishable or anon key are configured outside chat.
2. Migrations `000`–`039` are approved in `docs/AGRICREDIT_MIGRATION_PLAN.md` and applied only to the testing project.
3. `supabase/verify/hosted_testing_after_039.sql` has been run on that testing project.
4. The acceptance items in `docs/AGRICREDIT_UAT_CHECKLIST.md` have passed on web, Android, and iOS.
5. Security checks in `docs/AGRICREDIT_SECURITY_CHECKLIST.md` still hold on the testing project.
6. Backup and recovery steps in `docs/AGRICREDIT_BACKUP_AND_RECOVERY.md` have been reviewed by the owner.

## Owner actions

- Choose and configure a payment provider. Until then, webhooks remain unconfigured and no payment is marked successful.
- Provide Android release signing values through a secure environment. A debug-signed APK is not a store release.
- Provide an Apple Developer account and complete an iOS archive on macOS with Xcode.
- Approve any production Supabase migration separately. Do not apply these files to the original hosted project by assumption.
- Approve web deployment and store submission separately.

## Current blockers

- Testing Supabase public configuration is not available in the Linux development environment.
- Authenticated browser, Android device, and iOS simulator tests have not been run there.
- Email, SMS, push, weather, and payment providers remain unconfigured.
- The experimental yield model remains an underwriting note, not a repayment probability.
