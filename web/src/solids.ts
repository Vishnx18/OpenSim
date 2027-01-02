import * as T from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { panelRange, thermalPalette, triangleFields } from "./triangleFields";
import { download, normals, type Mesh, type Part, type Volume } from "./data";
import { closedSurface } from "./stl";
import { swatches } from "./Parts";

export type Point = [number, number, number];
export type Scale = { min: number; max: number; label: string; unit: string };
export type SceneModel = {
  object: T.Group;
  note: string;
  volumeMM3?: number;
  scale?: Scale;
};
export function range(values: number[], label: string, unit: string): Scale {
  return { min: Math.min(...values), max: Math.max(...values), label, unit };
}
export const palette = thermalPalette;
export function tint(s: Scale, v: number) {
  return palette(s.max === s.min ? 0.5 : (v - s.min) / (s.max - s.min));
}
export class Faces {
  positions: number[] = [];
  colors: number[] = [];
  ids: number[] = [];
  private perimeter: number[] = [];
  private append(a: Point, b: Point, c: Point, color: string, id: number) {
    this.positions.push(...a, ...b, ...c);
    const rgb = new T.Color(color).toArray();
    this.colors.push(...rgb, ...rgb, ...rgb);
    this.ids.push(id);
  }
  triangle(a: Point, b: Point, c: Point, color: string, id = -1) {
    this.append(a, b, c, color, id);
    this.perimeter.push(...a, ...b, ...b, ...c, ...c, ...a);
  }
  quad(a: Point, b: Point, c: Point, d: Point, color: string, id = -1) {
    // Keep the triangulation required by WebGL and STL out of the cell overlay.
    this.append(a, b, c, color, id);
    this.append(a, c, d, color, id);
    this.perimeter.push(...a, ...b, ...b, ...c, ...c, ...d, ...d, ...a);
  }
  finish(wire: boolean) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    const group = new T.Group();
    const body = new T.Mesh(
      g,
      new T.MeshLambertMaterial({
        vertexColors: true,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    );
    body.userData.cells = this.ids;
    group.add(body);
    group.add(
      new T.LineSegments(
        wire
          ? new T.BufferGeometry().setAttribute(
              "position",
              new T.Float32BufferAttribute(this.perimeter, 3),
            )
          : new T.EdgesGeometry(g, 15),
        new T.LineBasicMaterial({
          color: "#162f50",
          transparent: true,
          opacity: wire ? 0.24 : 0.55,
        }),
      ),
    );
    return group;
  }
}

export function draft(
  parts: Part[],
  profiles: Record<string, string[]>,
  height: number,
  width: number,
): Volume {
  const x = [0],
    cells: Point[] = [],
    owners: number[] = [];
  const ticks = (n: number) =>
    Array.from(
      { length: 5 },
      (_, i) => (Math.max(0.005, Math.min(n, 1)) * i) / 4,
    );
  for (const [i, p] of parts.entries()) {
    x.push(x.at(-1)! + Math.max(5, Math.min(Number(p.length), 1000)) / 1000);
    (p.mask?.match(/.{4}/g) ?? profiles[p.profile]).forEach((line, j) =>
      [...line].forEach((bit, k) => {
        if (bit === "1") {
          cells.push([i, j, k]);
          owners.push(i);
        }
      }),
    );
  }
  return {
    x,
    y: ticks(height),
    z: ticks(width),
    cells,
    parts: owners,
    fields: [],
  };
}

// Each quad is wound outwards. Suppress shared faces even at a material interface.
const sides: [Point, number[]][] = [
  [
    [-1, 0, 0],
    [0, 4, 7, 3],
  ],
  [
    [1, 0, 0],
    [1, 2, 6, 5],
  ],
  [
    [0, -1, 0],
    [0, 1, 5, 4],
  ],
  [
    [0, 1, 0],
    [3, 7, 6, 2],
  ],
  [
    [0, 0, -1],
    [0, 3, 2, 1],
  ],
  [
    [0, 0, 1],
    [4, 5, 6, 7],
  ],
];
export function sectionPeaks(v: Volume) {
  const temperature = v.fields.find((f) => f.label === "Temperature");
  const peaks: number[] = [];
  if (temperature)
    v.parts.forEach((section, i) => {
      const previous = peaks[section];
      if (
        previous === undefined ||
        temperature.values[i] > temperature.values[previous]
      )
        peaks[section] = i;
    });
  return peaks;
}

export function solidModel(
  v: Volume,
  parts: Part[],
  index: number,
  explode: boolean,
  cut: number,
  wire: boolean,
  hotspot?: number,
  magnification = 0,
): SceneModel {
  const faces = new Faces(),
    existing = new Map<string, number>();
  const threshold = (v.x.at(-1)! * cut) / 100;
  const limit =
    hotspot !== undefined
      ? v.cells[hotspot][0] + 1
      : cut === 100
        ? v.x.length - 1
        : Math.max(
            1,
            v.x.findIndex((x) => x >= threshold),
          );
  const field = v.fields[index];
  const surface = index < -1 && v.surfaces?.length;
  const samples = new Map<number, number>();
  const quantity = index === -2 ? "flux" : "temperature";
  if (surface) {
    for (const group of v.surfaces!) {
      const side = normals.indexOf(group.face);
      group.cells.forEach((cell, i) =>
        samples.set(cell * 6 + side, group[quantity][i]),
      );
    }
  }
  const scale = surface
    ? panelRange({
        values: [...samples.values()],
        label: quantity === "flux" ? "Surface flux" : "Surface temperature",
        unit: quantity === "flux" ? "W/m²" : "K",
      })
    : field
      ? v.history && field.label === "Temperature"
        ? {
            min: v.history.minimum,
            max: v.history.maximum,
            label: field.label,
            unit: field.unit,
          }
        : v.history && field.label === "Heat generation"
          ? range([0, ...v.history.nominal_generation], field.label, field.unit)
          : range(field.values, field.label, field.unit)
      : undefined;
  const gap = explode ? v.x.at(-1)! * 0.075 : 0;
  v.cells.forEach((p, i) => {
    if (p[0] < limit) existing.set(p.join(), v.parts[i]);
  });
  v.cells.forEach(([x, y, z], i) => {
    if (x >= limit) return;
    const owner = v.parts[i],
      start = v.x[x] + gap * owner,
      end = v.x[x + 1] + gap * owner;
    const l = v.y[y],
      h = v.y[y + 1],
      a = v.z[z],
      b = v.z[z + 1];
    const points: Point[] = [
      [start, l, a],
      [end, l, a],
      [end, h, a],
      [start, h, a],
      [start, l, b],
      [end, l, b],
      [end, h, b],
      [start, h, b],
    ];
    if (v.structure && magnification) {
      const structure = v.structure;
      points.forEach((point, j) => {
        const displacement = structure.displacement[structure.cells[i][j]];
        for (let d = 0; d < 3; d++) point[d] += magnification * displacement[d];
      });
    }
    const color =
      field && scale
        ? tint(scale, field.values[i])
        : swatches[parts[owner].material];
    for (const [side, [[dx, dy, dz], [i0, i1, i2, i3]]] of sides.entries()) {
      const other = existing.get([x + dx, y + dy, z + dz].join());
      if (other === undefined || (explode && other !== owner)) {
        const sample = samples.get(i * 6 + side);
        const faceColor = surface
          ? sample === undefined
            ? "#dce4ed"
            : tint(scale!, sample)
          : color;
        faces.quad(
          points[i0],
          points[i1],
          points[i2],
          points[i3],
          faceColor,
          i,
        );
      }
    }
  });
  const object = faces.finish(wire);
  if (hotspot !== undefined) {
    // Draw a cross on the newly exposed +X face. STL uses a separate, uncut mesh.
    const [x, y, z] = v.cells[hotspot];
    const end = v.x[x + 1] + gap * v.parts[hotspot];
    const frame = new T.BufferGeometry().setFromPoints(
      [
        [y, z],
        [y + 1, z + 1],
        [y + 1, z],
        [y, z + 1],
      ].map(([j, k]) => new T.Vector3(end, v.y[j], v.z[k])),
    );
    const marker = new T.LineSegments(
      frame,
      new T.LineBasicMaterial({ color: "#111827", depthTest: false }),
    );
    marker.renderOrder = 2;
    object.add(marker);
  }
  return {
    object,
    scale,
    note:
      hotspot !== undefined
        ? "The cross marks the hottest cell in this section. Use End to see the cut face."
        : surface
          ? "Only faces with convection are coloured. Select a cell to inspect its exposed faces."
          : explode
            ? "Sections separated for inspection. Calculations use joined faces."
            : (cut < 100
                ? "Cut at x = " +
                  Number((v.x[limit] * 1000).toPrecision(6)) +
                  " mm. "
                : "") + "Click a face to inspect a cell.",
  };
}

// Boundary paths are oriented by the solver. Cap triangles already point along +Z.
export function prism(grid: Mesh, wire: boolean, selected: number): SceneModel {
  const solid = grid.extrusion!;
  const faces = new Faces();
  const color = (i: number) =>
    i === selected ? "#ffb040" : i < 2 ? "#69aaf0" : "#4486ce";
  const at = (i: number, j: number): Point => [
    ...grid.points[i],
    solid.depth * (j / solid.layers),
  ];
  const n = solid.layers;
  for (const [a, b, c] of grid.triangles) {
    faces.triangle(at(a, 0), at(c, 0), at(b, 0), color(0), 0);
    faces.triangle(at(a, n), at(b, n), at(c, n), color(1), 1);
  }
  solid.faces.forEach(({ path }, i) => {
    for (let j = 1; j < path.length; j++) {
      const a = path[j - 1],
        b = path[j];
      for (let k = 0; k < n; k++)
        faces.quad(at(a, k), at(b, k), at(b, k + 1), at(a, k + 1), color(i), i);
    }
  });
  return {
    object: faces.finish(wire),
    volumeMM3: grid.areas.reduce((a, b) => a + b, 0) * solid.depth * 1e9,
    note: "Select a face on the solid or use Inspect face. Mesh shows the outside of each layer. VTU contains the full wedge mesh.",
  };
}

export function extrude(
  grid: Mesh,
  depth: number,
  wire: boolean,
  index = 0,
): SceneModel {
  const faces = new Faces(),
    edges = new Map<string, [number, number, string]>();
  const at = (i: number, z: number): Point => [...grid.points[i], z];
  const field = triangleFields(grid)[index];
  const scale = field
    ? panelRange(field)
    : range(grid.quality, "Triangle quality", "1");
  grid.triangles.forEach(([a, b, c], i) => {
    const color = tint(scale, field?.values[i] ?? grid.quality[i]);
    faces.triangle(at(a, 0), at(c, 0), at(b, 0), color);
    faces.triangle(at(a, depth), at(b, depth), at(c, depth), color);
    for (const [s, t] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const key = [Math.min(s, t), Math.max(s, t)].join();
      if (edges.has(key)) edges.delete(key);
      else edges.set(key, [s, t, field ? color : "#6d9cbf"]);
    }
  });
  for (const [s, t, color] of edges.values())
    faces.quad(at(s, 0), at(t, 0), at(t, depth), at(s, depth), color);
  return {
    object: faces.finish(wire),
    scale,
    note: field
      ? "Planar solution at the specified thickness · one color per triangle through the panel."
      : "Extruded sketch · depth applies to this view and STL. The saved mesh is planar.",
  };
}

export function dispose(object: T.Object3D) {
  object.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.LineSegments) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
}
// Section STL files keep their assembly coordinates. Filtering before extracting
// faces caps the joint on both pieces without introducing a display gap.
export function exportModel(v: Volume, parts: Part[], section: number) {
  const grid =
    section < 0
      ? v
      : {
          ...v,
          cells: v.cells.filter((_, i) => v.parts[i] === section),
          parts: v.parts.filter((i) => i === section),
          fields: [],
        };
  return solidModel(grid, parts, -1, false, 100, false);
}

export function solidBytes(model: SceneModel) {
  try {
    model.object.scale.setScalar(1000);
    model.object.updateMatrixWorld(true);
    const bytes = new STLExporter().parse(model.object, { binary: true });
    return closedSurface(bytes, model.volumeMM3)
      ? new Uint8Array(bytes.buffer)
      : null;
  } finally {
    dispose(model.object);
  }
}
export function saveSolid(model: SceneModel, section: number) {
  const bytes = solidBytes(model);
  if (!bytes) return false;
  const name =
    section < 0 ? "solid-mm.stl" : "section-" + (section + 1) + "-mm.stl";
  download(name, new Blob([bytes], { type: "model/stl" }));
  return true;
}
