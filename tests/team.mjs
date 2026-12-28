import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
import {
  collection,
  core,
  industry,
  templates,
  allIndustry,
  calculation,
} from "../apps/api/src/catalog.ts";
import {
  workflowAllowed,
  preset,
  permitted,
  replaceMember,
} from "../apps/web/app/permissions.ts";
import { tools } from "../apps/web/app/operations.ts";
// Resolve the app's extensionless TypeScript imports in the Node test runner.
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (ctx.parentURL?.endsWith("/app/local.ts") && spec.startsWith("."))
      return next(spec + ".ts", ctx);
    return next(spec, ctx);
  },
});
const { searchRows, localRequest } = await import("../apps/web/app/local.ts");
hooks.deregister();
const memory = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: (k) => memory.get(k), setItem: (k, v) => memory.set(k, v) },
});
function seed(category, modules) {
  const team = ["Manager", "Staff", "Viewer"].map((role) => ({
    id: role,
    name: role,
    email: role.toLowerCase() + "@example.test",
    active: true,
    role,
    workflow: false,
    grants: preset(role, modules),
  }));
  const space = { id: "demo", category, modules, team };
  memory.set(
    "openbase-preview-1",
    JSON.stringify({ spaces: [space], records: {} }),
  );
  return space;
}
const call = (role, path, body) =>
  localRequest("/demo/" + path, body, role, "demo");
for (const category of Object.keys(templates)) {
  for (const name of [...core, ...industry[category], "Custom notes"]) {
    test(
      category + " / " + name + " — shared operations and role checks",
      () => {
        const m = collection(name);
        const b = seed(category, [m, collection("Hidden")]);
        const fields = m.fields.map((f) =>
          f.type === "date"
            ? "2026-12-29"
            : f.type === "number"
              ? "23"
              : "Sample",
        );
        const body = { module: name, fields };
        assert.throws(() => call("Viewer", "records", body), /disabled/);
        const row = call("Staff", "records", body);
        const path = encodeURIComponent(name);
        assert.equal(
          searchRows(call("Viewer", path), "sAmPlE", m, "2026-12-29").length,
          1,
        );
        assert.equal(
          searchRows(call("Viewer", path), "unmatched", m, "2026-12-29").length,
          0,
        );

        assert.deepEqual(call("Viewer", path)[0], row);
        const update = {
          ...body,
          original: row.fields,
          recordId: row.id,
          fields: ["Changed", ...fields.slice(1)],
        };
        assert.throws(() => call("Staff", "records", update), /disabled/);
        call("Manager", "records", update);
        assert.equal(call("Viewer", path)[0].fields[0], "Changed");
        assert.throws(() => call("Manager", "records", update), /changed/);
        for (const action of ["fields", "settings", "team"])
          assert.throws(() => call("Manager", action, body), /Owner/);
        const person = structuredClone(b.team[2]);
        person.grants[0].view = false;
        call("", "team", { before: b.team, person });
        assert.throws(() => call("Viewer", path), /disabled/);
        assert.deepEqual(
          call("Viewer", "overview/2026-12-29").map((s) => s.name),
          ["Hidden"],
        );
        assert.throws(
          () => localRequest("/demo/" + path, null, "Staff", "other"),
          /denied/,
        );
      },
    );
  }
  test(
    category + " workflow requires explicit permission and source editing",
    () => {
      const name = tools[category].source;
      const b = seed(category, [collection(name), collection("Orders")]);
      const ok = () => workflowAllowed(b, "Manager", name);
      assert(!ok());
      b.team[0].workflow = true;
      assert(ok());
      b.team[0].grants[1].add = false;
      assert.equal(ok(), !["Products", "Bottle stock"].includes(name));
      b.team[0].grants[0].edit = false;
      assert(!ok());
    },
  );
}
test("Inactive employees and unassigned features are blocked, email is unique", () => {
  const b = seed("Gym", [collection("Members")]);
  const user = b.team[0];
  assert.throws(
    () =>
      replaceMember(b, {
        ...user,
        id: "another",
        email: user.email.toUpperCase(),
      }),
    /already/,
  );
  b.modules.push(collection("Invoices"));
  assert.equal(permitted(b, user.id)[1].enabled, false);
  b.modules[0].edit = false;
  assert.equal(permitted(b, user.id)[0].edit, false);
  b.team = call("", "team", {
    before: b.team,
    person: { ...user, active: false },
  }).team;
  assert.throws(() => call(user.id, "Members"), /inactive/);
  call("", "team", { before: b.team, person: user });
  assert.deepEqual(call(user.id, "Members"), []);
});
test("Subscription writes require owner access and reject stale choices", () => {
  const b = seed("Gym", [collection("Members")]);
  const change = { type: "choose", tier: "Starter", cycle: "Monthly" };
  assert.throws(() => call("Manager", "subscription", { change }), /Owner/);
  const updated = call("", "subscription", { change });
  assert.equal(updated.subscription.tier, "Starter");
  assert.throws(() => call("", "subscription", { change }), /changed/);
  assert.throws(
    () =>
      call("", "team", {
        before: b.team,
        person: { ...b.team[0], id: "new", email: "new@example.test" },
      }),
    /seats/,
  );
  assert.throws(
    () =>
      call("", "settings", {
        before: b.modules,
        modules: [...b.modules, ...["a", "b", "c", "d", "e"].map(collection)],
      }),
    /features/,
  );
  assert.equal(localRequest("/onboarding").spaces[0].modules.length, 1);
});
