import { triangleFields } from "./triangleFields";
import { useMemo, useState } from "react";
import { Box, Download } from "lucide-react";
import {
  type Data,
  type Field,
  type Run,
  type Part,
  type Volume,
  type Mesh,
  isParts,
  fmt,
  display,
  displayUnit,
} from "./data";
import {
  draft,
  exportModel,
  extrude,
  palette,
  solidModel,
  saveSolid,
} from "./solids";
import { legacy } from "./legacy3d";
import { Viewport } from "./Viewport";
import { swatches } from "./Parts";

export type StudioProps = {
  run?: Run;
  assembly?: { data: Data; field: Field };
};
export default function Studio({ run, assembly }: StudioProps) {
  const [wire, mesh] = useState(false),
    [gap, explode] = useState(false),
    [cut, slice] = useState(100);
  const [sketchDepth, thicken] = useState(25),
    [step, scrub] = useState(0),
    [selected, choose] = useState(-1);
  const [probe, inspect] = useState<{ index: number; object: object } | null>(
    null,
  );
  const parts =
    assembly && isParts(assembly.data.parts) ? assembly.data.parts : undefined;
  const grid = run?.result.mesh;
  const depth = grid?.thermal
    ? Number(run?.case.inputs.thickness) * 1000
    : sketchDepth;
  const data = assembly?.data,
    field = assembly?.field;
  const volume = useMemo(
    () =>
      run?.result.volume ??
      (parts && data && field
        ? draft(
            parts,
            field.profiles!,
            Number(data.height) / 1000,
            Number(data.width) / 1000,
          )
        : undefined),
    [run, parts, data, field],
  );
  const panelFields = useMemo(() => (grid ? triangleFields(grid) : []), [grid]);
  const fields = grid
    ? panelFields
    : (volume?.fields ?? run?.result.grids ?? []);
  const index = volume ? selected : Math.max(0, selected);
  const model = useMemo(() => {
    if (parts && volume)
      return solidModel(volume, parts, index, gap, run ? cut : 100, wire);
    if (grid) return extrude(grid, depth / 1000, wire, index);
    return legacy(run!, step, index, wire);
  }, [parts, volume, grid, run, index, gap, cut, depth, step, wire]);
  const { scale } = model;
  const cell = probe?.object === model.object ? probe.index : undefined;
  const owner = cell != null ? volume?.parts[cell] : undefined;
  const name = run?.case.solver;
  const frames =
    name === "transient"
      ? run!.result.curves.length - 2
      : name === "forced" || name === "vibration"
        ? run!.result.curves[0].x.length
        : 0;
  return (
    <section className="card studio">
      <header>
        <Box />
        {parts ? "3D assembly" : "3D view"}
        <div className="push">
          {(volume || fields.length > 0) && (
            <select
              aria-label="3D field"
              value={volume && index >= fields.length ? -1 : index}
              onChange={(e) => choose(Number(e.target.value))}
            >
              {volume && <option value={-1}>Materials</option>}
              {fields.map((f, i) => (
                <option key={i} value={i}>
                  {f.label}
                </option>
              ))}
            </select>
          )}
          <button aria-pressed={wire} onClick={() => mesh(!wire)}>
            Mesh
          </button>
          {parts && (
            <button aria-pressed={gap} onClick={() => explode(!gap)}>
              Explode
            </button>
          )}
        </div>
      </header>
      <Viewport
        object={model.object}
        pick={(index) => inspect({ index, object: model.object })}
      />
      {parts && (
        <div className="sectionKey">
          {parts.map((p, i) => (
            <span className={owner === i ? "picked" : ""} key={i}>
              <i style={{ background: swatches[p.material] }} />
              {i + 1} · {p.material} <b>{fmt(Number(p.length))} mm</b>
            </span>
          ))}
        </div>
      )}
      {scale && (
        <div className="viewLegend">
          {scale.label}{" "}
          {scale.unit === "1" ? "" : "(" + displayUnit(scale.unit) + ")"}
          <b>{fmt(display(scale.min, scale.unit), 4)}</b>
          <i
            style={{
              background:
                scale.min === scale.max
                  ? palette(0.5)
                  : "linear-gradient(90deg," +
                    Array.from({ length: 15 }, (_, i) => palette(i / 14)).join(
                      ",",
                    ) +
                    ")",
            }}
          />
          <b>{fmt(display(scale.max, scale.unit), 4)}</b>
        </div>
      )}
      <div className="sceneOptions">
        {!!frames && (
          <label>
            Snapshot
            <input
              aria-label="3D snapshot"
              type="range"
              min="0"
              max={frames - 1}
              value={step}
              onChange={(e) => scrub(Number(e.target.value))}
            />
            {step + 1} / {frames}
          </label>
        )}
        {volume && run && (
          <label>
            Cutaway
            <input
              aria-label="Cutaway"
              type="range"
              min="1"
              max="100"
              value={cut}
              onChange={(e) => slice(Number(e.target.value))}
            />
            {cut === 100 ? "Full" : cut + "%"}
          </label>
        )}
        {grid?.thermal && <span>Panel · {fmt(depth)} mm</span>}
        {grid && !grid.thermal && (
          <label>
            Depth
            <input
              aria-label="Extrusion depth"
              type="range"
              min="1"
              max="200"
              value={depth}
              onChange={(e) => thicken(Number(e.target.value))}
            />
            {depth} mm
          </label>
        )}
        {run && (grid || volume) && (
          <SurfaceDownload
            grid={grid}
            volume={volume}
            parts={parts}
            depth={depth}
          />
        )}
      </div>
      {cell != null && volume && owner != null && (
        <div className="cellReadout">
          <b>Section {owner + 1}</b> · {parts![owner].profile} ·{" "}
          {parts![owner].material}
          {volume.fields
            .filter((_, i) => i < 2 || i === index)
            .map((f) => (
              <span key={f.label}>
                {f.label} {fmt(display(f.values[cell], f.unit))}{" "}
                {displayUnit(f.unit)}
              </span>
            ))}
        </div>
      )}
      <p>
        {!run
          ? "Geometry preview · Run to calculate fields and enable export."
          : model.note}
      </p>
      <p className="hint">Drag to orbit · Scroll to zoom · Arrow keys rotate</p>
    </section>
  );
}

