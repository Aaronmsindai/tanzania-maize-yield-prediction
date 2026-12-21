# iOS release preparation

The iOS bundle identifier is `com.agricreditpro.mobile`. The mobile source is the existing Expo application. Do not create a separate iOS application.

## Requirements

- macOS with Xcode and the iOS SDK.
- Xcode command-line tools.
- CocoaPods if the generated native project requires them.
- An iPhone simulator for local launch testing.
- An Apple Developer account for a physical device, TestFlight, or App Store distribution.

The current Linux environment has no macOS, Xcode, or iOS SDK. An iOS build has not succeeded here.

## Configuration already in the Expo project

- App name, icon, and splash configuration.
- Camera, photo library, and location permission descriptions.
- Bundle identifier.
- URL scheme `agricreditpro` for password-recovery redirects.
- Secure session storage through Expo SecureStore.

## Later distribution

Do not submit to TestFlight or the App Store without explicit approval. Signing certificates, provisioning profiles, and Apple credentials stay with the account owner and must not be committed or pasted into chat.

Privacy declarations must describe account data, farm records, documents, location used for field visits, and notifications. They must not claim that a yield estimate is a repayment probability.
