export const templates: Record<string, string[]> = {
  Gym: ["Members", "Trainers", "Equipment"],
  Café: ["Products", "Suppliers", "Customers"],
  Education: ["Students", "Courses", "Teachers"],
  Retail: ["Products", "Customers", "Suppliers"],
  Garage: ["Vehicles", "Bookings", "Repairs"],
  Salon: ["Clients", "Appointments"],
  "Perfume shop": ["Fragrances", "Orders", "Suppliers"],
  Custom: [],
};
export type Field = { name: string; type: string; required: boolean };
export function unique(names: string[]) {
  return new Set(names.map((n) => n.toLowerCase())).size === names.length;
}
export function collection(name: string): Feature {
  const extras: Record<string, string[]> = {
    ...definitions,
    Members: ["Plan", "Renewal date", "Status"],
    Products: ["Category", "Price", "Quantity"],
    Students: ["Course", "Phone"],
    Bookings: ["Date", "Phone"],
    Appointments: ["Date", "Phone"],
    Orders: ["Date", "Amount"],
    Fragrances: ["Brand", "Quantity"],
    Vehicles: ["Plate", "Owner"],
    Courses: ["Teacher", "Fee"],
  };
  return {
    name,
    fields: ["Name", ...(Object.hasOwn(extras, name) ? extras[name] : [])].map(
      (n, i) => ({
        name: n,
        type: /date$/i.test(n)
          ? "date"
          : numeric.includes(n) || /^(Price|Quantity|Fee|Amount)$/.test(n)
            ? "number"
            : "text",
        required: i === 0,
      }),
    ),
  };
}

export type Feature = {
  name: string;
  fields: Field[];
  enabled?: boolean;
  calculate?: boolean;
  add?: boolean;
  edit?: boolean;
};
export type Setup = {
  step: number;
  name: string;
  category: string;
  details: {
    ownerName: string;
    phone: string;
    country: string;
    currency: string;
    address: string;
    logo: string;
    contact: string;
  };
  modules: Feature[];
};
export function compatible(before: Feature[], after: Feature[]) {
  return before.every(
    (m, i) =>
      after[i]?.name === m.name &&
      m.fields.every((f, j) => {
        const next = after[i].fields[j];
        return (
          next?.name === f.name &&
          next.type === f.type &&
          next.required === f.required
        );
      }),
  );
}
export function allowed(
  m: Feature | undefined,
  action: "add" | "edit" | "view",
) {
  return (
    !!m && m.enabled !== false && (action === "view" || m[action] !== false)
  );
}

export const core = [
  "Customers",
  "Suppliers",
  "Products",
  "Orders",
  "Expenses",
  "Other income",
  "Staff",
  "Invoices",
];
export const industry: Record<string, string[]> = {
  Gym: [
    "Members",
    "Trainers",
    "Equipment",
    "Gym attendance",
    "Membership payments",
  ],
  Café: ["Tables", "Kitchen orders", "Café bills"],
  Education: [
    "Students",
    "Courses",
    "Teachers",
    "Class attendance",
    "Exams",
    "Student fees",
  ],
  Retail: ["Stock alerts", "Counter sales", "Barcode register"],
  Garage: [
    "Vehicles",
    "Bookings",
    "Repairs",
    "Repair estimates",
    "Service history",
  ],
  Salon: ["Clients", "Appointments", "Stylist schedule", "Salon services"],
  "Perfume shop": ["Fragrances", "Decants", "Bottle stock"],
  Custom: [],
};
export const allIndustry = [...new Set(Object.values(industry).flat())];
export function group(name: string) {
  return core.includes(name)
    ? "Core"
    : allIndustry.includes(name)
      ? "Industry-specific"
      : "Custom";
}
export function choices(category: string, modules: Feature[]) {
  const recommended = industry[category] ?? [];
  return {
    core,
    recommended,
    other: allIndustry.filter((n) => !recommended.includes(n)),
    custom: modules.map((m) => m.name).filter((n) => group(n) === "Custom"),
  };
}

