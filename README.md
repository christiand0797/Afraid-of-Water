# Pupper Daily

A puppy-themed life organizer (tasks, habits, calendar, medication and cycle tracking) that runs as a Home Screen app with real push notifications.

This branch holds the code. It runs on Val Town: the app server is `pupper/main.ts`, and `pupper/reminders.ts` sends due reminders as Web Push notifications every minute.

## Set up on Val Town

1. Create a new val. Add an **HTTP** file named `main.ts` with:
   ```ts
   export { default } from "https://raw.githubusercontent.com/christiand0797/Afraid-of-Water/pupper-daily/pupper/main.ts";
   ```
2. Add a **Cron** file named `reminders.ts` with:
   ```ts
   export { default } from "https://raw.githubusercontent.com/christiand0797/Afraid-of-Water/pupper-daily/pupper/reminders.ts";
   ```
   Set its schedule to every minute (or the shortest your plan allows).
3. Open the HTTP file's URL. That's the app.

Optional: set an env var `VAPID_SUBJECT` to `mailto:you@example.com`.
