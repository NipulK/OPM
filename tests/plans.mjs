import test from "node:test";
import assert from "node:assert/strict";
import {
  amount,
  prices,
  status,
  changePlan,
  guard,
  usage,
} from "../apps/web/app/plans.ts";
const start = "2026-01-31";
const pick = (tier, cycle = "Monthly") => ({ type: "choose", tier, cycle });
const growth = changePlan(undefined, pick("Growth"), start);
test("Monthly renewal clamps to February and returns to original day", () => {
  assert.equal(status(growth, start).next, "2026-02-28");
  assert.equal(status(growth, "2026-02-28").next, "2026-03-31");
  assert.equal(status(growth, "2026-04-30").next, "2026-05-31");
});
test("Annual renewal handles leap days and prices ten months", () => {
  const sub = changePlan(undefined, pick("Business", "Annual"), "2024-02-29");
  assert.equal(status(sub, "2024-03-01").next, "2025-02-28");
  assert.equal(status(sub, "2028-02-10").next, "2028-02-29");
  assert.equal(amount(prices, "Business", "Annual"), 35000);
});
test("Trial returns to Starter without auto charging and cannot repeat", () => {
  const trial = changePlan(undefined, { type: "trial" }, start);
  assert(status(trial, "2026-02-13").trial);
  assert.equal(status(trial, "2026-02-14").tier, "Starter");
  assert.throws(() => changePlan(trial, { type: "trial" }, "2026-02-15"));
});
test("Cancellation takes effect at period boundary unless resumed", () => {
  const cancel = changePlan(growth, { type: "cancel" }, "2026-02-05");
  assert.equal(status(cancel, "2026-02-27").tier, "Growth");
  assert.equal(status(cancel, "2026-02-28").tier, "Starter");
  const resume = changePlan(cancel, { type: "resume" }, "2026-02-15");
  assert.equal(status(resume, "2026-03-01").tier, "Growth");
  assert.throws(() => changePlan(cancel, { type: "resume" }, "2026-03-01"));
});
test("Prices are local and changes do not mutate history or other workspaces", () => {
  const newRates = changePlan(
    growth,
    { type: "rates", growth: 999, business: 2999 },
    start,
  );
  assert.equal(amount(newRates.rates, "Growth", "Annual"), 9990);
  assert.equal(growth.rates.Growth, 1500);
  assert.equal(growth.history.length, 1);
  assert.throws(() =>
    changePlan(growth, { type: "rates", growth: 300, business: 1 }, start),
  );
  assert.throws(() => changePlan(growth, pick("Invalid"), start));
});
test("Downgrade preserves existing seats and features, blocking only increases", () => {
  const w = {
    modules: Array(8).fill({ enabled: true }),
    team: [{ active: false }, { active: true }, { active: true }],
  };
  const lower = {
    ...w,
    subscription: changePlan(growth, pick("Starter"), start),
  };
  assert.deepEqual(usage(lower), { features: 8, seats: 2 });
  guard(lower, lower, start);
  guard(lower, { ...lower, modules: w.modules.slice(1) }, start);
  assert.throws(
    () => guard(lower, { ...lower, modules: [...w.modules, {}] }, start),
    /features/,
  );
  assert.throws(
    () =>
      guard(lower, { ...lower, team: [...w.team, { active: true }] }, start),
    /seats/,
  );
  guard(w, { ...w, team: Array(30).fill({ active: true }) }, start);
});
import { planReminder } from "../apps/web/app/plans.ts";
test("Plan alerts respect owner scope and reminder window", () => {
  assert(!planReminder(growth, start, 7, ""));
  assert(!planReminder(growth, "2026-02-27", 7, "staff"));
  assert.equal(planReminder(growth, "2026-02-27", 7, "").date, "2026-02-28");
});
