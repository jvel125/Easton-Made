"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Sign } from "@/components/Sign";
import { getBrowserClient } from "@/lib/supabase";
import { fmtDate, loadShopData, money, money0, monthly, summarize, todayLocal, topTasks } from "@/lib/data";
import type { Product, ShopData, Task } from "@/lib/types";

type Res = PromiseLike<{ error: { message: string } | null }>;
const TABS = ["overview", "money", "products", "checklist"] as const;
type Tab = (typeof TABS)[number];
type View = "sales" | "purchases" | "budget";
type Adding = "sale" | "purchase" | "idea";
const isTab = (t: string) => (TABS as readonly string[]).includes(t);
/** Old links used ?tab=sales and ?tab=purchases; both now live under Money. */
const toTab = (t?: string | null): Tab => (t === "sales" || t === "purchases" ? "money" : t === "ideas" ? "products" : t && isTab(t) ? (t as Tab) : "overview");

export function ShopApp({ initial, loadError, initialTab }: { initial: ShopData | null; loadError?: string; initialTab?: string }) {
  const sb = getBrowserClient();
  const [data, setData] = useState<ShopData | null>(initial);
  const [err, setErr] = useState(loadError ?? "");
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<"owner" | "helper" | null>(null);
  const [tab, setTab] = useState<Tab>(toTab(initialTab));
  const [msg, setMsg] = useState("");
  const [view, setView] = useState<View>(initialTab === "purchases" ? "purchases" : "sales");
  const [adding, setAdding] = useState<Adding | null>(null);
  const [msgAt, setMsgAt] = useState<"form" | "tasks">("form");
  const [showLogin, setShowLogin] = useState(false);

  const refresh = useCallback(async (signedIn = false) => {
    if (!sb) return;
    try { setData(await loadShopData(sb, signedIn)); setErr(""); } catch (e) { setErr((e as Error).message); }
  }, [sb]);

  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    if (!initial) refresh();
    const q = new URLSearchParams(window.location.search);
    const t = q.get("t");
    if (t === "sale" || t === "purchase") setAdding(t);
    const tb = q.get("tab");
    if (tb) { setTab(toTab(tb)); if (tb === "purchases") setView("purchases"); }
    return () => sub.subscription.unsubscribe();
  }, [sb, initial, refresh]);

  useEffect(() => {
    if (!sb || !session) { setRole(null); return; }
    setShowLogin(false);
    sb.from("admins").select("role").limit(1).then(({ data }) => {
      const r = data?.[0]?.role;
      setRole(r === "owner" || r === "helper" ? r : null);
    });
    refresh(true);
  }, [sb, session, refresh]);

  useEffect(() => {
    if (role && window.location.hash === "#add") { setTab("overview"); setAdding((a) => a ?? "sale"); }
  }, [role]);

  const run = async (label: string, fn: () => Res, at: "form" | "tasks" = "form") => {
    if (!sb) return false;
    setMsgAt(at);
    setMsg("Saving…");
    const { error } = await fn();
    if (error) { setMsg(`Could not save ${label}: ${error.message}`); return false; }
    setMsg(`Saved: ${label}`);
    await refresh(true);
    return true;
  };

  const s = data ? summarize(data) : null;
  const saveTask = (t: Task, patch: Partial<Task>, label: string) =>
    run(label, () => sb!.from("tasks").update(patch).eq("id", t.id), "tasks");
  const addTask = (r: TaskIn) => run("task", () => sb!.from("tasks").insert(r), "tasks");
  const addIdea = (idea: string) => run("idea", () => sb!.from("ideas").insert({ idea }));
  const nextTaskSort = Math.max(0, ...(data?.tasks ?? []).map((t) => t.sort)) + 1;
  const top = data ? topTasks(data.tasks, 3) : [];
  const open = data && s ? data.tasks.length - s.done : 0;
  const edit = role === "owner" && !!sb;
  const canSell = (role === "owner" || role === "helper") && !!sb;
  const go = (t: Tab, v?: View) => { setTab(t); setAdding(null); setMsg(""); if (v) setView(v); window.scrollTo({ top: 0 }); };
  const toggle = (a: Adding) => { setMsg(""); setAdding((cur) => (cur === a ? null : a)); };
  const maxBar = data ? Math.max(1, ...data.budget.map((b) => Math.max(b.planned, s!.byCat[b.category] || 0))) : 1;

  const tabLabel: Record<Tab, string> = { overview: "Overview", money: "Money", products: "Products", checklist: "To do" };

  return (
    <main className="wrap">
      <header className="topbar">
        <div className="tb-row">
          <Sign small />
          <div className="tb-r">
            {sb && (session
              ? <button className="ghost" onClick={() => sb.auth.signOut()}>Sign out</button>
              : <button className="ghost" onClick={() => setShowLogin((v) => !v)} aria-expanded={showLogin}>{showLogin ? "Close" : "Sign in"}</button>)}
          </div>
        </div>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <button key={t} type="button" className={tab === t ? "on" : ""} aria-current={tab === t ? "page" : undefined} onClick={() => go(t)}>
              {tabLabel[t]}
            </button>
          ))}
        </nav>
      </header>

      {sb && !session && showLogin && <Login />}

      {err && <section className="panel warn"><p>Could not load the shop data: {err}</p></section>}
      {session && !role && (
        <section className="panel warn"><p>Signed in as {session.user.email}, but that email is not on the shop team list, so changes will not save.</p></section>
      )}

      {data && s && tab === "overview" && (
        <>
          <section className="score first" aria-label="Key figures">
            <button type="button" className="kpi hot" onClick={() => go("money", "sales")}>
              <span className="lab">Sales</span>
              <strong className="num">{money(s.revenue)}</strong>
            </button>
            <button type="button" className="kpi" onClick={() => go("money", "purchases")}>
              <span className="lab">Spent</span>
              <strong className="num">{money(s.spent)}</strong>
            </button>
            <button type="button" className="kpi" onClick={() => go("money", "budget")}>
              <span className="lab">To pay back</span>
              <strong className="num">{money(Math.max(0, s.spent - s.revenue))}</strong>
            </button>
          </section>
          <div className="meter payback"><div style={{ width: `${s.payback}%` }} /></div>
          <p className="muted small">{Math.round(s.payback)}% of startup costs paid back</p>

          {canSell && (
            <div className="quick" role="group" aria-label="Quick add">
              <button type="button" className={adding === "sale" ? "go on" : "go"} aria-expanded={adding === "sale"} onClick={() => toggle("sale")}>+ Sale</button>
              {edit && <button type="button" className={adding === "purchase" ? "go on" : "go"} aria-expanded={adding === "purchase"} onClick={() => toggle("purchase")}>+ Purchase</button>}
              <button type="button" className={adding === "idea" ? "go on" : "go"} aria-expanded={adding === "idea"} onClick={() => toggle("idea")}>+ Idea</button>
            </div>
          )}
          {canSell && adding && (
            <section className="panel" id="add">
              <div className="ph"><h2>New {adding}</h2></div>
              {adding === "sale" && <SaleForm products={data.products.filter((p) => p.active)} onAdd={(r) => run("sale", () => sb!.from("sales").insert(r))} />}
              {adding === "purchase" && edit && <PurchaseForm categories={data.budget.map((b) => b.category)} onAdd={(r) => run("purchase", () => sb!.from("purchases").insert(r))} />}
              {adding === "idea" && <IdeaForm onAdd={addIdea} />}
              <p className="msg" role="status" aria-live="polite">{msgAt === "form" ? msg : ""}</p>
            </section>
          )}

          <section className="panel" id="next-tasks">
            <div className="ph">
              <h2>To do</h2>
              <button type="button" className="linkbtn" onClick={() => go("checklist")}>{open > top.length ? `See all ${open}` : "Full list"}</button>
            </div>
            {top.length
              ? <TaskList tasks={top} nextId={s.next?.id} edit={edit} onSave={saveTask} />
              : <p className="muted">Everything is done.</p>}
            {edit && <p className="msg" role="status" aria-live="polite">{msgAt === "tasks" ? msg : ""}</p>}
          </section>
        </>
      )}

      {data && s && tab === "money" && (
        <>
          <div className="seg full first" role="group" aria-label="Money view">
            {(["sales", "purchases", "budget"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => { setMsg(""); setView(v); }}>{v[0].toUpperCase() + v.slice(1)}</button>
            ))}
          </div>
      {view === "sales" && (
        <section className="panel">
          <div className="ph">
            <h2>Sales</h2>
            <p>{money(s.revenue)} in sales · {money(s.materials)} materials · <b>{money(s.profit)} profit</b></p>
          </div>
          {canSell && <button className="go wide-btn" onClick={() => { go("overview"); setAdding("sale"); }}>+ Add a sale</button>}
          <Rows
            empty="No sales yet."
            rows={data.sales.map((p) => ({
              id: p.id, title: p.item, amount: p.amount,
              meta: [
                fmtDate(p.date),
                p.qty > 1 ? `${p.qty} × ${money(p.amount / p.qty)}` : "",
                p.customer || "",
                p.channel || "",
                p.material_cost ? `profit ${money(p.amount - p.material_cost)}` : "",
              ].filter(Boolean).join(" · "),
            }))}
            onDelete={edit ? (id, t) => confirm(`Delete sale "${t}"?`) && run("delete sale", () => sb!.from("sales").delete().eq("id", id)) : undefined}
          />
          <p className="msg" role="status" aria-live="polite">{msg}</p>
        </section>
      )}

      {view === "purchases" && (
        <section className="panel">
          <div className="ph"><h2>Purchases</h2><p>{money(s.spent)} spent · {money(s.left)} left</p></div>
          {edit && <button className="go wide-btn" onClick={() => { go("overview"); setAdding("purchase"); }}>+ Add a purchase</button>}
          <Rows
            empty="No purchases yet."
            rows={data.purchases.map((p) => ({ id: p.id, title: p.item, amount: p.amount, meta: `${fmtDate(p.date)} · ${p.vendor} · ${p.category}` }))}
            onDelete={edit ? (id, t) => confirm(`Delete purchase "${t}"?`) && run("delete purchase", () => sb!.from("purchases").delete().eq("id", id)) : undefined}
          />
          <p className="msg" role="status" aria-live="polite">{msg}</p>
        </section>
      )}

          {view === "budget" && (
            <>
              <section className="panel" id="budget">
                <div className="ph">
                  <h2>Budget</h2>
                  <p>{money(s.left)} left of {money0(data.cap)}</p>
                </div>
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
              <Monthly data={data} />
            </>
          )}
        </>
      )}

      {data && s && tab === "products" && (
        <section className="panel first">
          <div className="ph"><h2>Products</h2><p>Price, material cost and profit per item{edit ? " · change a number and tap away to save" : ""}</p></div>
          <ProductList products={edit ? data.products : data.products.filter((p) => p.active)} sales={data.sales} edit={edit}
            onSave={(id, patch, label) => run(label, () => sb!.from("products").update(patch).eq("id", id))} />
          {edit && <ProductForm nextSort={(data.products.at(-1)?.sort ?? 0) + 1} onAdd={(r) => run("product", () => sb!.from("products").insert(r))} />}
          <p className="msg" role="status" aria-live="polite">{msg}</p>
        </section>
      )}

      {data && s && tab === "checklist" && (
        <section className="panel first">
          <div className="ph"><h2>To do</h2><p>{s.done} of {data.tasks.length} done{edit ? " · tick a task when it is done, star it to keep it on the Overview" : ""}</p></div>
          <TaskList full tasks={data.tasks} nextId={s.next?.id} edit={edit} onSave={saveTask}
            onDelete={(t) => confirm(`Delete task "${t.task}"?`) && run("delete task", () => sb!.from("tasks").delete().eq("id", t.id), "tasks")} />
          {edit && <TaskForm nextSort={nextTaskSort} onAdd={addTask} />}
          <p className="msg" role="status" aria-live="polite">{msg}</p>
        </section>
      )}

      {data && tab === "products" && (
        <section className="panel" id="ideas">
          <div className="ph"><h2>Print ideas</h2><p>Things we might make</p></div>
          {canSell ? (
            <>
              <IdeaForm onAdd={addIdea} />
              {data.ideas.length ? (
                <ul className="ideas">
                  {data.ideas.map((i) => (
                    <li key={i.id}>
                      <div><span>{i.idea}</span><span className="meta">{fmtDate(i.created_at)}</span></div>
                      {edit && <button type="button" className="rm" aria-label={`Delete ${i.idea}`}
                        onClick={() => confirm(`Delete idea "${i.idea}"?`) && run("delete idea", () => sb!.from("ideas").delete().eq("id", i.id))}>Delete</button>}
                    </li>
                  ))}
                </ul>
              ) : <p className="muted">No ideas yet.</p>}
            </>
          ) : <p className="muted">Sign in to see and add ideas.</p>}
          <p className="msg" role="status" aria-live="polite">{msg}</p>
        </section>
      )}

      <footer className="foot">
        <span>Made on our street, for yours.</span>
        <span>Easton Made</span>
      </footer>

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

