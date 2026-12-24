// Supabase Edge Function: pipeline-hook
// One door for everything that moves someone through the Maystone pipeline.
//   POST ?src=apply   -> apply form (maystone.uk/apply)
//   POST ?src=click   -> a tracked link was opened (maystone.uk/go/<code>); not logged in the inbox
//   POST ?src=step    -> an application visitor reached a step (drop-off chart); not logged in the inbox
//   POST ?src=calcom  -> Cal.com webhook (booked / rescheduled / cancelled / no-show)
//   POST ?src=zoom    -> Zoom webhook (registered / joined)
//   POST ?src=stripe  -> Stripe webhook (paid invoice -> first sale)
//   POST ?src=webinar -> the webinar page (Base44): registered -> Booked, joined -> Showed up, no_show -> flag.
//                        Must send header x-maystone-key = pipeline_settings.webinar_key (shown to Harvey in the portal).
//   POST ?src=webinar-register -> our own page maystone.uk/webinar: saves a seat -> Booked (public, honeypot)
//   POST ?src=webinar-join     -> Join button on maystone.uk/webinar: returns the Meet link; inside the session window -> Showed up
//   POST ?src=webinar-code     -> end-of-session code word: "stayed to the end" (stayed_at) -> the portal makes their login
//   GET  ?src=webinar-info     -> public: next session time + whether the apply page shows the webinar button
// Secrets (Harvey pastes them in Supabase > Edge Functions > Secrets, never in code):
//   CALCOM_SECRET, ZOOM_SECRET, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.

import { createClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@17";

const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("MAYSTONE_SECRET_KEY") || "";
const db = createClient(Deno.env.get("SUPABASE_URL")!, KEY, { auth: { persistSession: false } });
const ORDER = ["applied","booked","attended","onboarded","trial","first_sale","pro","coach","team_leader","partner"];
const enc = new TextEncoder();

const cors = {
  "Access-Control-Allow-Origin": "https://maystone.uk",
  "Access-Control-Allow-Headers": "content-type, x-maystone-key",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "content-type": "application/json" } });

