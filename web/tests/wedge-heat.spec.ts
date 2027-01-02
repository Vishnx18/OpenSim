import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function example(p: Page, pattern: RegExp) {
  await p.goto("/");
  await button(p, "Examples").click();
  await p.getByRole("button", { name: pattern }).click();
  await expect(p.locator(".badge")).toBeVisible();
}
async function download(p: Page, name: string) {
  await button(p, "Export").click();
  const pending = p.waitForEvent("download");
  await button(p, name).click();
  return readFile(await (await pending).path(), "utf8");
}
test("cut a heated solid, probe the interior and export the full mesh", async ({
  page,
}) => {
  test.setTimeout(45000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await example(page, /Heat through a solid/);
  const depth = page.getByLabel("Slice depth");
  await expect(depth).toHaveValue("8");
  await button(page, "Midplane").click();
  await expect(depth).toHaveValue("4");
  await expect(page.locator(".sliceControls")).toContainText("30 mm");
  await expect(page.locator(".depthPlot")).toContainText("60 °C");
  const face = page.getByLabel("Inspect face");
  await face.selectOption("0");
  await expect(page.locator(".faceFacts")).toContainText("-622.933 W");
  await button(page, "Front").click();
  const orbit = page.locator(".orbit");
  const box = (await orbit.boundingBox())!;
  await orbit.click({
    position: {
      x: Math.floor(box.width * 0.46),
      y: Math.floor(box.height * 0.65),
    },
  });
  await expect(page.locator(".cellReadout")).toContainText("layer 4");
  await expect(page.locator(".cellReadout")).toContainText("65 °C");
  await expect(face).toHaveValue("0");
  const field = page.getByLabel("3D field");
  await field.selectOption({ label: "Heat flux Z" });
  await expect(page.locator(".cellReadout")).toHaveCount(0);
  await expect(page.locator(".viewLegend")).toContainText("21,330");
  await button(page, "Mesh").click();
  const csv = await download(page, "Results CSV");
  expect(csv).toContain('"face 1","Outward power","W","-622.');
  expect(csv).toContain('"volume node 0","Temperature","K","373.15"');
  expect(csv).toContain('"wedge 0","Heat flux Z"');
  const vtu = await download(page, "ParaView VTU");
  expect(vtu).toContain('Name="temperature_K"');
  expect(vtu).toContain('Name="heat_flux_W_m2"');
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: /STL/ }).click();
  const stl = await readFile(await (await pending).path());
  expect(stl.readUInt32LE(80)).toBe(2 * 64 + 24 * 8 * 2);
  await button(page, "Full depth").click();
  await expect(depth).toHaveValue("8");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".paper")).toContainText("Outward");
  expect(errors).toEqual([]);
});
test("conversion keeps geometry, names and the independent original case", async ({
  page,
}) => {
  await example(page, /Extruded bracket/);
  const input = (name: string) => page.getByLabel(name, { exact: true });
  await input("Extrusion depth").fill("90");
  await input("Depth layers").fill("4");
  await input("Cap face").fill("Manifold");
  await button(page, "Build solid").click();
  await button(page, "Apply 3D heat").click();
  await expect(input("Slice depth")).toHaveValue("4");
  await expect(input("Cap face")).toHaveValue("Manifold");
  await expect(input("Extrusion depth")).toHaveValue("90");
  await input("Cap temperature").fill("150");
  await input("Conductivity").fill("18");
  await button(page, "Run simulation").click();
  await expect(page.locator(".faceFacts")).toContainText("-292 W");
  await page.reload();
  await expect(input("Cap temperature")).toHaveValue("150");
  await button(page, "Case library").click();
  await button(page, "Extruded bracket").click();
  await expect(input("Extrusion depth")).toHaveValue("90");
  await expect(input("Cap temperature")).toHaveCount(0);
});
test("cooled channel with generation and depth resolution guard", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Case library").click();
  await page
    .locator("input[type=file]")
    .setInputFiles("../docs/cases/cooled-channel-solid.json");
  await button(page, "Midplane").click();
  await expect(page.locator(".metrics")).toContainText("432 W");
  await expect(page.locator(".depthPlot")).toContainText("60.242 °C");
  await page.getByLabel("Inspect face").selectOption("0");
  await expect(page.locator(".faceFacts")).toContainText("-485.477 W");
  if (process.env.WEDGE_CAPTURE) {
    await page.setViewportSize({ width: 1440, height: 1220 });
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(1, 1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: process.env.WEDGE_CAPTURE });
  }
  await page
    .getByLabel("3D field")
    .selectOption({ label: "Heat flux magnitude" });
  await page.getByLabel("Depth layers").fill("1");
  await button(page, "Run simulation").click();
  await expect(page.getByRole("status")).toContainText(
    "at least two depth layers",
  );
});

test("built-in heat examples open separate editable studies", async ({
  page,
}) => {
  test.setTimeout(40000);
  await example(page, /Heat through a solid/);
  const demos = page.getByLabel("Heat examples");
  for (const [name, depth, midpoint] of [
    ["Cooled U-channel", "120", "60.242 °C"],
    ["Heated gusset", "15", "42.5 °C"],
    ["Reverse flow I-beam", "300", "50 °C"],
    ["Side-cooled cube", "100", "58.603 °C"],
    ["Insulated bracket", "60", "60 °C"],
  ]) {
    await demos.selectOption({ label: name });
    await expect(page.getByLabel("Extrusion depth")).toHaveValue(depth);
    await button(page, "Midplane").click();
    await expect(page.locator(".depthPlot b").first()).toHaveText(midpoint);
  }
  await button(page, "Case library").click();
  await button(page, "Heated gusset").click();
  await expect(page.getByLabel("Heat generation", { exact: true })).toHaveValue(
    "8000000",
  );
  await expect(page.locator(".faceFacts")).toContainText("324 W");
});

test("two-material split, interface, custom values and persistence", async ({
  page,
}) => {
  await example(page, /Extruded bracket/);
  await button(page, "Split into two materials").click();
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await expect(field("Depth layers")).toHaveValue("3");
  await expect(field("Join after layer")).toHaveValue("1");
  await field("Depth layers").fill("8");
  await field("Join after layer").fill("4");
  await field("Cap material").selectOption({ label: "Aluminium" });
  await expect(field("Cap conductivity")).toHaveValue("205");
  await field("Cap conductivity").fill("100");
  await button(page, "Run simulation").click();
  await button(page, "Interface").click();
  await expect(field("Slice depth")).toHaveValue("4");
  await expect(page.locator(".depthPlot")).toContainText("84 °C");
  await field("3D field").selectOption({ label: "Conductivity" });
  await expect(page.locator(".viewLegend")).toContainText("400");
  expect(await download(page, "Results CSV")).toContain(
    '"Depth profile","Conductivity","W/(m·K)","100"',
  );
  await page.reload();
  await expect(field("Cap conductivity")).toHaveValue("100");
  await field("Join after layer").fill("8");
  await button(page, "Run simulation").click();
  await expect(page.getByRole("status")).toContainText("before the last layer");
});
