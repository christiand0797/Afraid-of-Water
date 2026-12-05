# Pawsitive mobile

The iOS and Android apps are thin native shells around the same Pawsitive page
the Worker serves. Capacitor packages `../pupper/app.html` into each app, points
the API at the live Worker and moves HTTP onto the native stack so the
`capacitor://localhost` origin is not blocked by CORS.

- App ID: `com.christiand0797.pawsitive` (change it here and in both stores if
  you want a different one: `capacitor.config.ts`, then re-add the platforms or
  edit `android/app/build.gradle` and the iOS bundle identifier).
- API origin: `https://pawsitive.christiand0797.workers.dev`, override with
  `PAWS_API_ORIGIN` when preparing the web assets.
- Built web root: `www/` (generated, not committed).
- Store copy and privacy text: `store/`.

## Build

Requirements: Node 22+, JDK 21 and the Android SDK for Android; macOS with
Xcode 26+ for iOS. The web page must be current first:

```bash
cd pupper && python3 build.py && cd ../mobile
npm ci
npm run sync:android      # or sync:ios
```

Outputs:

- Android: `android/app/build/outputs/bundle/release/app-release.aab`
  (unsigned unless signing variables are set) and
  `android/app/build/outputs/apk/debug/app-debug.apk`.
- iOS: `ios/App/build/Pawsitive.xcarchive` (unsigned unless Xcode signing is
  configured). Export a signed `.ipa` from Xcode Organizer or with an
  `ExportOptions.plist`.

Handy commands:

```bash
npm run build:android       # release AAB
npm run build:android:debug # installable debug APK
npm run build:ios           # unsigned Release archive (macOS only)
npm run assets              # regenerate icons/splashes after changing assets/
```

## Signing

### Android upload key

Create the upload key once and keep it (and its passwords) backed up. Losing it
means you cannot update the app unless Play App Signing can reset it.

```bash
keytool -genkeypair -v -keystore pawsitive-upload.keystore \
  -alias pawsitive -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=Pawsitive"
```

Then export the four variables before building, or add them as GitHub Actions
secrets for the workflow:

| Variable | Secret |
| --- | --- |
| `PAWS_ANDROID_KEYSTORE` (absolute path) | `ANDROID_KEYSTORE_BASE64` |
| `PAWS_ANDROID_KEYSTORE_PASSWORD` | `ANDROID_KEYSTORE_PASSWORD` |
| `PAWS_ANDROID_KEY_ALIAS` | `ANDROID_KEY_ALIAS` |
| `PAWS_ANDROID_KEY_PASSWORD` | `ANDROID_KEY_PASSWORD` |

The base64 secret is the keystore file: `base64 -w0 pawsitive-upload.keystore`.
The Gradle file only signs when all four values are present, so CI still builds
an unsigned bundle without them.

### iOS

Signing needs an Apple Developer account. Open `ios/App/App.xcworkspace` in
Xcode, choose the App target, set your Team, and let Xcode create the
certificate and provisioning profile. Archive with Product → Archive, then
Distribute App → App Store Connect.

## CI

`.github/workflows/mobile.yml` builds both platforms on every push to
`pupper-daily` that touches the mobile project (or manually via
workflow_dispatch) and uploads:

- `pawsitive-android`: release `.aab` (signed when the four secrets above are
  set) and a debug `.apk`.
- `pawsitive-ios-unsigned`: an unsigned `.xcarchive` zip. Signing an IPA in CI
  needs the Apple certificate, provisioning profile and team ID as secrets; it
  is simpler to archive locally or use Xcode Cloud until those exist.

## Submitting

1. Create the app in App Store Connect and Play Console with the ID above.
2. Fill the listings from `store/listing.md`; host `store/privacy.md` publicly
   (the listing uses the GitHub URL) and point both stores at it.
3. Phone screenshots: run the app on a device or simulator. App Store needs a
   6.9-inch iPhone set; Play needs at least two phone screenshots and the
   feature graphic in `store/`.
4. Android: Play Console → Testing → Internal testing → upload the `.aab`.
   New personal Play accounts must run a closed test with 12 testers for 14
   days before production.
5. iOS: upload the signed build with Xcode Organizer or Transporter, answer the
   export-compliance questions (the app only uses standard HTTPS, and
   `ITSAppUsesNonExemptEncryption` is already false), then submit for review.

## Native behaviour

- The page runs from the packaged `www/`, so it opens offline; account sync,
  login and weather use the network when available.
- Web Push (the reminders card) is a browser feature and does not work in the
  native shells. The app still works; only background push is unavailable.
- External links (Instagram, Snapchat, WhatsApp, calendar files) open in the
  system browser so the app is never trapped inside a WebView.
- The Android back button returns to Home before minimising the app.
