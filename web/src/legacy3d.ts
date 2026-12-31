import * as T from "three";
import { isLinks, type Run } from "./data";
import { Faces, range, tint, type SceneModel, type Point } from "./solids";

function surface(run: Run, field: number, wire: boolean): SceneModel {
  const g = run.result.grids![field] ?? run.result.grids![0],
    d = run.result.displacement;
  const scale = range(g.values.flat(), g.label, g.unit);
  const nx = g.x.length,
    ny = g.y.length;
  const { width, height, thickness } = run.case.inputs;
  const w = Number(width),
    h = Number(height),
    depth = Number(thickness ?? Math.min(w, h) * 0.08);
  const peak = d
    ? Math.max(...d.ux.flat().map(Math.abs), ...d.uy.flat().map(Math.abs))
    : 0;
  const factor = peak ? Math.min(1e5, (0.12 * Math.min(w, h)) / peak) : 1;
  const at = (i: number, j: number, z: number): Point => [
    (w * i) / nx + (d?.ux[j][i] ?? 0) * factor,
    (h * j) / ny + (d?.uy[j][i] ?? 0) * factor,
    z,
  ];
  const f = new Faces();
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const c = tint(scale, g.values[j][i]);
      const a = at(i, j, 0),
        b = at(i + 1, j, 0),
        e = at(i + 1, j + 1, 0),
        u = at(i, j + 1, 0);
      const A = at(i, j, depth),
        B = at(i + 1, j, depth),
        E = at(i + 1, j + 1, depth),
        U = at(i, j + 1, depth);
      f.quad(A, B, E, U, c);
      f.quad(a, u, e, b, c);
      if (!i) f.quad(a, A, U, u, c);
      if (!j) f.quad(a, b, B, A, c);
      if (i === nx - 1) f.quad(b, e, E, B, c);
      if (j === ny - 1) f.quad(u, U, E, e, c);
    }
  return {
    object: f.finish(wire),
    scale,
    note: d
      ? "Plane stress · displacement ×" +
        Number(factor.toPrecision(3)) +
        " · uniform through thickness."
      : "2D temperature solution · illustrative thickness.",
  };
}

