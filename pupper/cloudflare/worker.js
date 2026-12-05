// Pawsitive (made for her) — Cloudflare Worker.
// Serves the installable app, syncs data, stores push subscriptions and reminder schedules,
// and sends due reminders as Web Push notifications from a once-a-minute cron trigger.
// The app page and icons live in GitHub so this file stays small; they're cached at the edge.
const SRC = "https://raw.githubusercontent.com/christiand0797/Afraid-of-Water/pupper-daily/pupper/";
async function asset(file, type) {
  const r = await fetch(SRC + file, { cf: { cacheTtl: 300, cacheEverything: true } });
  if (!r.ok) return new Response("Pawsitive is waking up. Try again in a moment.", { status: 503 });
  return new Response(r.body, { headers: { "content-type": type, "cache-control": type.startsWith("image") ? "public, max-age=86400" : "no-cache" } });
}

const te = new TextEncoder();
const b64e = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64d = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json" } });
// ---------- accounts ----------
const rand = (n) => b64e(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (t) => b64e(await crypto.subtle.digest("SHA-256", te.encode(t)));
// The app already stretches the password on the phone (PBKDF2, 210k rounds); this adds a per-user salted hash on top.
async function pwHash(password, salt) {
  const k = await crypto.subtle.importKey("raw", te.encode(password), "PBKDF2", false, ["deriveBits"]);
  return b64e(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: b64d(salt), iterations: 10000 }, k, 256));
}
function sameStr(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
async function newSession(env, uid) {
  const tok = rand(32);
  await env.DB.prepare("INSERT INTO pup_sessions (tok, uid, created, last) VALUES (?, ?, ?, ?)").bind(await sha(tok), uid, Date.now(), Date.now()).run();
  return tok;
}
async function whoAmI(req, env) {
  const m = (req.headers.get("authorization") || "").match(/^Bearer ([A-Za-z0-9_-]{20,100})$/);
  if (!m) return null;
  const row = await env.DB.prepare("SELECT s.uid, s.last, a.username FROM pup_sessions s JOIN pup_accounts a ON a.uid = s.uid WHERE s.tok = ?").bind(await sha(m[1])).first();
  if (!row || Date.now() - row.last > 180 * 864e5) return null;
  if (Date.now() - row.last > 864e5) await env.DB.prepare("UPDATE pup_sessions SET last = ? WHERE tok = ?").bind(Date.now(), await sha(m[1])).run();
  return { uid: row.uid, username: row.username, tokHash: await sha(m[1]) };
}
const cleanUser = (u) => String(u || "").trim().toLowerCase();
const okUser = (u) => /^[a-z0-9_.]{3,24}$/.test(u);
const okPass = (p) => typeof p === "string" && /^[A-Za-z0-9_-]{43}$/.test(p);

// ---------- database ----------
let ready = null;
function init(env) {
  return (ready ??= env.DB.batch([
    "CREATE TABLE IF NOT EXISTS pup_kv (k TEXT PRIMARY KEY, v TEXT)",
    "CREATE TABLE IF NOT EXISTS pup_users (ukey TEXT PRIMARY KEY, state TEXT, ts INTEGER)",
    "CREATE TABLE IF NOT EXISTS pup_subs (endpoint TEXT PRIMARY KEY, ukey TEXT, sub TEXT, created INTEGER)",
    "CREATE TABLE IF NOT EXISTS pup_sched (ukey TEXT, id TEXT, at INTEGER, title TEXT, body TEXT, sent INTEGER DEFAULT 0, PRIMARY KEY (ukey, id))",
    "CREATE INDEX IF NOT EXISTS pup_sched_due ON pup_sched (sent, at)",
    "CREATE TABLE IF NOT EXISTS pup_ics (id TEXT PRIMARY KEY, name TEXT, body TEXT, created INTEGER)",
    "CREATE TABLE IF NOT EXISTS pup_accounts (username TEXT PRIMARY KEY, uid TEXT UNIQUE, salt TEXT, hash TEXT, created INTEGER, fails INTEGER DEFAULT 0, lock_until INTEGER DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS pup_sessions (tok TEXT PRIMARY KEY, uid TEXT, created INTEGER, last INTEGER)",
  ].map((s) => env.DB.prepare(s))).catch((e) => { ready = null; throw e; }));
}
const kvGet = async (env, k) => (await env.DB.prepare("SELECT v FROM pup_kv WHERE k = ?").bind(k).first())?.v ?? null;
const kvSet = (env, k, v) => env.DB.prepare("INSERT OR REPLACE INTO pup_kv (k, v) VALUES (?, ?)").bind(k, v).run();

// ---------- Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID) ----------
async function vapidKeys(env) {
  await init(env);
  let v = await kvGet(env, "vapid");
  if (!v) {
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const keys = { jwk: await crypto.subtle.exportKey("jwk", kp.privateKey), pub: b64e(await crypto.subtle.exportKey("raw", kp.publicKey)) };
    await env.DB.prepare("INSERT OR IGNORE INTO pup_kv (k, v) VALUES ('vapid', ?)").bind(JSON.stringify(keys)).run();
    v = await kvGet(env, "vapid");
  }
  return JSON.parse(v);
}
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
export async function encrypt(sub, text) {
  const uaPub = b64d(sub.keys.p256dh), auth = b64d(sub.keys.auth);
  const as = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", as.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(auth, secret, cat(te.encode("WebPush: info\0"), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(te.encode(text), new Uint8Array([2]))));
  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}
export async function vapidAuth(endpoint, keys, subject) {
  const h = b64e(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const p = b64e(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const k = await crypto.subtle.importKey("jwk", keys.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, te.encode(h + "." + p));
  return `vapid t=${h}.${p}.${b64e(sig)}, k=${keys.pub}`;
}
async function sendTo(env, ukey, payload) {
  const keys = await vapidKeys(env);
  const saved = (await kvGet(env, "origin")) || "";
  const subject = env.VAPID_SUBJECT || (saved.startsWith("https://") ? saved : "https://workers.cloudflare.com");
  const { results } = await env.DB.prepare("SELECT endpoint, sub FROM pup_subs WHERE ukey = ?").bind(ukey).all();
  let sent = 0;
  for (const row of results) {
    try {
      const sub = JSON.parse(row.sub);
      const r = await fetch(sub.endpoint, {
        method: "POST",
        headers: { TTL: "14400", Urgency: "high", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: await vapidAuth(sub.endpoint, keys, subject) },
        body: await encrypt(sub, JSON.stringify(payload)),
      });
      if (r.ok) sent++;
      else {
        console.log("push rejected", r.status, await r.text());
        if (r.status === 404 || r.status === 410) await env.DB.prepare("DELETE FROM pup_subs WHERE endpoint = ?").bind(row.endpoint).run();
      }
    } catch (e) { console.log("push error", String(e)); }
  }
  return sent;
}

// ---------- reminders (cron) ----------
export async function runReminders(env) {
  await init(env);
  const now = Date.now();
  const { results } = await env.DB.prepare("SELECT ukey, id, title, body FROM pup_sched WHERE sent = 0 AND at <= ? AND at > ? ORDER BY at LIMIT 300").bind(now + 20_000, now - 6 * 3600_000).all();
  for (const r of results) {
    await env.DB.prepare("UPDATE pup_sched SET sent = 1 WHERE ukey = ? AND id = ?").bind(r.ukey, r.id).run();
    await sendTo(env, r.ukey, { title: r.title, body: r.body, tag: r.id, url: "/" });
  }
  console.log(`Pupper: sent ${results.length} reminder(s)`);
  return results.length;
}

// ---------- static bits ----------
const MANIFEST = JSON.stringify({
  name: "Pawsitive", short_name: "Pawsitive", description: "A puppy that helps you take care of you.",
  start_url: "/", scope: "/", display: "standalone", background_color: "#fff8f1", theme_color: "#8fd3f4",
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
});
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
  try { d = e.data.json(); } catch { d = { title: 'Pawsitive', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Pawsitive', { body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag, data: { url: d.url || '/' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if ('focus' in c) return c.focus();
    return self.clients.openWindow(e.notification.data && e.notification.data.url || '/');
  }));
});`;

// ---------- API ----------
async function api(req, env, path) {
  await init(env);
  if (path === "/api/vapid" && req.method === "GET") {
    await kvSet(env, "origin", new URL(req.url).origin);
    return json({ key: (await vapidKeys(env)).pub });
  }
  let b = {};
  if (req.method === "POST") { try { b = await req.json(); } catch { return json({ error: "Something went wrong. Try again." }, 400); } }
  else if (!(path === "/api/state" || path === "/api/me")) return json({ error: "not found" }, 404);

  if (path === "/api/register" || path === "/api/login") {
    const u = cleanUser(b.username), pw = b.password;
    if (!okUser(u)) return json({ error: "Usernames are 3 to 24 letters, numbers, dots or underscores." }, 400);
    if (!okPass(pw)) return json({ error: "Please update the app and try again." }, 400);
    const acct = await env.DB.prepare("SELECT * FROM pup_accounts WHERE username = ?").bind(u).first();
    if (path === "/api/register") {
      if (acct) return json({ error: "That username is taken. Try another one." }, 409);
      const uid = rand(18).toLowerCase().replace(/[^a-z0-9]/g, "").padEnd(24, "x").slice(0, 24), salt = rand(16);
      await env.DB.prepare("INSERT INTO pup_accounts (username, uid, salt, hash, created) VALUES (?, ?, ?, ?, ?)").bind(u, uid, salt, await pwHash(pw, salt), Date.now()).run();
      return json({ token: await newSession(env, uid), username: u });
    }
    if (!acct) { await pwHash(pw, rand(16)); return json({ error: "Wrong username or password." }, 401); }
    if (acct.lock_until > Date.now()) return json({ error: "Too many tries. Wait 15 minutes, then try again." }, 429);
    if (!sameStr(await pwHash(pw, acct.salt), acct.hash)) {
      const fails = (acct.fails || 0) + 1;
      await env.DB.prepare("UPDATE pup_accounts SET fails = ?, lock_until = ? WHERE username = ?").bind(fails >= 8 ? 0 : fails, fails >= 8 ? Date.now() + 15 * 6e4 : 0, u).run();
      return json({ error: fails >= 8 ? "Too many tries. Wait 15 minutes, then try again." : "Wrong username or password." }, 401);
    }
    await env.DB.prepare("UPDATE pup_accounts SET fails = 0, lock_until = 0 WHERE username = ?").bind(u).run();
    return json({ token: await newSession(env, acct.uid), username: u });
  }

  const me = await whoAmI(req, env);
  if (!me) return json({ error: "signed out" }, 401);
  b.key = me.uid;

  if (path === "/api/me") return json({ username: me.username });
  if (path === "/api/logout") {
    const st = [env.DB.prepare("DELETE FROM pup_sessions WHERE tok = ?").bind(me.tokHash)];
    if (typeof b.endpoint === "string") st.push(env.DB.prepare("DELETE FROM pup_subs WHERE endpoint = ? AND ukey = ?").bind(b.endpoint, me.uid));
    await env.DB.batch(st);
    return json({ ok: true });
  }
  if (path === "/api/delete-account") {
    const acct = await env.DB.prepare("SELECT * FROM pup_accounts WHERE uid = ?").bind(me.uid).first();
    if (!acct || !okPass(b.password) || !sameStr(await pwHash(b.password, acct.salt), acct.hash)) return json({ error: "That password isn't right." }, 401);
    await env.DB.batch(["pup_users", "pup_subs", "pup_sched", "pup_sessions"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE ${t === "pup_sessions" ? "uid" : "ukey"} = ?`).bind(me.uid))
      .concat([env.DB.prepare("DELETE FROM pup_accounts WHERE uid = ?").bind(me.uid)]));
    return json({ ok: true });
  }
  if (path === "/api/state" && req.method === "GET") {
    const row = await env.DB.prepare("SELECT state, ts FROM pup_users WHERE ukey = ?").bind(me.uid).first();
    return json(row ? { state: JSON.parse(row.state), ts: row.ts } : {});
  }
  if (path === "/api/state") {
    if (!b.state || typeof b.state !== "object") return json({ error: "bad request" }, 400);
    const s = JSON.stringify(b.state);
    if (s.length > 900_000) return json({ error: "too big" }, 413);
    await env.DB.prepare("INSERT INTO pup_users (ukey, state, ts) VALUES (?, ?, ?) ON CONFLICT(ukey) DO UPDATE SET state = excluded.state, ts = excluded.ts").bind(b.key, s, Number(b.state.ts) || Date.now()).run();
    return json({ ok: true });
  }
  if (path === "/api/subscribe") {
    if (typeof b.sub?.endpoint !== "string" || !b.sub.endpoint.startsWith("https://")) return json({ error: "bad request" }, 400);
    await env.DB.prepare("INSERT INTO pup_subs (endpoint, ukey, sub, created) VALUES (?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET ukey = excluded.ukey, sub = excluded.sub").bind(b.sub.endpoint, b.key, JSON.stringify(b.sub), Date.now()).run();
    return json({ ok: true });
  }
  if (path === "/api/schedule") {
    if (!Array.isArray(b.items)) return json({ error: "bad request" }, 400);
    const items = b.items.slice(0, 500).filter((i) => i && typeof i.id === "string" && Number.isFinite(i.at));
    const st = [
      env.DB.prepare("DELETE FROM pup_sched WHERE ukey = ? AND sent = 0").bind(b.key),
      env.DB.prepare("DELETE FROM pup_sched WHERE ukey = ? AND at < ?").bind(b.key, Date.now() - 7 * 864e5),
      ...items.map((i) => env.DB.prepare("INSERT OR IGNORE INTO pup_sched (ukey, id, at, title, body, sent) VALUES (?, ?, ?, ?, ?, 0)")
        .bind(b.key, i.id.slice(0, 120), Math.round(i.at), String(i.title || "Pawsitive").slice(0, 120), String(i.body || "").slice(0, 240))),
    ];
    await env.DB.batch(st);
    return json({ ok: true, count: items.length });
  }
  if (path === "/api/test") {
    return json({ sent: await sendTo(env, b.key, { title: String(b.title || "Pawsitive").slice(0, 100), body: String(b.body || "").slice(0, 200), tag: "test" }) });
  }
  if (path === "/api/steps") {
    const task = String(b.task || "").slice(0, 200);
    if (!task || !env.AI) return json({ steps: [] });
    try {
      const r = await aiRun(env, {
        max_tokens: 256,
        messages: [
          { role: "system", content: "You help someone with ADHD and low energy get started on tasks. Reply with ONLY a JSON array of 3 to 6 strings: tiny, concrete, physical first steps, each 4 to 9 words, each starting with a verb, specific to the task, gentle tone. Example for 'do the dishes': [\"Fill the sink with warm water\", \"Wash just the cups first\", \"Put clean cups on the rack\", \"Take a short stretch break\"]. No other text." },
          { role: "user", content: task },
        ],
      });
      const out = typeof r?.response === "string" ? r.response : JSON.stringify(r?.response ?? "");
      let steps = [];
      const m = out.match(/\[[\s\S]*\]/);
      if (m) { try { steps = JSON.parse(m[0]); } catch {} }
      if (!steps.length) steps = out.split("\n").map((l) => l.replace(/^[\s\-*\d.)"]+|[",]+$/g, "").trim()).filter((l) => l.length > 2 && l.length < 80);
      return json({ steps: steps.filter((x) => typeof x === "string").slice(0, 6) });
    } catch (e) { console.log("steps failed", String(e)); return json({ steps: [] }); }
  }
  if (path === "/api/ics") {
    if (typeof b.body !== "string" || !b.body.startsWith("BEGIN:VCALENDAR")) return json({ error: "bad request" }, 400);
    const id = crypto.randomUUID();
    const name = String(b.name || "pupper").replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 40) || "pupper";
    await env.DB.batch([
      env.DB.prepare("INSERT INTO pup_ics (id, name, body, created) VALUES (?, ?, ?, ?)").bind(id, name, b.body.slice(0, 200_000), Date.now()),
      env.DB.prepare("DELETE FROM pup_ics WHERE created < ?").bind(Date.now() - 864e5),
    ]);
    return json({ url: `/ics/${id}/${name}.ics` });
  }
  return json({ error: "not found" }, 404);
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname === "/" || pathname === "/index.html") return asset("app.html", "text/html; charset=utf-8");
    if (pathname === "/manifest.webmanifest") return new Response(MANIFEST, { headers: { "content-type": "application/manifest+json" } });
    if (pathname === "/sw.js") return new Response(SW, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
    if (pathname === "/icon-192.png" || pathname === "/favicon.ico") return asset("icon-192.png", "image/png");
    if (pathname === "/icon-512.png") return asset("icon-512.png", "image/png");
    if (pathname === "/apple-touch-icon.png" || pathname === "/apple-touch-icon-precomposed.png") return asset("icon-180.png", "image/png");
    if (pathname.startsWith("/api/")) return api(req, env, pathname);
    const ics = pathname.match(/^\/ics\/([0-9a-f-]{36})\/([a-z0-9-]+\.ics)$/);
    if (ics) {
      await init(env);
      const row = await env.DB.prepare("SELECT body FROM pup_ics WHERE id = ?").bind(ics[1]).first();
      if (!row) return new Response("This calendar link expired. Tap 📲 again in Pawsitive.", { status: 404 });
      return new Response(row.body, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `inline; filename="${ics[2]}"` } });
    }
    return new Response("Not found", { status: 404 });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runReminders(env));
  },
};
// Tries current Workers AI models in order, so one model being retired doesn't break the feature.
async function aiRun(env, opts) {
let last;
for (const m of ["@cf/meta/llama-3.2-3b-instruct", "@cf/ibm-granite/granite-4.0-h-micro", "@cf/zai-org/glm-4.7-flash", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.2-1b-instruct"]) {
try { const r = await env.AI.run(m, opts); const t = typeof r?.response === "string" ? r.response : r?.choices?.[0]?.message?.content; if (t) return { response: t }; } catch (e) { last = e; console.log("model failed", m, String(e).slice(0, 140)); }
}
throw last || new Error("no model answered");
}
