// Pupper Daily — app server. Serves the installable app and handles sync, push subscriptions and reminder schedules.
// Learn more: https://docs.val.town/vals/http/
import { Hono } from "npm:hono@4.6.14";
import webpush from "npm:web-push@3.6.7";
import { sqlite } from "https://esm.town/v/std/sqlite/main.ts";
import { APP_HTML, ICON_180, ICON_192, ICON_512 } from "./assets.ts";

let ready: Promise<unknown> | null = null;
export function init() {
  return ready ??= sqlite.batch([
    "CREATE TABLE IF NOT EXISTS pup_kv (k TEXT PRIMARY KEY, v TEXT)",
    "CREATE TABLE IF NOT EXISTS pup_users (ukey TEXT PRIMARY KEY, state TEXT, ts INTEGER)",
    "CREATE TABLE IF NOT EXISTS pup_subs (endpoint TEXT PRIMARY KEY, ukey TEXT, sub TEXT, created INTEGER)",
    "CREATE TABLE IF NOT EXISTS pup_sched (ukey TEXT, id TEXT, at INTEGER, title TEXT, body TEXT, sent INTEGER DEFAULT 0, PRIMARY KEY (ukey, id))",
    "CREATE TABLE IF NOT EXISTS pup_ics (id TEXT PRIMARY KEY, name TEXT, body TEXT, created INTEGER)",
  ]);
}

// VAPID keys are created once and kept in the database, so there is nothing to configure.
export async function vapid(): Promise<{ publicKey: string; privateKey: string }> {
  await init();
  const read = async () => {
    const r = await sqlite.execute({ sql: "SELECT v FROM pup_kv WHERE k = 'vapid'", args: [] });
    return r.rows[0] ? JSON.parse(String(r.rows[0].v)) : null;
  };
  let keys = await read();
  if (!keys) {
    await sqlite.execute({ sql: "INSERT OR IGNORE INTO pup_kv (k, v) VALUES ('vapid', ?)", args: [JSON.stringify(webpush.generateVAPIDKeys())] });
    keys = await read();
  }
  // Apple requires a contact URL or email. Use VAPID_SUBJECT if set, otherwise this app's own address (saved on first visit).
  const site = await sqlite.execute({ sql: "SELECT v FROM pup_kv WHERE k = 'origin'", args: [] });
  const saved = site.rows[0] ? String(site.rows[0].v) : "";
  const subject = Deno.env.get("VAPID_SUBJECT") || (saved.startsWith("https://") ? saved : "https://www.val.town");
  webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
  return keys;
}

export async function sendTo(ukey: string, payload: Record<string, unknown>) {
  await vapid();
  const subs = await sqlite.execute({ sql: "SELECT endpoint, sub FROM pup_subs WHERE ukey = ?", args: [ukey] });
  let sent = 0;
  for (const s of subs.rows) {
    try {
      await webpush.sendNotification(JSON.parse(String(s.sub)), JSON.stringify(payload), { TTL: 4 * 3600, urgency: "high" });
      sent++;
    } catch (e: any) {
      console.log("push failed", e?.statusCode, e?.body);
      if (e?.statusCode === 404 || e?.statusCode === 410) {
        await sqlite.execute({ sql: "DELETE FROM pup_subs WHERE endpoint = ?", args: [s.endpoint] });
      }
    }
  }
  return sent;
}

const okKey = (k: unknown): k is string => typeof k === "string" && /^[a-z0-9]{16,40}$/.test(k);

const MANIFEST = {
  name: "Pupper Daily",
  short_name: "Pupper",
  description: "A puppy that helps you take care of you.",
  start_url: "/",
  scope: "/",
  display: "standalone",
  background_color: "#fff8f1",
  theme_color: "#8fd3f4",
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

const SW = `
const C = 'pupper-v2';
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(['/', '/manifest.webmanifest', '/icon-192.png']))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/ics/')) return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('/'))));
});
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch { d = { title: 'Pupper', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Pupper', { body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag, data: { url: d.url || '/' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if ('focus' in c) return c.focus();
    return self.clients.openWindow(e.notification.data && e.notification.data.url || '/');
  }));
});`;

const png = (b64: string) =>
  new Response(Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)), {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" },
  });

const app = new Hono();

app.get("/", (c) => c.html(APP_HTML));
app.get("/manifest.webmanifest", () => new Response(JSON.stringify(MANIFEST), { headers: { "content-type": "application/manifest+json" } }));
app.get("/sw.js", () => new Response(SW, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } }));
app.get("/icon-192.png", () => png(ICON_192));
app.get("/icon-512.png", () => png(ICON_512));
app.get("/apple-touch-icon.png", () => png(ICON_180));
app.get("/favicon.ico", () => png(ICON_192));

app.get("/api/vapid", async (c) => {
  await init();
  await sqlite.execute({ sql: "INSERT OR REPLACE INTO pup_kv (k, v) VALUES ('origin', ?)", args: [new URL(c.req.url).origin] });
  return c.json({ key: (await vapid()).publicKey });
});

