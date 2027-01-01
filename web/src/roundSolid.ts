import { type Run } from "./data";
import { circularCurve, dimensions } from "./circular";
import { Faces, type Point, type SceneModel, range, tint } from "./solids";

// Revolve the analytical profile about +x. The display can expose a quadrant.
// The STL always gets the whole circumference at the requested dimensions.
export function roundSolid(
  run: Run,
  index: number,
  wire: boolean,
  cut: boolean,
  stl = false,
): SceneModel {
  const { a, b, length } = dimensions(run);
  const curve = circularCurve(run, run.result.curves[index]);
  const radial = curve.x_label === "Radius";
  const scale = range(curve.y, curve.y_label, curve.y_unit);
  const faces = new Faces();
  const span = stl ? length : Math.min(length, 8 * b);
  const sectors = stl ? 96 : 48;
  const start = !stl && cut ? sectors / 4 : 0;
  const bands = stl ? 1 : 25;
  const n = curve.y.length - 1;
  const color = (i: number) => tint(scale, curve.y[i]);
  const point = (x: number, r: number, t: number): Point => {
    const angle = (2 * Math.PI * (t % sectors)) / sectors;
    return [x, r * Math.cos(angle), r * Math.sin(angle)];
  };
  for (let t = start; t < sectors; t++) {
    for (let i = 0; i < bands; i++) {
      const left = i / bands,
        right = (i + 1) / bands;
      const x0 = radial ? 0 : span * left,
        x1 = radial ? span : span * right;
      const r0 = radial ? a + (b - a) * left : a,
        r1 = radial ? a + (b - a) * right : b;
      const sample = Math.round((n * (left + right)) / 2);
      const tile = (
        p: Point,
        q: Point,
        r: Point,
        s: Point,
        id: number,
        reverse = false,
      ) => {
        if (reverse) faces.quad(s, r, q, p, color(id), id);
        else faces.quad(p, q, r, s, color(id), id);
      };
      if (!radial || i === bands - 1)
        tile(
          point(x0, b, t),
          point(x0, b, t + 1),
          point(x1, b, t + 1),
          point(x1, b, t),
          radial ? n : sample,
        );
      if (a > 0 && (!radial || i === 0))
        tile(
          point(x0, a, t),
          point(x0, a, t + 1),
          point(x1, a, t + 1),
          point(x1, a, t),
          radial ? 0 : sample,
          true,
        );
      for (const end of [false, true]) {
        if (!radial && i !== (end ? bands - 1 : 0)) continue;
        const x = end ? span : 0;
        const id = radial ? sample : end ? n : 0;
        if (r0 === 0) {
          faces.triangle(
            point(x, 0, t),
            point(x, r1, end ? t : t + 1),
            point(x, r1, end ? t + 1 : t),
            color(id),
            id,
          );
        } else {
          tile(
            point(x, r0, t),
            point(x, r1, t),
            point(x, r1, t + 1),
            point(x, r0, t + 1),
            id,
            !end,
          );
        }
      }
      if (start && t === start) {
        for (const side of [start, sectors])
          tile(
            point(x0, r0, side),
            point(x0, r1, side),
            point(x1, r1, side),
            point(x1, r0, side),
            sample,
            side === sectors,
          );
      }
    }
  }
  const note =
    [
      radial ? "Radial field" : "Axial field",
      run.case.solver === "annulus" ? "fluid region" : "undeformed geometry",
      span < length ? "length shortened for display" : "true proportions",
      "STL saves the full shape in mm",
    ].join(" · ") + ".";
  return { object: faces.finish(wire), scale, note };
}