async function hmacHex(secret: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const same = (a: string, b: string) => a.length === b.length && [...a].every((c, i) => c === b[i]);

function ukPhone(p?: string | null) {
  if (!p) return null;
  let d = p.replace(/[^\d+]/g, "");
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (d.startsWith("07")) d = "+44" + d.slice(1);
  if (d.startsWith("44")) d = "+" + d;
  return d.length >= 11 ? d : null;
}

async function findPerson(email?: string | null, phone?: string | null) {
  if (email) {
    const { data } = await db.from("pipeline_people").select("*").ilike("email", email.trim()).neq("status", "anonymised").limit(1);
    if (data?.length) return data[0];
  }
  const ph = ukPhone(phone);
  if (ph) {
    const { data } = await db.from("pipeline_people").select("*").eq("phone", ph).neq("status", "anonymised").limit(1);
    if (data?.length) return data[0];
  }
  return null;
}

// Only ever moves people forward, never back down the ladder
async function moveTo(p: any, stage: string, source: string, extra: Record<string, unknown> = {}) {
  const forward = ORDER.indexOf(stage) > ORDER.indexOf(p.stage);
  const patch: Record<string, unknown> = { ...extra };
  if (forward) patch.stage = stage;
  if (p.status === "dormant") patch.status = "active";
  if (Object.keys(patch).length) {
    await db.from("pipeline_people").update(patch).eq("id", p.id);
  }
  return forward;
}
async function logEvent(pid: string, type: string, source: string, details: Record<string, unknown> = {}) {
  await db.from("pipeline_events").insert({ pipeline_id: pid, type, source, details });
}

// ---------- apply form ----------
async function apply(body: any) {
  if (body.website) return json({ ok: true }); // honeypot: bots fill hidden fields
  const name = String(body.name ?? "").trim().slice(0, 80);
  const email = String(body.email ?? "").trim().toLowerCase().slice(0, 120);
  const phone = ukPhone(body.phone);
  if (!name || (!email && !phone)) return json({ ok: false, error: "name and email or phone needed" }, 400);
  const existing = await findPerson(email, phone);
  if (existing) {
    await logEvent(existing.id, "reapplied", "apply_form", { source: body.utm_source ?? null, ad: body.utm_content ?? null });
    if (existing.status === "dormant") await db.from("pipeline_people").update({ status: "active" }).eq("id", existing.id);
    return json({ ok: true, id: existing.id, again: true });
  }
  const { data, error } = await db.from("pipeline_people").insert({
    name, email: email || null, phone,
    town: String(body.town ?? "").slice(0, 60) || null,
    area: String(body.area ?? "").slice(0, 60) || null,
    source: body.utm_source ?? (body.ref ? "referral" : "organic"),
    campaign: body.utm_campaign ?? null,
    ad: body.utm_content ?? null,
    whatsapp_optin: body.whatsapp_optin === true || body.whatsapp_optin === "on",
    notes: String(body.why ?? "").slice(0, 1000) || null,
    link_code: cleanCode(body.go),
    answers: cleanAnswers(body.answers),
  }).select("id").single();
  if (error) return json({ ok: false, error: "save failed" }, 500);
  return json({ ok: true, id: data.id });
}

// ---------- tracked links (maystone.uk/go/<code>) ----------
function cleanCode(c: unknown) { const v = String(c ?? "").toLowerCase().trim(); return /^[a-z0-9][a-z0-9-]{0,39}$/.test(v) ? v : null; }
function cleanAnswers(a: any) {
  if (!a || typeof a !== "object") return {};
  const o: Record<string, unknown> = {};
  for (const k of ["status", "experience", "hours", "kit", "after", "found", "best_time", "adult", "why"]) {
    const v = a[k]; if (v == null) continue;
    o[k] = Array.isArray(v) ? v.slice(0, 4).map((x) => String(x).slice(0, 60)) : String(v).slice(0, k === "why" ? 300 : 60);
  }
  return o;
}
async function click(body: any, req: Request) {
  const code = cleanCode(body.code); if (!code) return json({ ok: false }, 400);
  let ref: string | null = null; try { ref = body.ref ? new URL(String(body.ref)).host.slice(0, 80) : null; } catch { ref = null; }
  await db.from("pipeline_clicks").insert({ code, referrer: ref });
  return json({ ok: true });
}

// how far through the application a visitor got (no personal data: a random visit id + step number)
async function step(body: any) {
  const visit = String(body.visit ?? ""), st = Number(body.step);
  if (!/^[a-z0-9]{8,24}$/.test(visit) || !(st >= 0 && st <= 5)) return json({ ok: false }, 400);
  await db.from("pipeline_steps").upsert({ visit, step: st, code: cleanCode(body.go) }, { onConflict: "visit,step", ignoreDuplicates: true });
  return json({ ok: true });
}

// ---------- Cal.com ----------
async function calcom(raw: string, req: Request) {
  const secret = Deno.env.get("CALCOM_SECRET");
  if (!secret) return json({ error: "CALCOM_SECRET not set" }, 500);
  const sig = req.headers.get("x-cal-signature-256") ?? "";
  if (!same(sig, await hmacHex(secret, raw))) return json({ error: "bad signature" }, 401);
  const ev = JSON.parse(raw);
  const t = ev.triggerEvent as string;
  const a = ev.payload?.attendees?.[0] ?? {};
  const phone = a.phoneNumber ?? ev.payload?.responses?.attendeePhoneNumber?.value ?? ev.payload?.responses?.phone?.value;
  let p = await findPerson(a.email, phone);
  if (!p && t === "BOOKING_CREATED") {
    // booked without using the apply form: create them so nobody goes missing
    const { data } = await db.from("pipeline_people").insert({
      name: a.name ?? null, email: a.email?.toLowerCase() ?? null, phone: ukPhone(phone), source: "direct_booking",
    }).select("*").single();
    p = data;
  }
  if (!p) return json({ ok: true, skipped: "unknown person" });
  const start = ev.payload?.startTime ?? null;
  if (t === "BOOKING_CREATED" || t === "BOOKING_RESCHEDULED") {
    await moveTo(p, "booked", "calcom", { booking_at: start });
    await logEvent(p.id, t === "BOOKING_CREATED" ? "booked" : "rescheduled", "calcom", { at: start });
  } else if (t === "BOOKING_CANCELLED") {
    await db.from("pipeline_people").update({ booking_at: null }).eq("id", p.id);
    await logEvent(p.id, "cancelled", "calcom");
  } else if (t === "BOOKING_NO_SHOW_UPDATED" || t === "AFTER_HOSTS_CAL_VIDEO_NO_SHOW" || t === "AFTER_GUESTS_CAL_VIDEO_NO_SHOW") {
    await logEvent(p.id, "no_show", "calcom");
    await db.from("pipeline_people").update({ flag: "no_show" }).eq("id", p.id);
  } else if (t === "MEETING_ENDED") {
    await moveTo(p, "attended", "calcom");
  }
  return json({ ok: true });
}

// ---------- Zoom ----------
async function zoom(raw: string, req: Request) {
  const secret = Deno.env.get("ZOOM_SECRET");
  if (!secret) return json({ error: "ZOOM_SECRET not set" }, 500);
  const ev = JSON.parse(raw);
  if (ev.event === "endpoint.url_validation") {
    const plain = ev.payload.plainToken;
    return json({ plainToken: plain, encryptedToken: await hmacHex(secret, plain) });
  }
  const ts = req.headers.get("x-zm-request-timestamp") ?? "";
  const sig = req.headers.get("x-zm-signature") ?? "";
  if (!same(sig, "v0=" + (await hmacHex(secret, `v0:${ts}:${raw}`)))) return json({ error: "bad signature" }, 401);
  const o = ev.payload?.object ?? {};
  if (ev.event === "webinar.registration_created" || ev.event === "meeting.registration_created") {
    const r = o.registrant ?? {};
    let p = await findPerson(r.email, r.phone);
    if (!p) {
      const { data } = await db.from("pipeline_people").insert({
        name: [r.first_name, r.last_name].filter(Boolean).join(" ") || null,
        email: r.email?.toLowerCase() ?? null, phone: ukPhone(r.phone), source: "direct_booking",
      }).select("*").single();
      p = data;
    }
    if (p) { await moveTo(p, "booked", "zoom", { booking_at: o.start_time ?? null }); await logEvent(p.id, "booked", "zoom"); }
  } else if (ev.event === "webinar.participant_joined" || ev.event === "meeting.participant_joined") {
    const part = o.participant ?? {};
    const p = await findPerson(part.email, null);
    if (p) { await moveTo(p, "attended", "zoom"); await logEvent(p.id, "attended", "zoom"); }
  }
  return json({ ok: true });
}

// ---------- Stripe ----------
// A paid invoice whose metadata names the rep (rep_email) counts as that rep's sale.
async function stripe(raw: string, req: Request) {
  const key = Deno.env.get("STRIPE_SECRET_KEY"), whsec = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!key || !whsec) return json({ error: "Stripe secrets not set" }, 500);
  const s = new Stripe(key);
  let ev: Stripe.Event;
  try {
    ev = await s.webhooks.constructEventAsync(raw, req.headers.get("stripe-signature") ?? "", whsec);
  } catch { return json({ error: "bad signature" }, 401); }
  if (ev.type === "invoice.paid" || ev.type === "checkout.session.completed") {
    const o: any = ev.data.object;
    const repEmail = o.metadata?.rep_email ?? o.subscription_details?.metadata?.rep_email;
    if (!repEmail) return json({ ok: true, skipped: "no rep_email" });
    const p = await findPerson(repEmail, null);
    if (p) {
      await moveTo(p, "first_sale", "stripe");
      await logEvent(p.id, "payment", "stripe", { amount: (o.amount_paid ?? o.amount_total ?? 0) / 100, currency: o.currency, stripe_id: o.id });
    }
  }
  return json({ ok: true });
}

