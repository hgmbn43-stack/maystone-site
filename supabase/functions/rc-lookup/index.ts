// AI receptionist demo line lookup (13 Dec 2026). Grok's API tool can't follow the Apps Script 302, so this answers 200 directly.
// POST {"phone":"<any format>","rclookup":"<key>"}  ->  {"found":true,"business":"...","trade":"..."} | {"found":false}
// Data: table rc_lookup (last 10 digits -> business, trade), copied from the Call Lists "AI receptionist list" tab by the
// portal's rcLookupSync (every 15 min). Business name + trade only; nothing else is stored or returned.
// The key is checked against its SHA-256 (the key itself isn't in this code). Wrong key, unknown number or any error = {"found":false}.
const KEY_SHA256 = "556e4f9971b716304243436b1e054805d0aa010fe656ad4408215f5fdd4c2079";
const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const json = (o: unknown) =>
  new Response(JSON.stringify(o), {
    status: 200,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Cache-Control": "no-store" },
  });

async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return json({});
  const no = { found: false };
  try {
    const u = new URL(req.url);
    let body: Record<string, unknown> = {};
    if (req.method === "POST") {
      const t = await req.text();
      try { body = JSON.parse(t || "{}") || {}; } catch { body = {}; }
    }
    const key = String(body.rclookup ?? u.searchParams.get("rclookup") ?? "");
    if (!key || (await sha256(key)) !== KEY_SHA256) return json(no);
    const digits = String(body.phone ?? u.searchParams.get("phone") ?? "").replace(/\D/g, "");
    if (digits.length < 10) return json(no);
    const k10 = digits.slice(-10);
    const r = await fetch(`${URL_}/rest/v1/rc_lookup?select=business,trade&phone10=eq.${k10}&limit=1`, {
      headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
    });
    if (!r.ok) return json(no);
    const rows = await r.json();
    if (!Array.isArray(rows) || !rows.length || !rows[0].business) return json(no);
    return json({ found: true, business: String(rows[0].business).slice(0, 80), trade: String(rows[0].trade || "").slice(0, 40) });
  } catch (_e) {
    return json(no);
  }
});
