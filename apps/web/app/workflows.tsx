import { permitted, workflowAllowed } from "./permissions";
import { useEffect, useState } from "react";
import { Zap, ArrowRight } from "lucide-react";
import {
  tools,
  rows,
  events,
  apply,
  type Store,
  type Business,
} from "./operations";

const key = "openbase-preview-1";
type Snapshot = Store & { spaces: Business[] };
function read(): Snapshot {
  return JSON.parse(localStorage.getItem(key) ?? '{"spaces":[],"records":{}}');
}
export default function Workflows({
  actor,
  business: b,
  currency,
  today,
  open,
  settings,
  refresh,
}: {
  actor: string;
  business: Business;
  currency?: string;
  today: string;
  open: (i: number, add?: boolean) => void;
  settings: () => void;
  refresh: () => void;
}) {
  const [db, set] = useState<Snapshot>(),
    [error, warn] = useState(""),
    [expanded, expand] = useState(false),
    [item, pick] = useState(""),
    [reverse, ask] = useState("");
  useEffect(() => {
    const reload = () => set(read());
    reload();
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, [b]);
  const tool = tools[b.category];
  if (!db || !tool) return null;
  const source = b.modules.find(
    (m) => m.name === tool.source && m.enabled !== false,
  );
  const options = rows(db, b, tool.source);
  const available =
    source &&
    source.edit !== false &&
    tool.required.every((k) => source.fields.some((f) => f.name === k));
  const log = events(db, b).filter((e) => !e.voided);
  const month = log.filter(
    (e) => e.day.startsWith(today.slice(0, 7)) && e.amount != null,
  );
  const money = (v: number) =>
    (currency ? currency + " " : "") +
    v.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const revenue = month.reduce((a, e) => a + (e.amount ?? 0), 0),
    cost = month.reduce((a, e) => a + (e.cost ?? 0), 0);
  const sale = tool.source === "Products" || tool.source === "Bottle stock";
  const low =
    source && sale
      ? options.flatMap((r) => {
          const threshold = log.find((e) => e.item === r.id)?.threshold;
          const value = (k: string) =>
            r.fields[source.fields.findIndex((f) => f.name === k)];
          const left =
            tool.source === "Products"
              ? value("Quantity")
              : Number(value("Opening (ml)")) - Number(value("Used (ml)") ?? 0);
          return threshold != null &&
            typeof left === "number" &&
            left <= threshold
            ? [
                r.fields[0] +
                  " (" +
                  Number(left.toFixed(6)) +
                  (tool.source === "Products" ? " units" : " ml") +
                  ")",
              ]
            : [];
        })
      : [];
  function save(data: Record<string, string>, id: string, undo?: string) {
    try {
      const next = read(),
        current = next.spaces.find((x) => x.id === b.id);
      if (
        !current ||
        JSON.stringify(permitted(current, actor)) !==
          JSON.stringify(b.modules) ||
        JSON.stringify(rows(next, b, tool.source)) !== JSON.stringify(options)
      )
        throw Error("The business changed. Reload before continuing.");
      if (!workflowAllowed(current, actor, tool.source) || (actor && undo))
        throw Error("Permission denied.");
      apply(next, current, id, data, today, undo);
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event("openbase-change"));
      set(next);
      expand(false);
      warn("");
      ask("");
      pick("");
      refresh();
    } catch (e) {
      warn((e as Error).message);
    }
  }
  return (
    <section className="workflow">
      <div className="dashTitle">
        <div>
          <h2>
            <Zap />
            {tool.title}
          </h2>
          <p>{tool.description}</p>
        </div>
        {!available ? (
          actor ? null : (
            <button onClick={settings}>Configure {tool.source}</button>
          )
        ) : !options.length ? (
          <button
            onClick={() =>
              open(b.modules.indexOf(source), source.add !== false)
            }
          >
            {source.add !== false ? "Add first record" : "View"} · {tool.source}
          </button>
        ) : (
          <button
            className="cta"
            onClick={() => {
              expand(!expanded);
              warn("");
              ask("");
            }}
          >
            {expanded ? "Cancel" : tool.title}
            <ArrowRight />
          </button>
        )}
      </div>
      {!available && (
        <p>
          Enable {tool.source} with editing in feature settings to use this
          workflow.
        </p>
      )}
      {expanded && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(
              Object.fromEntries(new FormData(e.currentTarget)) as Record<
                string,
                string
              >,
              item,
            );
          }}
        >
          <label>
            {tool.source}
            <select
              required
              value={item}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Select a record</option>
              {options.map((r, i) => (
                <option key={r.id} value={r.id}>
                  {i + 1}.{" "}
                  {r.fields
                    .filter((v) => v != null)
                    .slice(0, 5)
                    .join(" · ")}
                </option>
              ))}
            </select>
          </label>
          <div className="pair">
            {tool.inputs.map(([k, label, type, initial]) => (
              <label key={k}>
                {label}
                <input
                  name={k}
                  type={type}
                  required
                  min={type === "number" ? 0 : undefined}
                  step={type === "number" ? "any" : undefined}
                  defaultValue={initial}
                  maxLength={100}
                />
              </label>
            ))}
          </div>
          {sale && (
            <p>
              {b.modules.some(
                (x) =>
                  x.name === "Orders" && x.enabled !== false && x.add !== false,
              )
                ? "A linked order will be created."
                : "Saved in workflow history only. Enable Orders with Add to create linked orders."}
            </p>
          )}
          <button className="cta">Confirm {tool.title.toLowerCase()}</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {low.length > 0 && <p className="low">Low stock · {low.join(", ")}</p>}
      {month.length > 0 && (
        <div className="flowTotals">
          <span>
            This month · {month.length} {sale ? "sales" : "payments"}
          </span>
          <b>{money(revenue)} received</b>
          {sale && (
            <>
              <span>{money(cost)} cost</span>
              <b>{money(revenue - cost)} gross profit</b>
            </>
          )}
        </div>
      )}
      {log.length > 0 && (
        <details>
          <summary>Workflow history ({log.length})</summary>
          {log.map((e) => (
            <div className="flowEntry" key={e.id}>
              <div>
                <b>{e.name}</b> · {e.day}
                <p>
                  {e.detail}
                  {e.amount != null ? " · " + money(e.amount) : ""}
                </p>
              </div>
              {!actor && log.find((x) => x.item === e.item)?.id === e.id && (
                <button
                  onClick={() =>
                    reverse === e.id ? save({}, e.item, e.id) : ask(e.id)
                  }
                >
                  {reverse === e.id ? "Confirm reversal" : "Reverse"}
                </button>
              )}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
