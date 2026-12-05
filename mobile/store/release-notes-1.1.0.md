# Pawsitive 1.1.0

The second iOS and Android build of Pawsitive. Both packages run the same page as
<https://pawsitive.christiand0797.workers.dev> and use the same Worker account
API.

## What's new

- **Work tab:** every job in one week view, clock in and out, tips, hours and
  earnings since the last payday, a paycheck log and a CSV export.
- **Money:** savings goals and a hide-amounts switch.
- **Inbox helper (when enabled):** read-only Gmail/Outlook sorting into people,
  work, bills, orders and more.
- **More to do:** daily affirmations, surprise flowers and treats, animated
  places, live weather in the pet's world and a steerable catch game.
- **Security:** change password, log out on every device, optional app-lock PIN
  and optional two-step sign-in with an authenticator app.

Bank linking ships in this build too, but it and the inbox helper only appear
once they are switched on for the app, so every account can use everything else
listed here on day one.

## Android

- `pawsitive-1.1.0-release.aab` — signed release bundle for Play Console
  (package `com.christiand0797.pawsitive`, version 1.1.0, version code 2,
  minSdk 24, targetSdk 36). Upload it in Play Console → Testing → Internal
  testing. Later CI builds stamp the version code from the workflow run number
  (10 + run), so every upload is newer than this one.
- `pawsitive-1.1.0-universal.apk` — the same build as one installable APK,
  signed with the upload key (`CN=Pawsitive`, APK Signature Scheme v2 and v3),
  for sideloading on a test phone. Enable "install unknown apps" for the
  browser or file manager first.
- `pawsitive-1.1.0-debug.apk` — debug build with WebView devtools enabled.

## iOS

`Pawsitive-1.1.0-unsigned.xcarchive.zip` is an unsigned Xcode archive (bundle
`com.christiand0797.pawsitive`, version 1.1.0, iOS 15 or later, iPhone-only).
CI stamps its build number as 10 + the workflow run number, so it is always
newer than the 1.0.0 build and newer than any earlier archive. It proves the project archives, but it cannot be
uploaded to App Store Connect as it is: an App Store IPA needs an Apple
Developer team, certificate and provisioning profile. On a Mac signed into
Xcode:

```bash
cd mobile
APPLE_TEAM_ID=YOURTEAMID npm run ios:export
```

That writes `ios/App/build/ipa/Pawsitive.ipa`, which can be uploaded with
Transporter or Xcode Organizer.

## Native notes

- Web Push is a browser feature and does not run inside the native shells. The
  apps hide the push controls (including the Work reminder switch) and keep
  reminders inside the app.
- Bank linking needs a bank sign-in window that a phone app cannot show, so the
  native build explains that it is web-only instead of offering a button that
  cannot work. Existing linked banks still show their balances.
- Connecting Gmail or Outlook opens the system browser; the app refreshes the
  inbox when you come back.
- The two-step sign-in screen hands the `otpauth://` link to the system, so the
  authenticator app opens directly.

## Verify

`SHA256SUMS` holds the SHA-256 digest of each file:

```bash
sha256sum -c SHA256SUMS
```

Store copy, privacy text, screenshots and submission steps are in
`mobile/store/` and `mobile/README.md`.
