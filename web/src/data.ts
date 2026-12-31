export type Data = Record<string, number | string>;
export type Case = {
  schema_version: "1";
  solver: string;
  version: string;
  units: "SI";
  inputs: Data;
};
export type Field = {
  title: string;
  group: string;
  unit: string;
  example: string | number;
  type?: string;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  when?: string[];
  anyOf?: Field[];
};
export type Solver = {
  id: string;
  version: string;
  discipline: string;
  name: string;
  example: string;
  method: string;
  equations: string;
  assumptions: string;
  conventions: string;
  fields: Record<string, Field>;
};
export type Curve = {
  title: string;
  x_label: string;
  x_unit: string;
  y_label: string;
  y_unit: string;
  x: number[];
  y: number[];
};
export type Metric = { label: string; value: number; unit: string };
export type ScalarGrid = {
  label: string;
  unit: string;
  x: number[];
  y: number[];
  values: number[][];
};
export type Displacement = {
  x: number[];
  y: number[];
  ux: number[][];
  uy: number[][];
};
export type Run = {
  status: "completed";
  case: Case;
  build: string;
  input_units: Record<string, string>;
  source_digest: string;
  theory: { equations: string; assumptions: string; conventions: string };
  fingerprint: string;
  elapsed_ms: number;
  environment: Record<string, string>;
  method: string;
  verification: {
    reference: string;
    error: number;
    tolerance: number;
    unit: string;
  }[];
  result: {
    metrics: Metric[];
    curves: Curve[];
    grids?: ScalarGrid[];
    displacement?: Displacement | null;
    diagnostics: Metric[];
    warnings: string[];
    states: Record<string, number>[];
  };
};
export async function api<T>(path: string, data?: unknown): Promise<T> {
  const res = await fetch(
    "/api/v1/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const result = await res.json();
  if (!res.ok) throw Error(result.detail || "Local engine unavailable");
  return result;
}
export function active(f: Field, data: Data) {
  return !f.when || data[f.when[0]] === f.when[1];
}
export const displayUnit = (unit: string) => (unit === "K" ? "°C" : unit);
export const display = (value: number, unit: string) =>
  unit === "K" ? Number((value - 273.15).toPrecision(13)) : value;
export const si = (value: number, unit: string) =>
  unit === "K" ? value + 273.15 : value;
export function fmt(n: number, digits = 6) {
  if (n !== 0 && (Math.abs(n) < 0.0001 || Math.abs(n) >= 1e7))
    return n.toExponential(2);
  return Number(n.toPrecision(digits)).toLocaleString("en-US", {
    maximumFractionDigits: 10,
  });
}
export const inputScale = (key: string, field: Field) =>
  key === "young" && field.unit === "Pa" ? 1e9 : 1;
export function form(s: Solver, inputs: Data = {}): Data {
  return Object.fromEntries(
    Object.entries(s.fields).map(([key, f]) => {
      const v = inputs[key] ?? f.example;
      return [
        key,
        typeof v === "string" ? v : display(v, f.unit) / inputScale(key, f),
      ];
    }),
  );
}
export function makeCase(s: Solver, data: Data, original: Data = {}): Case {
  const inputs: Data = {};
  for (const [key, f] of Object.entries(s.fields)) {
    if (!active(f, data)) continue;
    const v = data[key];
    if (v === "") throw Error(f.title + " is required");
    const prev = original[key];
    inputs[key] = f.enum
      ? v
      : typeof prev === "number" &&
          v === display(prev, f.unit) / inputScale(key, f)
        ? prev
        : si(Number(v) * inputScale(key, f), f.unit);
  }
  return {
    schema_version: "1",
    solver: s.id,
    version: s.version,
    units: "SI",
    inputs,
  };
}
export function csv(run: Run) {
  const rows = [
    [
      "solver",
      "version",
      "fingerprint",
      "section",
      "quantity",
      "unit",
      "value",
      "x",
      "x_unit",
    ],
  ];
  const base = [run.case.solver, run.case.version, run.fingerprint];
  for (const [k, v] of Object.entries(run.case.inputs))
    rows.push([...base, "input", k, run.input_units[k], String(v), "", ""]);
  for (const m of [...run.result.metrics, ...run.result.diagnostics])
    rows.push([...base, "result", m.label, m.unit, String(m.value), "", ""]);
  for (const c of run.result.curves)
    c.y.forEach((v, i) =>
      rows.push([
        ...base,
        c.title,
        c.y_label,
        c.y_unit,
        String(v),
        String(c.x[i]),
        c.x_unit,
      ]),
    );
  run.result.states.forEach((state, i) =>
    Object.entries(state).forEach(([k, v]) =>
      rows.push([...base, "state " + (i + 1), k, "SI", String(v), "", ""]),
    ),
  );
  if (run.result.grids?.length) {
    rows[0].push("y", "y_unit");
    for (const row of rows.slice(1)) row.push("", "");
    for (const grid of run.result.grids)
      grid.values.forEach((line, j) =>
        line.forEach((value, i) => {
          rows.push([
            ...base,
            "field",
            grid.label,
            grid.unit,
            String(value),
            String(grid.x[i]),
            "m",
            String(grid.y[j]),
            "m",
          ]);
        }),
      );
    const motion = run.result.displacement;
    if (motion) {
      for (const component of ["ux", "uy"] as const)
        motion[component].forEach((line, j) =>
          line.forEach((value, i) =>
            rows.push([
              ...base,
              "node",
              component,
              "m",
              String(value),
              String(motion.x[i]),
              "m",
              String(motion.y[j]),
              "m",
            ]),
          ),
        );
    }
  }
  return rows
    .map((r) => r.map((v) => '"' + v.replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
}
export function download(name: string, value: unknown) {
  const url = URL.createObjectURL(
    value instanceof Blob
      ? value
      : new Blob(
          [typeof value === "string" ? value : JSON.stringify(value, null, 2)],
          { type: name.endsWith("csv") ? "text/csv" : "application/json" },
        ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "opensim-" + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function exportVTU(run: Run) {
  const response = await fetch("/api/v1/exports/vtu", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(run.case),
  });
  if (!response.ok)
    throw Error((await response.json()).detail || "Field export failed.");
  if (response.headers.get("X-Case-Fingerprint") !== run.fingerprint)
    throw Error("Run the simulation again to update the fields.");
  download("fields.vtu", await response.blob());
}
