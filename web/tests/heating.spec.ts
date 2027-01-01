import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const power = (p: Page, i: number) =>
  p.getByLabel("Section " + i + " heat (W)");
async function download(page: Page, name: string) {
  await button(page, "Export").click();
  const file = page.waitForEvent("download");
  await button(page, name).click();
  return readFile(await (await file).path(), "utf8");
}
test("a cooled Nichrome heater locates the hottest cell and exports heating in SI", async ({
  page,
}) => {
  test.setTimeout(45000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await button(page, "3D builder").click();
  await expect(page.locator(".metrics")).toContainText("406.717");
  await page
    .getByLabel("Assembly preset")
    .selectOption("60 W · Nichrome heater");
  await expect(power(page, 2)).toHaveValue("60");
  await button(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("40.682");
  await expect(page.locator(".peakList button")).toHaveCount(3);
  page.once("dialog", (dialog) => dialog.accept("Nichrome heater · 60 W"));
  await button(page, "Rename case").click();
  await page.getByLabel("3D field").selectOption({ label: "Heat generation" });
  await expect(page.locator(".viewLegend")).toContainText("W/m³");
  await button(page, "Explode").click();
  await page.getByLabel("3D field").selectOption({ label: "Temperature" });
  if (process.env.HEAT_CAPTURE) {
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: process.env.HEAT_CAPTURE, fullPage: true });
  }
  await button(page, "Locate hottest cell in section 2").click();
  const cell = page.locator(".cellReadout");
  await expect(cell).toContainText("Nichrome");
  await expect(cell).toContainText("X 97.5");
  await expect(cell).toContainText("40.682");
  await expect(cell).toContainText("W/m³");
  await expect(page.getByLabel("Cutaway")).toHaveCount(0);
  await button(page, "Show full assembly").click();
  await expect(page.getByLabel("Cutaway")).toHaveValue("100");
  await expect(cell).toHaveCount(0);
  expect(JSON.parse(await download(page, "Case JSON"))).toEqual(
    JSON.parse(await readFile("../docs/cases/nichrome-heater.json", "utf8")),
  );
  const csv = await download(page, "Results CSV");
  expect(csv).toContain('"section 2 input","power","W","60"');
  expect(csv).toContain('"Heat generation","W/m³"');
  const coordinates = [...csv.matchAll(/"result","Hotspot X","m","([^"]+)"/g)];
  expect(coordinates).toHaveLength(1);
  expect(Number(coordinates[0][1])).toBeCloseTo(0.0975, 12);
  for (const width of [1024, 800, 390, 360]) {
    await page.setViewportSize({ width, height: 830 });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    for (const el of await page
      .locator(".peakList,.splitRatio,.viewLegend,.partBox")
      .all()) {
      expect(
        await el.evaluate((n) => n.scrollWidth - n.clientWidth),
      ).toBeLessThanOrEqual(1);
    }
  }
  expect(errors).toEqual([]);
});

test("an unequal split preserves heat, edits follow sections and mass and DC cases keep only materials", async ({
  page,
}) => {
  test.setTimeout(45000);
  await page.goto("/");
  await button(page, "Case library").click();
  await page
    .locator("input[type=file]")
    .setInputFiles("../docs/cases/dual-heater.json");
  await expect(page.locator(".metrics")).toContainText("53.509");
  await page.getByLabel("Split ratio").selectOption("25");
  await button(page, "Split section 3").click();
  await expect(page.getByLabel("Section 3 length (mm)")).toHaveValue("25");
  await expect(page.getByLabel("Section 4 length (mm)")).toHaveValue("75");
  await expect(power(page, 3)).toHaveValue("17.5");
  await expect(power(page, 4)).toHaveValue("52.5");
  await expect(page.locator(".partCaption")).toContainText("100 W");
  await page.getByLabel("Section 4 material").selectOption("Nichrome");
  await power(page, 4).fill("50");
  await button(page, "Move section 4 left").click();
  await expect(power(page, 3)).toHaveValue("50");
  await button(page, "Duplicate section 3").click();
  await expect(power(page, 4)).toHaveValue("50");
  await expect(page.locator(".partCaption")).toContainText("147.5 W");
  await button(page, "Remove section 4").click();
  await button(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("97.5 W");
  await page.reload();
  await expect(power(page, 3)).toHaveValue("50");
  for (const tab of ["Mass properties", "DC current"]) {
    await button(page, tab).click();
    await expect(power(page, 3)).toHaveCount(0);
    await expect(page.locator(".metrics")).toContainText("Mass");
    const { inputs } = JSON.parse(await download(page, "Case JSON"));
    expect(inputs.parts).toHaveLength(4);
    expect(inputs.parts[2].material).toBe("Nichrome");
    for (const section of inputs.parts)
      expect(section).not.toHaveProperty("power");
    expect(inputs).not.toHaveProperty("films");
    expect(inputs).not.toHaveProperty("contacts");
  }
});
