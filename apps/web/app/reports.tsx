import { useState } from "react";
import { Download, Printer, Plus, SlidersHorizontal } from "lucide-react";
import type { Space } from "./workspace";
import { report, periods, csv } from "./finance";
import type { Store } from "./operations";
export default function Reports({
  space,
  db,
  today,
  open,
  settings,
}: {
  space: Space;
  db: Store;
  today: string;
  open: (i: number) => void;
  settings: () => void;
}) {
  const [from, start] = useState(today.slice(0, 7) + "-01"),
    [to, end] = useState(today),
    [page, go] = useState(0);
  const currency = space.details?.currency || "";
  const money = (v: number) =>
    (v / 100).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const data = report(db, space, from, to);
  const byDate = periods(data.lines, (l) =>
    l.date.slice(0, from.slice(0, 7) === to.slice(0, 7) ? 10 : 7),
  ).reverse();
  const peak = Math.max(
    1,
    ...byDate.map((t) => Math.max(t.income, t.cost + t.expense)),
  );
  const categories = periods(data.lines, (l) => l.category).sort(
    (a, b) => b.income + b.expense - a.income - a.expense,
  );
  function download() {
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv(data.lines, currency)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "Openbase-" + from + "-" + to + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function range(a: string, b: string) {
    start(a);
    end(b);
    go(0);
  }
  const pm = new Date(today.slice(0, 7) + "-01T00:00:00Z");
  pm.setUTCDate(0);
  const last = pm.toISOString().slice(0, 10);
  const invalid = !from || !to || from > to || to > today;
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(data.lines.length / 15) - 1),
  );
  return (
    <div className="reports">
      <div className="dashTitle">
        <div>
          <h1>Financial reports</h1>
          <p>
            {space.name} · {currency || "Currency unspecified"} · Owner view
          </p>
        </div>
        <div className="reportActions">
          <button disabled={invalid || !data.lines.length} onClick={download}>
            <Download />
            Export CSV
          </button>
          <button disabled={invalid} onClick={() => window.print()}>
            <Printer />
            Print
          </button>
        </div>
      </div>
      <div className="reportFilters">
        <label>
          From
          <input
            type="date"
            value={from}
            max={today}
            onChange={(e) => range(e.target.value, to)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={to}
            max={today}
            onChange={(e) => range(from, e.target.value)}
          />
        </label>
        <button onClick={() => range(today.slice(0, 7) + "-01", today)}>
          This month
        </button>
        <button onClick={() => range(last.slice(0, 7) + "-01", last)}>
          Last month
        </button>
        <button onClick={() => range(today.slice(0, 4) + "-01-01", today)}>
          Year to date
        </button>
      </div>
      {invalid ? (
        <p role="alert">Choose a valid date range ending today or earlier.</p>
      ) : (
        <>
          <div className="reportStats">
            {[
              ["Recorded income", data.income],
              ["Direct costs", data.cost],
              ["Expenses", data.expense],
              ["Net result", data.net],
            ].map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{money(Number(v))}</b>
                {k === "Net result" && (
                  <span>
                    {data.margin === null
                      ? "No margin yet"
                      : data.margin.toFixed(1) + "% margin"}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="reportActions">
            {["Other income", "Expenses"].map((name) => {
              const i = space.modules.findIndex(
                (m) => m.name === name && m.enabled !== false,
              );
              return i < 0 ? (
                <button key={name} onClick={settings}>
                  <SlidersHorizontal />
                  Enable {name}
                </button>
              ) : space.modules[i].add !== false ? (
                <button key={name} onClick={() => open(i)}>
                  <Plus />
                  Add {name === "Expenses" ? "expense" : "other income"}
                </button>
              ) : null;
            })}
          </div>
          <p>
            Includes workflow receipts, membership payment records and other
            income, less recorded sale costs and expenses. Enter each payment
            once. Unrecorded costs are excluded.
          </p>
          {data.excluded.length > 0 && (
            <details>
              <summary>
                {data.excluded.length} incomplete or invalid entries excluded
                across all dates
              </summary>
              {data.excluded.map((x, i) => (
                <p key={i}>{x}</p>
              ))}
            </details>
          )}
          {data.balances.length > 0 && (
            <section>
              <h2>Outstanding today</h2>
              <p>
                Current unpaid balances across all dates. Blank paid amounts
                count as zero.
              </p>
              {data.balances.map((b) => (
                <div className="reportLine" key={b.source}>
                  {b.source} · {b.count} open <b>{money(b.amount)}</b>
                </div>
              ))}
            </section>
          )}
          {data.billed.length > 0 && (
            <section>
              <h2>Sales and service records</h2>
              <p>
                These records have no payment confirmation. They are separate
                from income. Linked orders are already covered by workflow
                receipts.
              </p>
              {data.billed.map((b) => (
                <div className="reportLine" key={b.source}>
                  {b.source} · {b.count} entries<b>{money(b.amount)}</b>
                </div>
              ))}
            </section>
          )}
          {!data.lines.length ? (
            <section>
              <h2>No transactions in this period</h2>
              <p>
                Use a dashboard workflow or record a dated income or expense.
                You can also change the date range.
              </p>
            </section>
          ) : (
            <>
              <section>
                <h2>Income and costs</h2>
                <p>
                  Only dates with entries are shown. Costs include expenses.
                </p>
                {byDate.map((t) => (
                  <div className="period" key={t.label}>
                    <b>{t.label}</b>
                    <div>
                      {[t.income, t.cost + t.expense].map((v, i) => (
                        <div key={i}>
                          <span>{i ? "Costs" : "Income"}</span>
                          <div>
                            <i style={{ width: (100 * v) / peak + "%" }} />
                          </div>
                          <b>{money(v)}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
              <section>
                <h2>By category</h2>
                {categories.map((t) => (
                  <div className="reportLine" key={t.label}>
                    <span>
                      {t.label} · {t.count}
                    </span>
                    <b>{money(t.net)}</b>
                  </div>
                ))}
              </section>
              <section>
                <h2>Transactions ({data.lines.length})</h2>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {[
                          "Date",
                          "Entry",
                          "Income",
                          "Direct cost",
                          "Expense",
                          "Net",
                        ].map((n) => (
                          <th key={n}>{n}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.lines.map((l, i) => (
                        <tr
                          key={i}
                          className={
                            Math.floor(i / 15) !== current ? "offPage" : ""
                          }
                        >
                          <td>{l.date}</td>
                          <td>
                            {l.name}
                            <p>{l.source}</p>
                          </td>
                          {[
                            l.income,
                            l.cost,
                            l.expense,
                            l.income - l.cost - l.expense,
                          ].map((v, j) => (
                            <td key={j}>{money(v)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.lines.length > 15 && (
                  <div className="bar">
                    <button disabled={!current} onClick={() => go(current - 1)}>
                      Previous
                    </button>
                    Page {current + 1} of {Math.ceil(data.lines.length / 15)}
                    <button
                      disabled={(current + 1) * 15 >= data.lines.length}
                      onClick={() => go(current + 1)}
                    >
                      Next
                    </button>
                  </div>
                )}
              </section>
            </>
          )}
          <p>
            Report period · {from} to {to} · Enabled features only
          </p>
        </>
      )}
    </div>
  );
}
