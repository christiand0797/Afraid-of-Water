// Pupper Daily — sends due reminders as push notifications.
// Set this file's schedule to run every minute (or the shortest interval your plan allows).
// Learn more: https://docs.val.town/vals/cron/
import { sqlite } from "https://esm.town/v/std/sqlite/main.ts";
import { init, sendTo } from "./main.ts";

export default async function (interval: Interval) {
  await init();
  const now = Date.now();
  // If the job runs less often than once a minute, send things up to half an interval early so they land closer to on time.
  const gap = interval.lastRunAt ? Math.min(30 * 60_000, now - new Date(interval.lastRunAt).getTime()) : 60_000;
  const until = now + Math.max(0, gap / 2 - 30_000);
  const due = await sqlite.execute({
    sql: "SELECT ukey, id, title, body FROM pup_sched WHERE sent = 0 AND at <= ? AND at > ? ORDER BY at LIMIT 300",
    args: [until, now - 6 * 3600_000],
  });
  for (const r of due.rows) {
    await sqlite.execute({ sql: "UPDATE pup_sched SET sent = 1 WHERE ukey = ? AND id = ?", args: [r.ukey, r.id] });
    await sendTo(String(r.ukey), { title: r.title, body: r.body, tag: r.id, url: "/" });
  }
  console.log(`Pupper: sent ${due.rows.length} reminder(s)`);
}
