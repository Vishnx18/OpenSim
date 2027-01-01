import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function download(page: Page, name: string) {
  await button(page, "Export").click();
  const pending = page.waitForEvent("download");
  await button(page, name).click();
  return readFile(await (await pending).path(), "utf8");
}
async function bridge(page: Page, name: string) {
  await page.goto("/");
  await button(page, "Case library").click();
  await page
    .locator("input[type=file]")
    .setInputFiles("../docs/cases/bridge-" + name + ".json");
  await expect(page.locator(".jouleSummary")).toContainText("57.0258 W");
}
test("DC case transfers cell heating to a new case and preserves the saved source", async ({
  page,
}) => {
  test.setTimeout(45000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await bridge(page, "dc");
  const field = page.getByLabel("3D field");
  await field.selectOption({ label: "Joule heating" });
  await expect(page.locator(".viewLegend")).toContainText("W/m³");
  await expect(page.locator(".joulePanel li").nth(1)).toContainText(
    "55.8986 W",
  );
  const csv = await download(page, "Results CSV");
  expect(csv).toContain('"Joule heating","W/m³"');
  expect(csv).toContain('"section 2","Joule loss","W"');
  const source = JSON.parse(await download(page, "Run manifest"));
  await button(page, "Use DC losses").click();
  await expect(page.locator(".metrics")).toContainText("37.0189");
  await expect(page.getByLabel("Heating source")).toHaveValue("dc");
  await expect(page.getByLabel("DC voltage")).toHaveValue("0.04");
  await expect(page.getByLabel("Section 2 heat (W)")).toHaveCount(0);
  await expect(page.locator(".peakList button").nth(1)).toContainText(
    "55.8986 W",
  );
  const target = JSON.parse(await download(page, "Run manifest"));
  expect(target.case).toEqual(
    JSON.parse(await readFile("../docs/cases/bridge-heating.json", "utf8")),
  );
  const losses = source.result.volume.fields.find(
    (f: { label: string }) => f.label === "Joule heating",
  );
  const sourceHeat = target.result.volume.fields.find(
    (f: { label: string }) => f.label === "Heat generation",
  );
  expect(sourceHeat.values).toEqual(losses.values);
  await field.selectOption({ label: "Temperature" });
  await button(page, "Explode").click();
  if (process.env.JOULE_CAPTURE) {
    await page.setViewportSize({ width: 1440, height: 1240 });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: process.env.JOULE_CAPTURE });
  }
  await page.getByLabel("DC voltage").fill("-0.02");
  await expect(page.locator(".joulePanel")).toHaveCount(0);
  await button(page, "Run simulation").click();
  await expect(page.locator(".jouleSummary")).toContainText("14.2565 W");
  await page.reload();
  await expect(page.getByLabel("DC voltage")).toHaveValue("-0.02");
  await button(page, "Case library").click();
  await button(page, "bridge-dc").click();
  await expect(page.getByLabel("Left voltage")).toHaveValue("0.04");
  expect(JSON.parse(await download(page, "Run manifest")).fingerprint).toBe(
    source.fingerprint,
  );
  expect(errors).toEqual([]);
});
test("cooling and contacts survive conversion to manual section averages", async ({
  page,
}) => {
  test.setTimeout(45000);
  await bridge(page, "cooled");
  await expect(page.locator(".surfaceResults tbody tr")).toHaveCount(3);
  await expect(page.locator(".metrics")).toContainText("39.5648");
  for (const width of [1024, 800, 390, 360]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    for (const el of await page
      .locator(".joulePanel,.joulePanel li,.sourceChoice")
      .all())
      expect(
        await el.evaluate((n) => n.scrollWidth - n.clientWidth),
      ).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  const run = JSON.parse(await download(page, "Run manifest"));
  await button(page, "Use section averages").click();
  await expect(page.getByLabel("Heating source")).toHaveValue("manual");
  await expect(page.locator(".metrics")).toContainText("57.0258");
  const manual = JSON.parse(await download(page, "Case JSON"));
  expect(manual.inputs.dc_voltage).toBeUndefined();
  expect(manual.inputs.films).toEqual(run.case.inputs.films);
  expect(manual.inputs.contacts).toEqual(run.case.inputs.contacts);
  expect(manual.inputs.parts.map((s: { power: number }) => s.power)).toEqual(
    run.result.volume.joule.section_power,
  );
  await expect(page.locator(".joulePanel")).toHaveCount(0);
  await page.getByLabel("Heating source").selectOption("dc");
  await page.getByLabel("DC voltage").fill("0");
  await button(page, "Run simulation").click();
  await expect(page.locator(".jouleSummary")).toContainText("0 W generated");
  await expect(page.locator(".metrics")).toContainText("20 °C");
  const zero = JSON.parse(await download(page, "Case JSON"));
  expect(zero.inputs.dc_voltage).toBe(0);
  expect(
    zero.inputs.parts.every((part: object) => !("power" in part)),
  ).toBeTruthy();
});
test("Nichrome preset, excessive drive and ordinary heat transfer stay independent", async ({
  page,
}) => {
  test.setTimeout(40000);
  await page.goto("/");
  await button(page, "3D builder").click();
  await expect(page.locator(".metrics")).toContainText("406.717");
  await button(page, "DC current").click();
  await expect(page.locator(".metrics")).toContainText("Power dissipated");
  await page.getByLabel("Assembly preset").selectOption("Nichrome bridge");
  await page.getByLabel("Left voltage").fill("10");
  await button(page, "Run simulation").click();
  await expect(button(page, "Use DC losses")).toBeDisabled();
  await expect(page.locator(".joulePanel")).toContainText("1 MW");
  await page.getByLabel("Left voltage").fill("0.04");
  await button(page, "Run simulation").click();
  await expect(button(page, "Use DC losses")).toBeEnabled();
  expect(JSON.parse(await download(page, "Case JSON"))).toEqual(
    JSON.parse(await readFile("../docs/cases/bridge-dc.json", "utf8")),
  );
  await button(page, "Heat flow").click();
  await expect(page.locator(".metrics")).toContainText("Resistance");
  await expect(page.getByLabel("Heating source")).toHaveValue("manual");
  await expect(page.locator(".joulePanel")).toHaveCount(0);
});