app.get("/api/state", async (c) => {
  const k = c.req.query("key");
  if (!okKey(k)) return c.json({ error: "bad key" }, 400);
  await init();
  const r = await sqlite.execute({ sql: "SELECT state, ts FROM pup_users WHERE ukey = ?", args: [k] });
  const row = r.rows[0];
  return c.json(row ? { state: JSON.parse(String(row.state)), ts: Number(row.ts) } : {});
});

app.post("/api/state", async (c) => {
  const b = await c.req.json();
  if (!okKey(b.key) || !b.state || typeof b.state !== "object") return c.json({ error: "bad request" }, 400);
  const json = JSON.stringify(b.state);
  if (json.length > 900_000) return c.json({ error: "too big" }, 413);
  await init();
  await sqlite.execute({
    sql: "INSERT INTO pup_users (ukey, state, ts) VALUES (?, ?, ?) ON CONFLICT(ukey) DO UPDATE SET state = excluded.state, ts = excluded.ts",
    args: [b.key, json, Number(b.state.ts) || Date.now()],
  });
  return c.json({ ok: true });
});

app.post("/api/subscribe", async (c) => {
  const b = await c.req.json();
  if (!okKey(b.key) || typeof b.sub?.endpoint !== "string") return c.json({ error: "bad request" }, 400);
  await init();
  await sqlite.execute({
    sql: "INSERT INTO pup_subs (endpoint, ukey, sub, created) VALUES (?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET ukey = excluded.ukey, sub = excluded.sub",
    args: [b.sub.endpoint, b.key, JSON.stringify(b.sub), Date.now()],
  });
  return c.json({ ok: true });
});

// The app sends its next 14 days of reminders; unsent ones are replaced, already-sent ones are kept so nothing repeats.
app.post("/api/schedule", async (c) => {
  const b = await c.req.json();
  if (!okKey(b.key) || !Array.isArray(b.items)) return c.json({ error: "bad request" }, 400);
  await init();
  const items = b.items.slice(0, 500).filter((i: any) => i && typeof i.id === "string" && Number.isFinite(i.at));
  await sqlite.batch([
    { sql: "DELETE FROM pup_sched WHERE ukey = ? AND sent = 0", args: [b.key] },
    { sql: "DELETE FROM pup_sched WHERE ukey = ? AND at < ?", args: [b.key, Date.now() - 7 * 864e5] },
    ...items.map((i: any) => ({
      sql: "INSERT OR IGNORE INTO pup_sched (ukey, id, at, title, body, sent) VALUES (?, ?, ?, ?, ?, 0)",
      args: [b.key, i.id.slice(0, 120), Math.round(i.at), String(i.title || "Pupper").slice(0, 120), String(i.body || "").slice(0, 240)],
    })),
  ]);
  return c.json({ ok: true, count: items.length });
});

app.post("/api/test", async (c) => {
  const b = await c.req.json();
  if (!okKey(b.key)) return c.json({ error: "bad key" }, 400);
  const sent = await sendTo(b.key, { title: String(b.title || "Pupper").slice(0, 100), body: String(b.body || "").slice(0, 200), tag: "test" });
  return c.json({ sent });
});

app.post("/api/steps", async (c) => {
  const b = await c.req.json();
  const task = String(b.task || "").slice(0, 200);
  if (!task) return c.json({ steps: [] });
  try {
    const { OpenAI } = await import("https://esm.town/v/std/openai");
    const openai = new OpenAI();
    const r = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_tokens: 250,
      messages: [
        { role: "system", content: "You help someone with ADHD and low energy get started on tasks. Reply with ONLY a JSON array of 3 to 6 strings: tiny, concrete, physical first steps, each under 10 words, each starting with a verb, gentle tone." },
        { role: "user", content: task },
      ],
    });
    const m = (r.choices[0]?.message?.content || "").match(/\[[\s\S]*\]/);
    return c.json({ steps: m ? JSON.parse(m[0]) : [] });
  } catch (e) {
    console.log("steps failed", e);
    return c.json({ steps: [] });
  }
});

app.post("/api/ics", async (c) => {
  const b = await c.req.json();
  if (!okKey(b.key) || typeof b.body !== "string" || !b.body.startsWith("BEGIN:VCALENDAR")) return c.json({ error: "bad request" }, 400);
  await init();
  const id = crypto.randomUUID();
  const name = String(b.name || "pupper").replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 40) || "pupper";
  await sqlite.execute({ sql: "INSERT INTO pup_ics (id, name, body, created) VALUES (?, ?, ?, ?)", args: [id, name, b.body.slice(0, 200_000), Date.now()] });
  await sqlite.execute({ sql: "DELETE FROM pup_ics WHERE created < ?", args: [Date.now() - 864e5] });
  return c.json({ url: `/ics/${id}/${name}.ics` });
});

app.get("/ics/:id/:name", async (c) => {
  await init();
  const r = await sqlite.execute({ sql: "SELECT body FROM pup_ics WHERE id = ?", args: [c.req.param("id")] });
  if (!r.rows[0]) return c.text("This calendar link expired. Tap 📲 again in Pupper.", 404);
  return new Response(String(r.rows[0].body), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `inline; filename="${c.req.param("name")}"` },
  });
});

app.onError((err) => Promise.reject(err));
export default app.fetch;
