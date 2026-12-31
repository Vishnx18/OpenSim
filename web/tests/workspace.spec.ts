import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("real rod, edit, export", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".metrics")).toContainText("16,400");
  await page.evaluate(() => document.fonts.ready);
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/workspace.png", fullPage: true });
  await page.getByLabel("Rod length").fill("2");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".metrics")).toContainText("8,200");
  for (const file of ["Case JSON", "Run manifest", "Results CSV"]) {
    await page.getByText("Export", { exact: true }).click();
    const wait = page.waitForEvent("download");
    await page.getByText(file, { exact: true }).click();
    const download = await wait;
    const body = await readFile(await download.path(), "utf8");
    if (file === "Case JSON") expect(JSON.parse(body).inputs.length).toBe(2);
    if (file === "Run manifest")
      expect(JSON.parse(body).result.curves[0].y[0]).toBe(373.15);
    if (file === "Results CSV") expect(body).toContain("Temperature profile");
  }
});
test("beam, cycle, limits and persistence", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Examples").click();
  await page.getByText("Steel beam").click();
  await expect(page.locator(".metrics")).toContainText("0.000125");
  await page.getByLabel("Support", { exact: true }).selectOption("Cantilever");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".metrics")).toContainText("0.002");
  await page
    .getByLabel("Plot", { exact: true })
    .selectOption({ label: "Shear force" });
  await page.getByText("Examples").click();
  await page.getByText("Air-standard cycle").click();
  await expect(page.locator(".metrics")).toContainText("44.7955");
  await expect(page.locator("tbody tr")).toHaveCount(4);
  await page
    .getByLabel("Plot", { exact: true })
    .selectOption({ label: "P–v diagram" });
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Air-standard cycle");
  await page.getByLabel("Maximum temp.").fill("200");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".empty")).toContainText(
    "Increase maximum temperature",
  );
});
test("wizard and library", async ({ page }) => {
  await page.goto("/");
  await page.getByText("New case").click();
  await page.getByLabel("Case name").fill("Lab A");
  for (let i = 0; i < 6; i++)
    await page.getByText("Next", { exact: true }).click();
  await page.getByText("Run case").click();
  await expect(page.locator("h1")).toHaveText("Lab A");
  await page.getByText("Case library").click();
  await page.getByLabel("Duplicate Lab A").click();
  await expect(page.getByText("Lab A copy", { exact: true })).toBeVisible();
  page.once("dialog", (d) => d.accept("Lab B"));
  await page.getByLabel("Rename Lab A copy").click();
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Delete Lab B").click();
  await expect(page.getByText("Lab B")).toHaveCount(0);
  await page.locator("input[type=file]").setInputFiles("../examples/beam.json");
  await expect(page.locator(".metrics")).toContainText("0.000125");
});
test("small screen and bounded input", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".badge")).toBeVisible();
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByText("Model setup").click();
  await page.getByLabel("Mesh nodes").fill("50000");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator("input:invalid")).toHaveCount(1);
});
test("convection, verification, plot values and import errors", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".badge")).toBeVisible();
  await page.getByLabel("Right boundary").selectOption("Convection");
  await page.getByLabel("Film coefficient").fill("205");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".metrics")).toContainText("60 °C");
  await page.getByText("Verification", { exact: true }).click();
  await expect(page.getByText("Reference checks passed")).toBeVisible();
  await page.getByLabel("Show table").click();
  await expect(page.locator("tbody tr")).toHaveCount(51);
  await page.getByText("Case library").click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"schema_version":"999"}'),
    });
  await expect(page.getByRole("alert")).toContainText("Invalid case");
});
