import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
async function builder(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "3D builder" }).click();
  await expect(page.locator(".studio .orbit > :first-child")).toBeVisible();
  await expect(page.locator(".metrics")).toContainText("406.717");
  await page.evaluate(() => document.fonts.ready);
}
test("3D builder edits, analysis transfer and saving", async ({ page }) => {
  test.setTimeout(35000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await builder(page);
  await page.getByRole("button", { name: "Explode" }).click();
  await expect(page.locator(".studio")).toContainText("separated");
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/assembly.png", fullPage: true });
  await page.getByRole("button", { name: "Explode" }).click();
  await page.getByLabel("3D field").selectOption({ label: "Temperature" });
  await expect(page.locator(".viewLegend")).toContainText("°C");
  await page.getByLabel("Cutaway").fill("70");
  await expect(page.locator(".studio")).toContainText("Cut at x");
  await page.getByRole("button", { name: "Front", exact: true }).click();
  await page.locator(".orbit").click();
  await expect(page.locator(".cellReadout")).toContainText("Temperature");
  await page.getByRole("button", { name: "Reset camera" }).click();
  await page
    .getByLabel("Assembly preset")
    .selectOption({ label: "Single block" });
  await expect(page.locator(".metrics")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Export", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Split section 1").click();
  await expect(page.getByLabel("Section 2 length (mm)")).toHaveValue("120");
  await page.getByLabel("Section 2 material").selectOption("Steel");
  await page.getByLabel("Section 2 shape").selectOption("Tube");
  await page.getByLabel("Section 1 length (mm)").fill("80");
  await expect(page.locator(".partCaption")).toContainText("200 mm");
  await page.getByLabel("Duplicate section 2").click();
  await page.getByLabel("Move section 2 left").click();
  await page.getByLabel("Remove section 3").click();
  await page.getByRole("button", { name: "Equal lengths" }).click();
  await expect(page.getByLabel("Section 1 material")).toHaveValue("Steel");
  await expect(page.getByLabel("Section 1 length (mm)")).toHaveValue("100");
  await page
    .getByRole("button", { name: "Mass properties", exact: true })
    .click();
  await expect(page.locator(".metrics")).toContainText("5.496 kg");
  await page.getByLabel("Section 2 material").selectOption("Custom");
  await page.getByLabel("Section 2 density").fill("1000");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".metrics")).toContainText("4.408 kg");
  await page.getByRole("button", { name: "DC current", exact: true }).click();
  await expect(page.locator(".metrics")).toContainText("Power dissipated");
  await page.reload();
  await expect(page.getByLabel("Section 2 density")).toHaveValue("1000");
  await expect(page.getByLabel("Section 1 shape")).toHaveValue("Tube");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".studio")).toBeVisible();
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});

test("3D downloads and complete geometry despite exploded or cut view", async ({
  page,
}) => {
  test.setTimeout(30000);
  await builder(page);
  await page.getByLabel("Cutaway").fill("50");
  await page.getByRole("button", { name: "Explode" }).click();
  const stl = page.waitForEvent("download");
  await page.getByRole("button", { name: /STL/ }).click();
  const bytes = await readFile(await (await stl).path());
  const triangles = bytes.readUInt32LE(80);
  expect(triangles).toBeGreaterThan(100);
  expect(bytes.length).toBe(84 + 50 * triangles);
  let xmax = 0;
  for (let i = 0; i < triangles; i++)
    xmax = Math.max(xmax, bytes.readFloatLE(96 + 50 * i));
  expect(xmax).toBe(240);
  for (const [choice, value] of [
    ["Results CSV", '"section 1 input","length","m","0.12"'],
    ["ParaView VTU", 'Name="temperature_K"'],
    ["Case JSON", '"material": "Copper"'],
  ]) {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const file = page.waitForEvent("download");
    await page.getByText(choice, { exact: true }).click();
    const contents = await readFile(await (await file).path(), "utf8");
    expect(contents).toContain(value);
    if (choice === "Results CSV")
      expect(contents).toContain('"cell 831","Temperature","K"');
  }
});
test("3D custom section grid, disconnected islands and restoration", async ({
  page,
}) => {
  await builder(page);
  await page.getByLabel("Assembly preset").selectOption("Single block");
  await page.getByLabel("Section 1 shape").selectOption("Custom");
  const square = (row: number, col: number) =>
    page.getByRole("button", {
      name: "Section 1 row " + row + " column " + col,
    });
  await square(4, 3).click();
  await square(3, 4).click();
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.getByRole("status")).toContainText("connected section");
  await square(4, 4).click();
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".metrics")).toContainText("3.3696 kg");
  await page.reload();
  await expect(square(4, 4)).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByLabel("Section 1 shape")).toHaveValue("Custom");
});

