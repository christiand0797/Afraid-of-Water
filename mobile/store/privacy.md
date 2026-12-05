# Pawsitive privacy policy

Last updated: 5 December 2026

Pawsitive is a small pet-and-planner app. This page explains what it stores and
why. There is no advertising, no analytics and no tracking across other apps or
websites.

## What is stored

- **Account:** a username and a password that is hashed before it ever leaves
  the phone (and hashed again on the server). The plain password is never
  stored.
- **App data:** the pet, tasks, habits, calendar events, medication and cycle
  entries, streaks, styles and settings you enter. This is kept on your phone
  and, when you are signed in, synced to your account so another phone can see
  it.
- **Push subscription:** if you turn on reminders in the web app, the browser's
  push endpoint and encryption keys are stored so the server can send those
  reminders. The native app does not use this.
- **Weather location:** if you tap "Use my location", the app asks the weather
  service for your local forecast. The coordinates are used for that request and
  are not stored on the server.

## Where it goes

Account and app data are stored in Cloudflare D1 for the Pawsitive Worker at
`pawsitive.christiand0797.workers.dev`. Weather requests go to Open-Meteo.
Nothing is sold or shared with advertisers.

## Your choices

- **Delete account:** Me → Delete my account and data removes the account, the
  synced state, reminder schedule and push subscriptions.
- **Sign out:** removes the session token from the device.
- **Local only:** you can use the app signed out; data then stays on the phone.

## Children

Pawsitive is not directed at children under 13 and does not knowingly collect
their data.

## Contact

Questions or deletion requests: open an issue at
https://github.com/christiand0797/Afraid-of-Water/issues or email the address on
the store listing.
