export type Link = {
  start: string;
  end: string;
  length: number | string;
  diameter: number | string;
};
export type Hydraulics = {
  pressures: Record<string, number>;
  branches: {
    flow: number;
    speed: number;
    reynolds: number;
    loss: number;
    factor: number | null;
  }[];
};
export type Vertex = { x: number | string; y: number | string };
export type Boundary = {
  kind: "Insulated" | "Temperature" | "Heat flux" | "Convection";
  h?: number | string;
  value: number | string;
};
export type WedgeHeat = {
  split?: number | null;
  conductivity?: number[] | null;
  temperature: number[];
  flux: [number, number, number][];
  plane_mean: number[];
  through: number[];
  face_mean: number[];
  outward: number[];
};
export type Extrusion = {
  heat?: WedgeHeat | null;
  depth: number;
  layers: number;
  aspect: number[];
  faces: {
    name: string;
    normal: [number, number, number];
    center: [number, number, number];
    area: number;
    path: number[];
  }[];
};
export type Mesh = {
  extrusion?: Extrusion | null;
  thermal?: { temperature: number[]; flux: [number, number][] } | null;
  points: [number, number][];
  triangles: [number, number, number][];
  areas: number[];
  quality: number[];
};
export type Stage = {
  duration: number | string;
  steps: number | string;
  factor: number | string;
};
export function isSchedule(v: Data[string]): v is Stage[] {
  return Array.isArray(v) && v.length > 0 && "duration" in v[0];
}
export type HeatFrame = {
  time: number;
  stage: number;
  factor: number;
  generated: number;
  outward: number;
  stored: number;
  peak: number;
  mean: number;
  temperature: number[];
};
export type HeatHistory = {
  frames: HeatFrame[];
  nominal_generation: number[];
  nominal_watts: number[];
  minimum: number;
  maximum: number;
};
export type Properties = {
  density: number | string;
  k: number | string;
  sigma: number | string;
};
export type Part = Properties & {
  length: number | string;
  profile: string;
  mask?: string;
  cp?: number | string;
  young?: number | string;
  poisson?: number | string;
  expansion?: number | string;
  strength?: number | string;
  power?: number | string;
  material: string;
};
export const normals = ["-X", "+X", "-Y", "+Y", "-Z", "+Z"] as const;
export type Normal = (typeof normals)[number];
export type Film = {
  section: number;
  face: Normal;
  h: number | string;
  ambient: number | string;
};
export type FilmSurface = {
  section: number;
  face: Normal;
  power: number;
  area: number;
  mean_temperature: number;
  cells: number[];
  areas: number[];
  temperature: number[];
  flux: number[];
};
export type Contact = { resistance: number | string };
export type ContactFace = {
  y: number;
  z: number;
  left: number;
  right: number;
  jump: number;
  flux: number;
};
export type ThermalInterface = {
  x: number;
  area: number;
  resistance: number;
  left: number;
  right: number;
  jump: number;
  power: number;
  relative_imbalance: number;
  faces: ContactFace[];
};
export type JouleHeating = {
  voltage: number;
  current: number;
  section_power: number[];
  relative_error: number;
};
export type Volume = {
  history?: HeatHistory | null;
  structure?: {
    points: number[][];
    cells: number[][];
    displacement: number[][];
  } | null;
  joule?: JouleHeating | null;
  x: number[];
  y: number[];
  z: number[];
  cells: [number, number, number][];
  parts: number[];
  interfaces?: ThermalInterface[];
  surfaces?: FilmSurface[];
  fields: { label: string; unit: string; values: number[] }[];
};
export type Data = Record<
  string,
  | number
  | string
  | Link[]
  | Vertex[]
  | Part[]
  | Boundary[]
  | Contact[]
  | Film[]
  | Stage[]
>;
export function isFilms(value: Data[string]): value is Film[] {
  return Array.isArray(value) && (!value.length || "face" in value[0]);
}
export function cooledEnd(data: Data, key: string) {
  const { parts, films } = data;
  return (
    isParts(parts) &&
    isFilms(films) &&
    films.some(
      (f) =>
        (key === "left" && f.face === "-X" && f.section === 1) ||
        (key === "right" && f.face === "+X" && f.section === parts.length),
    )
  );
}
export function isContacts(value: Data[string]): value is Contact[] {
  return Array.isArray(value) && (!value.length || "resistance" in value[0]);
}
export function isEdges(value: Data[string]): value is Boundary[] {
  return Array.isArray(value) && value.length > 0 && "kind" in value[0];
}
export function isParts(value: Data[string]): value is Part[] {
  return Array.isArray(value) && value.length > 0 && "material" in value[0];
}
export function isVertices(value: Data[string]): value is Vertex[] {
  return Array.isArray(value) && value.length > 0 && "x" in value[0];
}
export function isLinks(value: Data[string]): value is Link[] {
  return Array.isArray(value) && value.length > 0 && "start" in value[0];
}
export const millimetres = (p: Vertex) => ({
  x: Number(p.x) * 1000,
  y: Number(p.y) * 1000,
});