type SaleIn = { date: string; item: string; qty: number; amount: number; channel: string; material_cost: number; customer: string; product_id: number | null };
function SaleForm({ products, onAdd }: { products: Product[]; onAdd: (r: SaleIn) => Promise<boolean> }) {
  const blank = { date: todayLocal(), item: "", qty: "1", amount: "", channel: "", cost: "", customer: "", productId: "" };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const product = products.find((p) => String(p.id) === f.productId) ?? null;

  // With a product picked, total and material cost follow the quantity.
  const fill = (next: typeof f) => {
    const p = products.find((x) => String(x.id) === next.productId);
    if (!p) return next;
    const q = Math.max(1, parseInt(next.qty, 10) || 1);
    return { ...next, item: p.name, amount: (p.price * q).toFixed(2), cost: (p.material_cost * q).toFixed(2) };
  };

  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        const amount = Math.round(parseFloat(f.amount) * 100) / 100;
        const qty = Math.max(1, parseInt(f.qty, 10) || 1);
        if (!f.item.trim() || !(amount > 0)) { setErr("Pick a product or type an item, and an amount above $0."); return; }
        setErr("");
        const material_cost = Math.max(0, Math.round((parseFloat(f.cost) || 0) * 100) / 100);
        if (await onAdd({ date: f.date, item: f.item.trim(), qty, amount, channel: f.channel.trim(), material_cost, customer: f.customer.trim(), product_id: product?.id ?? null }))
          setF({ ...blank, date: f.date, channel: f.channel });
      }}
    >
      {products.length > 0 && (
        <div className="chips wide-row" role="group" aria-label="Product">
          {products.map((p) => (
            <button key={p.id} type="button" className={f.productId === String(p.id) ? "chip on" : "chip"}
              aria-pressed={f.productId === String(p.id)}
              onClick={() => setF(fill({ ...f, productId: f.productId === String(p.id) ? "" : String(p.id) }))}>
              {p.name} <span>{money(p.price)}</span>
            </button>
          ))}
          <button type="button" className={!f.productId ? "chip on" : "chip"} aria-pressed={!f.productId}
            onClick={() => setF({ ...f, productId: "", item: "", amount: "", cost: "" })}>Other item</button>
        </div>
      )}
      <label>Date<input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
      {!product && <label className="wide">Item<input required maxLength={120} placeholder="10 clear window clips" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} /></label>}
      <label>Qty
        <div className="stepper">
          <button type="button" aria-label="One less" onClick={() => setF(fill({ ...f, qty: String(Math.max(1, (parseInt(f.qty, 10) || 1) - 1)) }))}>−</button>
          <input type="number" min="1" step="1" inputMode="numeric" value={f.qty} onChange={(e) => setF(fill({ ...f, qty: e.target.value }))} />
          <button type="button" aria-label="One more" onClick={() => setF(fill({ ...f, qty: String((parseInt(f.qty, 10) || 0) + 1) }))}>+</button>
        </div>
      </label>
      <label>Total ($)<input type="number" min="0.01" step="0.01" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
      <label>Material cost ($)<input type="number" min="0" step="0.01" inputMode="decimal" placeholder="Filament used" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} /></label>
      <label>Customer (optional)<input maxLength={80} placeholder="Name" autoComplete="off" value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })} /></label>
      <label className="wide">Where sold (optional)<input maxLength={60} placeholder="Shopify, Instagram, in person" value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })} /></label>
      {(() => { const a = parseFloat(f.amount) || 0, c = parseFloat(f.cost) || 0; return a > 0 ? <p className="hint">Profit on this sale: <b>{money(a - c)}</b></p> : null; })()}
      <button className="go">Add sale</button>
      {err && <p className="err">{err}</p>}
    </form>
  );
}

