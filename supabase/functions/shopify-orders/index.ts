// Shopify "Order payment" webhook -> one row in public.sales.
// Needs the secret SHOPIFY_WEBHOOK_SECRET (from Shopify > Settings > Notifications > Webhooks).
// Until that secret is set, it records nothing.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const secret = Deno.env.get("SHOPIFY_WEBHOOK_SECRET") ?? "";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

async function validHmac(raw: string, header: string | null): Promise<boolean> {
  if (!header || !secret) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const expected = btoa(String.fromCharCode(...sig));
  if (expected.length !== header.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ header.charCodeAt(i);
  return diff === 0;
}

type Line = { title?: string; name?: string; quantity?: number; price?: string };

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  if (!secret) return new Response("Shopify sync is not set up yet", { status: 503 });
  const raw = await req.text();
  if (!(await validHmac(raw, req.headers.get("x-shopify-hmac-sha256")))) return new Response("bad signature", { status: 401 });

  let order: Record<string, unknown>;
  try { order = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  const orderId = String(order.id ?? "");
  if (!orderId) return new Response("no order id", { status: 400 });

  const lines = (order.line_items as Line[] | undefined) ?? [];
  const { data: products } = await db.from("products").select("id,name,material_cost");
  const byName = new Map((products ?? []).map((p) => [String(p.name).toLowerCase(), p]));

  let qty = 0, cost = 0, productId: number | null = null;
  const parts: string[] = [];
  for (const l of lines) {
    const q = Number(l.quantity) || 1;
    const title = String(l.title ?? l.name ?? "Item");
    qty += q;
    parts.push(`${q} x ${title}`);
    const p = byName.get(title.toLowerCase());
    if (p) { cost += Number(p.material_cost) * q; if (lines.length === 1) productId = p.id; }
  }

  const customer = order.customer as { first_name?: string; last_name?: string } | undefined;
  const who = customer ? [customer.first_name, customer.last_name ? customer.last_name[0] + "." : ""].filter(Boolean).join(" ") : "";
  const amount = Number(order.current_subtotal_price ?? order.subtotal_price ?? order.total_price ?? 0);
  const date = String(order.created_at ?? new Date().toISOString()).slice(0, 10);

  const { error } = await db.from("sales").upsert({
    date,
    item: (parts.join(", ") || `Shopify order ${order.name ?? orderId}`).slice(0, 200),
    qty: Math.max(1, qty),
    amount: Math.round(amount * 100) / 100,
    material_cost: Math.round(cost * 100) / 100,
    channel: "Shopify",
    customer: who,
    product_id: productId,
    source: "shopify",
    shopify_order_id: orderId,
  }, { onConflict: "shopify_order_id", ignoreDuplicates: true });

  if (error) return new Response(error.message, { status: 500 });
  return new Response("recorded");
});
