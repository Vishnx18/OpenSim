import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true });
async function file(p: Page, name: string) {
  await btn(p, "Export").click();
  const pending = p.waitForEvent("download");
  await btn(p, name).click();
  return readFile(await (await pending).path(), "utf8");
}
test("thermoelastic bridge retains loads, actual displacement and nodal exports", async ({
  page,
}) => {
  test.setTimeout(50000);
  await page.goto("/");
  await btn(page, "3D builder").click();
  await btn(page, "Stress demo").click();
  await expect(page.locator(".metrics")).toContainText("37.1854 MPa");
  await expect(field(page, "3D stress")).toHaveValue("Restrained");
  await expect(field(page, "3D field").locator("option:checked")).toHaveText(
    "Von Mises",
  );
  await field(page, "3D deformation scale").selectOption("1000");
  await btn(page, "Mesh").click();
  await page.locator(".orbit > :first-child").waitFor();
  if (process.env.STRESS_CAPTURE) {
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: process.env.STRESS_CAPTURE });
  }
  const src = JSON.parse(await file(page, "Run manifest"));
  expect(src.case).toEqual(
    JSON.parse(await readFile("../docs/cases/bridge-stress.json", "utf8")),
  );
  const csv = await file(page, "Results CSV");
  expect(csv).toContain('"node 1","Displacement X","m","0"');
  expect(csv).toContain('"Von Mises","Pa"');
  expect(csv).toContain('"expansion","1/K"');
  await field(page, "3D field").selectOption({ label: "Temperature" });
  await btn(page, "Locate hottest cell in section 2").click();
  await expect(field(page, "3D deformation scale")).toHaveValue("0");
  await expect(page.locator(".cellReadout")).toContainText("Von Mises");
  await btn(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("37.1854 MPa");
  expect(JSON.parse(await file(page, "Run manifest")).fingerprint).toBe(
    src.fingerprint,
  );
  await field(page, "3D stress").selectOption("Clamped");
  await field(page, "End force Y").fill("-1000");
  await btn(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("Max displacement");
  await page.reload();
  await expect(field(page, "End force Y")).toHaveValue("-1000");
  await btn(page, "Transient").click();
  await btn(page, "Run simulation").click();
  await expect(page.locator(".timeline")).toBeVisible();
  const next = JSON.parse(await file(page, "Case JSON")).inputs;
  expect(next.support3d).toBeUndefined();
  expect(next.parts[0].young).toBeUndefined();
});
test("structural controls assign editable material constants for a tension bar", async ({
  page,
}) => {
  test.setTimeout(30000);
  await page.goto("/");
  await btn(page, "3D builder").click();
  await field(page, "Assembly preset").selectOption("Single block");
  await field(page, "Section 1 material").selectOption("Steel");
  await field(page, "Left temperature").fill("20");
  await field(page, "3D stress").selectOption("Sliding");
  await field(page, "End force X").fill("64000");
  await page.getByText("Elastic properties", { exact: true }).click();
  await expect(field(page, "Section 1 Young’s modulus")).toHaveValue("200");
  await field(page, "Section 1 Yield strength").fill("300");
  await btn(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("10 MPa");
  await expect(page.locator(".metrics")).toContainText("0.012 mm");
  await expect(page.locator(".metrics")).toContainText("Min yield factor30");
  await field(page, "3D stress").selectOption("");
  await btn(page, "Run simulation").click();
  await expect(page.locator(".metrics")).not.toContainText("Max displacement");
  await expect(page.locator(".metrics")).toContainText("Resistance");
});
