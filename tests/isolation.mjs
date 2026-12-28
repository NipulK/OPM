import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
test("runtime isolates owners and denies access without context", async () => {
  const db = new PGlite();
  await db.exec(
    await readFile("prisma/migrations/001_init/migration.sql", "utf8"),
  );
  const a = crypto.randomUUID(),
    b = crypto.randomUUID(),
    w = crypto.randomUUID();
  await db.exec(
    `SET ROLE platform_runtime;SET app.actor='${a}';INSERT INTO "Workspace" VALUES ('${w}','${a}','Gym','Gym','[]'); INSERT INTO "Entry" VALUES ('${crypto.randomUUID()}','${w}','Members','[]');`,
  );
  const count = async (table) =>
    (await db.query('select * from "' + table + '"')).rows.length;
  assert.equal(await count("Entry"), 1);
  await db.exec(`SET app.actor='${b}'`);
  for (const table of ["Entry", "Workspace"])
    assert.equal(await count(table), 0);
  await assert.rejects(
    db.exec(
      `INSERT INTO "Entry" VALUES ('${crypto.randomUUID()}','${w}','Members','[]')`,
    ),
    /row-level security/,
  );
  await db.exec("RESET app.actor");
  assert.equal(await count("Workspace"), 0);
  await db.close();
});