function IdeaForm({ onAdd }: { onAdd: (idea: string) => Promise<boolean> }) {
  const [idea, setIdea] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="addline"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!idea.trim() || busy) return;
        setBusy(true);
        if (await onAdd(idea.trim())) setIdea("");
        setBusy(false);
      }}
    >
      <input required maxLength={200} aria-label="Print idea" placeholder="Print idea" value={idea} onChange={(e) => setIdea(e.target.value)} />
      <button className="go" disabled={busy}>Add</button>
    </form>
  );
}

function Monthly({ data }: { data: ShopData }) {
  const rows = monthly(data, 6);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.sales, r.spent)));
  const total = rows.reduce((a, r) => a + r.profit, 0);
  return (
    <section className="panel" id="monthly">
      <div className="ph"><h2>By month</h2><p>Last 6 months · {money(total)} profit after materials</p></div>
      <div className="months" role="img" aria-label={rows.map((r) => `${r.label}: ${money(r.sales)} sales, ${money(r.profit)} profit, ${money(r.spent)} spent`).join("; ")}>
        {rows.map((r) => (
          <div className="mcol" key={r.key}>
            <div className="mbars">
              <div className="mb spent" style={{ height: `${(r.spent / max) * 100}%` }} title={`Spent ${money(r.spent)}`} />
              <div className="mb sales" style={{ height: `${(r.sales / max) * 100}%` }} title={`Sales ${money(r.sales)}`}>
                <div className="mb profit" style={{ height: r.sales ? `${Math.max(0, r.profit / r.sales) * 100}%` : 0 }} />
              </div>
            </div>
            <span className="mval num">{r.sales ? money0(r.sales) : ""}</span>
            <span className="mlab">{r.label}</span>
          </div>
        ))}
      </div>
      <div className="legend"><span><i className="k-sales" />Sales</span><span><i className="k-profit" />Profit</span><span><i className="k-spent" />Spent</span></div>
    </section>
  );
}

