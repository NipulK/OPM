import type { Business, Store } from "./operations";
export type Line = {
  date: string;
  name: string;
  source: string;
  category: string;
  income: number;
  cost: number;
  expense: number;
};
type Totals = Pick<Line, "income" | "cost" | "expense">;
export function totals(lines: Totals[]) {
  let income = 0,
    cost = 0,
    expense = 0;
  for (const l of lines) {
    income += l.income;
    cost += l.cost;
    expense += l.expense;
  }
  const net = income - cost - expense;
  return {
    income,
    cost,
    expense,
    net,
    margin: income ? (net / income) * 100 : null,
  };
}
export function periods(lines: Line[], key: (l: Line) => string) {
  const groups = new Map<string, Line[]>();
  for (const line of lines) {
    const k = key(line);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(line);
  }
  return Array.from(groups, ([label, group]) => ({
    label,
    ...totals(group),
    count: group.length,
  }));
}
const validDay = (s: unknown): s is string =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
function cents(n: unknown) {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return null;
  const v = Math.round((n + Number.EPSILON) * 100);
  return Number.isSafeInteger(v) ? v : null;
}
export function report(db: Store, b: Business, from: string, to: string) {
  const lines: Line[] = [];
  const balances: { source: string; amount: number; count: number }[] = [];
  const excluded: string[] = [];
  const billed: { source: string; amount: number; count: number }[] = [];
  const enabled = b.modules.filter((m) => m.enabled !== false);
  const inRange = (d: string) => d >= from && d <= to;
  for (const e of db.events?.[b.id] ?? []) {
    if (
      e.voided ||
      e.amount === undefined ||
      !enabled.some((m) => m.name === e.source)
    )
      continue;
    const income = cents(e.amount),
      cost = cents(e.cost ?? 0);
    if (!validDay(e.day) || income === null || cost === null) {
      excluded.push(e.title + " · " + e.name);
      continue;
    }
    if (inRange(e.day))
      lines.push({
        date: e.day,
        name: e.name,
        source: e.title,
        category: e.source,
        income,
        cost,
        expense: 0,
      });
  }
  for (const m of enabled) {
    const source = m.name;
    if (
      ![
        "Expenses",
        "Other income",
        "Membership payments",
        "Student fees",
        "Invoices",
        "Orders",
        "Service history",
        "Counter sales",
        "Café bills",
      ].includes(source)
    )
      continue;
    let balance = 0,
      open = 0,
      amount = 0,
      count = 0;
    for (const r of db.records[b.id + "/" + source] ?? []) {
      if (r.operation) continue;
      const get = (k: string) =>
        r.fields[m.fields.findIndex((f) => f.name === k)];
      const name = String(r.fields[0] ?? "Unnamed");
      const skip = () => excluded.push(source + " · " + name);
      if (source === "Invoices" || source === "Student fees") {
        const due = cents(get(source === "Invoices" ? "Amount" : "Fee")),
          paid = cents(get("Paid") ?? 0);
        if (due === null || paid === null || paid > due) {
          skip();
          continue;
        }
        if (due > paid) {
          balance += due - paid;
          open++;
        }
        continue;
      }
      const day = get("Date");
      if (!validDay(day)) {
        skip();
        continue;
      }
      if (!inRange(day)) continue;
      let value = cents(get("Amount"));
      if (source === "Counter sales") {
        const price = get("Unit price"),
          qty = get("Quantity");
        value =
          typeof price === "number" &&
          typeof qty === "number" &&
          price >= 0 &&
          qty >= 0
            ? cents(price * qty)
            : null;
      }
      if (source === "Café bills") {
        const base = cents(get("Subtotal")),
          disc = cents(get("Discount") ?? 0),
          fee = cents(get("Service charge") ?? 0);
        value =
          base === null || disc === null || fee === null
            ? null
            : base - disc + fee;
      }
      if (value === null || value < 0) {
        skip();
        continue;
      }
      if (
        ["Orders", "Service history", "Counter sales", "Café bills"].includes(
          source,
        )
      ) {
        amount += value;
        count++;
        continue;
      }
      const expense = source === "Expenses";
      lines.push({
        date: day,
        name,
        category: String(get("Category") || source),
        source,
        income: expense ? 0 : value,
        cost: 0,
        expense: expense ? value : 0,
      });
    }
    if (source === "Invoices" || source === "Student fees")
      balances.push({ source, amount: balance, count: open });
    if (count) billed.push({ source, amount, count });
  }
  lines.sort((a, b) => b.date.localeCompare(a.date));
  return { lines, balances, billed, excluded, ...totals(lines) };
}
export function csv(lines: Line[], currency: string) {
  const quote = (s: string) =>
    '"' +
    (/^[\s]*[=+@-]|^[\t\r\n]/.test(s) ? "'" : "") +
    s.replaceAll('"', '""') +
    '"';
  const rows = lines.map((l) =>
    [l.date, l.name, l.source, l.category, currency]
      .map(quote)
      .concat(
        [l.income, l.cost, l.expense, l.income - l.cost - l.expense].map((n) =>
          (n / 100).toFixed(2),
        ),
      )
      .join(","),
  );
  return [
    "Date,Name,Source,Category,Currency,Income,Direct cost,Expenses,Net",
    ...rows,
  ].join("\r\n");
}
