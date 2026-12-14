// Reporte de ventas en CSV para Google Sheets (=IMPORTDATA).
// GET ?slug=<evento>&key=<llave>. La llave se compara con su hash en report_keys (solo servidor). Incluye el nombre del comprador (no correo ni celular); la llave solo la tiene el organizador.
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

function safeEq(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function sha256(t: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const fmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false,
});
const csv = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const slug = url.searchParams.get("slug") ?? "";
  const key = url.searchParams.get("key") ?? "";
  const { data: ev } = await sb.from("events").select("id").eq("slug", slug).maybeSingle();
  if (!ev || !key) return new Response("forbidden", { status: 403 });
  const { data: rk } = await sb.from("report_keys").select("key_hash").eq("event_id", ev.id).maybeSingle();
  if (!rk || !safeEq(await sha256(key), rk.key_hash)) return new Response("forbidden", { status: 403 });

  const { data: orders, error } = await sb.from("orders")
    .select("reference, paid_at, buyer_name, items, qty, subtotal, platform_fee, gateway_fee, total")
    .eq("event_id", ev.id).eq("status", "paid").order("paid_at", { ascending: true });
  if (error) return new Response("error", { status: 500 });

  const rows = [["Fecha pago", "Referencia", "Comprador", "Batch", "Boletas", "Precio boletas", "Cargo Cupo", "Comision pasarela (est.)", "Total pagado"]];
  for (const o of orders ?? []) {
    const batch = [...new Set((o.items ?? []).map((i: { name: string }) => i.name))].join(" + ");
    rows.push([
      o.paid_at ? fmt.format(new Date(o.paid_at)) : "", o.reference, (o.buyer_name ?? "").trim(), batch, o.qty,
      o.subtotal, o.platform_fee ?? 0, o.gateway_fee ?? 0, o.total,
    ]);
  }
  const body = rows.map((r) => r.map(csv).join(",")).join("\n") + "\n";
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store" } });
});