// ---------- Webinar page (Base44 or any page that can POST JSON) ----------
// Body: { event: "registered" | "joined" | "no_show", email, phone?, name?, session_at? (ISO), ref? }
async function webinar(body: any, req: Request) {
  const { data: k } = await db.from("pipeline_settings").select("value").eq("key", "webinar_key").single();
  const sent = req.headers.get("x-maystone-key") ?? String(body.key ?? "");
  if (!k?.value || !same(sent, k.value)) return json({ error: "bad key" }, 401);
  const ev = String(body.event ?? "").toLowerCase();
  if (!["registered", "joined", "no_show"].includes(ev)) return json({ error: "event must be registered, joined or no_show" }, 400);
  const email = String(body.email ?? "").trim().toLowerCase().slice(0, 120) || null;
  let p = await findPerson(email, body.phone);
  if (!p && ev === "registered") {
    // signed up for the webinar without applying first: add them so nobody goes missing
    const name = String(body.name ?? "").trim().slice(0, 80) || null;
    if (!email && !ukPhone(body.phone)) return json({ ok: false, error: "email or phone needed" }, 400);
    const { data } = await db.from("pipeline_people").insert({ name, email, phone: ukPhone(body.phone), source: "webinar" }).select("*").single();
    p = data;
  }
  if (!p) return json({ ok: true, skipped: "unknown person" });
  let at: string | null = null; try { at = body.session_at ? new Date(String(body.session_at)).toISOString() : null; } catch { at = null; }
  if (ev === "registered") { await moveTo(p, "booked", "webinar", at ? { booking_at: at } : {}); await logEvent(p.id, "booked", "webinar", { at }); }
  else if (ev === "joined") { await moveTo(p, "attended", "webinar", { flag: null }); await logEvent(p.id, "attended", "webinar"); }
  else { await db.from("pipeline_people").update({ flag: "no_show" }).eq("id", p.id); await logEvent(p.id, "no_show", "webinar"); }
  return json({ ok: true });
}

