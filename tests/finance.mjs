import test from "node:test";
import assert from "node:assert/strict";
import { collection } from "../apps/api/src/catalog.ts";
import { report, csv, periods } from "../apps/web/app/finance.ts";
import { apply } from "../apps/web/app/operations.ts";
const day = "2026-12-29";
function accounts(category, records) {
  const b = {
    id: "demo",
    category,
    modules: Object.keys(records).map(collection),
  };
  const db = {
    records: Object.fromEntries(
      Object.entries(records).map(([key, items]) => [
        "demo/" + key,
        items.map((fields, i) => ({ id: String(i), fields })),
      ]),
    ),
  };
  return {
    b,
    db,
    run: (data, undo) => apply(db, b, "0", data, day, undo),
    read: () => report(db, b, "2026-12-01", day),
  };
}
for (const category of ["Café", "Retail", "Perfume shop"])
  test(
    category + " sales count once, include cost and reverse correctly",
    () => {
      const perfume = category === "Perfume shop";
      const a = accounts(category, {
        [perfume ? "Bottle stock" : "Products"]: [
          perfume ? ["A", 100, 0] : ["Tea", "Drink", 400, 20],
        ],
        Orders: [["Manual", day, 999]],
        Expenses: [["Delivery", day, "Travel", 50]],
      });
      a.run(
        perfume
          ? { qty: "5", cost: "10000", price: "800", pack: "50", limit: "5" }
          : { qty: "2", cost: "275", limit: "5" },
      );
      const r = a.read();
      assert.deepEqual(
        [r.income, r.cost, r.expense, r.net, r.margin],
        [80000, 55000, 5000, 20000, 25],
      );
      assert.equal(r.billed[0].amount, 99900);
      assert.equal(r.lines.length, 2);
      a.run({}, a.db.events.demo[0].id);
      assert.equal(a.read().net, -5000);
      assert.equal(a.read().margin, null);
    },
  );
for (const [category, source, fields] of [
  ["Education", "Student fees", ["Joe", "Science", 2000, 400]],
  ["Custom", "Invoices", ["Joe", day, 2000, 400]],
])
  test(category + " separates receipts from outstanding balances", () => {
    const a = accounts(category, { [source]: [fields] });
    a.run({ amount: "600" });
    assert.equal(a.read().income, 60000);
    assert.equal(a.read().balances[0].amount, 100000);
    assert.equal(report(a.db, a.b, day, day).income, 60000);
  });
test("Gym includes workflow receipts and separate membership payments", () => {
  const a = accounts("Gym", {
    Members: [["Test", "Basic", null, "Paused"]],
    "Membership payments": [["Old member", day, "Basic", 500]],
  });
  a.run({ amount: "1000", until: "2027-01-29" });
  assert.equal(a.read().income, 150000);
});
test("Salon cash entries filter dates, preserve cents and skip missing values", () => {
  const a = accounts("Salon", {
    "Other income": [
      ["Cut", day, "Services", 0.1],
      ["Trim", "2026-12-01", "Services", 0.2],
      ["Outside", "2026-11-30", "Services", 300],
      ["Tomorrow", "2026-12-30", "Services", 123],
      ["Bad", null, null, 5],
    ],
    Expenses: [["Bad", day, null, null]],
  });
  const r = a.read();
  assert.equal(r.net, 30);
  assert.equal(r.excluded.length, 2);
  assert.equal(periods(r.lines, (l) => l.category)[0].income, 30);
  a.b.modules[0].enabled = false;
  assert.equal(a.read().income, 0);
});
test("Garage service records and manual sales are separated from cash", () => {
  const a = accounts("Garage", {
    "Service history": [["Bike", "A", day, "Fix", 100]],
    "Café bills": [["Tea", "A", 200, 20, 10, day]],
    "Counter sales": [["Oil", "22", 2, 15, day]],
  });
  assert.deepEqual(
    a.read().billed.map((x) => x.amount),
    [10000, 19000, 3000],
  );
  assert.equal(a.read().income, 0);
});
test("CSV escapes formulas and quotes and includes the full ledger", () => {
  const a = accounts("Custom", {
    Expenses: Array(101).fill(['=A1,"Test"', day, "Demo", 10]),
  });
  const data = csv(a.read().lines, "LKR");
  assert.equal(data.split("\r\n").length, 102);
  assert(data.includes(`"'=A1,""Test"""`));
  assert(data.endsWith("-10.00"));
});
