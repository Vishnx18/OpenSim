import { expect, test } from "vitest";
import { LineSegments, Mesh } from "three";
import {
  Faces,
  dispose,
  sectionPeaks,
  solidModel,
  type Point,
  solidBytes,
  exportModel,
} from "./solids";

test("solid overlay uses the quadrilateral boundary while preserving both rendering triangles", () => {
  const f = new Faces();
  const a: Point = [0, 0, 0],
    b: Point = [2, 0, 0],
    c: Point = [2, 1, 0],
    d: Point = [0, 1, 0];
  f.quad(a, b, c, d, "#447799", 7);
  const object = f.finish(true);
  const [body, edges] = object.children;
  expect(body).toBeInstanceOf(Mesh);
  expect(body.userData.cells).toEqual([7, 7]);
  expect(edges).toBeInstanceOf(LineSegments);
  expect(
    Array.from((edges as LineSegments).geometry.getAttribute("position").array),
  ).toEqual([a, b, b, c, c, d, d, a].flat());
  dispose(object);
});

function cubePair(offset: Point) {
  const part = {
    length: 1,
    k: 42,
    density: 7500,
    sigma: 5e6,
    material: "Steel",
    profile: "Block",
  };
  const axis = [0, 1, 2];
  return {
    volume: {
      cells: [[0, 0, 0] as Point, offset],
      x: axis,
      y: axis,
      z: axis,
      parts: [0, 1],
      fields: [],
    },
    parts: [part, part],
  };
}

test("STL keeps shared faces internal and caps individual sections", () => {
  const { volume, parts } = cubePair([1, 0, 0]);
  expect(solidBytes(exportModel(volume, parts, -1))?.length).toBe(84 + 20 * 50);
  for (const section of [0, 1])
    expect(solidBytes(exportModel(volume, parts, section))?.length).toBe(
      84 + 12 * 50,
    );
});

test("STL rejects four faces on one edge and two shells touching at a single vertex", () => {
  for (const offset of [
    [1, 1, 0],
    [1, 1, 1],
  ] as Point[]) {
    const { volume, parts } = cubePair(offset);
    expect(solidBytes(exportModel(volume, parts, -1))).toBeNull();
  }
});

test("STL rejects open surfaces and precision loss in very thin geometry", () => {
  const { volume, parts } = cubePair([1, 0, 0]);
  const flat = exportModel({ ...volume, x: [1, 1 + 1e-9, 2] }, parts, -1);
  expect(solidBytes(flat)).toBeNull();
  const f = new Faces();
  f.triangle([0, 0, 0], [0, 1, 0], [1, 0, 0], "#5281aa");
  expect(solidBytes({ object: f.finish(false), note: "" })).toBeNull();
});

test("surface fields tint only actual film faces, including in exploded and cut views", async () => {
  const { solidModel } = await import("./solids");
  const { volume, parts } = cubePair([1, 0, 0]);
  const surface = {
    section: 2,
    face: "+X" as const,
    cells: [1],
    areas: [1],
    area: 1,
    temperature: [351],
    mean_temperature: 351,
    flux: [500],
    power: 500,
  };
  for (const cut of [50, 100]) {
    const model = solidModel(
      { ...volume, surfaces: [surface] },
      parts,
      -2,
      true,
      cut,
      false,
    );
    const color = (model.object.children[0] as Mesh).geometry.getAttribute(
      "color",
    );
    const grey = color.getX(0);
    const tinted = Array.from({ length: color.count }, (_, i) => i).filter(
      (i) => color.getX(i) !== grey,
    );
    expect(tinted.length).toBe(cut === 50 ? 0 : 6);
    expect(model.scale?.unit).toBe("W/m²");
    dispose(model.object);
  }
});

test("hotspot cuts include the exact cell and leave full geometry available for export", () => {
  const { volume, parts } = cubePair([1, 0, 0]);
  const grid = {
    ...volume,
    fields: [{ label: "Temperature", unit: "K", values: [305, 340] }],
  };
  expect(sectionPeaks(grid)).toEqual([0, 1]);
  const cut = solidModel(grid, parts, 0, true, 100, false, 0);
  const [mesh, , marker] = cut.object.children;
  expect(new Set(mesh.userData.cells)).toEqual(new Set([0]));
  expect(marker).toBeInstanceOf(LineSegments);
  expect(
    Array.from(
      (marker as LineSegments).geometry.getAttribute("position").array,
    ),
  ).toEqual([1, 0, 0, 1, 1, 1, 1, 1, 0, 1, 0, 1]);
  dispose(cut.object);
  expect(solidBytes(exportModel(grid, parts, -1))?.length).toBe(84 + 20 * 50);
});

test("magnification moves only displayed points, leaving STL and nodal data unchanged", () => {
  const { volume, parts } = cubePair([1, 0, 0]);
  const data = {
    ...volume,
    structure: {
      points: [],
      cells: [
        Array.from({ length: 8 }, (_, i) => i),
        Array.from({ length: 8 }, (_, i) => i + 8),
      ],
      displacement: Array.from({ length: 16 }, () => [0, 0.01, 0]),
    },
  };
  const mesh = solidModel(data, parts, -1, false, 100, false, undefined, 10);
  const position = (mesh.object.children[0] as Mesh).geometry.getAttribute(
    "position",
  );
  expect(position.getY(0)).toBeCloseTo(0.1);
  expect(data.structure.displacement[0]).toEqual([0, 0.01, 0]);
  expect(solidBytes(exportModel(data, parts, -1))).toEqual(
    solidBytes(exportModel(volume, parts, -1)),
  );
  dispose(mesh.object);
});

test("STL export rejects a closed shell with the wrong signed volume", () => {
  function tetrahedron() {
    const f = new Faces();
    const o: Point = [0, 0, 0],
      a: Point = [0.003, 0, 0],
      b: Point = [0, 0.004, 0],
      c: Point = [0, 0, 0.005];
    for (const [x, y, z] of [
      [a, b, c],
      [o, c, b],
      [o, a, c],
      [o, b, a],
    ])
      f.triangle(x, y, z, "#abcdef");
    return { object: f.finish(false), note: "" };
  }
  expect(solidBytes({ ...tetrahedron(), volumeMM3: 10 })).toBeTruthy();
  expect(solidBytes({ ...tetrahedron(), volumeMM3: 10.01 })).toBeNull();
});
