import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
test("refine time, vary voltage, screen designs, and open a separate case", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/");
  await button(page, "3D builder").click();
  await button(page, "Pulse demo").click();
  await expect(page.locator(".timeline")).toBeVisible();
  await page.getByText("Design studies", { exact: true }).click();
  const param = page.getByLabel("Study parameter");
  await param.selectOption("time");
  await button(page, "Run study").click();
  await expect(button(page, "Open sample 4× steps")).toBeEnabled();
  const table = page.locator(".experiments table");
  await expect(table).toContainText("26.2487");
  await expect(table).toContainText("26.3254");
  await param.selectOption("dc_voltage");
  await button(page, "Run study").click();
  await expect(button(page, "Open sample 1.5×")).toBeEnabled();
  await page.getByLabel("Peak limit (°C)").fill("23");
  await expect(page.locator(".experiments .winning")).toContainText("0.5×");
  const csv = page.waitForEvent("download");
  await button(page, "Study CSV").click();
  const file = await readFile(await (await csv).path(), "utf8");
  expect(file.split("\r\n")).toHaveLength(6);
  expect(file).toContain(",dc_voltage,,0.5×,");
  await button(page, "Open sample 0.5×").click();
  await expect(page.getByLabel("DC voltage")).toHaveValue("0.02");
  await expect(page.locator(".frameReadout")).toContainText("14.256 W");
  await button(page, "Case library").click();
  await button(page, "Heating pulse").click();
  await expect(page.getByLabel("DC voltage")).toHaveValue("0.04");
});
test("read failed refinements and compute cost from occupied section mass", async ({
  page,
}) => {
  test.setTimeout(50000);
  await page.goto("/");
  await button(page, "3D builder").click();
  await button(page, "Stress demo").click();
  await expect(page.locator(".magnify")).toBeVisible();
  await page.getByText("Design studies", { exact: true }).click();
  await button(page, "Run study").click();
  await expect(page.locator(".experiments tbody")).toContainText("1600 cells", {
    timeout: 20000,
  });
  await expect(button(page, "Open sample Medium")).toBeEnabled();
  await expect(button(page, "Open sample Fine")).toHaveCount(0);
  await page.getByText("Material cost", { exact: true }).click();
  for (const i of [1, 2, 3])
    await page.getByLabel("Section " + i + " price per kg").fill("2");
  await expect(page.locator(".experiments")).toContainText("22.6509");
  const save = page.waitForEvent("download");
  await button(page, "Cost CSV").click();
  const contents = await readFile(await (await save).path(), "utf8");
  expect(Number(contents.split("\r\n")[2].split(",")[2])).toBeCloseTo(2.1504);
  await page.setViewportSize({ width: 360, height: 830 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("undo and redo changes, print numeric report, reset history across cases", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "3D builder").click();
  await expect(page.locator(".metrics")).toContainText("406.717");
  const section = page.getByLabel("Section 1 material", { exact: true });
  await section.selectOption("Nickel");
  await button(page, "Undo edit").click();
  await expect(section).toHaveValue("Copper");
  await button(page, "Redo edit").click();
  await expect(section).toHaveValue("Nickel");
  await button(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("Resistance");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".paper")).toBeVisible();
  await expect(page.locator(".paper")).toContainText("Nickel");
  await expect(page.locator(".paper")).toContainText(
    "Restrained thermal stress",
  );
  await expect(page.locator("main")).toBeHidden();
  const pdf = await page.pdf({ format: "A4" });
  expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
  await page.emulateMedia({ media: "screen" });
  await button(page, "DC current").click();
  await expect(button(page, "Undo edit")).toBeDisabled();
  await expect(page.locator(".experiments")).toHaveCount(1);
});
