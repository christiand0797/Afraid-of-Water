# Store listing copy

## Shared

- **Name:** Pawsitive
- **Bundle / application ID:** `com.christiand0797.pawsitive`
- **Primary category:** Lifestyle
- **Secondary category:** Productivity
- **Support URL:** https://github.com/christiand0797/Afraid-of-Water/issues
- **Privacy policy URL:** https://github.com/christiand0797/Afraid-of-Water/blob/4024285fa87cc3c1561a83575b1d73bda3460a6f/mobile/store/privacy.md
  (pinned to the source commit so the policy cannot change under the listing;
  update this URL if the policy changes)
- **Copyright:** © 2026 Christian D.
- **Screenshots:** Home, Work and Money in `screenshots/appstore-6.3/`
  (1206×2622, the required iPhone with Dynamic Island, medium display set),
  optional `screenshots/appstore-6.9/` (1290×2796, large display); 9:16 Play
  copies in `screenshots/play/` (1080×1920). The App Store target is iPhone
  only; Play needs at least two phone screenshots plus the feature graphic
  below.

## What's new (1.1.0)

Paste into App Store Connect → What's New and Play Console → What's new:

> A Work tab for every job: your week at a glance, clock in and out, tips,
> hours and paydays, and a paycheck log.
> Savings goals and a hide-amounts switch in Money.
> Daily affirmations, surprise treats, animated places, live weather and a catch
> game you can steer.
> Security: change your password, log out on every device, an optional app-lock
> PIN and optional two-step sign-in.

Bank linking and the read-only Gmail/Outlook inbox helper ship in this build
but only appear once they are switched on for the app, so the notes above list
only what every account sees.

## App Store

- **Subtitle (26):** A puppy that cares for you
- **Promotional text (170):** Your pocket puppy grows while you tick off the
  small things that keep you going. Feed them by feeding yourself, play toys,
  keep streaks and let them nap while you focus.
- **Keywords (100):** pet,selfcare,habits,tasks,adhd,streak,calendar,medication,cycle,mood,reminders,puppy,work,pay,budget
- **Description:**

> Pawsitive is a tiny puppy who lives on your phone and grows by helping you
> take care of yourself.
>
> Feed them by logging a meal. Keep their happy meter up with water, meds,
> habits and the small wins. Play catch or pick a toy from the toy box. Let them
> nap while you focus, and they will keep you company through the day.
>
> - A pet that reacts to your real day
> - Tasks, habits and a calendar in one place
> - A Work tab for every job: weekly schedule, clock in and out, tips, hours
>   and paydays, with a paycheck log
> - Bills, budgets, who-owes-who and savings goals that fill up
> - Medication and cycle tracking
> - Streaks for the friends you keep meaning to text
> - 20 themes, animated colours, outfits and a room to decorate
> - Account sync so your pet follows you to another phone
> - Optional app lock PIN and two-step sign-in
>
> Pawsitive is gentle on purpose. Miss a day and nothing is lost; your puppy is
> just happy you came back.
>
> Pawsitive is not a medical device and does not replace professional care.

- **Age rating:** 4+ (no objectionable content, no ads, no purchases)
- **App privacy answers:** Data linked to the user, not used for tracking:
  Identifiers → User ID (the username); User Content → planner, tasks,
  habits, pet, style, jobs, shifts and hours; Health & Fitness → medication
  and cycle entries;   Financial Info → bills, budgets, savings and, only when a
  bank is linked, balances and transactions; Contacts → only the people you
  import from a file: name, handle, birthday and, when present in the file,
  phone and email; Emails → sender, subject and a
  short preview, only when Gmail or Outlook is connected; Location → coarse,
  only when "Use my location" is tapped and sent to Open-Meteo to return the
  forecast. Not used for tracking. Data is encrypted in transit and can be
  deleted in Me → Delete my account and data; a bank or inbox can be
  disconnected on its own.
- **Review notes:** An account is required to enter the app (create one on the
  first screen with any unused username and an 8+ character password). The
  native build has no phone notifications; its reminder controls are hidden
  and the copy says reminders appear inside the app. Weather asks for location
  only when tapped. Two-step sign-in and the app-lock PIN are optional and off
  by default. Bank linking is invite-only (Plaid's developer terms) and is not
  offered inside the native build; email sorting needs Gmail/Outlook to be
  configured on the server and is read-only.

## Google Play

- **Short description (54):** A pocket puppy that grows while you care for yourself.
- **Full description:** same as the App Store description, with the toy box,
  themes and account sync bullets.
- **App category:** Lifestyle
- **Tags:** Self care, Habit tracker, Virtual pet
- **Content rating:** Everyone
- **Data safety:** Account username and app content (planner, tasks, jobs and
  hours, money and health entries, and the friends you import) are collected,
  encrypted in transit, and deletable in app. If a bank is linked, read-only
  balances and transactions are stored; if Gmail or Outlook is connected,
  sender, subject and a short preview of the last 30 days are stored. Both are
  optional and removable in the app. Contacts are only what you import from a
  file (name, handle, birthday, optional phone/email) and are never read from
  the device address book. Optional approximate location is sent to Open-Meteo only when
  weather is used, to return a forecast. No data is sold, used for ads, or used
  for tracking.
- **Health apps declaration:** Pawsitive tracks medication and menstrual-cycle
  entries for the user's own planning. It is not a medical device, does not
  diagnose, and does not provide medical advice.
- **Ads:** none. **In-app purchases:** none.
- **Graphics:** 512×512 32-bit icon (`store/play-icon-512.png`), 1024×500
  feature graphic (`store/play-feature-1024x500.png`), at least 2 phone
  screenshots from `screenshots/play/`.
- **Release:** internal testing → closed testing (12 testers for 14 days on new
  personal accounts) → production.

## Console checklist

### App Store Connect

- **Age rating:** 4+. No objectionable content, ads, purchases, user-generated
  content or unrestricted web access.
- **Export compliance:** `ITSAppUsesNonExemptEncryption` is `false`; the app
  uses only standard HTTPS.
- **Pricing:** free, no in-app purchases, no subscriptions.
- **App Review Information:** sign-in is required, so create a review account
  in the app (any unused username and an 8+ character password) and put those
  credentials in the review notes. Note that the native build has no phone
  notifications and that bank linking is web-only.
- **Privacy:** paste the App privacy answers above; link the pinned policy URL.

### Play Console

- **Content rating questionnaire:** no violence, sexuality, language, drugs,
  gambling or user interaction features; "Everyone".
- **Data safety:** paste the section above (account, app content, optional
  contacts, optional financial info, optional email, optional approximate
  location).
- **Health apps declaration:** the health section above.
- **App access:** sign-in required; provide the same review account and note
  that all features are reachable without a bank or inbox connection.
- **Ads / purchases:** none.

## Reviewer notes

- Sign in is required: the app opens on a create-account screen and stores a
  session on the device. There is no guest mode.
- Everything is also cached on the phone; sync happens when signed in.
- Weather asks for location only when "Use my location" is tapped. The web
  build uses Web Push; the native build has no phone notifications, hides the
  push controls and shows reminders inside the app instead.
