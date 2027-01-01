import { useEffect, useRef, useState } from "react";
import { Calculator, ChartNoAxesCombined, Download } from "lucide-react";
import {
  api,
  display,
  displayUnit,
  download,
  elasticDefaults,
  fmt,
  isParts,
  isSchedule,
  type Case,
  type Field,
  type Part,
  type Run,
} from "./data";

type Sample = { label: string; item: Case };
type Row = Sample & {
  mass?: number;
  peak?: number;
  stress?: number;
  cells?: number;
  primary?: number;
  key?: string;
  error?: string;
};
export function variants(
  src: Case,
  field: Field,
  kind: string,
  section: number,
): Sample[] {
  const parts = src.inputs.parts;
  if (!isParts(parts)) throw Error("Choose an assembly.");
  const names = Object.keys(field.materials!);
  const items: Sample[] = [];
  function add(label: string) {
    const item = structuredClone(src);
    items.push({ item, label });
    return item.inputs;
  }
  if (kind === "mesh") {
    for (const resolution of ["Coarse", "Medium", "Fine"])
      add(resolution).resolution = resolution;
  } else if (kind === "time") {
    for (const n of [1, 2, 4]) {
      const inputs = add(n + "× steps");
      if (isSchedule(inputs.schedule))
        inputs.schedule = inputs.schedule.map((g) => ({
          ...g,
          steps: Number(g.steps) * n,
        }));
    }
  } else if (kind === "material") {
    for (const material of names) {
      const inputs = add(material);
      const p = (inputs.parts as Part[])[section];
      Object.assign(p, { material, ...field.materials![material] });
      if (p.cp !== undefined) p.cp = field.capacities![material];
      if (inputs.support3d) Object.assign(p, elasticDefaults(field, material));
    }
  } else {
    for (const n of [0.5, 0.75, 1, 1.25, 1.5]) {
      const inputs = add(n + "×");
      const p = (inputs.parts as Part[])[section];
      if (kind === "length") p.length = Number(p.length) * n;
      else if (kind === "power") p.power = Number(p.power) * n;
      else inputs[kind] = Number(inputs[kind]) * n;
    }
  }
  return items;
}
export function readRow(sample: Sample, r: Run): Row {
  if (
    !r.verification.length ||
    r.verification.some((e) => e.error > e.tolerance)
  )
    throw Error("Reference check failed");
  const v = r.result.volume!;
  const mass = r.result.metrics.find((m) => m.label === "Mass")!.value;
  const temperatures = v.fields.find((f) => f.label === "Temperature")?.values;
  const peak =
    v.history?.maximum ??
    (temperatures ? Math.max(...temperatures) : undefined);
  return {
    ...sample,
    item: r.case,
    mass,
    peak,
    cells: v.cells.length,
    primary: r.result.metrics[0].value,
    key: r.fingerprint,
    stress: r.result.metrics.find((m) => m.label === "Max von Mises")?.value,
  };
}
export function materialMass(run: Run) {
  const v = run.result.volume!;
  const density = v.fields.find((f) => f.label === "Density")!.values;
  const masses: number[] = [];
  v.cells.forEach(([i, j, k], q) => {
    const owner = v.parts[q];
    masses[owner] =
      (masses[owner] ?? 0) +
      (v.x[i + 1] - v.x[i]) *
        (v.y[j + 1] - v.y[j]) *
        (v.z[k + 1] - v.z[k]) *
        density[q];
  });
  return masses;
}

