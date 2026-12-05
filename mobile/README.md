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

The iOS target is iPhone only (`TARGETED_DEVICE_FAMILY = 1`); Android is a
single phone/tablet app. Requirements: Node 22+, JDK 21 and the Android SDK for
Android; macOS with Xcode 26+ for iOS. The web page must be current first:

```bash
cd pupper && python3 build.py && cd ../mobile
npm ci
npm run sync:android      # or sync:ios
```

Outputs:

- Android: `android/app/build/outputs/bundle/release/app-release.aab`
  (signed when the four signing variables are set) and
  `android/app/build/outputs/apk/debug/app-debug.apk`.
- iOS: `ios/App/build/Pawsitive.xcarchive` from `build:ios` is an unsigned
  verification archive. The App Store IPA comes from `npm run ios:export` on a
  Mac signed into Xcode with a team.

Current local handoff copies (gitignored, on this machine):

- `dist/pawsitive-1.1.0-release.aab` — signed with the upload key, the file to
  upload to Play Console.
- `dist/pawsitive-1.1.0-universal.apk` — installable single APK generated from
  that bundle with bundletool, for direct device testing.
- `dist/pawsitive-1.1.0-debug.apk` — debug build with devtools enabled. It
  shares version code 2 with the release build, so uninstall any installed
  copy before switching between them.
- `dist/Pawsitive-1.1.0-unsigned.xcarchive.zip` — CI verification archive;
  it has no signing identity and is not uploadable by itself. On a Mac run
  `npm run ios:export` to archive with your team and produce the IPA.
- `dist/SHA256SUMS` — SHA-256 for all five handoff files.