// ---------- our own webinar page (maystone.uk/webinar) ----------
async function settings(keys: string[]) {
  const { data } = await db.from("pipeline_settings").select("key,value").in("key", keys);
  const m: Record<string, string> = {}; (data ?? []).forEach((r: any) => { m[r.key] = r.value; }); return m;
}
function sessionAt(m: Record<string, string>) { const t = m.webinar_session_at ? Date.parse(m.webinar_session_at) : NaN; return isNaN(t) ? null : t; }
// Weekly schedule, UK time, e.g. "tue 19:00, thu 19:00, sat 12:00" (pipeline_settings.webinar_schedule)
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
function ukParts(t: number) {
  const o: Record<string, string> = {};
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, weekday: "short" })
    .formatToParts(new Date(t)).forEach((x) => { o[x.type] = x.value; });
  return o;
}
function ukToUtc(y: number, mo: number, d: number, h: number, mi: number) {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const p = ukParts(guess); const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  return guess - (shown - guess);
}
function slots(m: Record<string, string>, n = 6): number[] {
  const rules = String(m.webinar_schedule ?? "").toLowerCase().split(/[,;]/).map((r) => r.trim().match(/^(\w{3})\w*\s+(\d{1,2}):(\d{2})$/)).filter(Boolean) as RegExpMatchArray[];
  const out: number[] = [], from = Date.now() - 2 * 3600e3;
  const skip = String(m.webinar_skip ?? ""); // UK dates with no session, e.g. "2026-12-24, 2026-12-26"
  if (rules.length) {
    for (let i = 0; i < 21 && out.length < n; i++) {
      const p = ukParts(Date.now() + i * 864e5), wd = p.weekday.slice(0, 3).toLowerCase();
      if (skip.includes(`${p.year}-${p.month}-${p.day}`)) continue;
      rules.filter((r) => r[1] === wd).forEach((r) => { const t = ukToUtc(+p.year, +p.month, +p.day, +r[2], +r[3]); if (t > from && !out.includes(t)) out.push(t); });
    }
    out.sort((a, b) => a - b);
  } else { const t = sessionAt(m); if (t && t > from) out.push(t); }
  return out.slice(0, n);
}
// ---------- end-of-session code word ----------
// One simple word per session, the same every time it's worked out (from the private webinar_key + the session time),
// so the portal shows Harvey the same word. webinar_codes {"<ISO>":"WORD"} overrides it.
const WORDS = ["LIONS","ROCKET","TIGER","GOLD","FALCON","THUNDER","SUMMIT","HUSTLE","EAGLE","BOLT","LEGEND","PHOENIX","STORM","ANCHOR","RAPTOR","COMET",
  "BLAZE","TITAN","ORBIT","VIKING","MAVERICK","HARBOUR","GRAFT","ROOKIE","CHAMPION","CASTLE","RHINO","JAGUAR","SPARTAN","ATLAS","VOLT","EMPIRE"];