export function legacy(
  run: Run,
  step: number,
  field: number,
  wire: boolean,
): SceneModel {
  const object = new T.Group();
  const id = run.case.solver,
    { curves, states, network } = run.result;
  const steel = "#637e9c",
    gold = "#ea9539",
    blue = "#3c74c9";
  const vec = (p: Point) => new T.Vector3(...p);
  function add(g: T.BufferGeometry, p: Point, color: string) {
    const o = new T.Mesh(
      g,
      new T.MeshStandardMaterial({
        color,
        roughness: 0.55,
        metalness: 0.09,
        wireframe: wire,
      }),
    );
    o.position.set(...p);
    object.add(o);
    return o;
  }
  function ball(p: Point, r: number, c: string) {
    return add(new T.SphereGeometry(r, 24, 16), p, c);
  }
  function box(p: Point, size: Point, c: string) {
    return add(new T.BoxGeometry(...size), p, c);
  }
  function pipe(a: Point, b: Point, r: number, c: string, r2 = r) {
    const edge = vec(b).sub(vec(a));
    const o = add(
      new T.CylinderGeometry(r2, r, edge.length(), 32),
      vec(a).lerp(vec(b), 0.5).toArray(),
      c,
    );
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), edge.normalize());
    return o;
  }
  function tube(points: Point[], r: number, c: string) {
    add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map(vec)),
        Math.max(32, points.length),
        r,
        10,
      ),
      [0, 0, 0],
      c,
    );
  }
  if (run.result.grids?.length) return surface(run, field, wire);
  if (id === "heat" || id === "transient" || id === "pipe") {
    const curve = curves[id === "transient" ? 2 + step : 0];
    const scale = range(
      id === "transient" ? curves.slice(2).flatMap((c) => c.y) : curve.y,
      curve.y_label,
      curve.y_unit,
    );
    const n = Math.min(curve.y.length - 1, 100);
    for (let i = 0; i < n; i++) {
      const pos = Math.round((i * (curve.y.length - 1)) / n);
      const x = (4 * i) / n;
      pipe(
        [x, 0, 0],
        [(4 * (i + 1)) / n, 0, 0],
        0.29,
        tint(scale, curve.y[pos]),
      );
    }
    if (id === "pipe")
      for (const x of [0, 4])
        pipe([x - 0.06, 0, 0], [x + 0.06, 0, 0], 0.4, steel);
    return {
      object,
      scale,
      note:
        "Axial profile · diameter enlarged for visibility. " +
        (id === "transient" ? curve.title : ""),
    };
  }
  if (id === "beam") {
    const c = curves[0],
      peak = Math.max(...c.y.map(Math.abs));
    const n = c.y.length - 1;
    const scale = range(c.y, "Deflection", "m");
    const pos = (i: number): Point => [
      (4 * i) / n,
      peak ? (-0.55 * c.y[i]) / peak : 0,
      0,
    ];
    for (let i = 0; i < n; i++) {
      const a = pos(i),
        b = pos(i + 1);
      const bar = box(
        [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0],
        [vec(a).distanceTo(vec(b)) + 0.006, 0.15, 0.36],
        tint(scale, c.y[i]),
      );
      bar.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
    if (run.case.inputs.support === "Cantilever")
      box([-0.1, 0, 0], [0.2, 0.86, 0.72], steel);
    else
      for (const x of [0, 4])
        pipe([x, -0.42, 0], [x, -0.08, 0], 0.29, steel, 0.02);
    return {
      object,
      scale,
      note: "Beam model · bending magnified. Cross-section and supports are schematic.",
    };
  }
  if (id === "forced" || id === "vibration") {
    const c = curves[0],
      extent = Math.max(...c.y.map(Math.abs));
    const end = 2.9 + (extent ? c.y[step] / extent : 0) * 0.7;
    box([0.05, 0, 0], [0.18, 1.3, 1.28], steel);
    box([2, -0.66, 0], [4.25, 0.1, 1.4], steel);
    box([end + 0.45, -0.1, 0], [0.9, 0.96, 1.02], blue);
    tube(
      Array.from({ length: 241 }, (_, i) => [
        0.1 + ((end - 0.1) * i) / 240,
        0.15 + 0.195 * Math.sin((i * Math.PI) / 12),
        0.195 * Math.cos((i * Math.PI) / 12),
      ]),
      0.033,
      gold,
    );
    pipe([0.1, -0.33, 0], [1.05, -0.33, 0], 0.12, steel);
    pipe([1.05, -0.33, 0], [end, -0.33, 0], 0.05, steel);
    return {
      object,
      note:
        "Spring and mass · displacement magnified · " +
        c.x[step].toPrecision(4) +
        " s · " +
        c.y[step].toPrecision(4) +
        " m",
    };
  }
  if (network && isLinks(run.case.inputs.links)) {
    const coords: Record<string, Point> = {
      S: [-2, 0, 0],
      T: [2, 0, 0],
      A: [0, 0.8, 0.6],
      B: [0, -0.8, -0.55],
      C: [-0.85, 0.3, -1],
      D: [0.85, -0.3, 1],
    };
    const scale = range(
      Object.values(network.pressures),
      "Total pressure",
      "Pa",
    );
    const links = run.case.inputs.links;
    for (const [name, p] of Object.entries(network.pressures))
      ball(coords[name], 0.19, tint(scale, p));
    links.forEach((link, i) => {
      const a = coords[link.start],
        b = coords[link.end];
      const group = links
        .map((e, k) =>
          [e.start, e.end].sort().join() ===
          [link.start, link.end].sort().join()
            ? k
            : -1,
        )
        .filter((k) => k >= 0);
      const offset = (group.indexOf(i) - (group.length - 1) / 2) * 0.45;
      const pt = (t: number): Point => {
        const v = vec(a).lerp(vec(b), t);
        v.y += offset * Math.sin(Math.PI * t);
        return v.toArray();
      };
      for (let k = 0; k < 12; k++) {
        const p =
          network.pressures[link.start] +
          ((network.pressures[link.end] - network.pressures[link.start]) *
            (k + 0.5)) /
            12;
        pipe(pt(k / 12), pt((k + 1) / 12), 0.072, tint(scale, p));
      }
    });
    return {
      object,
      scale,
      note: "Hydraulic schematic · supply left, outlet right. Layout and pipe dimensions illustrative.",
    };
  }
  const scale = range(
    states.map((s) => s.T_K),
    "Cycle state temperature",
    "K",
  );
  const positions: Point[] = [
    [-1.75, 0, 0],
    [-0.6, 0, 0],
    [0.6, 0, 0],
    [1.75, 0, 0],
  ];
  pipe(positions[0], positions[1], 0.62, blue, 0.34);
  pipe(positions[1], positions[2], 0.24, gold);
  pipe(positions[2], positions[3], 0.34, steel, 0.63);
  positions.forEach((p, i) => {
    pipe(
      [p[0] - 0.065, 0, 0],
      [p[0] + 0.065, 0, 0],
      i === 0 || i === 3 ? 0.67 : 0.39,
      tint(scale, states[i].T_K),
    );
  });
  tube(
    [
      [1.75, 0, 0],
      [2.05, -0.8, 0],
      [0, -1.05, 0],
      [-2.05, -0.8, 0],
      [-1.75, 0, 0],
    ],
    0.085,
    steel,
  );
  return {
    object,
    scale,
    note: "Ideal Brayton cycle schematic · state rings 1–4 from left to right. Return path represents cooling.",
  };
}
