import test from "node:test";
import assert from "node:assert/strict";
import { alerts, defaults, inboxKey, later } from "../apps/web/app/alerts.ts";
import { collection } from "../apps/api/src/catalog.ts";
import { permitted, preset } from "../apps/web/app/permissions.ts";
const today = "2026-12-29";
function fixture(source, values) {
  const m = collection(source);
  const b = { modules: [m], id: "a" };
  const row = { id: "1", fields: ["Test", ...values] };
  const db = { records: { ["a/" + source]: [row] } };
  return {
    m,
    b,
    row,
    db,
    read: (prefs = defaults, date = today) => alerts(db, b, date, prefs),
  };
}
for (const [source, values, resolved] of [
  [
    "Members",
    ["Basic", "2027-01-05", "Active"],
    ["Basic", "2027-01-06", "Active"],
  ],
  ["Appointments", ["2026-12-29"], ["2026-12-28"]],
  ["Stylist schedule", ["Lee", "2027-01-01", "11:00"], ["Lee", "2027-02-01"]],
  ["Bookings", ["2027-01-01"], ["2027-02-01"]],
  ["Student fees", ["Art", 120, 100], ["Art", 120, 120]],
  ["Invoices", [today, 500, 0], [today, 500, 500]],
  [
    "Kitchen orders",
    ["Table 3", "Tea", "Preparing"],
    ["Table 3", "Tea", "Served"],
  ],
  [
    "Repairs",
    ["Plate", "Service", "Pending"],
    ["Plate", "Service", "Inspection"],
  ],
  ["Products", ["Coffee", 12, 5], ["Coffee", 12, 6]],
  ["Fragrances", ["Brand", 0], ["Brand", 8]],
  ["Bottle stock", [100, 92], [100, 20]],
  ["Stock alerts", [10, 10], [11, 10]],
]) {
  test(source + " creates and clears a reminder", () => {
    const f = fixture(source, values);
    assert.equal(f.read().length, 1);
    f.row.fields = ["Test", ...resolved];
    assert.equal(f.read().length, 0);
  });
}
test("Read, snooze, wake up and escalation are independent of workspace and role", () => {
  const f = fixture("Products", ["Coffee", 10, 4]);
  const id = f.read()[0].id;
  assert(f.read({ ...defaults, marks: { [id]: { read: true } } })[0].read);
  const p = { ...defaults, marks: { [id]: { until: later(today, 1) } } };
  assert.equal(f.read(p)[0].until, "2026-12-30");
  assert(!f.read(p, "2026-12-30")[0].until);
  f.row.fields[3] = 0;
  assert(f.read(p)[0].urgent && !f.read(p)[0].until);
  assert.notEqual(inboxKey("a", ""), inboxKey("a", "viewer"));
  assert.notEqual(inboxKey("a", ""), inboxKey("b", ""));
});
test("Hidden and unassigned records never surface in an employee inbox", () => {
  const f = fixture("Members", ["A", today, "Active"]);
  f.b.team = [{ id: "v", active: true, grants: preset("Viewer", []) }];
  assert.deepEqual(
    alerts(f.db, { ...f.b, modules: permitted(f.b, "v") }, today, defaults),
    [],
  );
  f.m.enabled = false;
  assert.deepEqual(f.read(), []);
});
test("Uses latest active sale threshold, then default when reversed", () => {
  const f = fixture("Bottle stock", [100, 80]);
  const e = { item: "1", source: "Bottle stock", threshold: 25 };
  f.db.events = { a: [e] };
  assert.equal(f.read().length, 1);
  e.voided = true;
  assert.equal(f.read().length, 0);
  assert.equal(f.read({ ...defaults, ml: 20 }).length, 1);
});
test("Custom deadlines and personal reminders roll over the year", () => {
  const f = fixture("Follow-ups", ["2027-01-01"]);
  f.m.fields.push({ name: "Due date", type: "date", required: false });
  const p = {
    ...defaults,
    tasks: [{ id: "t", name: "Call", date: "2027-01-01" }],
  };
  assert.equal(f.read(p).filter((x) => x.until).length, 1);
  assert.equal(
    f.read(p, "2027-01-01").filter((x) => x.urgent && !x.until).length,
    2,
  );
  assert.equal(later("2028-02-28", 1), "2028-02-29");
});
