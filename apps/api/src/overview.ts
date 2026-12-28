import type { Feature } from "./catalog";
export function summarize(m: Feature, rows: unknown[][], today: string) {
  const column = (name: string) =>
    m.fields.findIndex((f) => f.name.toLowerCase() === name);
  const qty = column("quantity"),
    amount = column("amount"),
    status = column("status"),
    date = column(m.name === "Members" ? "renewal date" : "date");
  let units = 0,
    known = 0,
    empty = 0,
    active = 0,
    upcoming = 0,
    total = 0,
    priced = 0,
    month = 0,
    dated = 0;
  for (const r of rows) {
    const q = r[qty],
      a = r[amount],
      when = r[date];
    if (typeof q === "number") {
      known++;
      units += q;
      if (q <= 0) empty++;
    }
    if (String(r[status]).trim().toLowerCase() === "active") active++;
    if (typeof when === "string") {
      dated++;
      if (when >= today) upcoming++;
      if (when.startsWith(today.slice(0, 7)) && when <= today) {
        month++;
        if (typeof a === "number") {
          total += a;
          priced++;
        }
      }
    }
  }
  return {
    name: m.name,
    count: rows.length,
    known,
    units,
    empty,
    active,
    upcoming,
    total,
    priced,
    month,
    dated,
    latest: rows.slice(0, 3).map((r) => String(r[0] ?? "Untitled")),
  };
}
export type Summary = ReturnType<typeof summarize>;
export function highlights(category: string, data: Summary[]) {
  const metrics: {
    name: string;
    label: string;
    value: number | null;
    note: string;
    money: boolean;
  }[] = [];
  const priority: Record<string, string[]> = {
    Gym: ["Members"],
    Garage: ["Bookings", "Repairs", "Vehicles"],
    Salon: ["Appointments", "Clients"],
    Education: ["Students", "Courses", "Teachers"],
    Retail: ["Products", "Customers"],
    Café: ["Products", "Suppliers"],
    "Perfume shop": ["Fragrances", "Orders"],
  };
  const rank = priority[category] ?? [];
  const score = (s: Summary) =>
    rank.includes(s.name) ? rank.indexOf(s.name) : 100;
  for (const s of [...data].sort((a, b) => score(a) - score(b))) {
    const add = (
      label: string,
      value: number | null,
      note: string,
      money = false,
    ) => metrics.push({ label, value, note, money, name: s.name });
    const missing = s.count - s.known;
    if (["Products", "Fragrances"].includes(s.name)) {
      add(s.name, s.count, "In catalog");
      add(
        "Units on hand",
        s.known || !s.count ? s.units : null,
        missing ? missing + " missing quantity" : "Recorded quantity",
      );
      if (category !== "Perfume shop" || !data.some((x) => x.name === "Orders"))
        add(
          "Out of stock",
          s.known || !s.count ? s.empty : null,
          "Zero or negative quantity",
        );
    } else if (s.name === "Orders") {
      add(
        "Order value",
        s.priced || !s.month ? s.total : null,
        s.month +
          (s.month === 1 ? " order this month" : " orders this month") +
          (s.month > s.priced
            ? " · " + (s.month - s.priced) + " unpriced"
            : "") +
          (s.count > s.dated ? " · " + (s.count - s.dated) + " undated" : ""),
        true,
      );
    } else if (s.name === "Members") {
      add("Active members", s.active, s.count + " members in total");
      add("Upcoming renewals", s.upcoming, "Dated today or later");
    } else if (["Appointments", "Bookings"].includes(s.name)) {
      add(
        "Upcoming " + s.name.toLowerCase(),
        s.upcoming,
        "Dated today or later",
      );
    } else add(s.name, s.count, "Total records");
  }
  return metrics.slice(0, 3);
}
