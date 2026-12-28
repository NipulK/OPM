import type { Feature } from "../../api/src/catalog";
type Cell = number | string | null;
export type Item = { id: string; fields: Cell[]; operation?: string };
type Input = [
  key: string,
  label: string,
  kind: "number" | "date" | "text" | "time",
  initial?: string,
];
type Tool = {
  source: string;
  title: string;
  description: string;
  inputs: Input[];
  required: string[];
};
const amount: Input = ["amount", "Payment received", "number"];
const sale: Tool = {
  source: "Products",
  title: "Sell product",
  description: "Use the product price, deduct units and record gross profit.",
  required: ["Quantity", "Price"],
  inputs: [
    ["qty", "Units sold", "number", "1"],
    ["cost", "Cost per unit", "number"],
    ["limit", "Low stock at or below", "number", "5"],
  ],
};
export const tools: Record<string, Tool> = {
  "Perfume shop": {
    source: "Bottle stock",
    title: "Sell decant",
    description: "Deduct perfume from a bottle and calculate gross profit.",
    required: ["Opening (ml)", "Used (ml)"],
    inputs: [
      ["qty", "Decant size (ml)", "number", "5"],
      ["cost", "Cost of full opening volume", "number"],
      ["pack", "Packaging cost", "number", "0"],
      ["price", "Selling price", "number"],
      ["limit", "Low stock at or below (ml)", "number", "10"],
    ],
  },
  Retail: sale,
  Café: sale,
  Gym: {
    source: "Members",
    title: "Renew membership",
    description: "Activate a member, extend the renewal date and log payment.",
    required: ["Status", "Renewal date"],
    inputs: [["until", "New renewal date", "date"], amount],
  },
  Education: {
    source: "Student fees",
    title: "Record fee payment",
    description: "Apply a payment to a student’s outstanding fees.",
    required: ["Fee", "Paid"],
    inputs: [amount],
  },
  Custom: {
    source: "Invoices",
    title: "Record invoice payment",
    description: "Apply a payment and update the outstanding balance.",
    required: ["Amount", "Paid"],
    inputs: [amount],
  },
  Garage: {
    source: "Repairs",
    title: "Advance repair",
    description: "Move a repair through inspection, repair and completion.",
    required: ["Status"],
    inputs: [],
  },
  Salon: {
    source: "Stylist schedule",
    title: "Schedule service",
    description:
      "Set a stylist and time, checking for overlapping appointments.",
    required: ["Stylist", "Date", "Start time", "Duration (min)"],
    inputs: [
      ["stylist", "Stylist", "text"],
      ["date", "Date", "date"],
      ["start", "Start time", "time"],
      ["duration", "Duration (minutes)", "number", "30"],
    ],
  },
};
export type EventRow = {
  id: string;
  day: string;
  source: string;
  item: string;
  title: string;
  name: string;
  detail: string;
  amount?: number;
  cost?: number;
  threshold?: number;
  before: Cell[];
  after: Cell[];
  target?: string;
  voided?: boolean;
};
export type Store = {
  records: Record<string, Item[]>;
  events?: Record<string, EventRow[]>;
};
export type Business = { id: string; category: string; modules: Feature[] };
export function rows(db: Store, b: Business, name: string) {
  return db.records[b.id + "/" + name] ?? [];
}
export function events(db: Store, b: Business) {
  return (db.events?.[b.id] ?? []).filter((e) =>
    b.modules.some((m) => m.name === e.source && m.enabled !== false),
  );
}
export function number(v: unknown) {
  if (
    v === null ||
    v === undefined ||
    String(v).trim() === "" ||
    !Number.isFinite(Number(v)) ||
    Number(v) < 0
  )
    throw Error(
      "Enter a valid non-negative number. Check the source record too.",
    );
  return Number(v);
}
const round = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
function minutes(v: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw Error("Enter a valid time.");
  return Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
}
export function apply(
  db: Store,
  b: Business,
  item: string,
  input: Record<string, string>,
  day: string,
  undo?: string,
) {
  const tool = tools[b.category],
    m = b.modules.find((x) => x.name === tool.source);
  if (!m || m.enabled === false || m.edit === false)
    throw Error("Enable editing for " + tool.source + " first.");
  const list = rows(db, b, m.name),
    row = list.find((x) => x.id === item);
  if (!row) throw Error("Select a record.");
  const history = db.events?.[b.id] ?? [];
  const before = [...row.fields],
    after = [...before];
  const index = (key: string) => {
    const i = m.fields.findIndex((f) => f.name === key);
    if (i < 0) throw Error("Missing field: " + key);
    return i;
  };
  const get = (k: string) => before[index(k)];
  const put = (k: string, v: Cell) => {
    after[index(k)] = v;
  };
  function checkSlot(
    stylist: string,
    date: string,
    start: number,
    duration: number,
  ) {
    for (const other of list) {
      const read = (k: string) => other.fields[index(k)];
      if (
        other.id === item ||
        read("Date") !== date ||
        String(read("Stylist")).trim().toLowerCase() !== stylist.toLowerCase()
      )
        continue;
      const from = minutes(String(read("Start time")));
      if (
        start < from + number(read("Duration (min)")) &&
        from < start + duration
      )
        throw Error("This stylist already has a service at that time.");
    }
  }
  if (undo) {
    const e = history.find(
      (x) => x.item === item && x.source === m.name && !x.voided,
    );
    if (
      !e ||
      e.id !== undo ||
      JSON.stringify(e.after) !== JSON.stringify(before)
    )
      throw Error(
        "The record has changed. Only its latest unchanged operation can be reversed.",
      );
    if (m.name === "Stylist schedule") {
      const read = (k: string) => e.before[index(k)];
      if (
        read("Stylist") &&
        read("Date") &&
        read("Start time") &&
        read("Duration (min)")
      )
        checkSlot(
          String(read("Stylist")).trim(),
          String(read("Date")),
          minutes(String(read("Start time"))),
          number(read("Duration (min)")),
        );
    }
    if (e.target) {
      const target = b.modules.find((x) => x.name === e.target);
      if (!target || target.enabled === false || target.edit === false)
        throw Error("Enable editing for " + e.target + " first.");
      db.records[b.id + "/" + e.target] = rows(db, b, e.target).filter(
        (x) => x.operation !== undo,
      );
    }
    row.fields = [...e.before];
    e.voided = true;
    return;
  }
  const event: EventRow = {
    id: crypto.randomUUID(),
    source: m.name,
    item,
    day,
    title: tool.title,
    name: String(before[0]),
    detail: "",
    before,
    after,
  };
  const n = (k: string) => number(input[k]);
  const positive = (k: string) => {
    const v = n(k);
    if (v <= 0) throw Error("Enter a value greater than zero.");
    return v;
  };
  if (m.name === "Products" || m.name === "Bottle stock") {
    const perfume = m.name === "Bottle stock",
      qty = positive("qty");
    if (!perfume && !Number.isInteger(qty))
      throw Error("Use whole product units.");
    const opening = number(get(perfume ? "Opening (ml)" : "Quantity")),
      used = perfume ? number(get("Used (ml)") ?? 0) : 0;
    if (qty > opening - used + 1e-9 || opening <= 0)
      throw Error("Insufficient stock. Check the quantity available.");
    const left = Number((opening - used - qty).toFixed(6));
    if (perfume && Number(qty.toFixed(6)) !== qty)
      throw Error("Use at most six decimal places.");
    put(
      perfume ? "Used (ml)" : "Quantity",
      perfume ? Number((used + qty).toFixed(6)) : left,
    );
    event.amount = round(perfume ? n("price") : number(get("Price")) * qty);
    event.cost = round(
      perfume ? (n("cost") * qty) / opening + n("pack") : n("cost") * qty,
    );
    event.threshold = n("limit");
    event.detail =
      qty + (perfume ? " ml" : " units") + " sold · " + left + " remaining";
    const target = b.modules.find(
      (x) => x.name === "Orders" && x.enabled !== false && x.add !== false,
    );
    if (target) {
      const fields = target.fields.map((f, i) =>
        i === 0
          ? event.name
          : f.name === "Date"
            ? day
            : f.name === "Amount"
              ? event.amount!
              : null,
      );
      if (target.fields.some((f, i) => f.required && fields[i] === null))
        throw Error(
          "Orders requires extra fields. Use manual entry or disable Orders for this workflow.",
        );
      event.target = target.name;
      (db.records[b.id + "/Orders"] ??= []).unshift({
        id: crypto.randomUUID(),
        operation: event.id,
        fields,
      });
    }
  } else if (m.name === "Members") {
    const previous = String(get("Renewal date") ?? "");
    if (!input.until || input.until <= day || input.until <= previous)
      throw Error("Choose a date after today and the existing renewal date.");
    put("Renewal date", input.until);
    put("Status", "Active");
    event.amount = round(n("amount"));
    event.detail = "Renewed until " + input.until;
  } else if (m.name === "Student fees" || m.name === "Invoices") {
    const total = number(get(m.name === "Invoices" ? "Amount" : "Fee")),
      paid = number(get("Paid") ?? 0);
    event.amount = round(positive("amount"));
    if (event.amount === 0 || round(paid + event.amount) > total)
      throw Error(
        "Payment must be positive and within the outstanding balance.",
      );
    put("Paid", round(paid + event.amount));
    event.detail = "Balance " + round(total - paid - event.amount);
  } else if (m.name === "Repairs") {
    const stages = ["Inspection", "In repair", "Completed"],
      current = String(get("Status") ?? "")
        .trim()
        .toLowerCase();
    const next = stages.findIndex((x) => x.toLowerCase() === current) + 1;
    if (next === 3) throw Error("Repair already completed.");
    if (!next && !["", "new", "pending", "booked"].includes(current))
      throw Error(
        "Set the starting status to Pending, Inspection or In repair.",
      );
    put("Status", stages[next]);
    event.detail = stages[next];
  } else {
    const stylist = input.stylist.trim(),
      start = minutes(input.start),
      duration = positive("duration");
    if (
      !stylist ||
      !input.date ||
      !Number.isInteger(duration) ||
      start + duration > 1440
    )
      throw Error("Enter a stylist and a service ending within the day.");
    checkSlot(stylist, input.date, start, duration);
    put("Stylist", stylist);
    put("Start time", input.start);
    put("Duration (min)", duration);
    put("Date", input.date);
    event.detail = stylist + " · " + input.date + " " + input.start;
  }
  if (!Number.isFinite(event.amount ?? 0) || !Number.isFinite(event.cost ?? 0))
    throw Error("Check the entered amounts.");
  row.fields = [...after];
  db.events ??= {};
  db.events[b.id] = [event, ...history];
}
