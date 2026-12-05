# Pawsitive

A puppy-themed life organizer (tasks, habits, calendar, medication and cycle tracking, streaks) that installs to the iPhone Home Screen with real push notifications.

Live at https://pawsitive.christiand0797.workers.dev (Cloudflare Worker `pawsitive`, D1 database `pawsitive`, Workers AI binding, cron every minute).

iOS and Android builds: https://github.com/christiand0797/Afraid-of-Water/releases/tag/v1.1.0 (signed Android bundle and APK, plus an unsigned iOS archive). 1.1 adds the Work tab (jobs, shifts, hours, paydays), savings goals, an optional read-only inbox and optional bank linking.

- `pupper/app.html`: the app page the Worker serves (built from `index.html` + `mod2.js` by `build.py`). Pushing a new app.html updates the live app within about 5 minutes.
- `pupper/cloudflare/worker.js`: server, sync, Web Push, reminder cron. Changes here must be deployed in the Cloudflare dashboard.
- `pupper/main.ts`, `pupper/reminders.ts`: older Val Town version (Val Town shuts down Jan 10, 2027).
- `mobile/`: Capacitor iOS and Android builds of the same page, plus store copy and icons. See `mobile/README.md` for build, signing and submission steps.
