import test from "node:test";
import assert from "node:assert/strict";
import { allowed, compatible, collection } from "../apps/api/src/catalog.ts";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
test("Settings preserve field order and enforce independent actions", () => {
  const m = collection("Products");
  assert(compatible([m], [{ ...m, enabled: false }]));
  assert(!compatible([m], []));
  assert(!compatible([m], [{ ...m, fields: m.fields.slice(1) }]));
  for (const action of ["view", "add", "edit"])
    assert(!allowed({ ...m, enabled: false }, action));
  assert(!allowed({ ...m, edit: false }, "edit"));
  assert(allowed({ ...m, edit: false }, "add"));
});
test("Setup migration maps existing owners and isolates saved drafts", async () => {
  const db = new PGlite();
  try {
    const migrate = async (name) =>
      db.exec(
        await readFile("prisma/migrations/" + name + "/migration.sql", "utf8"),
      );
    await migrate("001_init");
    await migrate("002_edit");
    const owner = crypto.randomUUID(),
      other = crypto.randomUUID(),
      id = crypto.randomUUID();
    await db.exec(
      `INSERT INTO "Workspace" VALUES ('${id}','${owner}','Test','Gym','[]')`,
    );
    await migrate("003_setup");
    await db.exec(`SET ROLE platform_runtime; SET app.actor='${owner}'`);
    assert.equal(
      (await db.query('SELECT primary_id FROM "Profile"')).rows[0].primary_id,
      id,
    );
    await db.exec(
      `SET app.actor='${other}';INSERT INTO "Profile"(owner) VALUES ('${other}'); UPDATE "Profile" SET revision=revision+1`,
    );
    assert.deepEqual(
      (await db.query('SELECT owner,revision FROM "Profile"')).rows,
      [{ owner: other, revision: 1 }],
    );
    await assert.rejects(
      db.exec(`UPDATE "Profile" SET primary_id='${id}'`),
      /row-level security/,
    );
  } finally {
    await db.close();
  }
});
import { summarize, highlights } from "../apps/api/src/overview.ts";
import { templates } from "../apps/api/src/catalog.ts";
test("Each template shows up to three indicators for enabled sections", () => {
  for (const [category, names] of Object.entries(templates)) {
    const data = (names.length ? names : ["Jobs"]).map((n) =>
      summarize(collection(n), [], "2026-12-29"),
    );
    const result = highlights(category, data);
    assert(result.length > 0 && result.length <= 3);
    assert(result.every((k) => data.some((s) => s.name === k.name)));
  }
});
test("Overview totals include older stock and exclude future or undated orders", () => {
  const day = "2026-12-29";
  const stock = summarize(
    collection("Fragrances"),
    [...Array(105).fill(["A", "B", 2]), ["C", "D", null]],
    day,
  );
  const orders = summarize(
    collection("Orders"),
    [
      ["A", day, 1400],
      ["B", "2026-12-31", 55],
      ["C", null, 400],
      ["D", "2026-11-30", 9],
    ],
    day,
  );
  assert.deepEqual(
    highlights("Perfume shop", [orders, stock]).map((x) => x.value),
    [106, 210, 1400],
  );
  assert.equal(stock.latest.length, 3);
  assert.equal(
    highlights("Retail", [summarize(collection("Products"), [["P"]], day)])[1]
      .value,
    null,
  );
});
import {
  choices,
  group,
  result,
  calculation,
  industry,
  core,
  allIndustry,
} from "../apps/api/src/catalog.ts";
test("Business-specific recommendations, shared features and custom sections stay distinct", () => {
  for (const category of Object.keys(templates)) {
    const selected = choices(category, [collection("Local projects")]);
    assert.deepEqual(selected.custom, ["Local projects"]);
    assert.deepEqual(selected.core, core);
    assert.deepEqual(selected.recommended, industry[category]);
    for (const n of templates[category])
      assert([...core, ...selected.recommended].includes(n));
  }
  assert.equal(group("Local projects"), "Custom");
  assert.equal(
    new Set([...core, ...allIndustry]).size,
    core.length + allIndustry.length,
  );
});
test("Industry tools use named fields and support opting out", () => {
  const cases = [
    ["Members", ["Basic", "2026-01-01", "Active"], "Overdue"],
    ["Café bills", ["A", 500, 50, 20], "470"],
    ["Exams", ["Maths", 25, 40], "62.5%"],
    ["Stock alerts", [5, 5], "Reorder"],
    ["Repair estimates", ["A", 400, 200], "600"],
    ["Stylist schedule", ["A", "2026-01-01", "23:45", 30], "00:15 +1d"],
    ["Decants", [100, 10000, 5, 50, 800], "250 / 50"],
    ["Decants", [0, 10000, 5, 50, 800], "—"],
    ["Bottle stock", [100, 15], "85"],
    ["Invoices", ["2026-12-29", 1000, 200], "800"],
    ["Counter sales", ["002", 4, 50], "200"],
    ["Student fees", [2000, null], "—"],
  ];
  assert.deepEqual(
    [...core, ...allIndustry].filter((n) => calculation(collection(n))).sort(),
    [...new Set(cases.map(([n]) => n))].sort(),
  );
  for (const [name, values, expected] of cases) {
    const m = collection(name);
    assert(calculation(m));
    assert.equal(result(m, ["Test", ...values], "2026-12-29"), expected, name);
    assert.equal(
      result({ ...m, calculate: false }, ["Test", ...values], "2026-12-29"),
      "—",
    );
  }
  assert.equal(calculation({ name: "Decants", fields: [] }), undefined);
});
