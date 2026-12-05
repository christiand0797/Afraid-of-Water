# Pawsitive 1.0.0

The first iOS and Android builds of the Pawsitive app. Both packages run the
same page as <https://pawsitive.christiand0797.workers.dev> and use the same
Worker account API.

## Android

- `pawsitive-1.0.0-release.aab` — signed release bundle for Play Console
  (package `com.christiand0797.pawsitive`, version 1.0.0, version code 1,
  minSdk 24, targetSdk 36). Upload it in Play Console → Testing → Internal
  testing.
- `pawsitive-1.0.0-universal.apk` — the same build as one installable APK,
  signed with the upload key (`CN=Pawsitive`, APK Signature Scheme v2 and v3),
  for sideloading on a test phone. Enable "install unknown apps" for the
  browser or file manager first.
- `pawsitive-1.0.0-debug.apk` — debug build with WebView devtools enabled.

## iOS

`Pawsitive-1.0.0-unsigned.xcarchive.zip` is an unsigned Xcode archive (bundle
`com.christiand0797.pawsitive`, 1.0.0 build 1, iOS 15 or later, iPhone-only).
It proves the project archives, but it cannot be uploaded to App Store Connect
as it is: an App Store IPA needs an Apple Developer team, certificate and
provisioning profile. On a Mac signed into Xcode:

```bash
cd mobile
APPLE_TEAM_ID=YOURTEAMID npm run ios:export
```

That writes `ios/App/build/ipa/Pawsitive.ipa`, which can be uploaded with
Transporter or Xcode Organizer.

## Verify

`SHA256SUMS` holds the SHA-256 digest of each file:

```bash
sha256sum -c SHA256SUMS
```

Web Push is a browser feature and does not run inside the native shells; the
apps hide the push controls and keep reminders inside the app. Store copy,
privacy text, screenshots and submission steps are in `mobile/store/` and
`mobile/README.md`.
