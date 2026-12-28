import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await b.newPage();
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => console.error(e.message));
  await p.goto("http://127.0.0.1:3480/?demo=1");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.getByLabel("Full name").fill("Test owner");
  await p.getByLabel("Business name").fill("Test coffee");
  await click("Continue");
  await p.reload();
  await click("Café");
  await click("Continue");
  await click("Back");
  await click("Continue");
  await click("Continue");
  await click("Continue");
  await click("Open dashboard");
  await click("Products");
  await click("Add field");
  await p.locator("[name=name]").fill("Origin");
  await click("Save");
  await click("Add record");
  await p.locator("[name=value]").first().fill("Coffee");
  await p.getByLabel("Origin").fill("Kandy");
  await click("Save");
  await click("Edit Coffee");
  await p.getByLabel("Origin").fill("Matale");
  await click("Save");
  await p.reload();
  await click("Products");
  await p.getByText("Matale").waitFor();
  await click("Feature settings");
  await p.getByRole("checkbox", { name: /^Products\b/ }).uncheck();
  await click("Continue");
  await click("Continue");
  await click("Save settings");
  assert.equal(
    await p.getByRole("button", { name: "Products", exact: true }).count(),
    0,
  );
  await click("Feature settings");
  await p.getByRole("checkbox", { name: /^Products\b/ }).check();
  await click("Continue");
  await p.locator("summary").filter({ hasText: "Products" }).click();
  await p.getByLabel("Edit records").first().uncheck();
  await click("Continue");
  await click("Save settings");
  await p.reload();
  await p.getByRole("heading", { name: "Overview" }).waitFor();
  await p.setViewportSize({ width: 390, height: 850 });
  await click("Products");
  await p.getByText("Matale").waitFor();
  assert.equal(await p.getByRole("button", { name: "Edit Coffee" }).count(), 0);
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  console.log(
    "Registration, reload, fields, records, settings and mobile checks passed",
  );
} finally {
  await b.close();
}