function ProductList({ products, sales, edit, onSave }: {
  products: Product[]; sales: ShopData["sales"]; edit: boolean;
  onSave: (id: number, patch: Partial<Product>, label: string) => unknown;
}) {
  if (!products.length) return <p className="muted">No products yet.</p>;
  return (
    <ul className="products">
      {products.map((p) => {
        const sold = sales.filter((s) => s.product_id === p.id).reduce((a, s) => a + s.qty, 0);
        const each = p.price - p.material_cost;
        const margin = p.price ? Math.round((each / p.price) * 100) : 0;
        return (
          <li key={p.id} className={p.active ? "" : "archived"}>
            <div className="pname"><b>{p.name}</b><span className="meta">{sold ? `${sold} sold` : "None sold yet"}{p.active ? "" : " · hidden"}</span></div>
            <div className="pnums">
              <label>Price{edit
                ? <input type="number" min="0" step="0.01" inputMode="decimal" defaultValue={p.price.toFixed(2)} onBlur={(e) => { const v = Number(e.target.value); if (v >= 0 && v !== p.price) onSave(p.id, { price: v }, `${p.name} price`); }} />
                : <b className="num">{money(p.price)}</b>}</label>
              <label>Material{edit
                ? <input type="number" min="0" step="0.01" inputMode="decimal" defaultValue={p.material_cost.toFixed(2)} onBlur={(e) => { const v = Number(e.target.value); if (v >= 0 && v !== p.material_cost) onSave(p.id, { material_cost: v }, `${p.name} material cost`); }} />
                : <b className="num">{money(p.material_cost)}</b>}</label>
              <label>Profit each<b className="num">{money(each)} <span className="muted">({margin}%)</span></b></label>
            </div>
            {edit && <button className="rm" onClick={() => onSave(p.id, { active: !p.active }, p.active ? `${p.name} hidden` : `${p.name} shown`)}>{p.active ? "Hide" : "Show"}</button>}
          </li>
        );
      })}
    </ul>
  );
}

