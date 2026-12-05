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
  entries, bills, budgets, savings goals, jobs, work shifts and hours, streaks, styles and settings you enter. This is kept on your phone
  and synced to your account so another phone can see it.
- **Friends and streaks (optional):** if you import a contacts file (CSV or
  vCard), Pawsitive keeps the name, handle and birthday from that file, plus a
  phone number or email if the file contains one, so it can show streaks,
  birthdays and reminder links. The app does not read your phone's address book
  on its own; only a file you pick is imported, and you can delete any friend
  in the app.
- **Push subscription:** in the web app, if you turn on reminders, the browser's
  push endpoint and encryption keys are stored so the server can send those
  reminders. The iOS and Android apps do not use Web Push and do not ask for
  notification permission.
- **Weather location:** if you tap "Use my location", the app asks Open-Meteo
  for your local forecast using those coordinates. The coordinates are not
  stored on the server.

- **Bank accounts (optional):** if you choose to link a bank, the connection
  is made through Plaid. Your bank login goes only to your bank through Plaid's
  window; Pawsitive never sees it. The server stores an encrypted Plaid access
  key and read-only account names, balances and transactions to show your
  spending. You can unlink a bank at any time, which removes that data and
  revokes the access key with Plaid. Plaid's own privacy policy:
  https://plaid.com/legal/#end-user-privacy-policy
- **Email (optional):** if you connect Gmail or Outlook, Pawsitive keeps an
  encrypted read-only token and the last 30 days of sender, subject, a short
  preview and a simple category for the sorted inbox. It cannot send, delete or
  change mail. Disconnecting removes that mail and token, and revokes the Gmail
  access.
- **Two-step sign-in (optional):** an authenticator secret, encrypted at rest,
  used only to check the 6-digit codes you type.
- **App lock PIN (optional):** stored only on your phone, as a salted hash.

## Where it goes

Account and app data are stored in Cloudflare D1 for the Pawsitive Worker at
`pawsitive.christiand0797.workers.dev`. Weather requests go directly to
Open-Meteo. Nothing is sold or shared with advertisers.

## Your choices

- **Delete account:** Me → Delete my account and data removes the account, the
  synced state, reminder schedule, push subscriptions, any linked bank data and
  any connected email data.
- **Log out on all devices:** Me → Privacy & security ends every session.
- **Unlink a bank or disconnect email:** removes that data from Pawsitive and
  revokes the access token with Plaid or the mail provider.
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
