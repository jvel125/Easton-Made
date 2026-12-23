"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Sign } from "@/components/Sign";
import { TabBar } from "@/components/TabBar";
import { getBrowserClient } from "@/lib/supabase";
import { fmtDate, loadShopData, money, money0, summarize, todayLocal } from "@/lib/data";
import type { ShopData } from "@/lib/types";

export default function Admin() {
  const sb = getBrowserClient();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [data, setData] = useState<ShopData | null>(null);
  const [msg, setMsg] = useState("");
  const [kind, setKind] = useState<"sale" | "purchase">("sale");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t");
    if (t === "purchase" || t === "sale") setKind(t);
  }, []);

  useEffect(() => {
    if (!data || !window.location.hash) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [data]);

  useEffect(() => {
    if (!sb) { setReady(true); return; }
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [sb]);

  const refresh = useCallback(async () => {
    if (!sb) return;
    try { setData(await loadShopData(sb)); } catch (e) { setMsg("Could not load: " + (e as Error).message); }
  }, [sb]);

  useEffect(() => {
    if (!sb || !session) { setIsAdmin(null); return; }
    sb.from("admins").select("email").limit(1).then(({ data }) => setIsAdmin(Boolean(data && data.length)));
    refresh();
  }, [sb, session, refresh]);

  if (!sb) return <Shell><p>Supabase is not connected yet. Add the two NEXT_PUBLIC_SUPABASE_* settings in Vercel.</p></Shell>;
  if (!ready) return <Shell><p className="muted">Loading…</p></Shell>;
  if (!session) return <Shell><Login /></Shell>;

  const run = async (label: string, fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setMsg("Saving…");
    const { error } = await fn();
    if (error) { setMsg(`Could not ${label}: ${error.message}`); return false; }
    setMsg(`Saved: ${label}`);
    await refresh();
    return true;
  };

  return (
    <Shell
      right={<button className="ghost" onClick={() => sb.auth.signOut()}>Sign out</button>}
    >
      {isAdmin === false && (
        <section className="panel warn">
          <p>You are signed in as {session.user.email}, but this email is not on the admin list, so changes will not save. Add it in Supabase (see README).</p>
        </section>
      )}
      <p className="msg" role="status" aria-live="polite">{msg}</p>
      {!data ? <p className="muted">Loading shop data…</p> : (
        <>
          <Summary data={data} />
          <section className="panel" id="add">
            <div className="ph">
              <h2>Add {kind === "sale" ? "a sale" : "a purchase"}</h2>
              <div className="seg" role="group" aria-label="Entry type">
                <button type="button" aria-pressed={kind === "sale"} onClick={() => setKind("sale")}>Sale</button>
                <button type="button" aria-pressed={kind === "purchase"} onClick={() => setKind("purchase")}>Purchase</button>
              </div>
            </div>
            {kind === "sale" ? (
              <SaleForm onAdd={(r) => run("sale", () => sb.from("sales").insert(r))} />
            ) : (
              <PurchaseForm
                categories={data.budget.map((b) => b.category)}
                onAdd={(r) => run("purchase", () => sb.from("purchases").insert(r))}
              />
            )}
          </section>

          <section className="panel" id="lists">
            <div className="ph"><h2>Sales</h2></div>
            <EditRows
              rows={data.sales.map((p) => ({ id: p.id, title: p.item, meta: `${fmtDate(p.date)} · qty ${p.qty}${p.channel ? " · " + p.channel : ""}`, amount: p.amount }))}
              onDelete={(id, t) => confirm(`Delete sale "${t}"?`) && run("delete sale", () => sb.from("sales").delete().eq("id", id))}
            />
          </section>

          <section className="panel">
            <div className="ph"><h2>Purchases</h2></div>
            <EditRows
              rows={data.purchases.map((p) => ({ id: p.id, title: p.item, meta: `${fmtDate(p.date)} · ${p.vendor} · ${p.category}`, amount: p.amount }))}
              onDelete={(id, t) => confirm(`Delete purchase "${t}"?`) && run("delete purchase", () => sb.from("purchases").delete().eq("id", id))}
            />
          </section>

          <section className="panel">
            <div className="ph"><h2>Launch checklist</h2><p>Tick a task to mark it done.</p></div>
            <ul className="tasks edit">
              {data.tasks.map((t) => (
                <li key={t.id} className={t.done ? "done" : ""}>
                  <input
                    type="checkbox"
                    checked={t.done}
                    aria-label={`Done: ${t.task}`}
                    onChange={(e) => run(e.target.checked ? "task done" : "task reopened", () => sb.from("tasks").update({ done: e.target.checked }).eq("id", t.id))}
                  />
                  <span className="t">{t.task}</span>
                  <span className="when">{t.when_label}</span>
                  <button className="rm" onClick={() => confirm(`Delete task "${t.task}"?`) && run("delete task", () => sb.from("tasks").delete().eq("id", t.id))}>Delete</button>
                </li>
              ))}
            </ul>
            <TaskForm
              nextSort={(data.tasks.at(-1)?.sort ?? 0) + 1}
              onAdd={(r) => run("task", () => sb.from("tasks").insert(r))}
            />
          </section>

          <section className="panel">
            <div className="ph"><h2>Budget lines</h2><p>Change a planned amount and click away to save.</p></div>
            <div className="budget-edit">
              {data.budget.map((b) => (
                <label key={b.id}>
                  <span>{b.category}</span>
                  <input
                    type="number" min="0" step="1" defaultValue={b.planned} inputMode="decimal"
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (v >= 0 && v !== b.planned) run(`${b.category} budget`, () => sb.from("budget_lines").update({ planned: v }).eq("id", b.id));
                    }}
                  />
                </label>
              ))}
            </div>
          </section>
        </>
      )}
    </Shell>
  );
}

