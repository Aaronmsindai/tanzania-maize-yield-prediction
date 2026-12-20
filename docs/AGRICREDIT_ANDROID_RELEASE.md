# Android release preparation

The Android application ID is `com.agricreditpro.mobile`. The current Linux build environment can compile an APK and AAB. Those artefacts are signed with the Android debug certificate unless owner-controlled release credentials are supplied.

## Owner-controlled signing

Set these environment variables only on the owner machine. Do not commit the keystore or passwords.

- `AGRICREDIT_RELEASE_STORE_FILE`
- `AGRICREDIT_RELEASE_STORE_PASSWORD`
- `AGRICREDIT_RELEASE_KEY_ALIAS`
- `AGRICREDIT_RELEASE_KEY_PASSWORD`

If any value is missing, the release build falls back to debug signing. A debug-signed package is not a production release.

## Mac setup

This repository's current agent environment is Linux and cannot see a development Mac. On the Mac:

1. Install Android Studio.
2. Install the Android SDK, platform tools, and a current build-tools package.
3. Accept SDK licences.
4. Install an emulator system image, or attach a physical device.
5. Confirm `adb devices` lists the device or emulator.
6. Confirm hardware acceleration is available for the emulator.
7. Open `mobile/` and supply `mobile/.env` with the AgriCredit Pro Testing public URL and anon key.
8. Build with the existing Expo Android project. Do not create a second Android application.

## Play preparation

Do not upload to Google Play without explicit approval. Before any later upload, confirm the production application ID, version code, release notes, privacy declarations, and owner-controlled signing.