test("each earlier example opens in 3D, rotates and returns to its original view", async ({
  page,
}) => {
  test.setTimeout(65000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator(".metrics")).toBeVisible();
  for (let i = 0; i < 11; i++) {
    await page.getByRole("button", { name: "Examples", exact: true }).click();
    const pending = page.waitForResponse((r) =>
      r.url().endsWith("/api/v1/runs"),
    );
    await page.locator(".example").nth(i).click();
    const {
      case: { solver },
    } = await (await pending).json();
    await page.getByRole("button", { name: "3D view" }).click();
    const orbit = page.locator(".orbit");
    await expect(orbit.locator("> :first-child")).toBeVisible();
    const line = page.locator(".axes line").first();
    const before = await line.getAttribute("x2");
    await orbit.press("ArrowRight");
    await expect(line).not.toHaveAttribute("x2", before!);
    if (["vibration", "forced", "transient"].includes(solver))
      await page.getByLabel("3D snapshot").fill("4");
    if (["elastic", "plate"].includes(solver))
      await page.getByLabel("3D field").selectOption({ index: 1 });
    if (solver === "mesh") {
      await page.getByLabel("Extrusion depth").fill("50");
      const stl = page.waitForEvent("download");
      await page.getByRole("button", { name: /STL/ }).click();
      const data = await readFile(await (await stl).path());
      const n = data.readUInt32LE(80);
      expect(n).toBe(2 * 64 + 2 * 24);
      let volume = 0;
      for (let j = 0; j < n; j++) {
        const [a, b, c, d, e, f, g, h, i] = Array.from({ length: 9 }, (_, k) =>
          data.readFloatLE(96 + 50 * j + k * 4),
        );
        volume +=
          (a * (e * i - h * f) - b * (d * i - g * f) + c * (d * h - e * g)) / 6;
      }
      expect(volume).toBeCloseTo(29200 * 50, 2);
    }
    await page
      .getByRole("button", {
        name: solver === "mesh" ? "Edit outline" : "Model",
        exact: true,
      })
      .click();
    await expect(orbit).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test("3D builder without WebGL still renders projected geometry", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (
        this: HTMLCanvasElement,
        key: string,
        ...rest: unknown[]
      ) {
        if (key === "webgl2") return null;
        return Reflect.apply(original, this, [key, ...rest]);
      },
    });
  });
  await builder(page);
  await expect(page.locator(".orbit svg path").first()).toBeVisible();
});

test("problematic tube and I-beam joint keeps the solve and exports each section as a closed STL", async ({
  page,
}) => {
  test.setTimeout(30000);
  await builder(page);
  await page.getByLabel("Section 1 shape").selectOption("Tube");
  await page.getByLabel("Section 2 shape").selectOption("I-beam");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".metrics")).toContainText("Heat flow");
  const filenames: string[] = [];
  page.on("download", (file) => filenames.push(file.suggestedFilename()));
  const exporter = page.getByRole("button", { name: /STL/ });
  await exporter.click();
  await expect(page.getByRole("alert")).toContainText("invalid edge or vertex");
  for (const section of [0, 1]) {
    await page.getByLabel("STL geometry").selectOption(String(section));
    await expect(page.getByRole("alert")).toHaveCount(0);
    const next = page.waitForEvent("download");
    await exporter.click();
    const bytes = await readFile(await (await next).path());
    const edges = new Map<string, number>();
    let minX = Infinity,
      maxX = -Infinity;
    for (let at = 96; at < bytes.length; at += 50) {
      const pts = [0, 12, 24].map((delta) => {
        const x = bytes.readFloatLE(at + delta);
        minX = Math.min(x, minX);
        maxX = Math.max(x, maxX);
        return bytes.toString("hex", at + delta, at + delta + 12);
      });
      for (let i = 0; i < 3; i++) {
        const pair = [pts[i], pts[(i + 1) % 3]].sort().join();
        edges.set(pair, (edges.get(pair) ?? 0) + 1);
      }
    }
    expect([minX, maxX]).toEqual([section * 120, (section + 1) * 120]);
    expect(new Set(edges.values())).toEqual(new Set([2]));
  }
  expect(filenames).toEqual([
    "opensim-section-1-mm.stl",
    "opensim-section-2-mm.stl",
  ]);
});