function SurfaceDownload({
  grid,
  volume,
  parts,
  depth,
}: {
  grid?: Mesh | null;
  volume?: Volume;
  parts?: Part[];
  depth: number;
}) {
  const [section, setSection] = useState(-1);
  const [warning, setWarning] = useState("");
  const multiple = parts && parts.length > 1;
  function save() {
    const model = grid
      ? extrude(grid, depth / 1000, false)
      : exportModel(volume!, parts!, section);
    if (saveSolid(model, section)) setWarning("");
    else
      setWarning(
        multiple && section < 0
          ? "The joined surface has an invalid edge or vertex. Choose a single section for STL, change the profiles, or use VTU for the full assembly."
          : "This surface cannot form a closed STL at the exported precision. Check narrow features and corners that touch at a point.",
      );
  }
  return (
    <>
      <div className="surfaceDownload">
        {multiple && (
          <select
            aria-label="STL geometry"
            value={section}
            onChange={(e) => {
              setSection(Number(e.target.value));
              setWarning("");
            }}
          >
            <option value={-1}>Full assembly</option>
            {parts.map((p, i) => (
              <option key={i} value={i}>
                Section {i + 1} · {p.profile}
              </option>
            ))}
          </select>
        )}
        <button
          className="outline"
          title="Download the uncut surface in millimetres"
          onClick={save}
        >
          <Download />
          STL · mm
        </button>
      </div>
      {warning && (
        <div role="alert" className="warning">
          {warning}
        </div>
      )}
    </>
  );
}
