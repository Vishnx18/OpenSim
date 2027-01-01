import { expect, test } from "vitest";
import {
  active,
  display,
  si,
  form,
  makeCase,
  type Solver,
  type Field,
} from "./data";
test("Celsius round trip", () => {
  expect(display(273.15, "K")).toBe(0);
  expect(si(100, "K")).toBe(373.15);
  expect(display(si(-40, "K"), "K")).toBe(-40);
  expect(display(7, "Pa")).toBe(7);
});
test("conditional schema and required fields", () => {
  const h = { when: ["type", "film"], example: 1 } as Field;
  expect(active(h, { type: "fixed" })).toBe(false);
  const s = {
    id: "test",
    name: "Test",
    version: "1",
    discipline: "demo",
    example: "Demo",
    method: "demo",
    equations: "",
    assumptions: "",
    conventions: "",
    fields: { temp: { title: "T", group: "Test", unit: "K", example: 300 }, h },
  } as Solver;
  expect(makeCase(s, form(s)).inputs).toEqual({ temp: 300 });
  expect(() => makeCase(s, { temp: "" })).toThrow("T is required");
});
test("elastic modulus uses GPa on screen and Pa in saved data", () => {
  const s = {
    id: "elastic",
    fields: { young: { unit: "Pa", example: 200e9 } },
  } as unknown as Solver;
  expect(form(s).young).toBe(200);
  expect(makeCase(s, { young: "70.5" }).inputs.young).toBe(70.5e9);
});
test("pipe lengths stay in m and diameters round-trip via mm", () => {
  const links = [{ start: "S", end: "T", length: 10, diameter: 0.02 }];
  const s = {
    id: "network",
    fields: { links: { example: links } },
  } as unknown as Solver;
  const values = form(s);
  expect(values.links).toEqual([{ ...links[0], diameter: 20 }]);
  expect(makeCase(s, values).inputs.links).toEqual(links);
  expect(
    makeCase(s, { links: [{ ...links[0], diameter: "16.5" }] }).inputs.links,
  ).toEqual([{ ...links[0], diameter: 0.0165 }]);
});
test("outline coordinates round-trip from SI to mm without altering imported precision", () => {
  const vertices = [
    { x: -0.123456789012345, y: 0 },
    { x: 0.24, y: 0.08 },
    { x: 0, y: 0 },
  ];
  const s = {
    id: "mesh",
    fields: { vertices: { example: vertices } },
  } as unknown as Solver;
  const values = form(s);
  expect(values.vertices).toContainEqual({ x: 240, y: 80 });
  expect(makeCase(s, values, { vertices }).inputs.vertices).toEqual(vertices);
  expect(
    makeCase(s, { vertices: [{ x: "-0.2", y: 13 }] }).inputs.vertices,
  ).toEqual([{ x: -0.0002, y: 0.013 }]);
  expect(() => makeCase(s, { vertices: [{ x: "", y: 2 }] })).toThrow(
    "both coordinates",
  );
});
test("mixed assembly units and material overrides survive SI round trips", () => {
  const parts = [
    {
      material: "Custom",
      profile: "Tube",
      density: 71,
      k: 38,
      sigma: 4e6,
      length: 0.135,
    },
  ];
  const solver = {
    id: "thermal3d",
    fields: {
      parts: { example: parts },
      width: { group: "Envelope", unit: "m", example: 0.08 },
    },
  } as unknown as Solver;
  const f = form(solver);
  expect(f.width).toBe(80);
  expect(f.parts).toEqual([{ ...parts[0], length: 135 }]);
  expect(makeCase(solver, f).inputs).toEqual({ parts, width: 0.08 });
  expect(
    makeCase(solver, { ...f, parts: [{ ...parts[0], length: "52", k: "200" }] })
      .inputs.parts,
  ).toEqual([{ ...parts[0], length: 0.052, k: 200 }]);
});

test("thermal panel thickness, edge temperatures and signed flux round trip", () => {
  const edges = [
    { kind: "Temperature" as const, value: 298.15000000001 },
    { kind: "Heat flux" as const, value: -1200 },
    { kind: "Insulated" as const, value: 0 },
  ];
  const solver = {
    id: "thermal2d",
    fields: {
      thickness: { group: "Panel", example: 0.012, unit: "m" },
      edges: { example: edges },
    },
  } as unknown as Solver;
  const values = form(solver);
  expect(values.thickness).toBe(12);
  expect(makeCase(solver, values, { edges }).inputs.edges).toEqual(edges);
  expect(
    makeCase(solver, {
      ...values,
      edges: [{ kind: "Temperature", value: "100" }],
    }).inputs.edges,
  ).toEqual([{ kind: "Temperature", value: 373.15 }]);
  expect(() =>
    makeCase(solver, { ...values, edges: [{ kind: "Heat flux", value: "" }] }),
  ).toThrow("edge 1");
});

test("uniform Fourier flux does not amplify roundoff into a gradient", async () => {
  const { panelRange } = await import("./triangleFields");
  const result = panelRange({
    values: [4000, 3999.99999999999, 4000.00000000011],
    label: "Heat flux magnitude",
    unit: "W/m²",
  });
  expect(result.min).toBe(result.max);
});

