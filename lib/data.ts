import type { SupabaseClient } from "@supabase/supabase-js";
import type { ShopData } from "./types";

const num = (v: unknown) => Number(v) || 0;

const SALE_PUBLIC_COLS = "id,date,item,qty,amount,channel,material_cost,created_at";

/** signedIn: signed-in users may read customer names; visitors may not. */
export async function loadShopData(sb: SupabaseClient, signedIn = false): Promise<ShopData> {
  const [settings, budget, purchases, sales, tasks] = await Promise.all([
    sb.from("settings").select("cap").eq("id", 1).maybeSingle(),
    sb.from("budget_lines").select("*").order("sort"),
    sb.from("purchases").select("*").order("date", { ascending: false }).order("id", { ascending: false }),
    sb.from("sales").select(signedIn ? "*" : SALE_PUBLIC_COLS).order("date", { ascending: false }).order("id", { ascending: false }),
    sb.from("tasks").select("*").order("sort"),
  ]);
  const err = settings.error || budget.error || purchases.error || sales.error || tasks.error;
  if (err) throw new Error(err.message);
  return {
    cap: num(settings.data?.cap) || 1000,
    budget: (budget.data ?? []).map((b) => ({ ...b, planned: num(b.planned), sort: num(b.sort) })),
    purchases: (purchases.data ?? []).map((p) => ({ ...p, amount: num(p.amount) })),
    sales: ((sales.data ?? []) as unknown as Record<string, unknown>[]).map((s) => ({ ...(s as object), amount: num(s.amount), qty: num(s.qty) || 1, material_cost: num(s.material_cost) })) as ShopData["sales"],
    tasks: (tasks.data ?? []).map((t) => ({ ...t, sort: num(t.sort) })),
  };
}

export function summarize(d: ShopData) {
  const spent = d.purchases.reduce((s, p) => s + p.amount, 0);
  const revenue = d.sales.reduce((s, p) => s + p.amount, 0);
  const materials = d.sales.reduce((s, p) => s + (p.material_cost || 0), 0);
  const byCat: Record<string, number> = {};
  d.purchases.forEach((p) => { byCat[p.category] = (byCat[p.category] || 0) + p.amount; });
  const done = d.tasks.filter((t) => t.done).length;
  const next = d.tasks.find((t) => !t.done) ?? null;
  return {
    spent,
    left: d.cap - spent,
    pct: Math.max(0, Math.min(100, (spent / d.cap) * 100)),
    revenue,
    materials,
    profit: revenue - materials,
    payback: spent ? Math.min(100, (revenue / spent) * 100) : 0,
    byCat,
    done,
    next,
    onPlan: d.budget.filter((b) => (byCat[b.category] || 0) <= b.planned).length,
  };
}

export const money = (v: number) =>
  "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money0 = (v: number) => "$" + Math.round(v).toLocaleString("en-US");
const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
export const fmtDate = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  return m ? `${months[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : s;
};
export const todayLocal = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
