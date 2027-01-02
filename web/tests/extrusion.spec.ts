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
test("dimensioned solid, selectable end faces, layers and portable outputs", async ({
  page,
}) => {
  test.setTimeout(40000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await example(page, /Extruded bracket/);
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const faces = field("Inspect face");
  await expect(faces).toHaveValue("1");
  await expect(page.locator(".metrics")).toContainText("1,752,000 mm³");
  await expect(page.locator(".faceFacts")).toContainText("29,200 mm²");
  await expect(page.locator(".faceFacts")).toContainText(
    "96.0274, 70.8219, 60 mm",
  );
  await faces.selectOption({ label: "Base" });
  await expect(page.locator(".faceFacts")).toContainText("0, 0, -1");
  await button(page, "Front").click();
  await page.locator(".orbit").click({
    position: {
      x: Math.floor((await page.locator(".orbit").boundingBox())!.width * 0.46),
      y: Math.floor(
        (await page.locator(".orbit").boundingBox())!.height * 0.65,
      ),
    },
  });
  await expect(faces).toHaveValue("1");
  await button(page, "Iso").click();
  await button(page, "Mesh").click();
  if (process.env.CAD_CAPTURE) {
    await page.setViewportSize({ width: 1440, height: 1070 });
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(1, 1);
    await page.screenshot({ path: process.env.CAD_CAPTURE });
  }
  await field("Profile width").fill("120");
  await field("Profile height").fill("90");
  await button(page, "Apply size").click();
  await expect(page.locator(".badge")).toHaveCount(0);
  await expect(field("Vertex 2 x (mm)")).toHaveValue("120");
  await field("Extrusion depth").fill("40");
  await field("Depth layers").fill("4");
  await field("Base face").fill("Fixture");
  await field("Cap face").fill("Load pad");
  await button(page, "Build solid").click();
  await expect(page.locator(".metrics")).toContainText("292,000 mm³");
  await expect(faces.locator("option").nth(1)).toHaveText("Load pad");
  const item = JSON.parse(await download(page, "Case JSON"));
  expect(item.inputs.depth).toBe(0.04);
  expect(item.inputs.vertices[3]).toEqual({ x: 0.05, y: 0.04 });
  const saved = JSON.parse(await download(page, "Run manifest"));
  expect(saved.result.mesh.extrusion.layers).toBe(4);
  expect(await download(page, "Results CSV")).toContain(
    '"face 2","name","1","Load pad"',
  );
  expect(await download(page, "ParaView VTU")).toContain('Name="volume_m3"');
  expect(await download(page, "DXF outline")).toContain("LWPOLYLINE");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: /STL/ }).click();
  const bytes = await readFile(await (await pending).path());
  expect(bytes.readUInt32LE(80)).toBe(2 * 64 + 24 * 4 * 2);
  let volume = 0;
  for (let j = 0; j < bytes.readUInt32LE(80); j++) {
    const [a, b, c, d, e, f, g, h, i] = Array.from({ length: 9 }, (_, k) =>
      bytes.readFloatLE(96 + 50 * j + 4 * k),
    );
    volume +=
      (a * (e * i - h * f) - b * (d * i - g * f) + c * (d * h - e * g)) / 6;
  }
  expect(volume).toBeCloseTo(292000, 2);
  await page.reload();
  await expect(field("Extrusion depth")).toHaveValue("40");
  await expect(field("Base face")).toHaveValue("Fixture");
  await expect(field("Profile width")).toHaveValue("120");
  await button(page, "Build solid").click();
  await expect(page.locator(".badge")).toBeVisible();
  expect(JSON.parse(await download(page, "Run manifest")).fingerprint).toBe(
    saved.fingerprint,
  );
  expect(errors).toEqual([]);
});
test("clone a sketch, correct invalid labels and inspect the original", async ({
  page,
}) => {
  await example(page, /L-bracket/);
  await page.getByLabel("Outline preset").selectOption("U-channel");
  await button(page, "Generate mesh").click();
  await button(page, "Extrude sketch").click();
  await expect(page.getByLabel("Inspect face").locator("option")).toHaveCount(
    10,
  );
  await button(page, "Edit outline").click();
  await page.getByLabel("Cap face").fill("base");
  await button(page, "Build solid").click();
  await expect(page.getByRole("status")).toContainText("distinct names");
  await page.getByLabel("Cap face").fill("Crown");
  await button(page, "Build solid").click();
  await expect(page.getByLabel("Inspect face")).toBeVisible();
  await button(page, "Case library").click();
  await button(page, "L-bracket").click();
  await expect(page.locator(".solver")).toHaveText("2D polygon mesh");
  await expect(page.locator(".vertexRow b")).toHaveCount(8);
  await expect(page.getByLabel("Cap face")).toHaveCount(0);
});
test("a thermal sketch keeps its thickness when extruded", async ({ page }) => {
  await example(page, /Heated bracket/);
  await page.getByLabel("Thickness", { exact: true }).fill("17");
  await button(page, "Run simulation").click();
  await button(page, "Extrude sketch").click();
  await expect(page.getByLabel("Extrusion depth")).toHaveValue("17");
  await expect(page.locator(".metrics")).toContainText("496,400 mm³");
});

test("3D builder shortcut and sketch preview depth create distinct solids", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "3D builder").click();
  await expect(
    page.getByRole("spinbutton", { name: "Left temperature", exact: true }),
  ).toHaveValue("100");
  await button(page, "DC current").click();
  await expect(
    page.getByRole("spinbutton", { name: "Left voltage", exact: true }),
  ).toBeVisible();
  await button(page, "Sketch extrusion").click();
  await expect(page.getByLabel("Extrusion depth")).toHaveValue("60");
  await button(page, "Examples").click();
  await page.getByRole("button", { name: /L-bracket/ }).click();
  await button(page, "3D view").click();
  await page.getByLabel("Extrusion depth").fill("83");
  await button(page, "Extrude sketch").click();
  await expect(page.locator(".metrics")).toContainText("2,423,600 mm³");
  await expect(page.getByLabel("Extrusion depth")).toHaveValue("83");
});
