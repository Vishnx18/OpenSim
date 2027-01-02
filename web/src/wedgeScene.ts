import type { Mesh, WedgeHeat } from "./data";
import { Faces, type Point, type SceneModel, tint } from "./solids";
import { panelRange } from "./triangleFields";

export function wedgeFields(heat: WedgeHeat) {
  return [
    { label: "Temperature", unit: "K", values: heat.temperature },
    {
      label: "Heat flux magnitude",
      unit: "W/m²",
      values: heat.flux.map((q) => Math.hypot(...q)),
    },
    ...(heat.conductivity
      ? [
          {
            label: "Conductivity",
            unit: "W/(m·K)",
            values: heat.conductivity.flatMap((k) =>
              Array<number>(heat.flux.length / heat.through.length).fill(k),
            ),
          },
        ]
      : []),
    ...["X", "Y", "Z"].map((axis, i) => ({
      label: "Heat flux " + axis,
      unit: "W/m²",
      values: heat.flux.map((q) => q[i]),
    })),
  ];
}

export function heatedPrism(
  grid: Mesh,
  plane: number,
  field: ReturnType<typeof wedgeFields>[number],
  wire: boolean,
): SceneModel {
  const solid = grid.extrusion!;
  const faces = new Faces();
  const scale = panelRange(field);
  const n = grid.points.length,
    count = grid.triangles.length;
  const at = (v: number, layer: number): Point => [
    ...grid.points[v],
    (solid.depth * layer) / solid.layers,
  ];
  const nodal = field.unit === "K";
  const color = (cell: number, nodes: number[]) =>
    tint(
      scale,
      nodal
        ? nodes.reduce((v, i) => v + field.values[i], 0) / nodes.length
        : field.values[cell],
    );
  // Encode both the adjacent cell and physical face in each pick. The extra
  // slot represents an interior cut, which has no boundary condition.
  const cut = solid.faces.length,
    stride = cut + 1;
  const top = plane === solid.layers ? 1 : cut;
  const edge = (a: number, b: number) => Math.min(a, b) * n + Math.max(a, b);
  const owner = new Map<number, number>();
  grid.triangles.forEach(([a, b, c], i) => {
    const last = (plane - 1) * count + i;
    faces.triangle(
      at(a, 0),
      at(c, 0),
      at(b, 0),
      color(i, [a, b, c]),
      i * stride,
    );
    faces.triangle(
      at(a, plane),
      at(b, plane),
      at(c, plane),
      color(last, [a + n * plane, b + n * plane, c + n * plane]),
      last * stride + top,
    );
    owner.set(edge(a, b), i);
    owner.set(edge(b, c), i);
    owner.set(edge(c, a), i);
  });
  for (const [id, face] of solid.faces.entries()) {
    for (let i = 1; i < face.path.length; i++) {
      const a = face.path[i - 1],
        b = face.path[i];
      const tri = owner.get(edge(a, b))!;
      for (let j = 0; j < plane; j++) {
        const cell = j * count + tri;
        const lo = j * n,
          hi = lo + n;
        faces.quad(
          at(a, j),
          at(b, j),
          at(b, j + 1),
          at(a, j + 1),
          color(cell, [lo + a, lo + b, hi + a, hi + b]),
          cell * stride + id,
        );
      }
    }
  }
  return {
    object: faces.finish(wire),
    scale,
    note:
      (nodal
        ? "Colors show face means on the full nodal temperature scale."
        : field.label === "Conductivity"
          ? "Colors show the two section conductivities."
          : "Colors show the adjacent wedge’s mean heat flux.") +
      " Select a surface to probe a wedge. Face totals and exports always use the full solid.",
  };
}