function Shell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <main className="wrap">
      <header className="head">
        <div>
          <p className="eyebrow">Easton Made · shop admin</p>
          <h1>Sales and purchases</h1>
          <p className="muted"><Link href="/">View the progress page</Link></p>
        </div>
        <div className="head-r">{right}<Sign small /></div>
      </header>
      {children}
      <TabBar active="add" />
    </main>
  );
}

function Login() {
  const sb = getBrowserClient()!;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="panel login">
      <div className="ph"><h2>Sign in</h2><p>Only the shop owners can add sales and purchases.</p></div>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true); setErr("");
          const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
          setBusy(false);
          if (error) setErr(error.message);
        }}
      >
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="go" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        {err && <p className="err">{err}</p>}
      </form>
    </section>
  );
}

function Summary({ data }: { data: ShopData }) {
  const s = summarize(data);
  return (
    <section className="kpis">
      <div className="kpi hot"><span className="lab">Sales</span><strong className="num">{money(s.revenue)}</strong><span className="sub">{data.sales.length} orders</span></div>
      <div className="kpi"><span className="lab">Spent</span><strong className="num">{money(s.spent)}</strong><span className="sub">{money(s.left)} left of {money0(data.cap)}</span></div>
      <div className="kpi"><span className="lab">Checklist</span><strong className="num">{s.done} of {data.tasks.length}</strong><span className="sub">{s.next ? `Next: ${s.next.task}` : "All done"}</span></div>
    </section>
  );
}

type SaleIn = { date: string; item: string; qty: number; amount: number; channel: string };
function SaleForm({ onAdd }: { onAdd: (r: SaleIn) => Promise<boolean> }) {
  const [f, setF] = useState({ date: todayLocal(), item: "", qty: "1", amount: "", channel: "" });
  const [err, setErr] = useState("");
  return (
    <>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const amount = Math.round(parseFloat(f.amount) * 100) / 100;
          const qty = Math.max(1, parseInt(f.qty, 10) || 1);
          if (!f.item.trim() || !(amount > 0)) { setErr("Add an item and an amount above $0."); return; }
          setErr("");
          if (await onAdd({ date: f.date, item: f.item.trim(), qty, amount, channel: f.channel.trim() }))
            setF({ ...f, item: "", qty: "1", amount: "" });
        }}
      >
        <label>Date<input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label className="wide">Item<input required maxLength={120} placeholder="10 clear window clips" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} /></label>
        <label>Qty<input type="number" min="1" step="1" inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></label>
        <label>Amount ($)<input type="number" min="0.01" step="0.01" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
        <label className="wide">Where sold (optional)<input maxLength={60} placeholder="Shopify, Instagram, in person" value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })} /></label>
        <button className="go">Add sale</button>
        {err && <p className="err">{err}</p>}
      </form>
    </>
  );
}

type PurchaseIn = { date: string; vendor: string; item: string; category: string; amount: number };
function PurchaseForm({ categories, onAdd }: { categories: string[]; onAdd: (r: PurchaseIn) => Promise<boolean> }) {
  const [f, setF] = useState({ date: todayLocal(), vendor: "", item: "", category: categories[0] ?? "", amount: "" });
  const [err, setErr] = useState("");
  return (
    <>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const amount = Math.round(parseFloat(f.amount) * 100) / 100;
          if (!f.item.trim() || !(amount > 0) || !f.category) { setErr("Add an item, a budget line and an amount above $0."); return; }
          setErr("");
          if (await onAdd({ date: f.date, vendor: f.vendor.trim() || "Other", item: f.item.trim(), category: f.category, amount }))
            setF({ ...f, vendor: "", item: "", amount: "" });
        }}
      >
        <label>Date<input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label className="wide">Item<input required maxLength={120} placeholder="PLA filament, 2 spools (incl. tax)" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} /></label>
        <label>Vendor<input maxLength={60} placeholder="Amazon" value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} /></label>
        <label>Budget line
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>Amount ($)<input type="number" min="0.01" step="0.01" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
        <button className="go">Add purchase</button>
        {err && <p className="err">{err}</p>}
      </form>
    </>
  );
}

function TaskForm({ nextSort, onAdd }: { nextSort: number; onAdd: (r: { task: string; when_label: string; sort: number }) => Promise<boolean> }) {
  const [task, setTask] = useState("");
  const [when, setWhen] = useState("");
  return (
    <form
      className="form inline"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!task.trim()) return;
        if (await onAdd({ task: task.trim(), when_label: when.trim(), sort: nextSort })) { setTask(""); setWhen(""); }
      }}
    >
      <label className="wide">New task<input maxLength={140} value={task} onChange={(e) => setTask(e.target.value)} /></label>
      <label>When<input maxLength={40} placeholder="Late Jan" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
      <button className="go">Add task</button>
    </form>
  );
}

function EditRows({ rows, onDelete }: { rows: { id: number; title: string; meta: string; amount: number }[]; onDelete: (id: number, title: string) => unknown }) {
  if (!rows.length) return <p className="muted">Nothing yet.</p>;
  return (
    <table className="rows">
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td><div>{r.title}</div><div className="meta">{r.meta}</div></td>
            <td className="n num">{money(r.amount)}</td>
            <td className="x"><button className="rm" onClick={() => onDelete(r.id, r.title)}>Delete</button></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
