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