export function Studies({
  run,
  field,
  open,
}: {
  run: Run;
  field: Field;
  open: (s: Sample) => void;
}) {
  const [section, pick] = useState(0),
    [kind, select] = useState("mesh"),
    [rows, report] = useState<Row[]>([]),
    [busy, setBusy] = useState(false),
    [limit, restrict] = useState("");
  const [prices, price] = useState<Record<number, string>>({});
  const canceled = useRef(false);
  useEffect(
    () => () => {
      canceled.current = true;
    },
    [],
  );
  const inputs = run.case.inputs;
  const parts = inputs.parts as Part[];
  const thermal = run.case.solver === "thermal3d";
  const primary = run.result.metrics[0];
  const selector = ["length", "material", "power"].includes(kind);
  const best = rows
    .filter(
      (r) =>
        !r.error &&
        (!limit || (r.peak !== undefined && r.peak - 273.15 <= Number(limit))),
    )
    .sort((a, b) => a.mass! - b.mass!)[0];
  const reset = () => {
    report([]);
    restrict("");
  };
  async function sweep() {
    canceled.current = false;
    report([]);
    setBusy(true);
    try {
      for (const sample of variants(run.case, field, kind, section)) {
        if (canceled.current) break;
        let row: Row;
        try {
          const result = await api<Run>("runs", sample.item);
          if (result.result.metrics[0].label !== primary.label)
            throw Error("Output changed with this input.");
          row = readRow(sample, result);
        } catch (e) {
          row = { ...sample, error: (e as Error).message };
        }
        if (canceled.current) break;
        report((old) => [...old, row]);
      }
    } finally {
      setBusy(false);
    }
  }
  const masses = materialMass(run);
  const amounts = masses.map((m, i) => m * Number(prices[i]));
  const complete = amounts.every(
    (q, i) => !!prices[i] && Number.isFinite(q) && q >= 0,
  );
  const target = best && best.peak !== undefined && limit;
  return (
    <section className="card experiments">
      <details>
        <summary>
          <ChartNoAxesCombined />
          Design studies
        </summary>
        <p>
          Run one parameter at a time on a copy. A multiplier of 1 uses the
          original input. Mesh and step studies show how the result changes with
          refinement.
        </p>
        <div className="studyControls">
          <select
            aria-label="Study parameter"
            disabled={busy}
            value={kind}
            onChange={(e) => {
              reset();
              select(e.target.value);
            }}
          >
            <option value="mesh">Mesh refinement</option>
            {inputs.schedule && (
              <option value="time">Time step refinement</option>
            )}
            <option value="material">Section material</option>
            <option value="length">Section length</option>
            <option value="width">Envelope width</option>
            <option value="height">Envelope height</option>
            {["voltage", "dc_voltage", "axial_force", "side_force"].map(
              (k, i) =>
                Number(inputs[k]) ? (
                  <option key={k} value={k}>
                    {
                      [
                        "Left voltage",
                        "DC voltage",
                        "End force X",
                        "End force Y",
                      ][i]
                    }
                  </option>
                ) : null,
            )}
            {parts.some((p) => Number(p.power) > 0) && (
              <option value="power">Internal watts</option>
            )}
          </select>
          {selector && (
            <select
              aria-label="Study section"
              value={section}
              disabled={busy}
              onChange={(e) => {
                reset();
                pick(Number(e.target.value));
              }}
            >
              {parts.map((p, i) => (
                <option key={i} value={i}>
                  Section {i + 1} · {p.material}
                </option>
              ))}
            </select>
          )}
          {busy ? (
            <button
              className="outline"
              onClick={() => {
                canceled.current = true;
              }}
            >
              Stop study
            </button>
          ) : (
            <button
              className="primary"
              disabled={kind === "power" && !Number(parts[section].power)}
              onClick={() => void sweep()}
            >
              Run study
            </button>
          )}
        </div>
        {kind === "power" && !Number(parts[section].power) && (
          <p>Choose a section with nonzero heating.</p>
        )}
        {rows.length > 0 && (
          <>
            <div className="studyTools">
              {thermal && (
                <label>
                  Peak limit (°C)
                  <input
                    aria-label="Peak limit (°C)"
                    className="text"
                    value={limit}
                    type="number"
                    placeholder="Optional"
                    onChange={(e) => restrict(e.target.value)}
                  />
                </label>
              )}
              <button
                className="outline"
                disabled={busy}
                onClick={() =>
                  download(
                    "study.csv",
                    [
                      [
                        "source_sha256",
                        "parameter",
                        "section",
                        "variation",
                        primary.label + " (" + primary.unit + ")",
                        "peak_K",
                        "mass_kg",
                        "cells",
                        "run_sha256",
                        "status",
                      ],
                      ...rows.map((r) => [
                        run.fingerprint,
                        kind,
                        selector ? section + 1 : "",
                        r.label,
                        r.primary,
                        r.peak,
                        r.mass,
                        r.cells,
                        r.key,
                        r.error ? "failed" : "passed",
                      ]),
                    ]
                      .map((row) => row.join(","))
                      .join("\r\n"),
                  )
                }
              >
                <Download />
                Study CSV
              </button>
            </div>
            {thermal && limit && (
              <p role="status">
                {target
                  ? "Lowest sampled mass within limit · " +
                    best.label +
                    " (" +
                    fmt(best.mass!) +
                    " kg)"
                  : "No completed sample is within this limit."}
              </p>
            )}
            <div className="tableWrap">
              <table>
                <thead>
                  <tr>
                    <th>Sample</th>
                    <th>Cells</th>
                    <th>
                      {primary.label} ({displayUnit(primary.unit)})
                    </th>
                    {thermal && <th>Peak °C</th>}
                    <th>Mass kg</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.label}
                      className={target && r === best ? "winning" : ""}
                    >
                      <th>{r.label}</th>
                      {r.error ? (
                        <td colSpan={thermal ? 5 : 4}>{r.error}</td>
                      ) : (
                        <>
                          <td>{r.cells}</td>
                          <td>{fmt(display(r.primary!, primary.unit))}</td>
                          {thermal && <td>{fmt(r.peak! - 273.15)}</td>}
                          <td>{fmt(r.mass!)}</td>
                          <td>
                            <button
                              disabled={busy}
                              aria-label={"Open sample " + r.label}
                              onClick={() => open(r)}
                            >
                              Open
                            </button>
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Open a sample as a new case. Limits screen only the completed
              samples. Always check the mesh and assumptions.
            </p>
          </>
        )}
      </details>
      <details>
        <summary>
          <Calculator />
          Material cost
        </summary>
        <p>
          Enter prices in your currency per kg. Uses occupied volumes and case
          densities. Excludes scrap, machining and labour. Prices stay in this
          panel.
        </p>
        {parts.map((p, i) => (
          <label key={i}>
            {i + 1} · {p.material} · {fmt(masses[i], 5)} kg
            <input
              className="text"
              type="number"
              step="any"
              min={0}
              aria-label={"Section " + (i + 1) + " price per kg"}
              value={prices[i] ?? ""}
              onChange={(e) => price({ ...prices, [i]: e.target.value })}
            />
          </label>
        ))}
        {complete && (
          <div className="studyTools">
            <b>Estimated cost · {fmt(amounts.reduce((a, b) => a + b, 0))}</b>
            <button
              className="outline"
              onClick={() =>
                download(
                  "material-cost.csv",
                  [
                    "section,material,mass_kg,unit_price,cost",
                    ...parts.map((p, i) =>
                      [
                        i + 1,
                        p.material,
                        masses[i],
                        prices[i],
                        amounts[i],
                      ].join(","),
                    ),
                  ].join("\r\n"),
                )
              }
            >
              Cost CSV
            </button>
          </div>
        )}
      </details>
    </section>
  );
}
