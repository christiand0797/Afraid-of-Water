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
  if (!row || Date.now() - row.last > 365 * 864e5) return null;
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
    "CREATE INDEX IF NOT EXISTS pup_sessions_uid ON pup_sessions (uid)",
    "CREATE TABLE IF NOT EXISTS pup_tfa (uid TEXT PRIMARY KEY, enc TEXT, on_ INTEGER DEFAULT 0, created INTEGER)",
    "CREATE TABLE IF NOT EXISTS pup_rl (k TEXT PRIMARY KEY, n INTEGER, reset INTEGER)",
    "CREATE TABLE IF NOT EXISTS pup_plaid (item_id TEXT PRIMARY KEY, ukey TEXT, enc TEXT, inst TEXT, cursor TEXT, created INTEGER, synced INTEGER DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS pup_tx (id TEXT PRIMARY KEY, ukey TEXT, item_id TEXT, account_id TEXT, date TEXT, name TEXT, amount REAL, cat TEXT, pending INTEGER)",
    "CREATE INDEX IF NOT EXISTS pup_tx_user ON pup_tx (ukey, date)",
    "CREATE TABLE IF NOT EXISTS pup_mail (id TEXT PRIMARY KEY, ukey TEXT, provider TEXT, email TEXT, enc TEXT, created INTEGER, synced INTEGER, err TEXT)",
    "CREATE TABLE IF NOT EXISTS pup_msgs (id TEXT PRIMARY KEY, ukey TEXT, acct TEXT, from_name TEXT, from_addr TEXT, subject TEXT, snippet TEXT, date INTEGER, unread INTEGER, cat TEXT, link TEXT)",
    "CREATE INDEX IF NOT EXISTS pup_msgs_user ON pup_msgs (ukey, date)",
    "CREATE TABLE IF NOT EXISTS pup_accts (account_id TEXT PRIMARY KEY, ukey TEXT, item_id TEXT, name TEXT, mask TEXT, type TEXT, subtype TEXT, cur REAL, avail REAL, ts INTEGER)",
  ].map((s) => env.DB.prepare(s))).catch((e) => { ready = null; throw e; }));
}
const kvGet = async (env, k) => (await env.DB.prepare("SELECT v FROM pup_kv WHERE k = ?").bind(k).first())?.v ?? null;
const kvSet = (env, k, v) => env.DB.prepare("INSERT OR REPLACE INTO pup_kv (k, v) VALUES (?, ?)").bind(k, v).run();

// ---------- two-step sign-in (TOTP, RFC 6238) ----------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32e = (u) => { let bits = 0, v = 0, o = ""; for (const x of u) { v = (v << 8) | x; bits += 8; while (bits >= 5) { o += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) o += B32[(v << (5 - bits)) & 31]; return o; };
const b32d = (s) => { let bits = 0, v = 0; const o = []; for (const c of s.replace(/=+$/, "").toUpperCase()) { const i = B32.indexOf(c); if (i < 0) continue; v = (v << 5) | i; bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return new Uint8Array(o); };
async function totp(secret, step) {
  const k = await crypto.subtle.importKey("raw", b32d(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const msg = new Uint8Array(8); let c = step; for (let i = 7; i >= 0; i--) { msg[i] = c & 255; c = Math.floor(c / 256); }
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", k, msg)), o = h[19] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, "0");
}
async function totpOk(secret, code) { code = String(code || "").replace(/\D/g, ""); if (code.length !== 6) return false; const s = Math.floor(Date.now() / 30000); for (const d of [-1, 0, 1]) if (sameStr(await totp(secret, s + d), code)) return true; return false; }
async function tfaSeed(env) { if (env.TFA_KEY) return env.TFA_KEY; let k = await kvGet(env, "tfaseed"); if (!k) { await env.DB.prepare("INSERT OR IGNORE INTO pup_kv (k, v) VALUES ('tfaseed', ?)").bind(rand(32)).run(); k = await kvGet(env, "tfaseed"); } return k; }
async function tfaKey(env) { const base = await crypto.subtle.importKey("raw", te.encode("pawsitive-2fa:" + (await tfaSeed(env))), "HKDF", false, ["deriveKey"]); return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: te.encode("pawsitive-2fa-v1"), info: te.encode("totp") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
async function tseal(env, t) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64e(iv) + "." + b64e(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await tfaKey(env), te.encode(t))); }
async function tunseal(env, s) { const [iv, ct] = s.split("."); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(iv) }, await tfaKey(env), b64d(ct))); }