function fnv(s: string) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
function sessionCode(m: Record<string, string>, t: number) {
  const iso = new Date(t).toISOString();
  if (clean(m.webinar_code)) return clean(m.webinar_code);   // one fixed code for every session (Harvey: "2027")
  try { const o = JSON.parse(m.webinar_codes || "{}"); if (o[iso]) return clean(o[iso]); } catch { /* ignore */ }
  return WORDS[fnv((m.webinar_key || "") + "|" + iso) % WORDS.length];
}
function clean(w: unknown) { return String(w ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
function close1(a: string, b: string) {   // forgiving: same word, or one letter off (typo, missing or extra letter)
  if (a === b) return true; if (/\d/.test(b)) return false;   // number codes must be exact (2026 isn't 2027)
  if (Math.abs(a.length - b.length) > 1 || b.length < 4) return false;
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
  return d + (a.length - i) + (b.length - j) <= 1;
}
// Code window: 30 mins after the start until 3 hours after the start.
async function webinarCode(body: any) {
  if (body.website) return json({ ok: true });
  const email = String(body.email ?? "").trim().toLowerCase().slice(0, 120), code = clean(body.code);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "Pop in the email you booked with." });
  if (!code) return json({ ok: false, error: "Type the code from the end of the session." });
  const m = await settings(["webinar_session_at", "webinar_schedule", "webinar_skip", "webinar_key", "webinar_codes", "webinar_code"]);
  const now = Date.now(), list = slots(m, 8).filter((t) => now >= t + 30 * 60e3 && now <= t + 3 * 3600e3);
  if (!list.length) return json({ ok: false, error: "The code only works at the end of a live session. Book your seat and we'll see you there." });
  const hit = list.find((t) => close1(code, sessionCode(m, t)));
  if (hit == null) return json({ ok: false, error: "That's not today's code. Check the spelling and try again." });
  const p = await findPerson(email, null);
  if (!p) return json({ ok: false, error: "We can't find a booking for that email. Use the email you booked with." });
  const first = String(p.name ?? "").trim().split(/\s+/)[0] || "";
  if (p.stayed_at) return json({ ok: true, first, already: true, login: !!p.login_at });
  await moveTo(p, "attended", "webinar", { flag: null, stayed_at: new Date().toISOString(), stayed_session: new Date(hit).toISOString() });
  await logEvent(p.id, "stayed", "webinar", { session: new Date(hit).toISOString() });
  return json({ ok: true, first, login: !!p.login_at });
}

