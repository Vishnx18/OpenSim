import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const examples = [
  ["fin", "Aluminium cooling pin", "6.92594 W"],
  ["insulation", "Insulated hot pipe", "8.98286 W"],
  ["torsion", "Hollow drive shaft", "16.9765 MPa"],
  ["cylinder", "Pressurised cylinder", "10 MPa"],
  ["disk", "Annular rotor", "8.3889 MPa"],
  ["annulus", "Concentric oil passage", "60.4723"],
];
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function load(page: Page, name: string) {
  await page.goto("/");
  await btn(page, "Examples").click();
  await page.getByLabel("Search examples").fill(name);
  await expect(page.locator(".example")).toHaveCount(1);
  await page.locator(".example").click();
  await expect(page.locator(".badge")).toBeVisible();
}

for (const [id, name, metric] of examples) {
  test(id + " section, linked fields and full STL", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await load(page, name);
    await expect(page.locator(".metrics")).toContainText(metric);
    await page.getByLabel("Probe station").fill("100");
    await expect(page.locator(".roundProbe")).toContainText("mm");
    if (process.env.CAPTURE && id === "annulus")
      await page.screenshot({
        path: "../docs/annular-flow.png",
        fullPage: true,
      });
    const curve = page.getByLabel("Section field");
    await curve.selectOption("1");
    await expect(page.getByLabel("Plot", { exact: true })).toHaveValue("1");
    await btn(page, "3D view").click();
    const field = page.getByLabel("3D field");
    await expect(field).toHaveValue("1");
    await field.selectOption("0");
    await expect(page.getByLabel("Plot", { exact: true })).toHaveValue("0");
    await expect(page.locator(".orbit > :first-child")).toBeVisible();
    if (process.env.CAPTURE && id === "cylinder") {
      await page.waitForTimeout(250);
      await page.screenshot({ path: "../docs/cylinder.png", fullPage: true });
    }
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /STL/ }).click();
    const data = await readFile(await (await download).path());
    const example = JSON.parse(
      await readFile("../examples/" + id + ".json", "utf8"),
    );
    const { outer, inner = 0, length } = example.inputs;
    let volume = 0;
    const count = data.readUInt32LE(80);
    for (let j = 0; j < count; j++) {
      const [a, b, c, d, e, f, g, h, i] = Array.from({ length: 9 }, (_, k) =>
        data.readFloatLE(96 + 50 * j + k * 4),
      );
      volume +=
        (a * (e * i - h * f) - b * (d * i - g * f) + c * (d * h - e * g)) / 6;
    }
    const target = Math.PI * (outer ** 2 - inner ** 2) * length * 1e9;
    expect(Math.abs(volume / target - 1)).toBeLessThan(0.0008);
    await btn(page, "Cutaway").click();
    await expect(btn(page, "Cutaway")).toHaveAttribute("aria-pressed", "false");
    await btn(page, "Model").click();
    await expect(curve).toHaveValue("0");
    await page.setViewportSize({ width: 360, height: 800 });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(360);
    expect(errors).toEqual([]);
  });
}
test("catalog search, discipline and recoverable input errors", async ({
  page,
}) => {
  await page.goto("/");
  await btn(page, "Examples").click();
  await page.getByLabel("Filter discipline").selectOption("Structures");
  await page.getByLabel("Search examples").fill("fin cooling");
  await expect(page.locator(".example")).toHaveCount(0);
  await btn(page, "Clear filters").click();
  await expect(page.locator(".example")).toHaveCount(24);
  await page.getByLabel("Search examples").fill("shaft");
  await page.locator(".example").click();
  await expect(page.getByLabel("Shear modulus")).toHaveValue("80");
  await page.getByLabel("Bore radius").fill("21");
  await btn(page, "Run simulation").click();
  await expect(page.getByRole("status")).toContainText("Outer radius");
  await page.getByLabel("Bore radius").fill("0");
  await page.getByLabel("End torque").fill("-50");
  await btn(page, "Run simulation").click();
  await expect(page.locator(".badge")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("End torque")).toHaveValue("-50");
  await expect(page.getByLabel("Bore radius")).toHaveValue("0");
  await page.getByLabel("Section field").selectOption({ label: "Twist" });
  await expect(page.locator(".circular header")).toContainText("Axial section");
});