export type Case = {
  schema_version: "1";
  solver: string;
  version: string;
  units: "SI";
  inputs: Data;
};
export type Field = {
  metals?: Record<string, number>;
  title: string;
  group: string;
  unit: string;
  example: Data[string];
  type?: string;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  when?: string[];
  anyOf?: Field[];
  profiles?: Record<string, string[]>;
  materials?: Record<string, Properties>;
  capacities?: Record<string, number>;
  elastic?: Record<string, [number, number, number, number]>;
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
    network?: Hydraulics | null;
    mesh?: Mesh | null;
    volume?: Volume | null;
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
  (field.group === "Extrusion" && key === "depth") ||
  field.group === "Circular geometry" ||
  field.group === "Envelope" ||
  (field.group === "Panel" && key === "thickness")
    ? 0.001
    : (key === "internal" || key === "external") && field.unit === "Pa"
      ? 1e6
      : (key === "young" || (key === "shear" && field.group === "Material")) &&
          field.unit === "Pa"
        ? 1e9
        : 1;
export function elasticDefaults(f: Field, name: string) {
  const values = f.elastic?.[name];
  if (!values)
    return {
      young: undefined,
      poisson: undefined,
      expansion: undefined,
      strength: undefined,
    };
  const [e, nu, a, y] = values;
  return { young: e * 1e9, poisson: nu, expansion: a / 1e6, strength: y * 1e6 };
}

export function form(s: Solver, inputs: Data = {}): Data {
  return Object.fromEntries(
    Object.entries(s.fields)
      .filter(
        ([key, f]) =>
          (f.group !== "Solid mechanics" &&
            !["dc_voltage", "schedule", "initial"].includes(key)) ||
          inputs[key] !== undefined,
      )
      .map(([key, f]) => {
        const v = inputs[key] ?? f.example;
        if (isSchedule(v)) return [key, v];
        if (isFilms(v))
          return [
            key,
            v.map((f) => ({ ...f, ambient: display(Number(f.ambient), "K") })),
          ];
        if (isContacts(v)) return [key, v];
        if (isEdges(v))
          return [
            key,
            v.map((e) =>
              e.kind === "Temperature" || e.kind === "Convection"
                ? { ...e, value: display(Number(e.value), "K") }
                : e,
            ),
          ];
        if (isParts(v))
          return [
            key,
            v.map((p) => ({ ...p, length: Number(p.length) * 1000 })),
          ];
        if (isVertices(v)) return [key, v.map(millimetres)];
        if (Array.isArray(v))
          return [
            key,
            v.map((link) => ({
              ...link,
              diameter: Number(link.diameter) * 1000,
            })),
          ];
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
    if (!active(f, data) || cooledEnd(data, key)) continue;
    const v = data[key];
    if (
      (f.group === "Solid mechanics" ||
        ["dc_voltage", "schedule", "initial"].includes(key)) &&
      v === undefined
    )
      continue;
    if (isSchedule(v)) {
      inputs[key] = v.map(({ duration, steps, factor }, i) => {
        if (
          [duration, steps, factor].some(
            (n) => n === "" || !Number.isFinite(Number(n)),
          )
        )
          throw Error("Complete stage " + (i + 1) + ".");
        return {
          duration: Number(duration),
          steps: Number(steps),
          factor: Number(factor),
        };
      });
      continue;
    }
    if (v === "") throw Error(f.title + " is required");
    if (isFilms(v)) {
      const old = original[key];
      if (v.length || old)
        inputs[key] = v.map(({ section, face, h, ambient }) => {
          if (
            h === "" ||
            ambient === "" ||
            !Number.isFinite(Number(h)) ||
            !Number.isFinite(Number(ambient))
          )
            throw Error(
              "Complete the cooling settings on section " +
                section +
                " " +
                face +
                ".",
            );
          const prev = isFilms(old)
            ? old.find((a) => a.section === section && a.face === face)
            : undefined;
          const temp =
            prev && display(Number(prev.ambient), "K") === ambient
              ? prev.ambient
              : si(Number(ambient), "K");
          return { section, face, h: Number(h), ambient: temp };
        });
      continue;
    }
    if (isContacts(v)) {
      if (v.length || original[key])
        inputs[key] = v.map(({ resistance }, i) => {
          if (resistance === "" || !Number.isFinite(Number(resistance)))
            throw Error("Enter a resistance for join " + (i + 1) + ".");
          return { resistance: Number(resistance) };
        });
      continue;
    }
    if (isEdges(v)) {
      const prev = original[key];
      inputs[key] = v.map(({ kind, value, h }, i) => {
        if (value === "" || !Number.isFinite(Number(value)))
          throw Error("Enter a value for edge " + (i + 1) + ".");
        const old = isEdges(prev) ? prev[i] : undefined;
        if (kind === "Temperature" || kind === "Convection") {
          const kelvin =
            old?.kind === kind && display(Number(old.value), "K") === value
              ? old.value
              : si(Number(value), "K");
          if (kind === "Temperature") return { kind, value: kelvin };
          if (h === "" || !Number.isFinite(Number(h)))
            throw Error(
              "Enter a heat transfer coefficient for edge " + (i + 1) + ".",
            );
          return { kind, value: kelvin, h: Number(h) };
        }
        return { kind, value: Number(value) };
      });
      continue;
    }
    if (isParts(v)) {
      const manual = s.id === "thermal3d" && data.dc_voltage === undefined;
      const originalParts = original[key];
      inputs[key] = v.map((p, i) => {
        const old = isParts(originalParts) ? originalParts[i] : undefined;
        const { power, cp, young, poisson, expansion, strength, ...section } =
          p;
        const mechanics = s.id === "thermal3d" && !!data.support3d;
        const preset = elasticDefaults(f, p.material);
        const props = {
          young: young ?? preset.young,
          poisson: poisson ?? preset.poisson,
          expansion: expansion ?? preset.expansion,
          strength: strength ?? preset.strength,
        };
        if (
          mechanics &&
          Object.values(props).some(
            (n) => n === "" || !Number.isFinite(Number(n)),
          )
        )
          throw Error(
            "Complete mechanical properties for section " + (i + 1) + ".",
          );
        const timed = s.id === "thermal3d" && isSchedule(data.schedule);
        const heatCapacity = cp ?? f.capacities?.[p.material];
        if (timed && (!heatCapacity || !Number.isFinite(Number(heatCapacity))))
          throw Error("Enter specific heat for section " + (i + 1) + ".");
        if (
          manual &&
          power !== undefined &&
          (power === "" || !Number.isFinite(Number(power)))
        )
          throw Error("Enter heating in watts for section " + (i + 1) + ".");
        return {
          ...section,
          ...(timed ? { cp: Number(heatCapacity) } : {}),
          ...(mechanics
            ? {
                young: Number(props.young),
                poisson: Number(props.poisson),
                expansion: Number(props.expansion),
                strength: Number(props.strength),
              }
            : {}),
          ...(manual && power !== undefined ? { power: Number(power) } : {}),
          length:
            old && Number(old.length) * 1000 === p.length
              ? old.length
              : Number(p.length) / 1000,
          k: Number(p.k),
          density: Number(p.density),
          sigma: Number(p.sigma),
        };
      });
      continue;
    }
    if (isVertices(v)) {
      const prev = original[key];
      inputs[key] = v.map((p, i) => {
        const old = isVertices(prev) ? prev[i] : undefined;
        function metres(key: keyof Vertex) {
          const value = p[key];
          if (value === "" || !Number.isFinite(Number(value)))
            throw Error("Enter both coordinates for each vertex.");
          return old && Number(old[key]) * 1000 === value
            ? old[key]
            : Number(value) / 1000;
        }
        return { x: metres("x"), y: metres("y") };
      });
      continue;
    }
    if (Array.isArray(v)) {
      const prev = original[key];
      inputs[key] = v.map((edge, i) => {
        const old = isLinks(prev) ? prev[i] : undefined;
        const diameter =
          old && Number(old.diameter) * 1000 === edge.diameter
            ? old.diameter
            : Number(edge.diameter) / 1000;
        return { ...edge, length: Number(edge.length), diameter };
      });
      continue;
    }
    const prev = original[key];
    inputs[key] =
      f.enum || f.type === "string" || key === "support3d"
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
// Start from the saved SI case so an edit cannot reuse an earlier solution.
export function drivenHeat(dc: Case, thermal: Solver): Case {
  const { voltage, ...geometry } = dc.inputs;
  return {
    schema_version: "1",
    solver: thermal.id,
    version: thermal.version,
    units: "SI",
    inputs: { ...geometry, dc_voltage: voltage, left: 293.15, right: 293.15 },
  };
}
export function averagedHeat(thermal: Case, power: number[]): Case {
  const inputs = { ...thermal.inputs };
  delete inputs.dc_voltage;
  if (!isParts(inputs.parts) || inputs.parts.length !== power.length)
    throw Error("DC sections changed. Run the simulation again.");
  inputs.parts = inputs.parts.map((p, i) => ({ ...p, power: power[i] }));
  return { ...thermal, inputs };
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
  for (const [k, v] of Object.entries(run.case.inputs)) {
    if (isSchedule(v)) {
      v.forEach((stage, i) => {
        for (const [key, value] of Object.entries(stage))
          rows.push([
            ...base,
            "stage " + (i + 1) + " input",
            key,
            key === "duration" ? "s" : "1",
            String(value),
            "",
            "",
          ]);
      });
    } else if (isFilms(v)) {
      for (const film of v) {
        const name = "film " + film.section + " " + film.face + " input";
        rows.push(
          [
            ...base,
            name,
            "Ambient temperature",
            "K",
            String(film.ambient),
            "",
            "",
          ],
          [
            ...base,
            name,
            "Heat transfer coefficient",
            "W/(m²·K)",
            String(film.h),
            "",
            "",
          ],
        );
      }
    } else if (isContacts(v)) {
      v.forEach((contact, i) =>
        rows.push([
          ...base,
          "join " + (i + 1) + " input",
          "Area-specific resistance",
          "m²·K/W",
          String(contact.resistance),
          "",
          "",
        ]),
      );
    } else if (isEdges(v)) {
      v.forEach((e, i) => {
        const name = "edge " + (i + 1) + " input";
        const film = e.kind === "Convection";
        rows.push([
          ...base,
          name,
          film ? "Ambient temperature" : e.kind,
          film || e.kind === "Temperature" ? "K" : "W/m²",
          String(e.value),
          "",
          "",
        ]);
        if (film)
          rows.push([
            ...base,
            name,
            "Heat transfer coefficient",
            "W/(m²·K)",
            String(e.h),
            "",
            "",
          ]);
      });
    } else if (isParts(v)) {
      const units: Record<string, string> = {
        density: "kg/m³",
        cp: "J/(kg·K)",
        young: "Pa",
        poisson: "1",
        expansion: "1/K",
        strength: "Pa",
        k: "W/(m·K)",
        sigma: "S/m",
        power: "W",
        length: "m",
      };
      v.forEach((p, i) =>
        Object.entries(p).forEach(([key, val]) =>
          rows.push([
            ...base,
            "section " + (i + 1) + " input",
            key,
            units[key] ?? "1",
            String(val),
            "",
            "",
          ]),
        ),
      );
    } else if (isVertices(v)) {
      v.forEach((p, i) => {
        for (const key of ["x", "y"] as const)
          rows.push([
            ...base,
            "vertex " + (i + 1) + " input",
            key,
            "m",
            String(p[key]),
            "",
            "",
          ]);
      });
    } else if (Array.isArray(v)) {
      v.forEach((link, i) => {
        for (const [key, val] of Object.entries(link))
          rows.push([
            ...base,
            "pipe " + (i + 1) + " input",
            key,
            key === "diameter" || key === "length" ? "m" : "1",
            String(val),
            "",
            "",
          ]);
      });
    } else
      rows.push([...base, "input", k, run.input_units[k], String(v), "", ""]);
  }
  if (run.result.mesh) {
    const { points, triangles, areas, quality, thermal, extrusion } =
      run.result.mesh;
    if (extrusion) {
      const heat = extrusion.heat;
      if (heat) {
        const dz = extrusion.depth / extrusion.layers;
        const row = (
          label: string,
          key: string,
          unit: string,
          value: number,
          z?: number,
        ) => {
          rows.push([
            ...base,
            label,
            key,
            unit,
            String(value),
            z === undefined ? "" : String(z),
            z === undefined ? "" : "m",
          ]);
        };
        heat.conductivity?.forEach((v, j) =>
          row("Depth profile", "Conductivity", "W/(m·K)", v, (j + 0.5) * dz),
        );
        heat.plane_mean.forEach((value, j) =>
          row("Depth profile", "Plane mean", "K", value, j * dz),
        );
        heat.through.forEach((value, j) =>
          row("Depth profile", "Power along +Z", "W", value, (j + 0.5) * dz),
        );
        heat.temperature.forEach((t, i) =>
          row(
            "volume node " + i,
            "Temperature",
            "K",
            t,
            Math.floor(i / points.length) * dz,
          ),
        );
        heat.flux.forEach((v, i) => {
          const z = (Math.floor(i / triangles.length) + 0.5) * dz;
          v.forEach((q, j) =>
            row("wedge " + i, "Heat flux " + "XYZ"[j], "W/m²", q, z),
          );
        });
        heat.outward.forEach((v, i) => {
          row("face " + (i + 1), "Outward power", "W", v);
          row("face " + (i + 1), "Mean temperature", "K", heat.face_mean[i]);
        });
      }
      extrusion.faces.forEach((face, i) => {
        const label = "face " + (i + 1);
        rows.push(
          [...base, label, "name", "1", face.name, "", ""],
          [...base, label, "area", "m²", String(face.area), "", ""],
        );
        face.normal.forEach((v, j) => {
          rows.push(
            [...base, label, "normal " + "XYZ"[j], "1", String(v), "", ""],
            [
              ...base,
              label,
              "centroid " + "XYZ"[j],
              "m",
              String(face.center[j]),
              "",
              "",
            ],
          );
        });
      });
      extrusion.aspect.forEach((v, i) => {
        rows.push(
          [
            ...base,
            "triangle " + i,
            "wedge aspect ratio",
            "1",
            String(v),
            "",
            "",
          ],
          [
            ...base,
            "triangle " + i,
            "volume per layer",
            "m³",
            String(areas[i] * (extrusion.depth / extrusion.layers)),
            "",
            "",
          ],
        );
      });
    }
    if (thermal) {
      thermal.temperature.forEach((t, i) =>
        rows.push([
          ...base,
          "node " + i,
          "Temperature",
          "K",
          String(t),
          "",
          "",
        ]),
      );
      thermal.flux.forEach(([x, y], i) =>
        rows.push(
          [...base, "triangle " + i, "Heat flux X", "W/m²", String(x), "", ""],
          [...base, "triangle " + i, "Heat flux Y", "W/m²", String(y), "", ""],
        ),
      );
    }
    points.forEach(([x, y], i) => {
      rows.push(
        [...base, "node " + i, "x", "m", String(x), "", ""],
        [...base, "node " + i, "y", "m", String(y), "", ""],
      );
    });
    triangles.forEach((indices, i) => {
      const section = "triangle " + i;
      indices.forEach((n, j) =>
        rows.push([...base, section, "node " + j, "1", String(n), "", ""]),
      );
      rows.push(
        [...base, section, "area", "m²", String(areas[i]), "", ""],
        [...base, section, "quality", "1", String(quality[i]), "", ""],
      );
    });
  }
  if (run.result.network) {
    const { pressures, branches } = run.result.network;
    for (const [node, p] of Object.entries(pressures))
      rows.push([
        ...base,
        "node " + node,
        "total pressure",
        "Pa",
        String(p),
        "",
        "",
      ]);
    const units: Record<string, string> = {
      flow: "m³/s",
      speed: "m/s",
      loss: "Pa",
      reynolds: "1",
      factor: "1",
    };
    branches.forEach((branch, i) => {
      for (const [key, val] of Object.entries(branch))
        rows.push([
          ...base,
          "pipe " + (i + 1),
          key,
          units[key],
          val == null ? "" : String(val),
          "",
          "",
        ]);
    });
  }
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
  if (run.result.volume) {
    const v = run.result.volume;
    const j = v.joule;
    const rating = v.history ? "Rated DC terminals" : "DC terminals";
    if (j) {
      rows.push([...base, rating, "Current", "A", String(j.current), "", ""]);
      rows.push([
        ...base,
        rating,
        "Power",
        "W",
        String(j.voltage * j.current),
        "",
        "",
      ]);
    }
    rows[0].push("y", "y_unit", "z", "z_unit", "section_id");
    rows.slice(1).forEach((row) => row.push("", "", "", "", ""));
    const mid = (axis: number[], i: number) =>
      String((axis[i] + axis[i + 1]) / 2);
    if (j) {
      j.section_power.forEach((power, i) =>
        rows.push([
          ...base,
          "section " + (i + 1),
          v.history ? "Rated Joule loss" : "Joule loss",
          "W",
          String(power),
          "",
          "",
          "",
          "",
          "",
          "",
          String(i + 1),
        ]),
      );
    }
    if (v.structure) {
      const structure = v.structure;
      structure.points.forEach((point, i) => {
        for (const [a, name] of ["X", "Y", "Z"].entries()) {
          rows.push([
            ...base,
            "node " + (i + 1),
            "Displacement " + name,
            "m",
            String(structure.displacement[i][a]),
            String(point[0]),
            "m",
            String(point[1]),
            "m",
            String(point[2]),
            "m",
            "",
          ]);
        }
      });
    }
    v.surfaces?.forEach((surface) => {
      const name = "film " + surface.section + " " + surface.face;
      for (const [label, unit, value] of [
        ["Exposed area", "m²", surface.area],
        ["Mean surface temperature", "K", surface.mean_temperature],
        ["Outward power", "W", surface.power],
      ] as const)
        rows.push([
          ...base,
          name,
          label,
          unit,
          String(value),
          "",
          "",
          "",
          "",
          "",
          "",
          String(surface.section),
        ]);
      surface.cells.forEach((cell, i) => {
        const coords = v.cells[cell].flatMap((n, d) => {
          const axis = [v.x, v.y, v.z][d];
          const position =
            "XYZ"[d] === surface.face[1]
              ? String(axis[n + (surface.face[0] === "+" ? 1 : 0)])
              : mid(axis, n);
          return [position, "m"];
        });
        for (const [label, unit, value] of [
          ["Face area", "m²", surface.areas[i]],
          ["Surface temperature", "K", surface.temperature[i]],
          ["Outward heat flux", "W/m²", surface.flux[i]],
        ] as const)
          rows.push([
            ...base,
            name + " cell " + cell,
            label,
            unit,
            String(value),
            ...coords,
            String(surface.section),
          ]);
      });
    });
    v.interfaces?.forEach((join, i) => {
      const section = "join " + (i + 1);
      const at = [String(join.x), "m"];
      for (const [label, unit, value] of [
        ["Contact area", "m²", join.area],
        ["Area-specific resistance", "m²·K/W", join.resistance],
        ["Mean left temperature", "K", join.left],
        ["Mean right temperature", "K", join.right],
        ["Mean temperature jump", "K", join.jump],
        ["Heat flow", "W", join.power],
        ["Relative imbalance", "1", join.relative_imbalance],
      ] as const)
        rows.push([
          ...base,
          section,
          label,
          unit,
          String(value),
          ...at,
          "",
          "",
          "",
          "",
          "",
        ]);
      join.faces.forEach((face, j) => {
        const coords = [
          ...at,
          mid(v.y, face.y),
          "m",
          mid(v.z, face.z),
          "m",
          "",
        ];
        for (const [label, unit, value] of [
          ["Left temperature", "K", face.left],
          ["Right temperature", "K", face.right],
          ["Temperature jump", "K", face.jump],
          ["Heat flux X", "W/m²", face.flux],
        ] as const)
          rows.push([
            ...base,
            section + " face " + (j + 1),
            label,
            unit,
            String(value),
            ...coords,
          ]);
      });
    });
    v.cells.forEach(([x, y, z], i) => {
      const coords = [
        mid(v.x, x),
        "m",
        mid(v.y, y),
        "m",
        mid(v.z, z),
        "m",
        String(v.parts[i] + 1),
      ];
      v.fields.forEach((field) =>
        rows.push([
          ...base,
          "cell " + i,
          field.label,
          field.unit,
          String(field.values[i]),
          ...coords,
        ]),
      );
    });
  }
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

export async function exportGeometry(run: Run, format: "vtu" | "dxf") {
  const response = await fetch("/api/v1/exports/" + format, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(run.case),
  });
  if (!response.ok)
    throw Error((await response.json()).detail || "Geometry export failed.");
  if (response.headers.get("X-Case-Fingerprint") !== run.fingerprint)
    throw Error("Run this case again to update the export.");
  download(
    format === "dxf" ? "outline.dxf" : "fields.vtu",
    await response.blob(),
  );
}
