import type { Store, Business } from "./operations";
export type Task = { id: string; name: string; date: string };
export type Preference = { read?: boolean; until?: string };
export type Inbox = {
  days: number;
  units: number;
  ml: number;
  tasks: Task[];
  marks: Record<string, Preference>;
};
export const defaults: Inbox = {
  days: 7,
  units: 5,
  ml: 10,
  tasks: [],
  marks: {},
};
export type Notice = {
  id: string;
  source: string;
  name: string;
  detail: string;
  urgent: boolean;
  date?: string;
  task?: string;
};
export function inboxKey(id: string, actor: string) {
  return "openbase-reminders-1:" + id + ":" + (actor || "owner");
}
export function later(day: string, n: number) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function alerts(
  db: Store,
  b: Business,
  today: string,
  prefs: Inbox,
  extra?: Notice,
) {
  const items: Notice[] = extra ? [extra] : [];
  const horizon = later(today, prefs.days);
  const thresholds = new Map<string, number>();
  for (const e of db.events?.[b.id] ?? []) {
    if (
      !e.voided &&
      e.threshold !== undefined &&
      !thresholds.has(e.source + ":" + e.item)
    )
      thresholds.set(e.source + ":" + e.item, e.threshold);
  }
  for (const m of b.modules) {
    if (m.enabled === false) continue;
    const source = m.name;
    for (const row of db.records[b.id + "/" + source] ?? []) {
      const get = (key: string) =>
        row.fields[
          m.fields.findIndex((f) => f.name.toLowerCase() === key.toLowerCase())
        ];
      const name = String(row.fields[0] ?? source);
      const add = (detail: string, urgent: boolean, date?: string) => {
        items.push({
          id: JSON.stringify([source, row.id, detail, date]),
          name,
          detail,
          source,
          urgent,
          date,
        });
      };
      const status = String(get("Status") ?? "")
        .trim()
        .toLowerCase();
      if (
        [
          "cancelled",
          "canceled",
          "complete",
          "completed",
          "closed",
          "done",
        ].includes(status)
      )
        continue;
      const appointment = [
        "Appointments",
        "Bookings",
        "Stylist schedule",
      ].includes(source);
      const due = get("Due date");
      const day =
        source === "Members"
          ? get("Renewal date")
          : appointment
            ? get("Date")
            : due;
      if (
        typeof day === "string" &&
        /^\d{4}-\d\d-\d\d$/.test(day) &&
        day <= horizon &&
        (!appointment || day >= today)
      ) {
        const what =
          source === "Members"
            ? "Membership renewal"
            : appointment
              ? "Scheduled service"
              : "Due date";
        const time = get("Start time");
        if (!["Invoices", "Student fees"].includes(source))
          add(
            what +
              (day < today
                ? " overdue"
                : day === today
                  ? " today"
                  : " coming up") +
              (time ? " · " + time : ""),
            day <= today,
            day,
          );
      }
      if (
        ["Stock alerts", "Products", "Fragrances", "Bottle stock"].includes(
          source,
        )
      ) {
        const bottle = source === "Bottle stock";
        const opening = get("Opening (ml)"),
          used = get("Used (ml)") ?? 0;
        const qty = bottle
          ? typeof opening === "number" && typeof used === "number"
            ? Number((opening - used).toFixed(6))
            : null
          : get("Quantity");
        const limit =
          get("Reorder level") ??
          thresholds.get(source + ":" + row.id) ??
          (bottle ? prefs.ml : prefs.units);
        if (
          typeof qty === "number" &&
          typeof limit === "number" &&
          qty <= limit
        )
          add(
            (qty <= 0 ? "Out of stock" : "Low stock") +
              " · " +
              qty +
              (bottle ? " ml" : " units") +
              " remaining",
            qty <= 0,
          );
      }
      if (["Student fees", "Invoices"].includes(source)) {
        const total = get(source === "Invoices" ? "Amount" : "Fee"),
          paid = get("Paid") ?? 0;
        if (
          typeof total === "number" &&
          typeof paid === "number" &&
          Math.round((total - paid) * 100) > 0 &&
          (!due || (typeof due === "string" && due <= horizon))
        ) {
          const date = typeof due === "string" ? due : undefined;
          add(
            (date && date < today ? "Overdue balance" : "Outstanding balance") +
              " · " +
              (total - paid).toFixed(2),
            !!date && date <= today,
            date,
          );
        }
      }
      if (
        source === "Kitchen orders" &&
        !["served", "delivered", "paid"].includes(status)
      )
        add("Kitchen order · " + (status || "awaiting preparation"), true);
      if (
        source === "Repairs" &&
        ["pending", "new", "booked", ""].includes(status)
      )
        add("Repair awaiting inspection", false);
    }
  }
  for (const task of prefs.tasks)
    items.push({
      id: "task:" + task.id,
      task: task.id,
      name: task.name,
      source: "Personal",
      detail:
        task.date < today
          ? "Overdue"
          : task.date === today
            ? "Due today"
            : "Scheduled",
      urgent: task.date <= today,
      date: task.date,
    });
  return items
    .map((item) => {
      const mark = prefs.marks[item.id];
      const until =
        mark?.until && mark.until > today
          ? mark.until
          : item.task && item.date! > today
            ? item.date
            : undefined;
      return { ...item, until, read: mark?.until ? false : !!mark?.read };
    })
    .sort(
      (a, b) =>
        Number(b.urgent) - Number(a.urgent) ||
        (a.date ?? "9999").localeCompare(b.date ?? "9999") ||
        a.name.localeCompare(b.name),
    );
}
