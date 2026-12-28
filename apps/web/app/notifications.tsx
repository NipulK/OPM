import { planReminder } from "./plans";
import { useEffect, useState, useMemo } from "react";
import { Bell, Clock, CheckCheck } from "lucide-react";
import {
  alerts,
  inboxKey,
  defaults,
  later,
  type Inbox,
  type Preference,
} from "./alerts";
import type { Space } from "./workspace";
import type { Store } from "./operations";
function load(key: string): Inbox {
  return JSON.parse(localStorage.getItem(key) ?? "null") ?? defaults;
}
export function useInbox(space: Space | undefined, actor: string) {
  const key = space ? inboxKey(space.id, actor) : "";
  const [tick, update] = useState(0),
    [error, warn] = useState("");
  useEffect(() => {
    if (!key) return;
    function sync() {
      update((x) => x + 1);
    }
    const timer = setInterval(sync, 60000);
    for (const event of ["focus", "storage", "openbase-change"])
      window.addEventListener(event, sync);
    return () => {
      clearInterval(timer);
      for (const event of ["focus", "storage", "openbase-change"])
        window.removeEventListener(event, sync);
    };
  }, [key]);
  const today = new Date().toLocaleDateString("sv-SE");
  const { prefs, items } = useMemo(() => {
    if (!space) return { prefs: defaults, items: [] };
    const prefs = load(key);
    const db: Store = JSON.parse(
      localStorage.getItem("openbase-preview-1") ?? '{"records":{}}',
    );
    return {
      prefs,
      items: alerts(
        db,
        space,
        today,
        prefs,
        planReminder(space.subscription, today, prefs.days, actor),
      ),
    };
  }, [space, key, today, tick]);
  function save(changes: Partial<Inbox>) {
    try {
      const next = { ...load(key), ...changes };
      localStorage.setItem(key, JSON.stringify(next));
      update((x) => x + 1);
      warn("");
      return true;
    } catch {
      warn("Could not save notifications. Check browser storage.");
      return false;
    }
  }
  const unread = items.filter((x) => !x.until && !x.read).length;
  return { items, prefs, today, save, unread, error };
}
export default function Notifications({
  inbox,
  open,
}: {
  inbox: ReturnType<typeof useInbox>;
  open: (name: string, plan: boolean) => void;
}) {
  const { items, prefs, today, save, unread, error } = inbox;
  const [tab, choose] = useState("Inbox");
  const active = items.filter((x) => !x.until),
    future = items.filter((x) => x.until);
  const shown =
    tab === "Later"
      ? future
      : tab === "Unread"
        ? active.filter((x) => !x.read)
        : active;
  function mark(ids: string[], patch: Preference) {
    const marks = { ...prefs.marks };
    for (const id of ids) marks[id] = patch;
    save({ marks });
  }
  return (
    <div className="inbox">
      <div className="dashTitle">
        <div>
          <h1>Notifications</h1>
          <p>
            {unread} unread · {future.length} scheduled or snoozed
          </p>
        </div>
        <button
          disabled={!unread}
          onClick={() =>
            mark(
              active.map((x) => x.id),
              { read: true },
            )
          }
        >
          <CheckCheck />
          Mark all read
        </button>
      </div>
      <div className="reminderTools">
        <details>
          <summary>New reminder</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                data = new FormData(form),
                date = String(data.get("date")),
                name = String(data.get("name")).trim();
              if (
                name &&
                save({
                  tasks: [
                    ...prefs.tasks,
                    { id: crypto.randomUUID(), name, date },
                  ],
                })
              ) {
                form.reset();
                choose(date > today ? "Later" : "Inbox");
                form.closest("details")?.removeAttribute("open");
              }
            }}
          >
            <label>
              Reminder
              <input
                required
                pattern=".*\S.*"
                name="name"
                maxLength={100}
                placeholder="Follow up with a supplier"
              />
            </label>
            <label>
              Remind me on
              <input
                type="date"
                required
                min={today}
                defaultValue={today}
                name="date"
              />
            </label>
            <button className="cta">Save reminder</button>
          </form>
        </details>
        <details>
          <summary>Alert settings</summary>
          <form
            key={[prefs.days, prefs.units, prefs.ml].join("/")}
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              if (
                save({
                  days: Number(data.get("days")),
                  units: Number(data.get("units")),
                  ml: Number(data.get("ml")),
                })
              )
                e.currentTarget.closest("details")?.removeAttribute("open");
            }}
          >
            <label>
              Days ahead
              <input
                required
                type="number"
                name="days"
                min={0}
                max={90}
                defaultValue={prefs.days}
              />
            </label>
            <label>
              Low stock in units
              <input
                required
                type="number"
                name="units"
                min={0}
                defaultValue={prefs.units}
              />
            </label>
            <label>
              Low stock in ml
              <input
                required
                type="number"
                name="ml"
                min={0}
                step="any"
                defaultValue={prefs.ml}
              />
            </label>
            <p>
              Record reorder levels and sale thresholds take priority. Add a
              date field named “Due date” to track deadlines in custom sections.
            </p>
            <button className="cta">Save settings</button>
          </form>
        </details>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="alertTabs">
        {[
          ["Inbox", active.length],
          ["Unread", unread],
          ["Later", future.length],
        ].map(([name, count]) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => choose(String(name))}
          >
            {name} ({count})
          </button>
        ))}
      </div>
      <section>
        {!shown.length && (
          <div className="emptyAlerts">
            <Bell />
            <h2>
              {tab === "Later"
                ? "Nothing scheduled"
                : tab === "Unread"
                  ? "All caught up"
                  : "No current alerts"}
            </h2>
            <p>Reminders appear here automatically as your records change.</p>
          </div>
        )}
        {shown.map((x) => (
          <div key={x.id} className={"notice " + (x.read ? "seen" : "")}>
            <div>
              <small>
                {x.source}
                {x.urgent && !x.until ? " · Needs attention" : ""}
              </small>
              <h3>{x.name}</h3>
              <p>
                {x.detail}
                {x.date ? " · " + x.date : ""}
              </p>
              {x.until && <p>Returns {x.until}</p>}
            </div>
            <div className="noticeActions">
              {!x.task && (
                <button
                  onClick={() => {
                    mark([x.id], { read: true });
                    open(x.source, x.id.startsWith("plan:"));
                  }}
                >
                  Open {x.source}
                </button>
              )}
              {!x.until && (
                <button onClick={() => mark([x.id], { read: !x.read })}>
                  {x.read ? "Mark unread" : "Mark read"}
                </button>
              )}
              {!x.until ? (
                <button
                  onClick={() => mark([x.id], { until: later(today, 1) })}
                >
                  <Clock />
                  Tomorrow
                </button>
              ) : (
                prefs.marks[x.id]?.until && (
                  <button onClick={() => mark([x.id], {})}>Unsnooze</button>
                )
              )}
              {x.task && (
                <button
                  onClick={() =>
                    save({ tasks: prefs.tasks.filter((t) => t.id !== x.task) })
                  }
                >
                  Done
                </button>
              )}
            </div>
          </div>
        ))}
      </section>
      <p>
        In-app only. Alerts refresh while Openbase is open and when you return.
        Resolved alerts clear automatically.
      </p>
    </div>
  );
}