const definitions: Record<string, string[]> = {
  Customers: ["Phone", "Email"],
  Suppliers: ["Contact", "Phone"],
  Staff: ["Role", "Phone"],
  "Other income": ["Date", "Category", "Amount"],
  Expenses: ["Date", "Category", "Amount"],
  Invoices: ["Date", "Amount", "Paid"],
  Trainers: ["Specialty", "Phone"],
  Equipment: ["Location", "Status"],
  "Gym attendance": ["Date", "Check-in time"],
  "Membership payments": ["Date", "Plan", "Amount"],
  Tables: ["Seats", "Status"],
  "Kitchen orders": ["Table", "Items", "Status", "Date"],
  "Café bills": ["Table", "Subtotal", "Discount", "Service charge", "Date"],
  Teachers: ["Subject", "Phone"],
  "Class attendance": ["Course", "Date", "Status"],
  Exams: ["Subject", "Marks", "Maximum marks"],
  "Student fees": ["Course", "Fee", "Paid"],
  "Stock alerts": ["Quantity", "Reorder level"],
  "Counter sales": ["Barcode", "Quantity", "Unit price", "Date"],
  "Barcode register": ["Barcode", "Price"],
  Repairs: ["Plate", "Service", "Status"],
  "Repair estimates": ["Plate", "Parts cost", "Labour cost"],
  "Service history": ["Plate", "Date", "Service", "Amount"],
  Clients: ["Phone", "Email"],
  "Stylist schedule": [
    "Stylist",
    "Date",
    "Start time",
    "Duration (min)",
    "Service",
  ],
  "Salon services": ["Duration (min)", "Price"],
  Decants: [
    "Bottle (ml)",
    "Bottle cost",
    "Decant (ml)",
    "Packaging cost",
    "Selling price",
  ],
  "Bottle stock": ["Opening (ml)", "Used (ml)"],
};
const numeric = [
  "Seats",
  "Subtotal",
  "Discount",
  "Service charge",
  "Paid",
  "Marks",
  "Maximum marks",
  "Reorder level",
  "Unit price",
  "Parts cost",
  "Labour cost",
  "Duration (min)",
  "Bottle (ml)",
  "Bottle cost",
  "Decant (ml)",
  "Packaging cost",
  "Selling price",
  "Opening (ml)",
  "Used (ml)",
];
type Cell = string | number | null;
type Read = (key: string) => number;
const fmt = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const rules: Record<
  string,
  [string, (read: Read, text: (key: string) => string, today: string) => string]
> = {
  Members: [
    "Renewal status",
    (_, text, today) => {
      const date = text("Renewal date");
      return !date
        ? "—"
        : date < today
          ? "Overdue"
          : date === today
            ? "Due today"
            : "Upcoming";
    },
  ],
  Invoices: ["Balance", (n) => fmt(n("Amount") - n("Paid"))],
  "Café bills": [
    "Bill total",
    (n) => fmt(n("Subtotal") - n("Discount") + n("Service charge")),
  ],
  Exams: [
    "Score",
    (n) =>
      n("Maximum marks") > 0
        ? fmt((n("Marks") * 100) / n("Maximum marks")) + "%"
        : "—",
  ],
  "Student fees": ["Balance", (n) => fmt(n("Fee") - n("Paid"))],
  "Stock alerts": [
    "Stock status",
    (n) => (n("Quantity") <= n("Reorder level") ? "Reorder" : "In stock"),
  ],
  "Counter sales": ["Sale total", (n) => fmt(n("Quantity") * n("Unit price"))],
  "Repair estimates": [
    "Estimate total",
    (n) => fmt(n("Parts cost") + n("Labour cost")),
  ],
  "Stylist schedule": [
    "End time",
    (n, text) => {
      const time = text("Start time");
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return "Use HH:MM";
      const [h, m] = time.split(":").map(Number),
        duration = n("Duration (min)");
      if (!Number.isInteger(duration) || duration <= 0) return "—";
      const end = h * 60 + m + duration;
      return (
        [Math.floor(end / 60) % 24, end % 60]
          .map((x) => String(x).padStart(2, "0"))
          .join(":") + (end >= 1440 ? " +" + Math.floor(end / 1440) + "d" : "")
      );
    },
  ],
  Decants: [
    "Profit per decant / ml",
    (n) => {
      const volume = n("Bottle (ml)"),
        size = n("Decant (ml)");
      if (volume <= 0 || size <= 0 || size > volume) return "—";
      const profit =
        n("Selling price") -
        n("Packaging cost") -
        (n("Bottle cost") * size) / volume;
      return fmt(profit) + " / " + fmt(profit / size);
    },
  ],
  "Bottle stock": [
    "Remaining ml",
    (n) => fmt(n("Opening (ml)") - n("Used (ml)")),
  ],
};
export function calculation(m: Feature) {
  if (!Object.hasOwn(rules, m.name)) return;
  const expected = definitions[m.name] ?? ["Renewal date"];
  if (expected.some((name) => !m.fields.some((f) => f.name === name))) return;
  return rules[m.name][0];
}
export function result(m: Feature, values: Cell[], today: string) {
  if (m.calculate === false || !calculation(m)) return "—";
  const value = (key: string) =>
    values[m.fields.findIndex((f) => f.name === key)];
  let missing = false;
  const read = (key: string) => {
    const v = value(key);
    if (typeof v !== "number" || !Number.isFinite(v)) {
      missing = true;
      return 0;
    }
    return v;
  };
  const output = rules[m.name][1](
    read,
    (key) => String(value(key) ?? ""),
    today,
  );
  return missing ? "—" : output;
}
