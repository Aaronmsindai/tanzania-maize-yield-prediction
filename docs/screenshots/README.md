# AgriCredit Pro visual evidence

These screenshots were captured from the local web preview and the Expo web preview on 21 December 2026.

## Connected status

| Screen | File | Backend |
| --- | --- | --- |
| Landing, desktop | `web/01-landing-desktop.png` | Public page rendered. Plan amounts are not loaded because the testing key is absent. |
| Landing, tablet | `web/02-landing-tablet.png` | Same public page. |
| Landing, mobile layout | `web/03-landing-mobile.png` | Same public page. |
| Sign in | `web/04-login-desktop.png`, `web/05-login-mobile.png`, `web/22-login-tablet.png` | Form rendered. Sign-in cannot reach Supabase until the public key is configured. |
| Farmer registration | `web/06-farmer-register-desktop.png`, `web/07-farmer-register-mobile.png` | Form rendered. Account creation is blocked until the public key is configured. |
| Organisation registration | `web/08-org-register-desktop.png`, `web/09-org-register-tablet.png`, `web/16-org-register-mobile.png` | Form rendered. Submission is blocked until the public key is configured. |
| Terms | `web/10-terms-desktop.png`, `web/17-terms-mobile.png` | Public page. |
| Privacy | `web/11-privacy-desktop.png`, `web/18-privacy-tablet.png`, `web/20-privacy-mobile.png` | Public page. |
| Email confirmation | `web/12-verify-email-mobile.png`, `web/21-verify-email-desktop.png` | Public page. |
| Password reset without a recovery session | `web/13-reset-password-desktop.png` | Page rendered and rejected a missing recovery session. |
| Finish farmer registration | `web/14-farmer-complete-desktop.png` | Page rendered. Account creation is blocked until the public key is configured. |
| Protected-route redirect | `web/15-login-setup-required.png` | `/farmer` redirected to sign-in while configuration is missing. |
| Full landing page | `web/23-landing-full-desktop.png` | Public page, including plans and footer. |
| Plans and footer | `web/24-landing-plans-footer.png`, `web/25-landing-legal-links.png` | Public page. Terms, privacy, and email confirmation links are present. |
| Expo web sign-in | `mobile/01-expo-web-login-desktop.png`, `mobile/02-expo-web-login-mobile.png` | Existing Expo app rendered. Sign-in stays unavailable until the mobile public key is configured. This is not an Android device or iOS simulator capture. |

Farmer, lender, and platform screens exist in the application and are covered by local SQL and unit tests. They were not captured while signed in, because the testing publishable key is absent.
