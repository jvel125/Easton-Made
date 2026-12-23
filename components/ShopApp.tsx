"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Sign } from "@/components/Sign";
import { getBrowserClient } from "@/lib/supabase";
import { fmtDate, loadShopData, money, money0, summarize, todayLocal } from "@/lib/data";
import type { ShopData } from "@/lib/types";

type Res = PromiseLike<{ error: { message: string } | null }>;

export function ShopApp({ initial, loadError }: { initial: ShopData | null; loadError?: string }) {
  const sb = getBrowserClient();
  const [data, setData] = useState<ShopData | null>(initial);
  const [err, setErr] = useState(loadError ?? "");
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [msg, setMsg] = useState("");
  const [kind, setKind] = useState<"sale" | "purchase">("sale");
  const [showLogin, setShowLogin] = useState(false);

  const refresh = useCallback(async () => {
    if (!sb) return;
    try { setData(await loadShopData(sb)); setErr(""); } catch (e) { setErr((e as Error).message); }
  }, [sb]);

  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    if (!initial) refresh();
    const t = new URLSearchParams(window.location.search).get("t");
    if (t === "sale" || t === "purchase") setKind(t);
    return () => sub.subscription.unsubscribe();
  }, [sb, initial, refresh]);

  useEffect(() => {
    if (!sb || !session) { setIsAdmin(false); return; }
    setShowLogin(false);
    sb.from("admins").select("email").limit(1).then(({ data }) => setIsAdmin(Boolean(data && data.length)));
    refresh();
  }, [sb, session, refresh]);

  useEffect(() => {
    if (isAdmin && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [isAdmin]);

  const run = async (label: string, fn: () => Res) => {
    if (!sb) return false;
    setMsg("Saving…");
    const { error } = await fn();
    if (error) { setMsg(`Could not save ${label}: ${error.message}`); return false; }
    setMsg(`Saved: ${label}`);
    await refresh();
    return true;
  };

  const s = data ? summarize(data) : null;
  const edit = isAdmin && !!sb;
  const maxBar = data ? Math.max(1, ...data.budget.map((b) => Math.max(b.planned, s!.byCat[b.category] || 0))) : 1;

  return (
    <main className="wrap">
      <header className="topbar">
        <Sign small />
        <div className="tb-r">
          {sb && (session
            ? <button className="ghost" onClick={() => sb.auth.signOut()}>Sign out</button>
            : <button className="ghost" onClick={() => setShowLogin((v) => !v)} aria-expanded={showLogin}>{showLogin ? "Close" : "Owner sign in"}</button>)}
        </div>
      </header>

      {sb && !session && showLogin && <Login />}

      <section className="hero">
        <p className="eyebrow">Father and son 3D print shop</p>
        <h1>{s ? <>{money0(s.spent)} spent<span className="muted">, {money0(s.left)} left</span></> : "Shop progress"}</h1>
        {edit && <p className="muted">Signed in. Add sales and purchases below.</p>}
      </section>

      {err && <section className="panel warn"><p>Could not load the shop data: {err}</p></section>}
      {session && !isAdmin && (
        <section className="panel warn"><p>Signed in as {session.user.email}, but that email is not on the owner list, so changes will not save.</p></section>
      )}

      {data && s && (
        <>
          <section className="kpis" aria-label="Key figures">
            <div className="kpi hot">
              <span className="lab">Sales</span>
              <strong className="num">{money(s.revenue)}</strong>
              <span className="sub">
                {data.sales.length ? `${data.sales.length} order${data.sales.length === 1 ? "" : "s"} · ${Math.round(s.payback)}% of startup costs paid back` : "No orders yet"}
              </span>
              <div className="meter"><div style={{ width: `${s.payback}%` }} /></div>
            </div>
            <div className="kpi">
              <span className="lab">Startup money spent</span>
              <strong className="num">{money(s.spent)}</strong>
              <span className="sub">{money(s.left)} left of {money0(data.cap)}</span>
              <div className="meter"><div style={{ width: `${s.pct}%` }} /></div>
            </div>
            <div className="kpi">
              <span className="lab">Launch checklist</span>
              <strong className="num">{s.done} of {data.tasks.length}</strong>
              <span className="sub">{s.next ? `Next: ${s.next.task}` : "Everything is done"}</span>
              <div className="meter"><div style={{ width: `${data.tasks.length ? (s.done / data.tasks.length) * 100 : 0}%` }} /></div>
            </div>
          </section>

          {edit && (
            <section className="panel" id="add">
              <div className="ph">
                <h2>Add {kind === "sale" ? "a sale" : "a purchase"}</h2>
                <div className="seg" role="group" aria-label="Entry type">
                  <button type="button" aria-pressed={kind === "sale"} onClick={() => setKind("sale")}>Sale</button>
                  <button type="button" aria-pressed={kind === "purchase"} onClick={() => setKind("purchase")}>Purchase</button>
                </div>
              </div>
              {kind === "sale"
                ? <SaleForm onAdd={(r) => run("sale", () => sb!.from("sales").insert(r))} />
                : <PurchaseForm categories={data.budget.map((b) => b.category)} onAdd={(r) => run("purchase", () => sb!.from("purchases").insert(r))} />}
              <p className="msg" role="status" aria-live="polite">{msg}</p>
            </section>
          )}

          <div className="two">
            <section className="panel" id="sales">
              <div className="ph"><h2>Sales</h2><p>Newest first</p></div>
              <Rows
                empty="No sales yet."
                rows={data.sales.map((p) => ({
                  id: p.id, title: p.item, amount: p.amount,
                  meta: `${fmtDate(p.date)}${p.qty > 1 ? ` · ${p.qty} × ${money(p.amount / p.qty)}` : ""}${p.channel ? ` · ${p.channel}` : ""}`,
                }))}
                onDelete={edit ? (id, t) => confirm(`Delete sale "${t}"?`) && run("delete sale", () => sb!.from("sales").delete().eq("id", id)) : undefined}
              />
            </section>
            <section className="panel" id="purchases">
              <div className="ph"><h2>Purchases</h2><p>Newest first</p></div>
              <Rows
                empty="No purchases yet."
                rows={data.purchases.map((p) => ({ id: p.id, title: p.item, amount: p.amount, meta: `${fmtDate(p.date)} · ${p.vendor} · ${p.category}` }))}
                onDelete={edit ? (id, t) => confirm(`Delete purchase "${t}"?`) && run("delete purchase", () => sb!.from("purchases").delete().eq("id", id)) : undefined}
              />
            </section>
          </div>

          <section className="panel" id="budget">
            <div className="ph">
              <h2>The {money0(data.cap)} road</h2>
              <p>{Math.round(s.pct)}% used · {s.onPlan} of {data.budget.length} budget lines on plan</p>
            </div>
            <div className="road" role="img" aria-label={`${money(s.spent)} of ${money0(data.cap)} used`}>
              <div className="fill" style={{ width: `${s.pct}%` }} />
              <div className="dash" />
            </div>
            <div className="scale num"><span>$0</span><span>{money0(data.cap)}</span></div>
            <div className="lines">
              {data.budget.map((b) => {
                const sp = s.byCat[b.category] || 0;
                const over = sp > b.planned;
                return (
                  <div className="line" key={b.id}>
                    <div className="lt">
                      <span>{b.category}</span>
                      <span className={over ? "num over" : "num"}>
                        {money(sp)} of{" "}
                        {edit ? (
                          <input
                            className="plan-in" type="number" min="0" step="1" inputMode="decimal"
                            defaultValue={b.planned} aria-label={`${b.category} planned`}
                            onBlur={(e) => { const v = Number(e.target.value); if (v >= 0 && v !== b.planned) run(`${b.category} budget`, () => sb!.from("budget_lines").update({ planned: v }).eq("id", b.id)); }}
                          />
                        ) : money0(b.planned)}
                      </span>
                    </div>
                    <div className="bar">
                      <div className="plan" style={{ width: `${(b.planned / maxBar) * 100}%` }} />
                      <div className={over ? "sp over" : "sp"} style={{ width: `${(sp / maxBar) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel" id="checklist">
            <div className="ph"><h2>Launch checklist</h2>{edit && <p>Tick a task when it is done.</p>}</div>
            <ul className={edit ? "tasks edit" : "tasks"}>
              {data.tasks.map((t) => (
                <li key={t.id} className={t.done ? "done" : s.next?.id === t.id ? "nxt" : ""}>
                  {edit ? (
                    <input
                      type="checkbox" checked={t.done} aria-label={`Done: ${t.task}`}
                      onChange={(e) => run(e.target.checked ? "task done" : "task reopened", () => sb!.from("tasks").update({ done: e.target.checked }).eq("id", t.id))}
                    />
                  ) : (
                    <span className="box" aria-hidden="true">{t.done ? "✓" : ""}</span>
                  )}
                  <span className="t">{t.task}</span>
                  {t.when_label && <span className="when">{t.when_label}</span>}
                  {edit && <button className="rm" onClick={() => confirm(`Delete task "${t.task}"?`) && run("delete task", () => sb!.from("tasks").delete().eq("id", t.id))}>Delete</button>}
                </li>
              ))}
            </ul>
            {edit && <TaskForm nextSort={(data.tasks.at(-1)?.sort ?? 0) + 1} onAdd={(r) => run("task", () => sb!.from("tasks").insert(r))} />}
          </section>
        </>
      )}

      <footer className="foot">
        <span>Made on our street, for yours.</span>
        <span>Easton Made</span>
      </footer>

      {edit && (
        <a href="#add" className="fab" aria-label="Add a sale or purchase"
          onClick={(e) => { e.preventDefault(); document.getElementById("add")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </a>
      )}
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
    <section className="panel login" id="login">
      <div className="ph"><h2>Owner sign in</h2><p>Sign in to add sales and purchases.</p></div>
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

type SaleIn = { date: string; item: string; qty: number; amount: number; channel: string };
function SaleForm({ onAdd }: { onAdd: (r: SaleIn) => Promise<boolean> }) {
  const [f, setF] = useState({ date: todayLocal(), item: "", qty: "1", amount: "", channel: "" });
  const [err, setErr] = useState("");
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        const amount = Math.round(parseFloat(f.amount) * 100) / 100;
        const qty = Math.max(1, parseInt(f.qty, 10) || 1);
        if (!f.item.trim() || !(amount > 0)) { setErr("Add an item and an amount above $0."); return; }
        setErr("");
        if (await onAdd({ date: f.date, item: f.item.trim(), qty, amount, channel: f.channel.trim() })) setF({ ...f, item: "", qty: "1", amount: "" });
      }}
    >
      <label>Date<input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
      <label className="wide">Item<input required maxLength={120} placeholder="10 clear window clips" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} /></label>
      <label>Qty<input type="number" min="1" step="1" inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></label>
      <label>Total ($)<input type="number" min="0.01" step="0.01" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
      <label className="wide">Where sold (optional)<input maxLength={60} placeholder="Shopify, Instagram, in person" value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })} /></label>
      <button className="go">Add sale</button>
      {err && <p className="err">{err}</p>}
    </form>
  );
}

type PurchaseIn = { date: string; vendor: string; item: string; category: string; amount: number };
function PurchaseForm({ categories, onAdd }: { categories: string[]; onAdd: (r: PurchaseIn) => Promise<boolean> }) {
  const [f, setF] = useState({ date: todayLocal(), vendor: "", item: "", category: categories[0] ?? "", amount: "" });
  const [err, setErr] = useState("");
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        const amount = Math.round(parseFloat(f.amount) * 100) / 100;
        if (!f.item.trim() || !(amount > 0) || !f.category) { setErr("Add an item, a budget line and an amount above $0."); return; }
        setErr("");
        if (await onAdd({ date: f.date, vendor: f.vendor.trim() || "Other", item: f.item.trim(), category: f.category, amount })) setF({ ...f, vendor: "", item: "", amount: "" });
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
      <label>Total ($)<input type="number" min="0.01" step="0.01" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
      <button className="go">Add purchase</button>
      {err && <p className="err">{err}</p>}
    </form>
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

function Rows({ rows, empty, onDelete }: {
  rows: { id: number; title: string; meta: string; amount: number }[];
  empty: string;
  onDelete?: (id: number, title: string) => unknown;
}) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <table className="rows">
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td><div>{r.title}</div><div className="meta">{r.meta}</div></td>
            <td className="n num">{money(r.amount)}</td>
            {onDelete && <td className="x"><button className="rm" onClick={() => onDelete(r.id, r.title)} aria-label={`Delete ${r.title}`}>Delete</button></td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
