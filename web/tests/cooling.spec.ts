import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function download(p: Page, name: string) {
  await btn(p, "Export").click();
  const file = p.waitForEvent("download");
  await btn(p, name).click();
  return readFile(await (await file).path(), "utf8");
}

test("cooled end replaces temperature, exports SI values and restores the original end", async ({
  page,
}) => {
  test.setTimeout(35000);
  await page.goto("/");
  await btn(page, "3D builder").click();
  await expect(page.locator(".metrics")).toContainText("406.717");
  await page
    .getByLabel("Assembly preset")
    .selectOption("Steel block · cooled end");
  await expect(page.getByLabel("Right temperature")).toHaveCount(0);
  await btn(page, "Run simulation").click();
  const results = page.locator(".surfaceResults");
  await expect(results).toContainText("128");
  await expect(results.locator("td").nth(2)).toHaveText("60");
  await page
    .getByLabel("3D field")
    .selectOption({ label: "Surface temperature" });
  await expect(page.locator(".viewLegend")).toContainText("60");
  expect(JSON.parse(await download(page, "Case JSON")).inputs).toEqual(
    JSON.parse(await readFile("../docs/cases/end-film.json", "utf8")).inputs,
  );
  const csv = await download(page, "Results CSV");
  expect(csv).toContain('"film 1 +X input","Ambient temperature","K","293.15"');
  expect(csv).toContain('"film 1 +X","Outward power","W"');
  expect(csv).toContain('"Surface temperature","K"');
  await page.getByLabel("Ambient 1 · Right end (+X)").fill("180");
  await expect(results).toHaveCount(0);
  await btn(page, "Run simulation").click();
  await expect(results).toContainText("-128");
  await page.reload();
  await expect(page.getByLabel("Ambient 1 · Right end (+X)")).toHaveValue(
    "180",
  );
  await btn(page, "Clear surface cooling").click();
  await expect(page.getByLabel("Right temperature")).toHaveValue("20");
  await btn(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("Resistance");
  await expect(results).toHaveCount(0);
});

test("channel surface map and contact balance, import, cutaway and analysis transfer", async ({
  page,
}) => {
  test.setTimeout(35000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await btn(page, "Case library").click();
  await page
    .locator("input[type=file]")
    .setInputFiles("../docs/cases/cooled-channel.json");
  await expect(page.locator(".contactPanel")).toContainText("195.817 W");
  await expect(page.locator(".surfaceResults tbody tr")).toHaveCount(4);
  await expect(page.locator(".metrics")).toContainText("234.673 W");
  await page.getByLabel("3D field").selectOption({ label: "Surface flux" });
  await expect(page.locator(".viewLegend")).toContainText("W/m²");
  await btn(page, "Explode").click();
  if (process.env.COOLING_CAPTURE) {
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: process.env.COOLING_CAPTURE,
      fullPage: true,
    });
  }
  await page.getByLabel("Cutaway").fill("70");
  await page
    .getByLabel("3D field")
    .selectOption({ label: "Surface temperature" });
  await expect(page.locator(".viewLegend")).toContainText("°C");
  for (const width of [1024, 800, 390, 360]) {
    await page.setViewportSize({ width, height: 830 });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    for (const el of await page
      .locator(".surfaceResults,.studio header,.filmRow,.viewLegend")
      .all()) {
      expect(
        await el.evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBeLessThanOrEqual(1);
    }
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  await btn(page, "Mass properties").click();
  await expect(page.locator(".metrics")).toContainText("Mass");
  expect(
    JSON.parse(await download(page, "Case JSON")).inputs.films,
  ).toBeUndefined();
  expect(errors).toEqual([]);
});

test("edit a surface, split its section, and set different air on each half", async ({
  page,
}) => {
  test.setTimeout(30000);
  await page.goto("/");
  await btn(page, "3D builder").click();
  await expect(page.locator(".metrics")).toContainText("406.717");
  await page.getByLabel("Assembly preset").selectOption("Single block");
  const add = page.getByLabel("Add cooling surface");
  await add.selectOption({ label: "1 · Top (+Y)" });
  await page.getByLabel("Coefficient 1 · Top (+Y)").fill("125");
  await page.getByLabel("Split section 1").click();
  await expect(page.getByLabel("Coefficient 2 · Top (+Y)")).toHaveValue("125");
  await page.getByLabel("Ambient 2 · Top (+Y)").fill("35");
  await btn(page, "Run simulation").click();
  await expect(page.locator(".surfaceResults tbody tr")).toHaveCount(2);
  const item = JSON.parse(await download(page, "Case JSON"));
  expect(item.inputs.films).toEqual([
    { section: 1, face: "+Y", ambient: 293.15, h: 125 },
    { section: 2, face: "+Y", ambient: 308.15, h: 125 },
  ]);
  await page.getByLabel("Move section 2 left").click();
  await expect(page.getByLabel("Ambient 1 · Top (+Y)")).toHaveValue("35");
  await btn(page, "Remove cooling 1 · Top (+Y)").click();
  await expect(page.locator(".filmRow")).toHaveCount(1);
  await page
    .getByLabel("Assembly preset")
    .selectOption("Cooled copper · aluminium channel");
  await expect(page.locator(".filmRow")).toHaveCount(4);
  await page.getByLabel("Section 2 shape").selectOption("Block");
  await expect(page.locator(".filmRow [role=alert]")).toContainText("covered");
  await btn(page, "Remove cooling 1 · Right ledge (+X)").click();
  await btn(page, "Run simulation").click();
  await expect(page.locator(".surfaceResults tbody tr")).toHaveCount(3);
});
