import type { SupabaseClient } from "@supabase/supabase-js";
import type { ShopData, Task } from "./types";

const num = (v: unknown) => Number(v) || 0;

const SALE_PUBLIC_COLS = "id,date,item,qty,amount,channel,material_cost,product_id,source,created_at";

/** signedIn: signed-in users may read customer names; visitors may not. */
export async function loadShopData(sb: SupabaseClient, signedIn = false): Promise<ShopData> {
  const [settings, budget, purchases, sales, tasks, products] = await Promise.all([
    sb.from("settings").select("cap").eq("id", 1).maybeSingle(),
    sb.from("budget_lines").select("*").order("sort"),
    sb.from("purchases").select("*").order("date", { ascending: false }).order("id", { ascending: false }),
    sb.from("sales").select(signedIn ? "*" : SALE_PUBLIC_COLS).order("date", { ascending: false }).order("id", { ascending: false }),
    sb.from("tasks").select("*").order("sort"),
    sb.from("products").select("*").order("sort").order("name"),
  ]);
  // Ideas are team-only, and a missing table must not break the rest of the page.
  const ideas = signedIn ? (await sb.from("ideas").select("id,idea,created_at").order("id", { ascending: false })).data ?? [] : [];
  const err = settings.error || budget.error || purchases.error || sales.error || tasks.error || products.error;
  if (err) throw new Error(err.message);
  return {
    ideas,
    cap: num(settings.data?.cap) || 1000,
    budget: (budget.data ?? []).map((b) => ({ ...b, planned: num(b.planned), sort: num(b.sort) })),
    purchases: (purchases.data ?? []).map((p) => ({ ...p, amount: num(p.amount) })),
    sales: ((sales.data ?? []) as unknown as Record<string, unknown>[]).map((s) => ({ ...(s as object), amount: num(s.amount), qty: num(s.qty) || 1, material_cost: num(s.material_cost) })) as ShopData["sales"],
    tasks: (tasks.data ?? []).map((t) => ({ ...t, sort: num(t.sort), due_date: t.due_date ?? null, starred: Boolean(t.starred) })),
    products: (products.data ?? []).map((p) => ({ ...p, price: num(p.price), material_cost: num(p.material_cost), sort: num(p.sort) })),
  };
}

/** Soonest due first; tasks without a date go last, in checklist order. */
export const byDue = (a: Task, b: Task) =>
  (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || a.sort - b.sort;

/** Open tasks for the Overview: starred ones get a spot first, the soonest due fill the rest. */
export function topTasks(tasks: Task[], n = 5) {
  return tasks
    .filter((t) => !t.done)
    .sort((a, b) => Number(b.starred) - Number(a.starred) || byDue(a, b))
    .slice(0, n)
    .sort(byDue);
}

export function summarize(d: ShopData) {
  const spent = d.purchases.reduce((s, p) => s + p.amount, 0);
  const revenue = d.sales.reduce((s, p) => s + p.amount, 0);
  const materials = d.sales.reduce((s, p) => s + (p.material_cost || 0), 0);
  const byCat: Record<string, number> = {};
  d.purchases.forEach((p) => { byCat[p.category] = (byCat[p.category] || 0) + p.amount; });
  const done = d.tasks.filter((t) => t.done).length;
  const next = d.tasks.filter((t) => !t.done).sort(byDue)[0] ?? null;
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

const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

/** Sales, profit and spending by month, oldest first, for the last `n` months. */
export function monthly(d: ShopData, n = 6) {
  const now = new Date();
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`);
  }
  const rows = keys.map((k) => ({ key: k, label: months[Number(k.slice(5)) - 1], sales: 0, profit: 0, spent: 0 }));
  const at = (date: string) => rows.find((r) => r.key === date.slice(0, 7));
  d.sales.forEach((s) => { const r = at(s.date); if (r) { r.sales += s.amount; r.profit += s.amount - (s.material_cost || 0); } });
  d.purchases.forEach((p) => { const r = at(p.date); if (r) r.spent += p.amount; });
  return rows;
}

export const money = (v: number) =>
  "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money0 = (v: number) => "$" + Math.round(v).toLocaleString("en-US");
export const fmtDate = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  return m ? `${months[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : s;
};
export const todayLocal = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