test("a coefficient-only edit preserves the exact imported ambient temperature", () => {
  const edges = [
    { kind: "Convection" as const, value: 288.1234567891234, h: 50 },
  ];
  const s = { fields: { edges: { example: edges } } } as unknown as Solver;
  const original = form(s).edges as typeof edges;
  const result = makeCase(
    s,
    { edges: [{ ...original[0], h: "108.5" }] },
    { edges },
  );
  expect(result.inputs.edges).toEqual([{ ...edges[0], h: 108.5 }]);
  expect(() => makeCase(s, { edges: [{ ...original[0], h: "" }] })).toThrow(
    "coefficient",
  );
});

test("round part inputs convert length, pressure and shear modulus independently", () => {
  const s = {
    fields: {
      outer: { group: "Circular geometry", example: 0.03, unit: "m" },
      internal: { group: "Boundary conditions", example: 4e6, unit: "Pa" },
      shear: { group: "Material", example: 80e9, unit: "Pa" },
    },
  } as unknown as Solver;
  expect(form(s)).toEqual({ outer: 30, internal: 4, shear: 80 });
  expect(
    makeCase(s, { outer: "15", internal: "3.5", shear: "26" }).inputs,
  ).toEqual({ outer: 0.015, internal: 3500000, shear: 26e9 });
});

test("omitted contacts preserve ideal cases and edited resistances keep SI precision", () => {
  const s = {
    fields: { contacts: { example: [], unit: "m²·K/W" } },
  } as unknown as Solver;
  expect(makeCase(s, form(s)).inputs).toEqual({});
  const inputs = {
    contacts: [{ resistance: 1.23345678901234e-5 }, { resistance: 0 }],
  };
  expect(makeCase(s, form(s, inputs), inputs).inputs).toEqual(inputs);
  expect(
    makeCase(s, { contacts: [{ resistance: "0.00035" }] }).inputs.contacts,
  ).toEqual([{ resistance: 0.00035 }]);
  expect(() => makeCase(s, { contacts: [{ resistance: "" }] })).toThrow(
    "join 1",
  );
});

test("film edits preserve exact ambient temperatures and only omit a cooled end", () => {
  const s = {
    fields: {
      films: { example: [] },
      left: { unit: "K", example: 320 },
      right: { unit: "K", example: 300 },
      parts: {
        example: [
          { material: "Steel", length: 0.1, density: 7850, k: 50, sigma: 6e6 },
        ],
      },
    },
  } as unknown as Solver;
  const ambient = 283.1234567891234;
  const original = {
    films: [{ section: 1, face: "+X" as const, h: 50, ambient }],
  };
  const data = form(s, original);
  const inputs = makeCase(s, data, original).inputs;
  expect(inputs.films).toEqual(original.films);
  expect(inputs.right).toBeUndefined();
  expect(inputs.left).toBe(320);
  expect(makeCase(s, { ...data, films: [] }).inputs.right).toBe(300);
});
test("splitting keeps the external ends and applies a ledge only to its contact pair", async () => {
  const { moveFilms } = await import("./filmGroups");
  const rows = [
    { section: 1, face: "-X" as const, h: 25, ambient: 5 },
    { section: 1, face: "+X" as const, h: 55, ambient: 25 },
    { section: 2, face: "+X" as const, h: 50, ambient: 20 },
  ];
  expect(moveFilms(rows, 2, [1, 1, 2]).map((f) => f.section)).toEqual([
    1, 2, 3,
  ]);
  expect(moveFilms(rows, 2, [2, 1]).map((f) => f.h)).toEqual([25, 50]);
  expect(moveFilms(rows, 2, [1, 2, 0]).map((f) => f.section)).toEqual([
    1, 1, 3,
  ]);
});

test("section heat in watts survives edits and stays with the thermal analysis", () => {
  const part = {
    material: "Nichrome",
    profile: "Tube",
    density: 8400,
    k: 11,
    sigma: 909000,
    length: 0.08,
  };
  const solver = {
    id: "thermal3d",
    fields: { parts: { example: [part] } },
  } as unknown as Solver;
  const inputs = { parts: [{ ...part, power: 12.75 }] };
  const data = form(solver, inputs);
  expect(makeCase(solver, data, inputs).inputs).toEqual(inputs);
  for (const id of ["mass3d", "electric3d"]) {
    expect(makeCase({ ...solver, id }, data).inputs.parts).toEqual([part]);
  }
  expect(() => makeCase(solver, { parts: [{ ...part, power: "" }] })).toThrow(
    "watts",
  );
});

test("optional DC voltage keeps legacy cases stable and excludes manual heating, including at zero", () => {
  const part = {
    material: "Steel",
    profile: "Block",
    density: 7850,
    k: 50,
    sigma: 6e6,
    length: 0.08,
  };
  const solver = {
    id: "thermal3d",
    fields: {
      parts: { example: [part] },
      dc_voltage: { title: "DC voltage", unit: "V", example: 0.001 },
    },
  } as unknown as Solver;
  expect(makeCase(solver, form(solver)).inputs).toEqual({ parts: [part] });
  for (const dc_voltage of [-0.03, 0, 0.002]) {
    const input = { parts: [part], dc_voltage };
    const f = form(solver, input);
    expect(makeCase(solver, f).inputs).toEqual(input);
    expect(
      makeCase(solver, { ...f, parts: [{ ...part, length: 80, power: 42 }] })
        .inputs,
    ).toEqual(input);
  }
  expect(() => makeCase(solver, { ...form(solver), dc_voltage: "" })).toThrow(
    "DC voltage",
  );
});
