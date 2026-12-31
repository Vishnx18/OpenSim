import { interpolateTurbo } from "d3-scale-chromatic";
import type { Mesh } from "./data";

export const thermalPalette = (f: number) => interpolateTurbo(0.08 + 0.85 * f);
export function triangleFields(mesh: Mesh) {
  const field = mesh.thermal;
  if (!field) return [];
  const mean = mesh.triangles.map(
    ([a, b, c]) =>
      (field.temperature[a] + field.temperature[b] + field.temperature[c]) / 3,
  );
  return [
    { label: "Mean temperature", unit: "K", values: mean },
    {
      label: "Heat flux magnitude",
      unit: "W/m²",
      values: field.flux.map(([x, y]) => Math.hypot(x, y)),
    },
  ];
}

// Ignore solver roundoff in colour limits for a spatially uniform field.
// Keep the unmodified samples for probes and exports.
export function panelRange(field: {
  values: number[];
  label: string;
  unit: string;
}) {
  const min = Math.min(...field.values),
    max = Math.max(...field.values);
  const uniform =
    max - min <= 1e-11 * Math.max(1, Math.abs(min), Math.abs(max));
  return {
    min,
    max: uniform ? min : max,
    label: field.label,
    unit: field.unit,
  };
}