The same five files are attached to the
[v1.1.0 release](https://github.com/christiand0797/Afraid-of-Water/releases/tag/v1.1.0),
so they can be downloaded without this machine.

Handy commands:

```bash
npm run build:android       # release AAB
npm run build:android:debug # installable debug APK
npm run build:universal     # signed single APK from the release AAB
npm run build:ios           # unsigned Release archive (macOS only)
npm run check:versions      # package.json, Android and iOS versions must agree
npm run assets              # regenerate icons/splashes after changing assets/
```

### Versions

One marketing version lives in three places and they must match:
`package.json`, `def appVersionName` in `android/app/build.gradle`, and
`MARKETING_VERSION` in `ios/App/App.xcodeproj/project.pbxproj`.
`npm run check:versions` (run by CI before both builds) fails if they drift or
if `store/release-notes-<version>.md` is missing.

The build number is monotonic and separate: CI uses `10 + GITHUB_RUN_NUMBER`
for both `versionCode` and `CURRENT_PROJECT_VERSION`, so every store upload is
newer than the last. A local release build defaults to version code 2; set
`PAWS_VERSION_CODE` to override it. Bump the marketing version for a release,
never the build number by hand.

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

### Universal APK

`npm run build:universal` turns the signed release bundle into one
installable APK for a test phone. Download bundletool once, then pass the same
four signing variables to the script:

```bash
curl -L -o /tmp/bundletool.jar \
  https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar
BUNDLETOOL_JAR=/tmp/bundletool.jar \
PAWS_ANDROID_KEYSTORE=$PWD/signing/pawsitive-upload.keystore \
PAWS_ANDROID_KEYSTORE_PASSWORD=... \
PAWS_ANDROID_KEY_ALIAS=pawsitive \
PAWS_ANDROID_KEY_PASSWORD=... \
npm run build:universal
```

It writes `dist/pawsitive-<version>-universal.apk`, signs it with the upload key
and prints the signer certificate. Use the AAB for Play; this APK is only for
sideloading.

### iOS

Signing needs an Apple Developer account. Open `ios/App/App.xcodeproj` in
Xcode (the project uses Swift Package Manager, so there is no workspace or
Podfile), choose the App target, set your Team, and let Xcode create the
certificate and provisioning profile. Archive with Product → Archive, then
Distribute App → App Store Connect. The CI archive is unsigned on purpose:
Apple certificates and provisioning profiles should never be committed.

On a signed-in Mac, one command archives with your team and exports an IPA:

```bash
APPLE_TEAM_ID=ABCDE12345 npm run ios:export
```

That writes `ios/App/build/ipa/Pawsitive.ipa` and uses `ExportOptions.plist`
(`app-store-connect`). Upload it with Transporter or Xcode Organizer.

## CI

`.github/workflows/mobile.yml` builds both platforms on every push to
`pupper-daily` that touches the mobile project (or manually via
workflow_dispatch) and uploads:

- `pawsitive-android`: release `.aab` (signed when the four secrets above are
  set) and a debug `.apk`.
- `pawsitive-ios-unsigned`: an unsigned `.xcarchive` zip. Signing an IPA in CI
  needs the Apple certificate, provisioning profile and team ID as secrets; it
  is simpler to archive locally or use Xcode Cloud until those exist.

## Releasing

The store binaries are attached to a GitHub release. The current one was
created from the verified `dist/` files:

```bash
gh release create v1.1.0 --verify-tag --latest \
  --title "Pawsitive 1.1.0 — iOS and Android builds" \
  --notes-file store/release-notes-1.1.0.md \
  dist/pawsitive-1.1.0-release.aab dist/pawsitive-1.1.0-universal.apk \
  dist/pawsitive-1.1.0-debug.apk dist/Pawsitive-1.1.0-unsigned.xcarchive.zip \
  dist/SHA256SUMS
```

## Submitting

1. Create the app in App Store Connect and Play Console with the ID above.
2. Fill the listings from `store/listing.md`; host `store/privacy.md` publicly
   (the listing uses the GitHub URL) and point both stores at it.
3. Screenshots: `store/screenshots/appstore-6.3/` has the three 1206×2622
   PNGs App Store Connect now requires (Home, Work and Money on an iPhone with
   Dynamic Island, medium display); `store/screenshots/appstore-6.9/` has
   1290×2796 copies for the optional large-display slot; `store/screenshots/play/`
   has 1080×1920 (9:16) copies for Play, alongside
   `store/play-feature-1024x500.png`. They were captured from the packaged
   native page at 402×874, 430×932 and 360×640 points with invented data, so
   no account details appear; recapture on a device if you want a real status
   bar.
4. Android: Play Console → Testing → Internal testing → upload the `.aab`.
   New personal Play accounts must run a closed test with 12 testers for 14
   days before production.
5. iOS: upload the signed build with Xcode Organizer or Transporter, answer the
   export-compliance questions (the app only uses standard HTTPS, and
   `ITSAppUsesNonExemptEncryption` is already false), then submit for review.

## Native behaviour

- The page runs from the packaged `www/`, so it opens offline; account sync,
  login and weather use the network when available. The packaged page sets
  `window.__PAWS_API__` to the live Worker and routes `/api` through the
  native HTTP bridge, so the WebView origin does not need CORS headers.
- Web Push is a browser feature and does not work in the native shells, so
  the packaged page removes the push controls (`morning push`, the Me
  reminders card, the streak reminder time, the Work reminder switch),
  rewrites the Calendar, Health and Money copy to in-app reminders, and does
  not register `/sw.js`. Background notifications are unavailable on
  iOS/Android for now.
- Bank linking is web-only: Plaid's Link window and bank OAuth cannot complete
  inside an app WebView, so the native build shows an explanation instead of a
  button that cannot work. Already-linked banks still show balances.
- Connecting Gmail or Outlook opens the system browser; when you return, the
  app refreshes the inbox. The connection is read-only.
- External links (Instagram, Snapchat, WhatsApp, calendar files) open in the
  system browser; `sms:`, `tel:`, `mailto:` and `otpauth://` links go through
  the official App Launcher plugin, so two-step sign-in can hand its key to an
  authenticator app and the app is never trapped inside a WebView.
- The Android back button returns to Home before minimising the app.
