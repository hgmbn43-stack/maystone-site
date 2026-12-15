// AI receptionist call-summary relay (15 Dec 2026). Grok's API tool can't use the Apps Script web app directly
// (302 redirect), so Grok posts here and this forwards to "Maystone – Receptionist texts" and answers 200 itself.
// POST {"key":"<texts script key>","client":"blundell","summary":"..."}  ->  {"ok":true} | {"ok":false,"error":"..."}
// The key is passed straight through (never stored here); the texts script checks it and sends the SMS via Twilio.
// Test mode: a summary containing "MAYSTONE TEST" is logged but NOT forwarded, so no text is sent.
// Every hit is written to the function logs (Supabase > Edge Functions > rc-text > Logs) so missed texts can be traced.
const TEXTS_EXEC =
  "https://script.google.com/macros/s/AKfycbwF2DE1PdlL0FyaD-wkaEctMRaZ6cY8nokru3yTTjUl0Arg9o6D03JAk5GSVH4FA-kJ/exec";

const json = (o: unknown) =>
  new Response(JSON.stringify(o), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

Deno.serve(async (req) => {
  const at = new Date().toISOString();
  try {
    const u = new URL(req.url);
    let body: Record<string, unknown> = {};
    if (req.method === "POST") {
      const t = await req.text();
      try { body = JSON.parse(t || "{}") || {}; } catch { body = { summary: t }; }
    }
    const key = String(body.key ?? u.searchParams.get("key") ?? "");
    const client = String(body.client ?? u.searchParams.get("client") ?? "blundell");
    const summary = String(body.summary ?? u.searchParams.get("summary") ?? "").slice(0, 1200);
    const extra: Record<string, unknown> = { ...body };
    delete extra.key;
    console.log(JSON.stringify({ at, hit: "rc-text", client, summary, extra }));
    if (!key) return json({ ok: false, error: "no key" });
    if (/MAYSTONE TEST/i.test(summary)) {
      console.log(JSON.stringify({ at, test: true, forwarded: false }));
      return json({ ok: true, test: true });
    }
    const fwd = { ...extra, summary };
    const r = await fetch(`${TEXTS_EXEC}?key=${encodeURIComponent(key)}&client=${encodeURIComponent(client)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fwd),
      redirect: "follow",
    });
    const txt = await r.text();
    console.log(JSON.stringify({ at, forwarded: true, status: r.status, reply: txt.slice(0, 300) }));
    let out: Record<string, unknown> = {};
    try { out = JSON.parse(txt); } catch { out = { ok: r.ok }; }
    return json({ ok: !!out.ok, error: out.ok ? undefined : (out.error || `texts script ${r.status}`) });
  } catch (e) {
    console.log(JSON.stringify({ at, error: String(e) }));
    return json({ ok: false, error: "relay error" });
  }
});
