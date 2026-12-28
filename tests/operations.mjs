import test from "node:test";
import assert from "node:assert/strict";
import { apply, tools, events, rows } from "../apps/web/app/operations.ts";
import { collection } from "../apps/api/src/catalog.ts";
function fixture(category, ...items) {
  const name = tools[category].source;
  const b = {
    id: "a",
    category,
    modules: [collection(name), collection("Orders")],
  };
  const db = {
    records: {
      ["a/" + name]: items.map((fields, i) => ({ id: String(i), fields })),
    },
  };
  const run = (input = {}, undo, id = "0") =>
    apply(db, b, id, input, "2026-12-29", undo);
  return {
    b,
    db,
    run,
    log: () => events(db, b),
    source: () => rows(db, b, name)[0].fields,
    orders: () => rows(db, b, "Orders"),
  };
}
test("Decant sale, insufficient stock, linked order, gross profit and reversal", () => {
  const f = fixture("Perfume shop", ["Test", 100, 90]);
  const sale = {
    qty: "5",
    cost: "10000",
    pack: "50",
    price: "800",
    limit: "10",
  };
  f.run(sale);
  assert.equal(f.source()[2], 95);
  const e = f.log()[0];
  assert.equal(e.amount - e.cost, 250);
  assert.equal(e.threshold, 10);
  assert.deepEqual(f.orders()[0].fields, ["Test", "2026-12-29", 800]);
  const snapshot = structuredClone(f.db);
  assert.throws(() => f.run({ ...sale, qty: "6" }), /Insufficient/);
  assert.deepEqual(f.db, snapshot);
  f.run({}, e.id);
  assert.equal(f.source()[2], 90);
  assert.equal(f.orders().length, 0);
  assert.throws(() => f.run({}, e.id));
});
for (const category of ["Retail", "Café"])
  test(
    category +
      " sale respects permissions, protects edited records and isolates stock",
    () => {
      const f = fixture(category, ["Coffee", "Drink", 120, 9]);
      const data = { qty: "2", cost: "80", limit: "3" };
      f.b.modules[0].edit = false;
      assert.throws(() => f.run(data));
      f.b.modules[0].edit = true;
      f.b.modules[1].enabled = false;
      f.run(data);
      assert.equal(f.source()[3], 7);
      assert.equal(f.log()[0].amount, 240);
      assert.equal(f.orders().length, 0);
      assert.equal(events(f.db, { ...f.b, id: "other" }).length, 0);
      f.source()[3] = 6;
      assert.throws(() => f.run({}, f.log()[0].id), /changed/);
    },
  );
test("Membership renewal extends existing date", () => {
  const f = fixture("Gym", ["A", "Basic", "2027-01-05", "Paused"]);
  assert.throws(() => f.run({ until: "2027-01-04", amount: "10" }));
  f.run({ until: "2027-02-05", amount: "10" });
  assert.equal(f.source()[3], "Active");
});
for (const category of ["Education", "Custom"])
  test(category + " prevents overpayment", () => {
    const f = fixture(category, ["A", "", 100, 30]);
    assert.throws(() => f.run({ amount: "71" }));
    f.run({ amount: "70" });
    assert.equal(f.source()[3], 100);
  });
test("Garage progresses once per stage", () => {
  const f = fixture("Garage", ["Bike", "AB", "Oil", "Pending"]);
  for (const stage of ["Inspection", "In repair", "Completed"]) {
    f.run();
    assert.equal(f.source()[3], stage);
  }
  assert.throws(() => f.run(), /completed/);
});
test("Salon prevents overlaps on scheduling and reversal", () => {
  const f = fixture(
    "Salon",
    ["A", "Jo", "2026-12-30", "10:00", 30],
    ["B", "Jo", "2026-12-30", "11:00", 30],
  );
  const input = {
    date: "2026-12-30",
    stylist: "Jo",
    start: "10:45",
    duration: "30",
  };
  assert.throws(() => f.run(input), /already/);
  f.run({ ...input, start: "10:30" });
  const id = f.log()[0].id;
  f.run({ ...input, start: "10:00" }, undefined, "1");
  assert.throws(() => f.run({}, id), /already/);
});
