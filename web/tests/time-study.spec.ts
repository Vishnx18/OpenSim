import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true });
async function download(p: Page, name: string) {
  await button(p, "Export").click();
  const pending = p.waitForEvent("download");
  await button(p, name).click();
  return readFile(await (await pending).path(), "utf8");
}
async function demo(p: Page) {
  await p.goto("/");
  await button(p, "3D builder").click();
  await button(p, "Pulse demo").click();
  await expect(p.locator(".timeline")).toContainText("120 / 300 s");
}
test("play the exact heat pulse, inspect local losses and export every cell", async ({
  page,
}) => {
  test.setTimeout(45000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await demo(page);
  const results = page.locator(".frameReadout");
  await expect(results).toContainText("26.249 °C");
  await expect(page.locator(".metrics")).toContainText("6,843.1");
  await expect(page.locator(".peakList")).toContainText("55.8986 W");
  await expect(page.locator(".joulePanel")).toHaveCount(0);
  await expect(field(page, "3D field")).toHaveValue("0");
  await button(page, "Explode").click();
  await page.locator(".orbit > :first-child").waitFor();
  if (process.env.STUDY_CAPTURE) {
    await page.setViewportSize({ width: 1440, height: 1160 });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: process.env.STUDY_CAPTURE });
  }
  const slider = field(page, "Study time in seconds");
  await slider.fill("0");
  await expect(results).toContainText("20 °C");
  await expect(results).toContainText("0 W");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("10");
  await field(page, "Playback speed").selectOption("4");
  await button(page, "Play heating").click();
  await expect(slider).toHaveValue("300", { timeout: 9000 });
  await expect(results).toContainText("23.221 °C");
  await expect(page.locator(".peakList")).toContainText("0 W generated");
  await button(page, "Go to peak").click();
  await expect(slider).toHaveValue("120");
  const run = JSON.parse(await download(page, "Run manifest"));
  expect(run.case).toEqual(
    JSON.parse(await readFile("../docs/cases/pulse-bridge.json", "utf8")),
  );
  const csv = await download(page, "Cell history CSV");
  const lines = csv.split("\r\n");
  expect(lines.length).toBe(31 * 1280 + 1);
  const idx = 12 * 1280 + 601;
  const row = lines[idx].split(",").map(Number);
  expect(row.slice(0, 4)).toEqual([120, 1, 601, 2]);
  expect(row[7]).toBe(run.result.volume.history.frames[12].temperature[600]);
  expect(row[8]).toBe(run.result.volume.history.nominal_generation[600]);
  expect(lines.at(-1)).toMatch(/,0$/);
  const summary = await download(page, "Results CSV");
  expect(summary).toContain('"stage 1 input","duration","s","120"');
  expect(summary).toContain('"section 1 input","cp","J/(kg·K)","385"');
  expect(summary).toContain('"Rated DC terminals"');
  await field(page, "Stage 1 factor").fill("-0.5");
  await expect(page.locator(".timeline")).toHaveCount(0);
  await button(page, "Run simulation").click();
  await expect(results).toContainText("-0.02 V");
  await expect(results).toContainText("14.256 W");
  await page.reload();
  await expect(field(page, "Stage 1 factor")).toHaveValue("-0.5");
  await expect(results).toContainText("-0.02 V");
  expect(errors).toEqual([]);
});
test("material library, custom stages and original steady cases", async ({
  page,
}) => {
  test.setTimeout(40000);
  await page.goto("/");
  await button(page, "3D builder").click();
  await expect(page.locator(".metrics")).toContainText("406.717");
  await button(page, "Transient").click();
  await field(page, "Assembly preset").selectOption("60 W · Nichrome heater");
  await button(page, "Compare materials").click();
  const table = page.locator(".materialScroll tbody tr");
  await expect(table).toHaveCount(14);
  await field(page, "Sort materials").selectOption("k");
  await expect(table.first()).toContainText("Silver");
  await field(page, "Search materials").fill("stain");
  await expect(table).toHaveCount(1);
  await field(page, "Apply to section").selectOption("1");
  await button(page, "Apply Stainless 304").click();
  await expect(field(page, "Section 2 specific heat")).toHaveValue("500");
  await field(page, "Section 2 specific heat").fill("540");
  await button(page, "Add stage").click();
  await field(page, "Stage 3 factor").fill("0.5");
  await field(page, "Stage 3 steps").fill("3");
  await button(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("9,000");
  const params = JSON.parse(await download(page, "Case JSON")).inputs;
  expect(params.parts[1].cp).toBe(540);
  expect(params.schedule[2]).toEqual({ duration: 60, steps: 3, factor: 0.5 });
  await button(page, "Remove stage 3").click();
  await button(page, "Steady").click();
  await button(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("60 W");
  const steady = JSON.parse(await download(page, "Case JSON")).inputs;
  expect(steady.initial).toBeUndefined();
  expect(steady.schedule).toBeUndefined();
  expect(steady.parts[1].cp).toBeUndefined();
  await button(page, "Transient").click();
  await button(page, "Mass properties").click();
  await expect(page.locator(".metrics")).toContainText("Mass");
  const mass = JSON.parse(await download(page, "Case JSON")).inputs;
  expect(mass.parts[1].cp).toBeUndefined();
  expect(mass.parts[1].material).toBe("Stainless 304");
});
test("small screens and invalid timeline remain usable", async ({ page }) => {
  await demo(page);
  for (const width of [1024, 800, 390, 360]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    for (const el of await page
      .locator(".studyMode,.timeline,.stageGrid,.transport,.frameReadout")
      .all())
      expect(
        await el.evaluate((e) => e.scrollWidth - e.clientWidth),
      ).toBeLessThanOrEqual(1);
  }
  await button(page, "Compare materials").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await field(page, "Stage 2 steps").fill("160");
  await button(page, "Run simulation").click();
  await expect(page.locator(".sketchNote")).toContainText("160 time steps");
});
