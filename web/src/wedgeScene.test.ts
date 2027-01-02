import { expect, test } from "vitest";
import { Mesh as Body } from "three";
import type { Mesh, WedgeHeat } from "./data";
import { dispose } from "./solids";
import { heatedPrism, wedgeFields } from "./wedgeScene";

const heat: WedgeHeat = {
  temperature: [350, 350, 350, 350, 325, 325, 325, 325, 300, 300, 300, 300],
  flux: [
    [3, 4, 0],
    [0, 0, -2],
    [0, 0, 1],
    [0, 0, 9],
  ],
  plane_mean: [350, 325, 300],
  through: [-1, 5],
  outward: [],
  face_mean: [],
};
const grid: Mesh = {
  points: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  triangles: [
    [0, 1, 2],
    [0, 2, 3],
  ],
  areas: [0.5, 0.5],
  quality: [0.86, 0.86],
  extrusion: {
    depth: 2,
    layers: 2,
    aspect: [2, 2],
    heat,
    faces: [[], [], [0, 1], [1, 2], [2, 3], [3, 0]].map((path, i) => ({
      path,
      name: String(i),
      normal: [0, 0, 0],
      center: [0, 0, 0],
      area: 1,
    })),
  },
};

test("interior picks distinguish a sliced wedge from the original cap", () => {
  const field = wedgeFields(heat)[0];
  const half = heatedPrism(grid, 1, field, true);
  const full = heatedPrism(grid, 2, field, false);
  expect(half.scale).toEqual(full.scale);
  expect(half.scale?.min).toBe(300);
  const body = half.object.children[0] as Body;
  expect(body.geometry.getAttribute("position").getZ(3)).toBe(1);
  expect(body.userData.cells).toEqual([
    0, 6, 7, 13, 2, 2, 3, 3, 11, 11, 12, 12,
  ]);
  expect(full.object.children[0].userData.cells.slice(0, 4)).toEqual([
    0, 15, 7, 22,
  ]);
  dispose(half.object);
  dispose(full.object);
});

test("flux uses all components and preserves signed axial values", () => {
  const fields = wedgeFields(heat);
  expect(fields[1].values).toEqual([5, 2, 1, 9]);
  const half = heatedPrism(grid, 1, fields[4], false);
  expect(half.scale).toMatchObject({ min: -2, max: 9 });
  dispose(half.object);
});
