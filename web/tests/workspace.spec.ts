import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("real rod, edit, export", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".metrics")).toContainText("16,400");
  await page.evaluate(() => document.fonts.ready);
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/workspace.png", fullPage: true });
  await page.getByLabel("Rod length").fill("2");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".metrics")).toContainText("8,200");
  for (const file of ["Case JSON", "Run manifest", "Results CSV"]) {
    await page.getByText("Export", { exact: true }).click();
    const wait = page.waitForEvent("download");
    await page.getByText(file, { exact: true }).click();
    const download = await wait;
    const body = await readFile(await download.path(), "utf8");
    if (file === "Case JSON") expect(JSON.parse(body).inputs.length).toBe(2);
    if (file === "Run manifest")
      expect(JSON.parse(body).result.curves[0].y[0]).toBe(373.15);
    if (file === "Results CSV") expect(body).toContain("Temperature profile");
  }
});
test("beam, cycle, limits and persistence", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Examples").click();
  await page.getByText("Steel beam").click();
  await expect(page.locator(".metrics")).toContainText("0.000125");
  await page.getByLabel("Support", { exact: true }).selectOption("Cantilever");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".metrics")).toContainText("0.002");
  await page
    .getByLabel("Plot", { exact: true })
    .selectOption({ label: "Shear force" });
  await page.getByText("Examples").click();
  await page.getByText("Air-standard cycle").click();
  await expect(page.locator(".metrics")).toContainText("44.7955");
  await expect(page.locator("tbody tr")).toHaveCount(4);
  await page
    .getByLabel("Plot", { exact: true })
    .selectOption({ label: "P–v diagram" });
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Air-standard cycle");
  await page.getByLabel("Maximum temp.").fill("200");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".empty")).toContainText(
    "Increase maximum temperature",
  );
});
test("wizard and library", async ({ page }) => {
  await page.goto("/");
  await page.getByText("New case").click();
  await page.getByLabel("Case name").fill("Lab A");
  for (let i = 0; i < 6; i++)
    await page.getByText("Next", { exact: true }).click();
  await page.getByText("Run case").click();
  await expect(page.locator("h1")).toHaveText("Lab A");
  await page.getByText("Case library").click();
  await page.getByLabel("Duplicate Lab A").click();
  await expect(page.getByText("Lab A copy", { exact: true })).toBeVisible();
  page.once("dialog", (d) => d.accept("Lab B"));
  await page.getByLabel("Rename Lab A copy").click();
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Delete Lab B").click();
  await expect(page.getByText("Lab B")).toHaveCount(0);
  await page.locator("input[type=file]").setInputFiles("../examples/beam.json");
  await expect(page.locator(".metrics")).toContainText("0.000125");
});
test("small screen and bounded input", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".badge")).toBeVisible();
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByText("Model setup").click();
  await page.getByLabel("Mesh nodes").fill("50000");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator("input:invalid")).toHaveCount(1);
});
test("convection, verification, plot values and import errors", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".badge")).toBeVisible();
  await page.getByLabel("Right boundary").selectOption("Convection");
  await page.getByLabel("Film coefficient").fill("205");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".metrics")).toContainText("60 °C");
  await page.getByText("Verification", { exact: true }).click();
  await expect(page.getByText("Reference checks passed")).toBeVisible();
  await page.getByLabel("Show table").click();
  await expect(page.locator("tbody tr")).toHaveCount(51);
  await page.getByText("Case library").click();
  await page.locator("input[type=file]").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"schema_version":"999"}'),
  });
  await expect(page.getByRole("alert")).toContainText("Invalid case");
});
test("cooling pulse shows a time history and selectable fields", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByText("Cooling pulse").click();
  await expect(page.locator(".metrics")).toContainText("49.8915");
  await expect(page.getByLabel("Cooling snapshot")).toHaveValue("10");
  await page.getByLabel("Cooling snapshot").fill("0");
  await expect(page.locator(".scrub")).toContainText("Field at 0 s");
  await page
    .getByLabel("Plot", { exact: true })
    .selectOption({ label: "Final heat flux" });
  await page.getByLabel("Nodes (odd)").fill("50");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".empty")).toContainText("odd node count");
});
test("inspect motion, change damping and export", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByText("Damped oscillator").click();
  await expect(page.locator(".metrics")).toContainText("1.59155");
  await page.getByLabel("Motion time").fill("200");
  await expect(page.locator(".scrub")).toContainText("1.5 s");
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/vibration.png", fullPage: true });
  await page.getByLabel("Damping ratio").fill("1");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".modeTag")).toHaveText("Critical");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const wait = page.waitForEvent("download");
  await page.getByText("Run manifest").click();
  const data = JSON.parse(await readFile(await (await wait).path(), "utf8"));
  expect(data.case.inputs.damping).toBe(1);
  expect(data.result.curves[0].y[0]).toBe(0.05);
});
test("pipe regimes, mobile view and unsupported transition", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByText("Water line").click();
  await expect(page.locator(".metrics")).toContainText("40 Pa");
  await page
    .getByLabel("Plot", { exact: true })
    .selectOption({ label: "Velocity profile" });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByText("Model setup").click();
  await page.getByLabel("Mean speed").fill(".15");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".empty")).toContainText("Transition region");
  await page.getByLabel("Mean speed").fill("5");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".modeTag")).toHaveText("Turbulent");
  await expect(page.locator(".chart option")).toHaveCount(1);
});
test("forced response, tuning and resonant growth", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByRole("button", { name: /Harmonic drive/ }).click();
  await page
    .getByLabel("Plot", { exact: true })
    .selectOption({ label: "Frequency response" });
  await expect(page.locator(".metrics")).toContainText("Steady amplitude");
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/forced.png", fullPage: true });
  await page.getByRole("button", { name: "Run at natural frequency" }).click();
  await expect(page.locator(".metrics")).toContainText("0.0625 m");
  await page.getByLabel("Damping ratio").fill("0");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".warning")).toContainText("without bound");
  await expect(page.locator(".chart option")).toHaveCount(4);
});
test("plate cell probe, fluxes, SI export and insulated edges", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByRole("button", { name: /Heated plate/ }).click();
  await expect(page.locator(".probe")).toContainText("76.148 °C");
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/plate.png", fullPage: true });
  const canvas = page.locator("canvas");
  await canvas.press("ArrowRight");
  await expect(page.locator(".probe")).toContainText("0.3118");
  await page.getByLabel("Field quantity").selectOption({ label: "X flux" });
  await expect(page.locator(".probe")).toContainText("W/m²");
  await page.getByRole("button", { name: "Mesh", exact: true }).click();
  await expect(page.locator(".gridOverlay")).toBeVisible();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByText("Results CSV").click();
  const csv = await readFile(await (await download).path(), "utf8");
  const rows = csv.split("\r\n").filter((line) => line.includes('"field"'));
  expect(rows).toHaveLength(51 * 35 * 3);
  const mid = rows[17 * 51 + 25].slice(1, -1).split('","');
  expect(mid[5]).toBe("K");
  expect(Number(mid[6])).toBeCloseTo(349.2979, 4);
  expect(Number(mid[7])).toBeCloseTo(0.3);
  expect(Number(mid[9])).toBeCloseTo(0.2);
  await page.getByLabel("Top and bottom").selectOption("Insulated");
  await expect(page.getByLabel("Edge temperature")).toHaveCount(0);
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(canvas).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("plane stress, true scale, probing, SI output and guided support", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByRole("button", { name: /Cantilever panel/ }).click();
  await expect(page.getByLabel("Young’s modulus")).toHaveValue("200");
  const map = page.locator(".deformation svg");
  await expect(map.locator("polygon")).toHaveCount(48 * 12);
  await expect(page.locator(".metrics")).toContainText("44.5486 MPa");
  await expect(page.locator(".metrics")).toContainText("-0.265915 mm");
  await expect(page.locator(".metrics")).toContainText("400 N·m");
  await page.evaluate(() => document.fonts.ready);
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/elastic.png", fullPage: true });
  const tip = map.locator("polygon").last();
  const original = await tip.getAttribute("points");
  await page.getByRole("button", { name: "True scale" }).click();
  await expect(page.getByLabel("Deformation scale")).toHaveValue("1");
  await expect(tip).not.toHaveAttribute("points", original!);
  const base = await tip.getAttribute("fill");
  await page.getByLabel("Color palette").selectOption("Cividis");
  await expect(tip).not.toHaveAttribute("fill", base!);
  await page
    .getByLabel("Field quantity")
    .selectOption({ label: "Shear strain" });
  await map.press("ArrowRight");
  await expect(page.locator(".probe")).toContainText("0.2125");
  await expect(page.locator(".probe")).toContainText("µε");
  for (const option of ["Results CSV", "ParaView VTU"]) {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const next = page.waitForEvent("download");
    await page.getByRole("button", { name: option }).click();
    const file = await next;
    const text = await readFile(await file.path(), "utf8");
    if (option.endsWith("CSV")) {
      expect(
        text.split("\r\n").filter((line) => line.includes('"node"')),
      ).toHaveLength(49 * 13 * 2);
      expect(text).toContain('"node","uy","m"');
    } else {
      expect(file.suggestedFilename()).toBe("opensim-fields.vtu");
      expect(text).toContain('Name="displacement_m"');
      expect(text).toContain('Name="von_mises_Pa"');
    }
  }
  await page.getByLabel("Left edge").selectOption("Guided");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Set vertical force to zero",
  );
  await page.getByLabel("Load preset").selectOption("tension");
  await expect(page.getByLabel("Vertical force")).toHaveValue("0");
  await expect(page.getByLabel("Axial force")).toHaveValue("2500");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.locator(".metrics")).toContainText("5 MPa");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("plate field palette and VTU export", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByRole("button", { name: /Heated plate/ }).click();
  const palette = page.getByLabel("Color palette");
  await palette.selectOption("Cividis");
  await expect(palette).toHaveValue("Cividis");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const next = page.waitForEvent("download");
  await page.getByRole("button", { name: "ParaView VTU" }).click();
  const text = await readFile(await (await next).path(), "utf8");
  expect(text).toContain('Name="temperature_K"');
  expect(text).toContain('Name="y_flux_W_m2"');
});
test("water bridge, pipe selection, reverse flow and SI downloads", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByRole("button", { name: /Water bridge/ }).click();
  const map = page.locator(".flowMap");
  await expect(map).toContainText("40 Pa");
  await expect(map).toContainText("30 Pa");
  await expect(page.locator(".metrics")).toContainText("1.1781 L/min");
  await expect(page.getByLabel("Pipe 1 diameter (mm)")).toHaveValue("20");
  await page.evaluate(() => document.fonts.ready);
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/network.png", fullPage: true });
  await page.getByRole("button", { name: "Inspect pipe 5" }).press("Enter");
  await expect(page.getByLabel("Plot", { exact: true })).toHaveValue("4");
  await expect(page.locator(".probe")).toContainText("0.23562 L/min");
  await page.getByRole("button", { name: "2 · A → T" }).click();
  await expect(page.getByLabel("Plot", { exact: true })).toHaveValue("1");
  await page.getByLabel("Pipe 5 start").selectOption("B");
  await page.getByLabel("Pipe 5 end").selectOption("A");
  const pending = page.waitForResponse((r) => r.url().endsWith("/api/v1/runs"));
  await page.getByRole("button", { name: "Run simulation" }).click();
  const run = await (await pending).json();
  await page.getByLabel("Plot", { exact: true }).selectOption("4");
  await expect(page.locator(".probe")).toContainText("-0.23562 L/min");
  await expect(
    page.getByRole("button", { name: "Inspect pipe 5" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const next = page.waitForEvent("download");
  await page.getByRole("button", { name: "Results CSV" }).click();
  const csv = await readFile(await (await next).path(), "utf8");
  expect(csv).toContain('"pipe 5 input","diameter","m","0.02"');
  // Linear solvers can differ in the last bits across platforms. Require full
  // export precision and compare the physics separately in pascals.
  const rows = csv.split(/\r?\n/).map((row) => row.slice(1, -1).split('","'));
  const { pressures, branches } = run.result.network;
  for (const [section, quantity, actual, expected] of [
    ["node A", "total pressure", pressures.A, 40],
    ["node B", "total pressure", pressures.B, 30],
    ["pipe 5", "loss", branches[4].loss, -10],
  ] as const) {
    const matches = rows.filter(
      (row) => row[3] === section && row[4] === quantity,
    );
    expect(matches).toHaveLength(1);
    const row = matches[0];
    expect(row[2]).toBe(run.fingerprint);
    expect(row[5]).toBe("Pa");
    expect(row[6]).toBe(String(actual));
    expect(Math.abs(Number(row[6]) - expected)).toBeLessThan(1e-10);
  }
  expect(csv).not.toContain("[object Object]");
  await page.reload();
  await expect(page.getByLabel("Pipe 5 start")).toHaveValue("B");
  await expect(page.locator(".metrics")).toContainText("1.1781 L/min");
});

test("network layouts, add and remove pipes, limits and mobile", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByRole("button", { name: /Water bridge/ }).click();
  const submit = page.getByRole("button", { name: "Run simulation" });
  const preset = page.getByLabel("Network layout");
  await preset.selectOption("Series");
  await submit.click();
  await expect(page.locator(".metrics")).toContainText("0.549779 L/min");
  await page.getByRole("button", { name: "Remove pipe 2" }).click();
  await submit.click();
  await expect(page.getByRole("status")).toContainText("Disconnected network");
  await page.getByRole("button", { name: /Add pipe/ }).click();
  await page.getByLabel("Pipe 2 start").selectOption("A");
  await submit.click();
  await expect(page.locator(".flowMap")).toContainText("35 Pa");
  await preset.selectOption("Parallel");
  await submit.click();
  await expect(page.locator(".metrics")).toContainText("2.474 L/min");
  await preset.selectOption("Water bridge");
  await page.getByLabel("Supply Δp").fill("2000");
  await submit.click();
  await expect(page.getByRole("status")).toContainText(
    "Pipe 5 is in transition",
  );
  await page.getByLabel("Supply Δp").fill("10000");
  await submit.click();
  await expect(page.locator(".probe")).toContainText("Turbulent");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("bracket mesh inspection, CAD and ParaView downloads", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByRole("button", { name: /L-bracket/ }).click();
  const cells = page.locator(".elements polygon");
  await expect(cells).toHaveCount(64);
  await expect(page.locator(".metrics")).toContainText("29,200 mm²");
  await expect(page.locator(".metrics")).toContainText("840 mm");
  await expect(page.getByLabel("Vertex 2 x (mm)")).toHaveValue("240");
  await page.evaluate(() => document.fonts.ready);
  if (process.env.CAPTURE)
    await page.screenshot({ path: "../docs/mesh.png", fullPage: true });
  await cells.nth(31).hover();
  await expect(page.getByLabel("Inspect element")).toHaveValue("32");
  await page.getByRole("button", { name: "Outline", exact: true }).click();
  await expect(cells).toHaveCount(0);
  await page.getByRole("button", { name: "Quality", exact: true }).click();
  for (const [choice, item] of [
    ["Results CSV", '"vertex 2 input","x","m","0.24"'],
    ["DXF outline", "LWPOLYLINE"],
    ["ParaView VTU", 'Name="area_m2"'],
  ]) {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const file = page.waitForEvent("download");
    await page.getByText(choice, { exact: true }).click();
    const contents = await readFile(await (await file).path(), "utf8");
    expect(contents).toContain(item);
    if (choice === "Results CSV")
      expect(contents).toContain('"triangle 63","quality","1"');
  }
  await page.getByLabel("Refinement levels").fill("3");
  await expect(cells).toHaveCount(0);
  await page.getByRole("button", { name: "Generate mesh" }).click();
  await expect(cells).toHaveCount(256);
  await page.reload();
  await expect(cells).toHaveCount(256);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("bracket drag, keyboard edits, validation and presets", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Examples" }).click();
  await page.getByRole("button", { name: /L-bracket/ }).click();
  const cells = page.locator(".elements polygon");
  await expect(cells).toHaveCount(64);
  const handle = page.getByRole("button", {
    name: "Move vertex 2",
    exact: true,
  });
  const x = page.getByLabel("Vertex 2 x (mm)");
  await handle.press("ArrowLeft");
  await expect(x).toHaveValue("239");
  await expect(cells).toHaveCount(0);
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 34, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(Number(await x.inputValue())).toBeLessThan(230);
  const generate = page.getByRole("button", { name: "Generate mesh" });
  await generate.click();
  await expect(cells).toHaveCount(64);
  await x.fill("0");
  await generate.click();
  await expect(page.getByRole("status")).toContainText("distinct");
  await expect(
    page.getByRole("button", { name: "Export", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Outline preset").selectOption("Rectangle");
  await page.getByRole("button", { name: "Insert after vertex 1" }).click();
  await expect(x).toHaveValue("120");
  await generate.click();
  await expect(cells).toHaveCount(48);
  await page.getByRole("button", { name: "Remove vertex 2" }).click();
  await generate.click();
  await expect(cells).toHaveCount(32);
  await page.getByLabel("Outline preset").selectOption("U-channel");
  await generate.click();
  await expect(cells).toHaveCount(96);
});