async function webinarRegister(body: any) {
  if (body.website) return json({ ok: true }); // honeypot
  const name = String(body.name ?? "").trim().slice(0, 80);
  const email = String(body.email ?? "").trim().toLowerCase().slice(0, 120);
  const phone = ukPhone(body.phone);
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "Add your first name and a real email." }, 400);
  const m = await settings(["webinar_session_at", "webinar_schedule", "webinar_skip"]); const list = slots(m, 8);
  const want = body.slot ? Date.parse(String(body.slot)) : NaN;
  const t = list.find((x) => x === want) ?? list[0] ?? null;
  const at = t ? new Date(t).toISOString() : null;
  let p = await findPerson(email, phone);
  if (!p) {
    const { data, error } = await db.from("pipeline_people").insert({
      name, email, phone, source: body.utm_source ?? (body.ref ? "referral" : "webinar"), ad: body.utm_content ?? null, link_code: cleanCode(body.go),
    }).select("*").single();
    if (error) return json({ ok: false, error: "Couldn't save your seat. Try again." }, 500);
    p = data;
  }
  await moveTo(p, "booked", "webinar", at ? { booking_at: at } : {});
  await logEvent(p.id, "booked", "webinar", { at, page: "maystone.uk/webinar" });
  return json({ ok: true, session_at: at });
}
async function webinarJoin(body: any) {
  const email = String(body.email ?? "").trim().toLowerCase().slice(0, 120);
  const m = await settings(["webinar_session_at", "webinar_schedule", "webinar_skip", "webinar_meet"]); const meet = m.webinar_meet || null;
  if (!meet) return json({ ok: false, error: "The link isn't ready yet. Try again in a minute." });
  const now = Date.now(), list = slots(m, 8);
  const live = list.find((t) => now >= t - 15 * 60e3 && now <= t + 2 * 3600e3);
  if (live == null && list.length) {
    const mine = body.slot ? Date.parse(String(body.slot)) : NaN;
    const next = !isNaN(mine) && mine > now ? mine : list.find((t) => t > now) ?? list[0];
    return json({ ok: false, early: true, session_at: new Date(next).toISOString() });
  }
  if (email) {
    const p = await findPerson(email, null);
    if (p) { await moveTo(p, "attended", "webinar", { flag: null }); await logEvent(p.id, "attended", "webinar", { page: "maystone.uk/webinar" }); }
  }
  return json({ ok: true, meet });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const src = new URL(req.url).searchParams.get("src") ?? "";
  if (req.method === "GET" && src === "webinar-info") {
    // public: the apply page asks whether to show the webinar button (nothing private here)
    const m = await settings(["webinar_url", "webinar_on", "webinar_session_at", "webinar_schedule", "webinar_skip"]); const list = slots(m, 6);
    return json({ on: m.webinar_on === "yes" && !!m.webinar_url, url: m.webinar_on === "yes" ? (m.webinar_url ?? null) : null,
      session_at: list[0] ? new Date(list[0]).toISOString() : null, slots: list.map((t) => new Date(t).toISOString()) });
  }
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const raw = await req.text();
  if (src === "click") { try { return await click(safeParse(raw), req); } catch { return json({ ok: false }, 500); } }
  if (src === "step") { try { return await step(safeParse(raw)); } catch { return json({ ok: false }, 500); } }
  const { data: row } = await db.from("pipeline_inbox").insert({
    provider: src, payload: src === "apply" || src.startsWith("webinar") ? { redacted: true } : safeParse(raw),
  }).select("id").single();
  try {
    let res: Response;
    if (src === "apply") res = await apply(safeParse(raw));
    else if (src === "calcom") res = await calcom(raw, req);
    else if (src === "zoom") res = await zoom(raw, req);
    else if (src === "stripe") res = await stripe(raw, req);
    else if (src === "webinar") res = await webinar(safeParse(raw), req);
    else if (src === "webinar-register") res = await webinarRegister(safeParse(raw));
    else if (src === "webinar-join") res = await webinarJoin(safeParse(raw));
    else if (src === "webinar-code") res = await webinarCode(safeParse(raw));
    else res = json({ error: "unknown src" }, 400);
    if (row) await db.from("pipeline_inbox").update({ handled: res.ok }).eq("id", row.id);
    return res;
  } catch (e) {
    if (row) await db.from("pipeline_inbox").update({ error: String(e).slice(0, 500) }).eq("id", row.id);
    return json({ error: "failed" }, 500);
  }
});

function safeParse(s: string) { try { return JSON.parse(s); } catch { return { raw: s.slice(0, 2000) }; } }
