import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function example(page: Page, name: RegExp) {
  await page.goto("/");
  await button(page, "Examples").click();
  await page.getByRole("button", { name }).click();
  await expect(page.locator(".badge")).toBeVisible();
}

test("polygon temperature, flux, exported fields and physical STL thickness", async ({
  page,
}) => {
  await example(page, /Heated bracket/);
  await expect(page.locator(".elements polygon")).toHaveCount(64);
  await expect(page.locator(".metrics")).toContainText("74.2286 °C");
  await expect(page.locator(".qualityScale")).toContainText("Mean temperature");
  await page.evaluate(() => document.fonts.ready);
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/polygon-heat.png", fullPage: true });
  await button(page, "Flux").click();
  await expect(page.locator(".fluxArrows path").first()).toBeVisible();
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/polygon-flux.png", fullPage: true });
  await expect(page.locator(".qualityScale")).toContainText("W/m²");
  await page.getByLabel("Inspect element").fill("22");
  await expect(page.locator(".elementProbe")).toContainText("qᵧ");
  for (const [label, match] of [
    ["Results CSV", '"edge 2 input","Temperature","K","293.15"'],
    ["ParaView VTU", 'Name="heat_flux_W_m2"'],
    ["DXF outline", "LWPOLYLINE"],
  ]) {
    await button(page, "Export").click();
    const download = page.waitForEvent("download");
    await button(page, label).click();
    const contents = await readFile(await (await download).path(), "utf8");
    expect(contents).toContain(match);
    if (label === "Results CSV") {
      expect(contents).toContain('"triangle 0","Heat flux Y","W/m²"');
      expect(contents).toContain('"node 0","Temperature","K","373.15"');
    }
  }
  await button(page, "3D view").click();
  await expect(page.locator(".viewLegend")).toContainText("Mean temperature");
  await page
    .getByLabel("3D field")
    .selectOption({ label: "Heat flux magnitude" });
  await expect(page.locator(".viewLegend")).toContainText("W/m²");
  await expect(page.getByLabel("Extrusion depth")).toHaveCount(0);
  const stl = page.waitForEvent("download");
  await page.getByRole("button", { name: /STL/ }).click();
  const bytes = await readFile(await (await stl).path());
  const heights = new Set<number>();
  for (let i = 0; i < bytes.readUInt32LE(80); i++)
    for (const j of [0, 1, 2])
      heights.add(bytes.readFloatLE(104 + 50 * i + j * 12));
  expect([...heights].sort()).toEqual([0, 10]);
  await button(page, "Edit outline").click();
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(page.getByLabel("Selected edge")).toBeVisible();
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("use an existing sketch, select edges, split a load and reopen", async ({
  page,
}) => {
  await example(page, /L-bracket/);
  await page.getByLabel("Outline preset").selectOption("Rectangle");
  await page.getByLabel("Refinement levels").fill("3");
  await button(page, "Generate mesh").click();
  await button(page, "Apply heat flow").click();
  await expect(page.locator(".elements polygon")).toHaveCount(128);
  await button(page, "Select Edge 2 → 3").click();
  await expect(page.getByLabel("Edge 2 temperature")).toHaveValue("20");
  await page.getByLabel("Edge 2 condition").selectOption("Heat flux");
  await page.getByLabel("Edge 2 heat flux").fill("2500");
  await button(page, "Insert after vertex 2").click();
  await page.getByLabel("Selected edge").selectOption("2");
  await expect(page.getByLabel("Edge 3 heat flux")).toHaveValue("2500");
  await button(page, "Run simulation").click();
  await expect(page.locator(".details")).toContainText("4 W");
  await page.reload();
  await expect(page.locator(".details")).toContainText("4 W");
  await button(page, "Select Edge 5 → 1").press("Enter");
  await page.getByLabel("Edge 5 condition").selectOption("Insulated");
  await button(page, "Run simulation").click();
  await expect(page.getByRole("status")).toContainText("at least one edge");
  await expect(button(page, "Export")).toBeDisabled();
  await page.getByLabel("Edge 5 condition").selectOption("Temperature");
  await button(page, "Remove vertex 3").click();
  await button(page, "Run simulation").click();
  await expect(page.locator(".details")).toContainText("4 W");
  await expect(page.locator(".edgePick")).toHaveCount(4);
});

test("individual convection edges keep h and ambient through export, split and reload", async ({
  page,
}) => {
  await example(page, /Heated bracket/);
  await button(page, "Select Edge 2 → 3").click();
  await page.getByLabel("Edge 2 condition").selectOption("Convection");
  await page.getByLabel("Edge 2 ambient").fill("15");
  await page.getByLabel("Edge 2 coefficient").fill("120");
  await button(page, "Insert after vertex 2").click();
  await page.getByLabel("Selected edge").selectOption("2");
  await expect(page.getByLabel("Edge 3 coefficient")).toHaveValue("120");
  await page.getByLabel("Edge 3 coefficient").fill("65");
  await button(page, "Run simulation").click();
  await expect(page.locator(".metrics")).toContainText("Convection · net out");
  await expect(page.locator(".details")).toContainText("Edge 3 · film out");
  await button(page, "Export").click();
  const download = page.waitForEvent("download");
  await button(page, "Results CSV").click();
  const text = await readFile(await (await download).path(), "utf8");
  expect(text).toContain(
    '"edge 3 input","Heat transfer coefficient","W/(m²·K)","65"',
  );
  expect(text).toContain('"edge 2 input","Ambient temperature","K","288.15"');
  await page.reload();
  await page.getByLabel("Selected edge").selectOption("2");
  await expect(page.getByLabel("Edge 3 ambient")).toHaveValue("15");
  await expect(page.getByLabel("Edge 3 coefficient")).toHaveValue("65");
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/convection.png", fullPage: true });
});
