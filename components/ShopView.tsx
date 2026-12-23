import type { ShopData } from "@/lib/types";
import { fmtDate, money, money0, summarize } from "@/lib/data";

export function ShopView({ data }: { data: ShopData }) {
  const s = summarize(data);
  const maxBar = Math.max(1, ...data.budget.map((b) => Math.max(b.planned, s.byCat[b.category] || 0)));
  return (
    <>
      <section className="kpis" aria-label="Key figures">
        <div className="kpi hot">
          <span className="lab">Sales</span>
          <strong className="num">{money(s.revenue)}</strong>
          <span className="sub">
            {data.sales.length
              ? `${data.sales.length} order${data.sales.length === 1 ? "" : "s"} · ${Math.round(s.payback)}% of startup costs paid back`
              : "No orders yet"}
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

      <section className="panel" aria-labelledby="road-h">
        <div className="ph">
          <h2 id="road-h">The {money0(data.cap)} road</h2>
          <p>{Math.round(s.pct)}% of the startup budget used · {s.onPlan} of {data.budget.length} budget lines on plan</p>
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
                  <span className={over ? "num over" : "num"}>{money(sp)} of {money0(b.planned)}</span>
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

      <div className="two">
        <section className="panel" aria-labelledby="tasks-h">
          <div className="ph"><h2 id="tasks-h">Launch checklist</h2></div>
          <ul className="tasks">
            {data.tasks.map((t) => (
              <li key={t.id} className={t.done ? "done" : s.next?.id === t.id ? "nxt" : ""}>
                <span className="box" aria-hidden="true">{t.done ? "✓" : ""}</span>
                <span className="t">{t.task}</span>
                {t.when_label && <span className="when">{t.when_label}</span>}
              </li>
            ))}
          </ul>
        </section>
        <div className="stack">
          <section className="panel" aria-labelledby="sales-h">
            <div className="ph"><h2 id="sales-h">Sales</h2><p>Newest first</p></div>
            <Rows
              empty="No sales yet."
              rows={data.sales.map((p) => ({
                id: p.id,
                title: p.item,
                meta: `${fmtDate(p.date)}${p.qty > 1 ? ` · ${money(p.amount / p.qty)} each` : ""}${p.channel ? ` · ${p.channel}` : ""}`,
                amount: p.amount,
              }))}
            />
          </section>
          <section className="panel" aria-labelledby="buys-h">
            <div className="ph"><h2 id="buys-h">Purchases</h2><p>Newest first</p></div>
            <Rows
              empty="No purchases yet."
              rows={data.purchases.map((p) => ({
                id: p.id,
                title: p.item,
                meta: `${fmtDate(p.date)} · ${p.vendor} · ${p.category}`,
                amount: p.amount,
              }))}
            />
          </section>
        </div>
      </div>
    </>
  );
}

function Rows({ rows, empty }: { rows: { id: number; title: string; meta: string; amount: number }[]; empty: string }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <table className="rows">
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td><div>{r.title}</div><div className="meta">{r.meta}</div></td>
            <td className="n num">{money(r.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
