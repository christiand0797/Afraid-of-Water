# Pawsitive privacy policy

Last updated: 5 December 2026

Pawsitive is a small pet-and-planner app. This page explains what it stores and
why. There is no advertising, no analytics and no tracking across other apps or
websites.

## What is stored

- **Account:** a username and a password that is hashed before it ever leaves
  the phone (and hashed again on the server). The plain password is never
  stored. An account is required to use the app.
- **App data:** the pet, tasks, habits, calendar events, medication and cycle
  entries, streaks, styles and settings you enter. This is kept on your phone
  and synced to your account so another phone can see it.
- **Push subscription:** in the web app, if you turn on reminders, the browser's
  push endpoint and encryption keys are stored so the server can send those
  reminders. The iOS and Android apps do not use Web Push and do not ask for
  notification permission.
- **Weather location:** if you tap "Use my location", the app asks Open-Meteo
  for your local forecast using those coordinates. The coordinates are not
  stored on the server.

## Where it goes

Account and app data are stored in Cloudflare D1 for the Pawsitive Worker at
`pawsitive.christiand0797.workers.dev`. Weather requests go directly to
Open-Meteo. Nothing is sold or shared with advertisers.

## Your choices

- **Delete account:** Me → Delete my account and data removes the account, the
  synced state, reminder schedule and push subscriptions.
- **Sign out:** removes the session token from the device.
- **On-device copy:** app data stays in the phone's app storage as well; deleting
  the app removes that copy.

## Children

Pawsitive is not directed at children under 13 and does not knowingly collect
their data.

## Health information

Medication and cycle entries are stored only to show your own reminders and
predictions. Pawsitive is not a medical device, does not diagnose anything, and
does not give medical advice. It is not intended for emergency use.

## Contact

Questions or deletion requests: open an issue at
https://github.com/christiand0797/Afraid-of-Water/issues or use the support
contact shown on the App Store or Google Play listing.
