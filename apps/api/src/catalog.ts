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
          : /^(Price|Quantity|Fee|Amount)$/.test(n)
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
