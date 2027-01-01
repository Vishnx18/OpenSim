import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function download(page: Page, name: string) {
  await button(page, "Export").click();
  const file = page.waitForEvent("download");
  await button(page, name).click();
  return readFile(await (await file).path(), "utf8");
}

test("contact preset, probes, values and SI downloads survive reload", async ({
  page,
}) => {
  test.setTimeout(30000);
  await page.goto("/");
  await button(page, "3D builder").click();
  const card = page.locator(".contactPanel");
  await expect(card).toContainText("Ideal contact");
  await page
    .getByLabel("Assembly preset")
    .selectOption("Copper · steel with contact");
  await expect(card).toHaveCount(0);
  const input = page.getByLabel("Contact resistance 1 to 2");
  await expect(input).toHaveValue("0.0005");
  await button(page, "Run simulation").click();
  await expect(card).toContainText("160 W");
  await expect(card).toContainText("92.5 °C");
  await expect(card).toContainText("80 °C");
  await expect(card).toContainText("12.5 K");
  await page.getByLabel("Contact field").selectOption("jump");
  await page.getByLabel("Contact face").fill("64");
  await expect(card).toContainText("Face 64 of 64");
  await expect(card.locator("output")).toContainText("Temperature jump 12.5 K");
  const csv = await download(page, "Results CSV");
  expect(csv).toContain(
    '"join 1 input","Area-specific resistance","m²·K/W","0.0005"',
  );
  expect(csv).toContain('"join 1 face 64","Temperature jump","K"');
  expect(csv).toContain('"join 1","Heat flow","W"');
  const item = JSON.parse(await download(page, "Case JSON"));
  expect(item.inputs.contacts).toEqual([{ resistance: 0.0005 }]);
  await page.reload();
  await expect(input).toHaveValue("0.0005");
  await expect(card).toContainText("12.5 K");
  await button(page, "DC current").click();
  await expect(page.locator(".metrics")).toContainText("Power dissipated");
  await expect(input).toHaveCount(0);
  expect(
    JSON.parse(await download(page, "Case JSON")).inputs.contacts,
  ).toBeUndefined();
  await button(page, "Heat flow").click();
  await expect(card).toContainText("Ideal contact");
});

test("joining, splitting, moving and removing sections have defined resistance semantics", async ({
  page,
}) => {
  test.setTimeout(30000);
  await page.goto("/");
  await button(page, "3D builder").click();
  const r = (i: number) =>
    page.getByLabel(`Contact resistance ${i} to ${i + 1}`);
  await r(1).fill("0.0004");
  await page.getByLabel("Split section 1").click();
  await expect(r(1)).toHaveValue("0");
  await expect(r(2)).toHaveValue("0.0004");
  await page.getByLabel("Duplicate section 2").click();
  await expect(r(2)).toHaveValue("0");
  await expect(r(3)).toHaveValue("0.0004");
  await page.getByLabel("Move section 4 left").click();
  await expect(r(3)).toHaveValue("0.0004");
  await page.getByLabel("Remove section 1").click();
  await expect(r(2)).toHaveValue("0.0004");
  await page.getByLabel("Remove section 2").click();
  await expect(r(1)).toHaveValue("0");
  await expect(r(2)).toHaveCount(0);
  await r(1).fill("-0.3");
  await button(page, "Run simulation").click();
  expect(await r(1).evaluate((el) => el.matches(":invalid"))).toBe(true);
  await expect(page.locator(".contactPanel")).toHaveCount(0);
  await r(1).fill("0.0001");
  await button(page, "Add section").click();
  await expect(r(1)).toHaveValue("0.0001");
  await expect(r(2)).toHaveValue("0");
  await page.getByLabel("Assembly preset").selectOption("Single block");
  await expect(r(1)).toHaveCount(0);
  await button(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("Heat flow");
  await expect(page.locator(".contactPanel")).toHaveCount(0);
});

test("inspect separate patches after importing a stepped assembly on desktop and mobile", async ({
  page,
}) => {
  test.setTimeout(30000);
  await page.goto("/");
  await button(page, "Case library").click();
  await page
    .locator("input[type=file]")
    .setInputFiles("../docs/cases/stepped-contact.json");
  const card = page.locator(".contactPanel");
  await expect(card).toContainText("Copper → Aluminium");
  await expect(card).toContainText("4,000 mm² shared");
  await expect(card).toContainText("Face 1 of 40");
  await page.getByLabel("Inspect join").selectOption("1");
  await expect(card).toContainText("Aluminium → Steel");
  await expect(card).toContainText("0.0007 m²·K/W");
  await page.getByLabel("3D field").selectOption({ label: "Temperature" });
  await button(page, "Explode").click();
  await card.locator(".patch rect").nth(14).click();
  await expect(card).toContainText("Face 15 of 40");
  if (process.env.CONTACT_CAPTURE) {
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: process.env.CONTACT_CAPTURE,
      fullPage: true,
    });
  }
  for (const width of [1024, 800, 390, 360]) {
    await page.setViewportSize({ width, height: 840 });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    expect(
      await card.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page.getByLabel("Contact field").selectOption("right");
  await expect(card.locator("output")).toContainText("°C");
  expect(
    await card.locator("output").evaluate((el) => {
      const patch = el.closest(".patch")!.getBoundingClientRect();
      const probe = el.getBoundingClientRect();
      return probe.top >= patch.top && probe.bottom <= patch.bottom + 1;
    }),
  ).toBe(true);
  await page.getByLabel("Inspect join").selectOption("0");
  await expect(card).toContainText("Face 1 of 40");
});
