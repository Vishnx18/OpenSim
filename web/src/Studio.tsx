import { heatedPrism, wedgeFields } from "./wedgeScene";
import { WedgeStudy } from "./WedgeStudy";
import { FaceInspector } from "./Extrusion";
import { atStep, Timeline } from "./TimeStudy";
import { isCircular, circularCurve, type Selection } from "./circular";
import { roundSolid } from "./roundSolid";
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
  prism,
  palette,
  solidModel,
  sectionPeaks,
  saveSolid,
} from "./solids";
import { legacy } from "./legacy3d";
import { Viewport } from "./Viewport";
import { swatches } from "./Parts";

export type StudioProps = {
  run?: Run;
  selection?: Selection;
  preview?: { depth: number; thicken: (depth: number) => void };
  assembly?: { data: Data; field: Field };
};
export default function Studio({
  run,
  assembly,
  selection,
  preview,
}: StudioProps) {
  const [open, cutOpen] = useState(true);
  const [roundFailed, reportFailure] = useState(false);
  const [wire, mesh] = useState(false),
    [gap, explode] = useState(false),
    [cut, slice] = useState(100);
  const [step, scrub] = useState(0),
    [selected, choose] = useState(
      run?.result.volume?.history
        ? 0
        : run?.result.volume?.structure
          ? run.result.volume.fields.findIndex((f) => f.label === "Von Mises")
          : -1,
    );
  const [magnification, magnify] = useState(0);
  const [probe, inspect] = useState<{ index: number; object: object } | null>(
    null,
  );
  const parts =
    assembly && isParts(assembly.data.parts) ? assembly.data.parts : undefined;
  const grid = run?.result.mesh;
  const solid = grid?.extrusion;
  const heat = solid?.heat;
  const [until, setPlane] = useState<number | null>(null);
  const plane = Math.min(until ?? solid?.layers ?? 1, solid?.layers ?? 1);
  const [face, selectFace] = useState(1);
  const faceId = solid && face < solid.faces.length ? face : 1;
  const highlight = heat ? -1 : faceId;
  const depth = solid
    ? solid.depth * 1000
    : grid?.thermal
      ? Number(run?.case.inputs.thickness) * 1000
      : (preview?.depth ?? 25);
  const data = assembly?.data,
    field = assembly?.field;
  const history = run?.result.volume?.history;
  const [instant, seek] = useState(() =>
    history ? history.frames.findIndex((f) => f.peak === history.maximum) : 0,
  );
  const frame = history?.frames[instant];
  const volume = useMemo(
    () =>
      (run?.result.volume ? atStep(run.result.volume, instant) : undefined) ??
      (parts && data && field
        ? draft(
            parts,
            field.profiles!,
            Number(data.height) / 1000,
            Number(data.width) / 1000,
          )
        : undefined),
    [run, parts, data, field, instant],
  );
  const [focus, locate] = useState<{ volume: Volume; cell: number } | null>(
    null,
  );
  const hotspot = focus && focus.volume === volume ? focus.cell : undefined;
  const peaks = useMemo(() => (volume ? sectionPeaks(volume) : []), [volume]);
  const panelFields = useMemo(
    () => (heat ? wedgeFields(heat) : grid ? triangleFields(grid) : []),
    [grid, heat],
  );
  const round = run && isCircular(run.case.solver) ? run : undefined;
  const fields = round
    ? round.result.curves.map((c) => ({ label: c.title }))
    : grid
      ? panelFields
      : (volume?.fields ?? run?.result.grids ?? []);
  const index = selection
    ? selection[0]
    : volume
      ? selected < -1 && !volume.surfaces?.length
        ? -1
        : selected
      : Math.max(0, selected);
  const model = useMemo(() => {
    if (round) return roundSolid(round, index, wire, open);
    if (parts && volume)
      return solidModel(
        volume,
        parts,
        index,
        gap,
        run ? cut : 100,
        wire,
        hotspot,
        magnification,
      );
    if (grid?.extrusion?.heat)
      return heatedPrism(grid, plane, panelFields[index], wire);
    if (grid?.extrusion) return prism(grid, wire, highlight);
    if (grid) return extrude(grid, depth / 1000, wire, index);
    return legacy(run!, step, index, wire);
  }, [
    round,
    highlight,
    plane,
    panelFields,
    open,
    parts,
    volume,
    grid,
    run,
    hotspot,
    magnification,
    index,
    gap,
    cut,
    depth,
    step,
    wire,
  ]);
  const { scale } = model;
  const cell = probe?.object === model.object ? probe.index : hotspot;
  const owner = cell != null ? volume?.parts[cell] : undefined;
  const selectedCurve = round
    ? circularCurve(round, round.result.curves[index])
    : undefined;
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
        {heat
          ? "3D heat flow"
          : solid
            ? "3D extrusion"
            : parts
              ? "3D assembly"
              : "3D view"}
        <div className="push">
          {(volume || fields.length > 0) && (
            <select
              aria-label="3D field"
              value={volume && index >= fields.length ? -1 : index}
              onChange={(e) => {
                locate(null);
                (selection ? selection[1] : choose)(Number(e.target.value));
              }}
            >
              {volume && <option value={-1}>Materials</option>}
              {!!volume?.surfaces?.length && (
                <>
                  <option value={-2}>Surface flux</option>
                  <option value={-3}>Surface temperature</option>
                </>
              )}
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
      {volume?.structure && (
        <div className="magnify">
          <label>
            Deformation
            <select
              aria-label="3D deformation scale"
              value={magnification}
              onChange={(e) => {
                locate(null);
                magnify(Number(e.target.value));
              }}
            >
              {[0, 1, 10, 50, 100, 250, 500, 1000].map((n) => (
                <option key={n} value={n}>
                  {n ? n + "×" : "Undeformed"}
                </option>
              ))}
            </select>
          </label>
          <span>Display only · STL uses original geometry</span>
        </div>
      )}
      <Viewport
        object={model.object}
        pick={(index) => {
          if (solid && heat) {
            const stride = solid.faces.length + 1;
            const id = index % stride;
            if (id < solid.faces.length) selectFace(id);
            inspect({
              index: Math.floor(index / stride),
              object: model.object,
            });
          } else if (solid) selectFace(index);
          else inspect({ index, object: model.object });
        }}
      />
      {history && (
        <Timeline
          history={history}
          step={instant}
          seek={seek}
          voltage={volume?.joule?.voltage}
        />
      )}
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
      {parts && volume && peaks.length > 0 && (
        <div className="peakPanel">
          <div>
            Hottest cell per section <span>Choose a section to locate it</span>
          </div>
          <div className="peakList">
            {peaks.map((id, i) => {
              const active = hotspot === id;
              const temp = volume.fields[0].values[id];
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={active}
                  aria-label={"Locate hottest cell in section " + (i + 1)}
                  onClick={() => {
                    choose(0);
                    magnify(0);
                    inspect(null);
                    locate(active ? null : { volume, cell: id });
                  }}
                >
                  <span>
                    {i + 1} · {parts[i].material}
                  </span>
                  <b>{fmt(display(temp, "K"), 5)} °C</b>
                  <span>
                    {fmt(
                      history && frame
                        ? history.nominal_watts[i] *
                            (volume.joule ? frame.factor ** 2 : frame.factor)
                        : (volume.joule?.section_power[i] ??
                            Number(parts[i].power ?? 0)),
                    )}{" "}
                    W generated
                  </span>
                </button>
              );
            })}
          </div>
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
      {grid && heat && (
        <WedgeStudy grid={grid} plane={plane} slice={setPlane} cell={cell} />
      )}
      {solid && <FaceInspector solid={solid} id={faceId} select={selectFace} />}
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
        {hotspot !== undefined && (
          <button
            className="outline"
            onClick={() => {
              locate(null);
              slice(100);
            }}
          >
            Show full assembly
          </button>
        )}
        {volume && run && hotspot === undefined && (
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
        {solid && (
          <span>
            Depth {fmt(depth)} mm · {solid.layers}{" "}
            {solid.layers === 1 ? "layer" : "layers"} ·{" "}
            {fmt((solid.depth * 1000) / solid.layers)} mm each
          </span>
        )}
        {grid && !grid.thermal && !solid && (
          <label>
            Depth
            <input
              aria-label="Extrusion depth"
              type="range"
              min="1"
              max="200"
              value={depth}
              onChange={(e) => preview?.thicken(Number(e.target.value))}
            />
            {depth} mm
          </label>
        )}
        {round && (
          <>
            <button aria-pressed={open} onClick={() => cutOpen(!open)}>
              Cutaway
            </button>
            <button
              className="outline"
              title="Export full circular geometry in millimetres"
              onClick={() => {
                reportFailure(
                  !saveSolid(roundSolid(round, index, false, false, true), -1),
                );
              }}
            >
              <Download />
              STL · mm
            </button>
          </>
        )}
        {round && roundFailed && (
          <div role="alert" className="warning">
            STL lost precision. Check the wall thickness and radii.
          </div>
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
      {cell != null && selectedCurve && (
        <div className="cellReadout">
          <b>
            {selectedCurve.x_label} {fmt(selectedCurve.x[cell])} mm
          </b>
          <span>
            {selectedCurve.title}{" "}
            {fmt(display(selectedCurve.y[cell], selectedCurve.y_unit))}{" "}
            {displayUnit(selectedCurve.y_unit)}
          </span>
        </div>
      )}
      {cell != null && volume && owner != null && (
        <div className="cellReadout">
          <b>Section {owner + 1}</b> · {parts![owner].profile} ·{" "}
          {parts![owner].material}
          <span>
            {volume.cells[cell]
              .map((j, d) => {
                const axis = [volume.x, volume.y, volume.z][d];
                return "XYZ"[d] + " " + fmt((axis[j] + axis[j + 1]) * 500);
              })
              .join(" · ")}{" "}
            mm
          </span>
          {volume.surfaces?.map((surface) => {
            const i = surface.cells.indexOf(cell);
            if (i === -1) return null;
            return (
              <span key={surface.face}>
                Face {surface.face} ·{" "}
                {fmt(display(surface.temperature[i], "K"))} °C ·{" "}
                {fmt(surface.flux[i])} W/m² out
              </span>
            );
          })}
          {volume.fields
            .filter(
              (_, i) =>
                i < 2 ||
                i === index ||
                (volume.structure &&
                  ["Von Mises", "Displacement", "Yield utilization"].includes(
                    volume.fields[i].label,
                  )) ||
                volume.fields[i].label === "Heat generation" ||
                volume.fields[i].label === "Joule heating",
            )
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
    const model = grid?.extrusion
      ? prism(grid, false, -1)
      : grid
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