// ---------- rate limiting (per IP or per account, fixed window) ----------
async function limited(env, key, max, windowMs) {
  const now = Date.now(), k = await sha(key);
  const row = await env.DB.prepare("SELECT n, reset FROM pup_rl WHERE k = ?").bind(k).first();
  if (!row || row.reset < now) { await env.DB.prepare("INSERT OR REPLACE INTO pup_rl (k, n, reset) VALUES (?, 1, ?)").bind(k, now + windowMs).run(); return false; }
  if (row.n >= max) return true;
  await env.DB.prepare("UPDATE pup_rl SET n = n + 1 WHERE k = ?").bind(k).run();
  return false;
}
const ipOf = (req) => req.headers.get("cf-connecting-ip") || "0";

// ---------- Plaid (bank connections) ----------
// Access tokens never leave the server and are encrypted at rest with AES-GCM.
// Needs Worker secrets PLAID_CLIENT_ID and PLAID_SECRET (and optionally PLAID_ENV = sandbox | production, PLAID_KEY).
const plaidOn = (env) => !!(env.PLAID_CLIENT_ID && env.PLAID_SECRET);
const plaidHost = (env) => `https://${env.PLAID_ENV === "production" ? "production" : "sandbox"}.plaid.com`;
async function plaid(env, path, body) {
  const r = await fetch(plaidHost(env) + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_id: env.PLAID_CLIENT_ID, secret: env.PLAID_SECRET, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error_code || "PLAID_ERROR"); e.plaid = j; throw e; }
  return j;
}
let encKey = null;
async function plaidKey(env) {
  if (encKey) return encKey;
  const base = await crypto.subtle.importKey("raw", te.encode(env.PLAID_KEY || env.PLAID_SECRET), "HKDF", false, ["deriveKey"]);
  return (encKey = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: te.encode("pawsitive-plaid-v1"), info: te.encode("access-token") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]));
}
async function seal(env, text) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64e(iv) + "." + b64e(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await plaidKey(env), te.encode(text))); }
async function unseal(env, s) { const [iv, ct] = s.split("."); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(iv) }, await plaidKey(env), b64d(ct))); }
const CAT = (t) => { const p = t.personal_finance_category || {}, d = p.detailed || "", c = p.primary || "";
  if (d.includes("GROCERIES")) return "groceries"; if (c === "FOOD_AND_DRINK") return "eatout"; if (c === "RENT_AND_UTILITIES") return "bills"; if (c === "TRANSPORTATION") return "gas";
  if (c === "ENTERTAINMENT" || c === "TRAVEL") return "fun"; if (c === "GENERAL_MERCHANDISE" || c === "HOME_IMPROVEMENT") return "shopping"; if (c === "PERSONAL_CARE" || c === "MEDICAL") return "care";
  if (c === "INCOME" || c === "TRANSFER_IN") return "income"; if (c === "TRANSFER_OUT" || c === "LOAN_PAYMENTS" || c === "BANK_FEES") return "transfer"; return "other"; };
