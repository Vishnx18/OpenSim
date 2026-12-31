import { expect, test } from "vitest";
import { LineSegments, Mesh } from "three";
import { Faces, dispose, type Point } from "./solids";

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
