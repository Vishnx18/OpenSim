import type { Curve, Run } from "./data";
export const isCircular = (id: string) =>
  ["fin", "insulation", "torsion", "cylinder", "disk", "annulus"].includes(id);
export type Selection = [number, (i: number) => void];
export function circularCurve(run: Run, curve: Curve): Curve {
  const stress = curve.y_unit === "Pa" && run.case.solver !== "annulus";
  return {
    ...curve,
    x_unit: "mm",
    x: curve.x.map((x) => 1000 * x),
    y_unit: stress ? "MPa" : curve.y_unit,
    y: stress ? curve.y.map((y) => y / 1e6) : curve.y,
  };
}
export function dimensions(run: Run) {
  const p = run.case.inputs;
  return {
    a: Number(p.inner ?? 0),
    b: Number(p.outer),
    length: Number(p.length),
  };
}