async function plaidSync(env, uid) {
  const { results: items } = await env.DB.prepare("SELECT * FROM pup_plaid WHERE ukey = ?").bind(uid).all();
  for (const it of items) {
    const token = await unseal(env, it.enc);
    let cursor = it.cursor || undefined, more = true, pages = 0;
    while (more && pages++ < 10) {
      const j = await plaid(env, "/transactions/sync", { access_token: token, cursor, count: 250 });
      const st = [];
      for (const t of [...j.added, ...j.modified]) st.push(env.DB.prepare("INSERT OR REPLACE INTO pup_tx (id, ukey, item_id, account_id, date, name, amount, cat, pending) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(t.transaction_id, uid, it.item_id, t.account_id, t.date, String(t.merchant_name || t.name || "").slice(0, 80), Number(t.amount) || 0, CAT(t), t.pending ? 1 : 0));
      for (const t of j.removed) st.push(env.DB.prepare("DELETE FROM pup_tx WHERE id = ? AND ukey = ?").bind(t.transaction_id, uid));
      cursor = j.next_cursor; more = j.has_more;
      st.push(env.DB.prepare("UPDATE pup_plaid SET cursor = ?, synced = ? WHERE item_id = ?").bind(cursor, Date.now(), it.item_id));
      for (let i = 0; i < st.length; i += 90) await env.DB.batch(st.slice(i, i + 90));
    }
    const a = await plaid(env, "/accounts/get", { access_token: token });
    await env.DB.batch(a.accounts.map((x) => env.DB.prepare("INSERT OR REPLACE INTO pup_accts (account_id, ukey, item_id, name, mask, type, subtype, cur, avail, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(x.account_id, uid, it.item_id, String(x.name || "").slice(0, 60), String(x.mask || ""), x.type || "", x.subtype || "", x.balances?.current ?? null, x.balances?.available ?? null, Date.now())));
  }
  await env.DB.prepare("DELETE FROM pup_tx WHERE ukey = ? AND date < ?").bind(uid, new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10)).run();
}
async function plaidSummary(env, uid) {
  const { results: items } = await env.DB.prepare("SELECT item_id, inst, synced FROM pup_plaid WHERE ukey = ?").bind(uid).all();
  const { results: accts } = await env.DB.prepare("SELECT account_id, item_id, name, mask, type, subtype, cur, avail FROM pup_accts WHERE ukey = ?").bind(uid).all();
  const since = new Date(Date.now() - 95 * 864e5).toISOString().slice(0, 10);
  const { results: tx } = await env.DB.prepare("SELECT id, account_id, date, name, amount, cat, pending FROM pup_tx WHERE ukey = ? AND date >= ? ORDER BY date DESC LIMIT 1500").bind(uid, since).all();
  return { on: true, items, accts, tx };
}

// ---------- Email (Gmail + Outlook, read-only) ----------
// Needs Worker secrets GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET and/or MS_CLIENT_ID/MS_CLIENT_SECRET.
// Refresh tokens are AES-GCM encrypted at rest; message bodies are never fetched, only sender, subject, date and a short snippet.
const MAILP = {
  google: { auth: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", scope: "openid email https://www.googleapis.com/auth/gmail.readonly", id: "GOOGLE_CLIENT_ID", sec: "GOOGLE_CLIENT_SECRET", extra: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" } },
  microsoft: { auth: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize", token: "https://login.microsoftonline.com/common/oauth2/v2.0/token", scope: "openid email offline_access User.Read Mail.Read", id: "MS_CLIENT_ID", sec: "MS_CLIENT_SECRET", extra: { prompt: "select_account" } },
};
const mailOn = (env, p) => !!(env[MAILP[p].id] && env[MAILP[p].sec]);
let mailKeyC = null;
async function mailKey(env) {
  if (mailKeyC) return mailKeyC;
  const seed = env.MAIL_KEY || env.GOOGLE_CLIENT_SECRET || env.MS_CLIENT_SECRET;
  const base = await crypto.subtle.importKey("raw", te.encode(seed), "HKDF", false, ["deriveKey", "deriveBits"]);
  return (mailKeyC = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: te.encode("pawsitive-mail-v1"), info: te.encode("refresh-token") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]));
}
async function mseal(env, t) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64e(iv) + "." + b64e(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await mailKey(env), te.encode(t))); }
async function munseal(env, s) { const [iv, ct] = s.split("."); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(iv) }, await mailKey(env), b64d(ct))); }
async function hmacKey(env) { return crypto.subtle.importKey("raw", te.encode("state:" + (env.MAIL_KEY || env.GOOGLE_CLIENT_SECRET || env.MS_CLIENT_SECRET)), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]); }
async function signState(env, obj) { const p = b64e(te.encode(JSON.stringify(obj))); return p + "." + b64e(await crypto.subtle.sign("HMAC", await hmacKey(env), te.encode(p))); }
async function readState(env, s) { const [p, sig] = String(s || "").split("."); if (!p || !sig) return null; if (!(await crypto.subtle.verify("HMAC", await hmacKey(env), b64d(sig), te.encode(p)))) return null; const o = JSON.parse(new TextDecoder().decode(b64d(p))); return o.exp > Date.now() ? o : null; }
const mailRedirect = (req) => new URL(req.url).origin + "/oauth/mail";
async function mailToken(env, p, body) {
  const r = await fetch(MAILP[p].token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: env[MAILP[p].id], client_secret: env[MAILP[p].sec], ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) { const e = new Error(j.error || "token"); e.code = j.error; throw e; }
  return j;
}
const jwtEmail = (idt) => { try { return JSON.parse(new TextDecoder().decode(b64d(idt.split(".")[1]))).email || ""; } catch { return ""; } };
function mailCat(m) {
  const t = (m.subject + " " + m.from_name + " " + m.from_addr + " " + m.snippet).toLowerCase(), f = m.from_addr.toLowerCase(), L = m.labels || "";
  if (/verification code|security code|sign[- ]in|new login|password reset|one-time|2fa|confirm your/.test(t)) return "security";
  if (/instagram|facebookmail|snapchat|tiktok|twitter|x\.com|pinterest|reddit|discord|linkedin|threads|bereal|whatsapp|messenger/.test(f)) return "social";
  if (/bill|invoice|payment (is )?due|statement|autopay|past due|amount due|minimum payment|your payment|utility/.test(t)) return "bills";
  if (/schedule|shift|payroll|pay ?stub|timesheet|time off|direct deposit|w-2|interview|onboarding|work ?day|adp|gusto|paycom|ukg|homebase|when i work/.test(t)) return "work";
  if (/order|shipped|delivered|delivery|tracking|receipt|purchase|refund|your package|out for delivery/.test(t)) return "orders";
  if (/appointment|reminder|reservation|booking|confirmed for|rsvp|invitation/.test(t)) return "plans";
  if (L.includes("CATEGORY_SOCIAL")) return "social";
  if (L.includes("CATEGORY_PROMOTIONS") || m.unsub || /% off|sale|deal|newsletter|unsubscribe|promo|coupon/.test(t)) return "promos";
  if (L.includes("CATEGORY_UPDATES")) return "updates";
  return "personal";
}
async function gmailSync(env, uid, a, access) {
  const H = { authorization: "Bearer " + access };
  const list = await (await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=100&q=newer_than:30d -in:chats", { headers: H })).json();
  const ids = (list.messages || []).map((x) => x.id);
  if (!ids.length) return [];
  const boundary = "pawsb" + rand(6);
  const body = ids.map((id) => `--${boundary}\r\nContent-Type: application/http\r\n\r\nGET /gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=List-Unsubscribe\r\n\r\n`).join("") + `--${boundary}--`;
  const r = await fetch("https://gmail.googleapis.com/batch/gmail/v1", { method: "POST", headers: { ...H, "content-type": "multipart/mixed; boundary=" + boundary }, body });
  const txt = await r.text(), out = [];
  for (const part of txt.split(/\r?\n--batch_[^\r\n]*/)) {
    const i = part.indexOf("{"); if (i < 0) continue;
    let j; try { j = JSON.parse(part.slice(i, part.lastIndexOf("}") + 1)); } catch { continue; }
    if (!j.id) continue;
    const hd = Object.fromEntries((j.payload?.headers || []).map((h) => [h.name.toLowerCase(), h.value]));
    const fm = /^(.*?)\s*<([^>]+)>/.exec(hd.from || "") || [null, "", hd.from || ""];
    out.push({ id: "g:" + j.id, link: "https://mail.google.com/mail/u/?authuser=" + encodeURIComponent(a.email) + "#all/" + j.threadId, from_name: fm[1].replace(/"/g, "").slice(0, 60), from_addr: (fm[2] || "").slice(0, 80), subject: String(hd.subject || "(no subject)").slice(0, 140), snippet: String(j.snippet || "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").slice(0, 160), date: Number(j.internalDate) || Date.now(), unread: (j.labelIds || []).includes("UNREAD") ? 1 : 0, labels: (j.labelIds || []).join(","), unsub: !!hd["list-unsubscribe"] });
  }
  return out;
}
async function outlookSync(env, uid, a, access) {
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/messages?$top=100&$orderby=receivedDateTime desc&$filter=receivedDateTime ge ${since}&$select=id,from,subject,bodyPreview,receivedDateTime,isRead,webLink,inferenceClassification,categories`, { headers: { authorization: "Bearer " + access } });
  const j = await r.json();
  return (j.value || []).map((m) => ({ id: "m:" + m.id.slice(-60), link: m.webLink || "https://outlook.live.com/mail/", from_name: String(m.from?.emailAddress?.name || "").slice(0, 60), from_addr: String(m.from?.emailAddress?.address || "").slice(0, 80), subject: String(m.subject || "(no subject)").slice(0, 140), snippet: String(m.bodyPreview || "").slice(0, 160), date: Date.parse(m.receivedDateTime) || Date.now(), unread: m.isRead ? 0 : 1, labels: m.inferenceClassification === "other" ? "CATEGORY_PROMOTIONS" : "", unsub: false }));
}
async function mailSync(env, uid) {
  const { results: accts } = await env.DB.prepare("SELECT * FROM pup_mail WHERE ukey = ?").bind(uid).all();
  for (const a of accts) {
    try {
      const t = await mailToken(env, a.provider, { grant_type: "refresh_token", refresh_token: await munseal(env, a.enc) });
      if (t.refresh_token) await env.DB.prepare("UPDATE pup_mail SET enc = ? WHERE id = ?").bind(await mseal(env, t.refresh_token), a.id).run();
      const msgs = a.provider === "google" ? await gmailSync(env, uid, a, t.access_token) : await outlookSync(env, uid, a, t.access_token);
      const st = [env.DB.prepare("DELETE FROM pup_msgs WHERE ukey = ? AND acct = ?").bind(uid, a.id)];
      for (const m of msgs) st.push(env.DB.prepare("INSERT OR REPLACE INTO pup_msgs (id, ukey, acct, from_name, from_addr, subject, snippet, date, unread, cat, link) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(m.id + ":" + uid.slice(0, 6), uid, a.id, m.from_name, m.from_addr, m.subject, m.snippet, m.date, m.unread, mailCat(m), m.link));
      st.push(env.DB.prepare("UPDATE pup_mail SET synced = ?, err = NULL WHERE id = ?").bind(Date.now(), a.id));
      for (let i = 0; i < st.length; i += 90) await env.DB.batch(st.slice(i, i + 90));
    } catch (e) {
      console.log("mail sync", a.provider, e.code || e.message);
      await env.DB.prepare("UPDATE pup_mail SET err = ? WHERE id = ?").bind(e.code === "invalid_grant" ? "reconnect" : "error", a.id).run();
    }
  }
}
async function mailSummary(env, uid) {
  const { results: accounts } = await env.DB.prepare("SELECT id, provider, email, synced, err FROM pup_mail WHERE ukey = ?").bind(uid).all();
  const { results: msgs } = await env.DB.prepare("SELECT acct, from_name, from_addr, subject, snippet, date, unread, cat, link FROM pup_msgs WHERE ukey = ? ORDER BY date DESC LIMIT 600").bind(uid).all();
  return { on: { google: mailOn(env, "google"), microsoft: mailOn(env, "microsoft") }, accounts, msgs };
}
async function mailCallback(req, env) {
  const u = new URL(req.url), back = (q) => Response.redirect(u.origin + "/?mail=" + q + "#mail", 302);
  await init(env);
  const st = await readState(env, u.searchParams.get("state"));
  if (!st || u.searchParams.get("error")) return back(u.searchParams.get("error") === "access_denied" ? "cancelled" : "failed");
  try {
    const t = await mailToken(env, st.p, { grant_type: "authorization_code", code: u.searchParams.get("code") || "", redirect_uri: mailRedirect(req) });
    if (!t.refresh_token) return back("norefresh");
    let email = t.id_token ? jwtEmail(t.id_token) : "";
    if (!email && st.p === "microsoft") { const me = await (await fetch("https://graph.microsoft.com/v1.0/me", { headers: { authorization: "Bearer " + t.access_token } })).json(); email = me.mail || me.userPrincipalName || ""; }
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM pup_mail WHERE ukey = ?").bind(st.u).first();
    if ((n?.n || 0) >= 5) return back("toomany");
    const id = (await sha(st.u + ":" + st.p + ":" + email)).slice(0, 22);
    await env.DB.prepare("INSERT OR REPLACE INTO pup_mail (id, ukey, provider, email, enc, created, synced, err) VALUES (?, ?, ?, ?, ?, ?, 0, NULL)").bind(id, st.u, st.p, String(email).slice(0, 120), await mseal(env, t.refresh_token), Date.now()).run();
    try { await mailSync(env, st.u); } catch {}
    return back("ok");
  } catch (e) { console.log("mail cb", e.code || e.message); return back("failed"); }
}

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
  if (Number(req.headers.get("content-length") || 0) > 1_200_000) return json({ error: "too big" }, 413);
  if (req.method === "POST") { try { b = await req.json(); } catch { return json({ error: "Something went wrong. Try again." }, 400); } }
  else if (!(path === "/api/state" || path === "/api/me" || path === "/api/plaid/status" || path === "/api/sessions" || path === "/api/mail/status" || path === "/api/2fa/status")) return json({ error: "not found" }, 404);

  if (path === "/api/register" || path === "/api/login") {
    const u = cleanUser(b.username), pw = b.password;
    if (!okUser(u)) return json({ error: "Usernames are 3 to 24 letters, numbers, dots or underscores." }, 400);
    if (!okPass(pw)) return json({ error: "Please update the app and try again." }, 400);
    if (await limited(env, "auth:" + ipOf(req), path === "/api/register" ? 10 : 40, 3600_000)) return json({ error: "Too many tries from this network. Try again in an hour." }, 429);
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
    const tf = await env.DB.prepare("SELECT enc FROM pup_tfa WHERE uid = ? AND on_ = 1").bind(acct.uid).first();
    if (tf) {
      if (!b.code) return json({ need2fa: true });
      if (await limited(env, "2fa:" + acct.uid, 10, 15 * 6e4)) return json({ error: "Too many code tries. Wait 15 minutes." }, 429);
      if (!(await totpOk(await tunseal(env, tf.enc), b.code))) return json({ error: "That code didn't match. Use the newest 6-digit code.", need2fa: true }, 403);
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
  if (path === "/api/password") {
    const acct = await env.DB.prepare("SELECT * FROM pup_accounts WHERE uid = ?").bind(me.uid).first();
    if (await limited(env, "pw:" + me.uid, 10, 3600_000)) return json({ error: "Too many tries. Wait a bit." }, 429);
    if (!acct || !okPass(b.old) || !sameStr(await pwHash(b.old, acct.salt), acct.hash)) return json({ error: "Your current password isn't right." }, 403);
    if (!okPass(b.password)) return json({ error: "Please update the app and try again." }, 400);
    const salt = rand(16);
    await env.DB.batch([
      env.DB.prepare("UPDATE pup_accounts SET salt = ?, hash = ? WHERE uid = ?").bind(salt, await pwHash(b.password, salt), me.uid),
      env.DB.prepare("DELETE FROM pup_sessions WHERE uid = ? AND tok != ?").bind(me.uid, me.tokHash),
    ]);
    return json({ ok: true });
  }
  if (path === "/api/2fa/status") { const r = await env.DB.prepare("SELECT on_ FROM pup_tfa WHERE uid = ?").bind(me.uid).first(); return json({ on: !!r?.on_ }); }
  if (path === "/api/2fa/setup") {
    const cur = await env.DB.prepare("SELECT on_ FROM pup_tfa WHERE uid = ?").bind(me.uid).first();
    if (cur?.on_) return json({ error: "Two-step sign-in is already on." }, 400);
    const secret = b32e(crypto.getRandomValues(new Uint8Array(20)));
    await env.DB.prepare("INSERT OR REPLACE INTO pup_tfa (uid, enc, on_, created) VALUES (?, ?, 0, ?)").bind(me.uid, await tseal(env, secret), Date.now()).run();
    return json({ secret, uri: `otpauth://totp/Pawsitive:${encodeURIComponent(me.username)}?secret=${secret}&issuer=Pawsitive&digits=6&period=30` });
  }
  if (path === "/api/2fa/enable") {
    const r = await env.DB.prepare("SELECT enc FROM pup_tfa WHERE uid = ?").bind(me.uid).first();
    if (!r) return json({ error: "Start setup first." }, 400);
    if (await limited(env, "2fa:" + me.uid, 10, 15 * 6e4)) return json({ error: "Too many tries. Wait 15 minutes." }, 429);
    if (!(await totpOk(await tunseal(env, r.enc), b.code))) return json({ error: "That code didn't match. Try the newest one." }, 403);
    await env.DB.prepare("UPDATE pup_tfa SET on_ = 1 WHERE uid = ?").bind(me.uid).run();
    return json({ ok: true });
  }
  if (path === "/api/2fa/disable") {
    const acct = await env.DB.prepare("SELECT * FROM pup_accounts WHERE uid = ?").bind(me.uid).first();
    if (!acct || !b || !okPass(b.password) || !sameStr(await pwHash(b.password, acct.salt), acct.hash)) return json({ error: "That password isn't right." }, 403);
    await env.DB.prepare("DELETE FROM pup_tfa WHERE uid = ?").bind(me.uid).run();
    return json({ ok: true });
  }
  if (path === "/api/logout-all") {
    await env.DB.prepare("DELETE FROM pup_sessions WHERE uid = ?").bind(me.uid).run();
    return json({ ok: true });
  }
  if (path === "/api/sessions") {
    const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM pup_sessions WHERE uid = ?").bind(me.uid).first();
    return json({ count: r?.n || 0 });
  }
  if (path.startsWith("/api/mail/")) {
    if (await limited(env, "mail:" + me.uid, 120, 3600_000)) return json({ error: "Slow down a little and try again soon." }, 429);
    if (path === "/api/mail/status") return json(await mailSummary(env, me.uid));
    if (path === "/api/mail/start") {
      const p = b.provider === "microsoft" ? "microsoft" : "google";
      if (!mailOn(env, p)) return json({ error: "That email connection isn't switched on yet." }, 400);
      const state = await signState(env, { u: me.uid, p, n: rand(8), exp: Date.now() + 15 * 6e4 });
      const q = new URLSearchParams({ client_id: env[MAILP[p].id], redirect_uri: mailRedirect(req), response_type: "code", scope: MAILP[p].scope, state, ...MAILP[p].extra });
      return json({ url: MAILP[p].auth + "?" + q });
    }
    if (path === "/api/mail/sync") { await mailSync(env, me.uid); return json(await mailSummary(env, me.uid)); }
    if (path === "/api/mail/remove") {
      const a = await env.DB.prepare("SELECT * FROM pup_mail WHERE id = ? AND ukey = ?").bind(String(b.id || ""), me.uid).first();
      if (!a) return json({ error: "not found" }, 404);
      try { const tok = await munseal(env, a.enc); if (a.provider === "google") await fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(tok), { method: "POST" }); } catch {}
      await env.DB.batch([env.DB.prepare("DELETE FROM pup_mail WHERE id = ?").bind(a.id), env.DB.prepare("DELETE FROM pup_msgs WHERE acct = ? AND ukey = ?").bind(a.id, me.uid)]);
      return json(await mailSummary(env, me.uid));
    }
    return json({ error: "not found" }, 404);
  }
  if (path.startsWith("/api/plaid/")) {
    if (!plaidOn(env)) return json({ on: false });
    // Plaid's terms: only people the developer personally knows. PLAID_ALLOW is a comma-separated list of usernames.
    const allow = String(env.PLAID_ALLOW || "").toLowerCase().split(/[\s,]+/).filter(Boolean);
    if (!allow.includes(me.username)) return json({ on: false, invite: true });
    if (await limited(env, "plaid:" + me.uid, 60, 3600_000)) return json({ error: "Slow down a little and try again soon." }, 429);
    try {
      if (path === "/api/plaid/status") return json(await plaidSummary(env, me.uid));
      if (path === "/api/plaid/link") {
        const j = await plaid(env, "/link/token/create", { user: { client_user_id: me.uid }, client_name: "Pawsitive", products: ["transactions"], transactions: { days_requested: 365 }, country_codes: ["US"], language: "en" });
        return json({ link_token: j.link_token });
      }
      if (path === "/api/plaid/exchange") {
        if (typeof b.public_token !== "string" || !/^public-[a-z]+-[0-9a-f-]{36}$/.test(b.public_token)) return json({ error: "bad request" }, 400);
        const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM pup_plaid WHERE ukey = ?").bind(me.uid).first();
        if ((n?.n || 0) >= 6) return json({ error: "You can connect up to 6 banks." }, 400);
        const j = await plaid(env, "/item/public_token/exchange", { public_token: b.public_token });
        await env.DB.prepare("INSERT OR REPLACE INTO pup_plaid (item_id, ukey, enc, inst, cursor, created) VALUES (?, ?, ?, ?, NULL, ?)").bind(j.item_id, me.uid, await seal(env, j.access_token), String(b.inst || "Bank").slice(0, 60), Date.now()).run();
        try { await plaidSync(env, me.uid); } catch (e) { console.log("first sync", e.message); }
        return json(await plaidSummary(env, me.uid));
      }
      if (path === "/api/plaid/sync") { await plaidSync(env, me.uid); return json(await plaidSummary(env, me.uid)); }
      if (path === "/api/plaid/unlink") {
        const it = await env.DB.prepare("SELECT * FROM pup_plaid WHERE item_id = ? AND ukey = ?").bind(String(b.item_id || ""), me.uid).first();
        if (!it) return json({ error: "not found" }, 404);
        try { await plaid(env, "/item/remove", { access_token: await unseal(env, it.enc) }); } catch (e) { console.log("remove", e.message); }
        await env.DB.batch(["pup_plaid", "pup_tx", "pup_accts"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE item_id = ? AND ukey = ?`).bind(it.item_id, me.uid)));
        return json(await plaidSummary(env, me.uid));
      }
    } catch (e) {
      console.log("plaid", e.message, JSON.stringify(e.plaid || {}).slice(0, 300));
      const code = e.plaid?.error_code;
      return json({ error: code === "ITEM_LOGIN_REQUIRED" ? "Your bank needs you to sign in again. Unlink and reconnect it." : code === "PRODUCT_NOT_READY" ? "Your bank is still sending transactions. Try again in a minute." : "The bank connection hit a snag. Try again soon." }, 502);
    }
    return json({ error: "not found" }, 404);
  }
  if (path === "/api/delete-account") {
    const acct = await env.DB.prepare("SELECT * FROM pup_accounts WHERE uid = ?").bind(me.uid).first();
    if (!acct || !okPass(b.password) || !sameStr(await pwHash(b.password, acct.salt), acct.hash)) return json({ error: "That password isn't right." }, 403);
    if (plaidOn(env)) { const { results: its } = await env.DB.prepare("SELECT enc FROM pup_plaid WHERE ukey = ?").bind(me.uid).all(); for (const it of its) { try { await plaid(env, "/item/remove", { access_token: await unseal(env, it.enc) }); } catch {} } }
    await env.DB.prepare("DELETE FROM pup_tfa WHERE uid = ?").bind(me.uid).run();
    await env.DB.batch(["pup_plaid", "pup_tx", "pup_accts", "pup_mail", "pup_msgs"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE ukey = ?`).bind(me.uid)));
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
    if (await limited(env, "test:" + me.uid, 20, 3600_000)) return json({ error: "slow down" }, 429);
    return json({ sent: await sendTo(env, b.key, { title: String(b.title || "Pawsitive").slice(0, 100), body: String(b.body || "").slice(0, 200), tag: "test" }) });
  }
  if (path === "/api/steps") {
    if (await limited(env, "ai:" + me.uid, 60, 3600_000)) return json({ steps: [] });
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
    if (await limited(env, "ics:" + me.uid, 30, 3600_000)) return json({ error: "slow down" }, 429);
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

const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.plaid.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com https://*.plaid.com; frame-src https://cdn.plaid.com https://*.plaid.com; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
function harden(res) {
  const r = new Response(res.body, res), h = r.headers;
  h.set("x-content-type-options", "nosniff"); h.set("referrer-policy", "no-referrer"); h.set("x-frame-options", "DENY");
  h.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  h.set("permissions-policy", "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)");
  h.set("cross-origin-opener-policy", "same-origin");
  if ((h.get("content-type") || "").startsWith("text/html")) h.set("content-security-policy", CSP);
  if ((h.get("content-type") || "").startsWith("application/json")) h.set("cache-control", "no-store");
  return r;
}
export default {
  async fetch(req, env) { return harden(await route(req, env)); },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runReminders(env));
  },
};
async function route(req, env) {
  {
    const { pathname } = new URL(req.url);
    if (pathname === "/" || pathname === "/index.html") return asset("app.html", "text/html; charset=utf-8");
    if (pathname === "/manifest.webmanifest") return new Response(MANIFEST, { headers: { "content-type": "application/manifest+json" } });
    if (pathname === "/sw.js") return new Response(SW, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
    if (pathname === "/icon-192.png" || pathname === "/favicon.ico") return asset("icon-192.png", "image/png");
    if (pathname === "/icon-512.png") return asset("icon-512.png", "image/png");
    if (pathname === "/apple-touch-icon.png" || pathname === "/apple-touch-icon-precomposed.png") return asset("icon-180.png", "image/png");
    if (pathname.startsWith("/api/")) return api(req, env, pathname);
    if (pathname === "/oauth/mail") return mailCallback(req, env);
    const ics = pathname.match(/^\/ics\/([0-9a-f-]{36})\/([a-z0-9-]+\.ics)$/);
    if (ics) {
      await init(env);
      const row = await env.DB.prepare("SELECT body FROM pup_ics WHERE id = ?").bind(ics[1]).first();
      if (!row) return new Response("This calendar link expired. Tap 📲 again in Pawsitive.", { status: 404 });
      return new Response(row.body, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `inline; filename="${ics[2]}"` } });
    }
    return new Response("Not found", { status: 404 });
  }
}
// Tries current Workers AI models in order, so one model being retired doesn't break the feature.
async function aiRun(env, opts) {
let last;
for (const m of ["@cf/meta/llama-3.2-3b-instruct", "@cf/ibm-granite/granite-4.0-h-micro", "@cf/zai-org/glm-4.7-flash", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.2-1b-instruct"]) {
try { const r = await env.AI.run(m, opts); const t = typeof r?.response === "string" ? r.response : r?.choices?.[0]?.message?.content; if (t) return { response: t }; } catch (e) { last = e; console.log("model failed", m, String(e).slice(0, 140)); }
}
throw last || new Error("no model answered");
}