function ProductForm({ nextSort, onAdd }: { nextSort: number; onAdd: (r: { name: string; price: number; material_cost: number; sort: number }) => Promise<boolean> }) {
  const [f, setF] = useState({ name: "", price: "", cost: "" });
  return (
    <form
      className="form inline"
      onSubmit={async (e) => {
        e.preventDefault();
        const price = Math.round((parseFloat(f.price) || 0) * 100) / 100;
        if (!f.name.trim() || !(price > 0)) return;
        if (await onAdd({ name: f.name.trim(), price, material_cost: Math.round((parseFloat(f.cost) || 0) * 100) / 100, sort: nextSort })) setF({ name: "", price: "", cost: "" });
      }}
    >
      <label className="wide">New product<input maxLength={120} placeholder="Battery caddy, AA" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label>Price ($)<input type="number" min="0.01" step="0.01" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
      <label>Material ($)<input type="number" min="0" step="0.01" inputMode="decimal" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} /></label>
      <button className="go">Add product</button>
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

/** Overview shows a short list; the Checklist tab (full) also has due dates, stars and delete. */
function TaskList({ tasks, nextId, edit, full, onSave, onDelete }: {
  tasks: Task[]; nextId?: number; edit: boolean; full?: boolean;
  onSave: (t: Task, patch: Partial<Task>, label: string) => unknown;
  onDelete?: (t: Task) => unknown;
}) {
  // Set after load: the server's date can differ from the viewer's.
  const [today, setToday] = useState("");
  useEffect(() => setToday(todayLocal()), []);
  return (
    <ul className={edit ? "tasks edit" : "tasks"}>
      {tasks.map((t) => {
        const late = !t.done && !!t.due_date && !!today && t.due_date < today;
        const when = t.when_label || (t.due_date ? fmtDate(t.due_date) : "");
        return (
          <li key={t.id} className={[t.done ? "done" : t.id === nextId ? "nxt" : "", edit && full ? "full" : ""].join(" ").trim()}>
            {edit ? (
              <input
                type="checkbox" checked={t.done} aria-label={`Done: ${t.task}`}
                onChange={(e) => onSave(t, { done: e.target.checked }, e.target.checked ? "task done" : "task reopened")}
              />
            ) : (
              <span className="box" aria-hidden="true">{t.done ? "✓" : ""}</span>
            )}
            <span className="t">{t.task}{late && <span className="late"> Overdue</span>}</span>
            {when && <span className="when">{when}</span>}
            {edit && full && (
              <span className="tctl">
                <input
                  type="date" key={t.due_date ?? ""} defaultValue={t.due_date ?? ""} aria-label={`Due date: ${t.task}`}
                  onBlur={(e) => { const v = e.target.value || null; if (v !== t.due_date) onSave(t, { due_date: v, when_label: "" }, "due date"); }}
                />
                {!t.done && (
                  <button type="button" className={t.starred ? "star on" : "star"} aria-pressed={t.starred} aria-label={`Keep on Overview: ${t.task}`}
                    onClick={() => onSave(t, { starred: !t.starred }, t.starred ? "star removed" : "starred for the Overview")}>{t.starred ? "★" : "☆"}</button>
                )}
                {onDelete && <button type="button" className="rm" onClick={() => onDelete(t)}>Delete</button>}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type TaskIn = { task: string; due_date: string | null; when_label: string; sort: number };
function TaskForm({ nextSort, onAdd }: { nextSort: number; onAdd: (r: TaskIn) => Promise<boolean> }) {
  const [task, setTask] = useState("");
  const [due, setDue] = useState("");
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="form inline"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!task.trim() || busy) return;
        setBusy(true);
        if (await onAdd({ task: task.trim(), due_date: due || null, when_label: when.trim(), sort: nextSort })) { setTask(""); setDue(""); setWhen(""); }
        setBusy(false);
      }}
    >
      <label className="wide">New task<input required maxLength={140} placeholder="What needs doing?" value={task} onChange={(e) => setTask(e.target.value)} /></label>
      <label>Due date<input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
      <label>Or in words (optional)<input maxLength={40} placeholder="After first sales" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
      <button className="go" disabled={busy}>Add task</button>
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
