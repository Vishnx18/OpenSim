import { Dimensions, HeatExamples } from "./Extrusion";
import { Report } from "./Report";
import { Studies } from "./Studies";
import stressDemo from "../../docs/cases/bridge-stress.json";
import { historyCsv } from "./TimeStudy";
import bridgeDemo from "../../docs/cases/pulse-bridge.json";
import { JoulePanel } from "./JoulePanel";
import { SurfaceResults } from "./Cooling";
import { Interfaces } from "./Interfaces";
import { CircularWorkspace } from "./CircularView";
import { isCircular } from "./circular";
import { defaults } from "./Boundary";
import { Space, Spatial } from "./Spatial";
import { SketchView } from "./Sketch";
import { NetworkWorkspace } from "./Network";
import { Inputs } from "./Inputs";
import {
  Guide,
  Modal,
  Examples,
  Wizard,
  Library,
  fresh,
  save,
  list,
  iconFor,
  type Saved,
} from "./Library";
import { createRoot } from "react-dom/client";
import { useState, useEffect } from "react";
import {
  Activity,
  Undo2,
  Redo2,
  BookOpen,
  Box,
  Boxes,
  CircleCheck,
  ClipboardList,
  Download,
  Layers,
  PanelsTopLeft,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Thermometer,
  ArrowRight,
  ChevronDown,
  Plus,
  Pencil,
  FolderOpen,
  Grid2X2,
  TriangleAlert,
} from "lucide-react";
import {
  api,
  exportGeometry,
  drivenHeat,
  averagedHeat,
  isLinks,
  isParts,
  isEdges,
  isVertices,
  form,
  makeCase,
  fmt,
  display,
  displayUnit,
  download,
  csv,
  type Run,
  type Solver,
  type Data,
} from "./data";
import { Charts, Model } from "./Views";
import "@fontsource-variable/inter";
import "./style.css";

function Results({ s, run }: { s: Solver; run: Run }) {
  const good =
    run.verification.length > 0 &&
    run.verification.every((v) => v.error <= v.tolerance);
  return (
    <aside className="right">
      <section className="card results">
        <header>
          <Activity />
          Results
          <span className="badge push">
            <CircleCheck />
            Completed
          </span>
        </header>
        {!good && (
          <p className="warning" role="alert">
            Reference verification failed. Do not rely on these results.
          </p>
        )}
        <div className="metrics">
          {run.result.metrics.map((m, i) => (
            <div className="metric" key={m.label}>
              <div className={"symbol s" + i}>
                {s.discipline === "Heat transfer" ? (
                  i < 2 ? (
                    <Thermometer />
                  ) : (
                    <ArrowRight />
                  )
                ) : (
                  <Activity />
                )}
              </div>
              <div>
                <span>{m.label}</span>
                <strong>
                  {(s.id === "network" || s.id === "annulus") &&
                  m.unit === "m³/s" ? (
                    <>
                      {fmt(m.value * 60000)} <em>L/min</em>
                    </>
                  ) : (s.id === "elastic" ||
                      !!run.result.volume?.structure ||
                      isCircular(s.id)) &&
                    m.unit === "Pa" ? (
                    <>
                      {fmt(m.value / 1e6)} <em>MPa</em>
                    </>
                  ) : s.id === "extrude" && m.unit === "m³" ? (
                    <>
                      {fmt(m.value * 1e9, 9)} <em>mm³</em>
                    </>
                  ) : (s.id === "mesh" || s.id === "extrude") &&
                    m.unit === "m²" ? (
                    <>
                      {fmt(m.value * 1e6)} <em>mm²</em>
                    </>
                  ) : (s.id === "mesh" ||
                      s.id === "extrude" ||
                      s.id === "layerheat" ||
                      s.id === "elastic" ||
                      !!run.result.volume?.structure ||
                      isCircular(s.id)) &&
                    m.unit === "m" ? (
                    <>
                      {fmt(m.value * 1000)} <em>mm</em>
                    </>
                  ) : (
                    <>
                      {fmt(display(m.value, m.unit))}{" "}
                      {m.unit !== "1" && <em>{displayUnit(m.unit)}</em>}
                    </>
                  )}
                </strong>
              </div>
            </div>
          ))}
        </div>
        {run.result.warnings.map((w) => (
          <p className="warning" key={w}>
            <TriangleAlert />
            {w}
          </p>
        ))}
      </section>
      <section className="card details">
        <header>
          <ClipboardList />
          Run details
        </header>
        <dl>
          {Object.entries({
            Solver: run.method,
            Version: run.case.version,
            Runtime: fmt(run.elapsed_ms, 3) + " ms",
            ...Object.fromEntries(
              run.result.diagnostics.map((m) => [
                m.label,
                fmt(m.value, 3) + (m.unit === "1" ? "" : " " + m.unit),
              ]),
            ),
          }).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <details>
          <summary>
            <ShieldCheck />
            Verification
            <ChevronDown className="push" />
          </summary>
          <p>{good ? "Reference checks passed" : "Reference checks failed"}</p>
          {run.verification.map((v) => (
            <p key={v.reference}>
              {v.reference}
              <br />
              Error {fmt(v.error)} {v.unit} · limit {v.tolerance} {v.unit}
            </p>
          ))}
          <p>
            Input SHA-256
            <br />
            {run.fingerprint}
          </p>
          <p>
            Build {run.build} · {JSON.stringify(run.environment)}
            <br />
            Source SHA-256
            <br />
            {run.source_digest}
          </p>
        </details>
        <details>
          <summary>
            <BookOpen />
            Model assumptions
            <ChevronDown className="push" />
          </summary>
          <p>{run.theory.equations}</p>
          <p>{run.theory.assumptions}</p>
          <p>{run.theory.conventions}</p>
        </details>
      </section>
    </aside>
  );
}
function Brand() {
  return (
    <div className="brand">
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <path fill="#4187ff" d="M17 1 33 9 17 17 1 9Z" />
        <path fill="#89beff" d="m1 13 16 8 16-8v5l-16 8-16-8Z" />
        <path fill="#3675fb" d="m1 21 16 8 16-8v5l-16 8-16-8Z" />
      </svg>
      OpenSim
    </div>
  );
}
function App({ solvers, initial }: { solvers: Solver[]; initial: Saved }) {
  const [current, select] = useState(initial);
  const s = solvers.find((v) => v.id === current.item.solver)!;
  const [data, set] = useState(form(s, current.item.inputs)),
    [run, done] = useState<Run | undefined>(current.run),
    [error, fail] = useState(""),
    [busy, loading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [menu, toggle] = useState(false),
    [modal, show] = useState(""),
    [warning, warn] = useState("");
  const [collapsed, collapse] = useState(window.innerWidth <= 800);
  async function exportFile(result: Run, format: "vtu" | "dxf") {
    setExporting(true);
    warn("");
    try {
      await exportGeometry(result, format);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      setExporting(false);
    }
  }
  const [past, remember] = useState<Data[]>([]);
  const [future, forward] = useState<Data[]>([]);
  function edit(v: Data) {
    remember((old) => [...old.slice(-39), data]);
    forward([]);
    replaceInputs(v);
  }
  function moveEdit(undo: boolean) {
    const source = undo ? past : future;
    const item = source.at(-1);
    if (!item || busy) return;
    if (undo) {
      remember(source.slice(0, -1));
      forward([...future, data]);
    } else {
      forward(source.slice(0, -1));
      remember([...past, data]);
    }
    replaceInputs(item);
  }
  function replaceInputs(v: Data) {
    set(v);
    done(undefined);
    fail("");
    toggle(false);
  }
  async function solve(target: Saved) {
    loading(true);
    fail("");
    toggle(false);
    warn("");
    try {
      const result = await api<Run>("runs", target.item);
      const next = {
        ...target,
        item: result.case,
        run: result,
        updated: Date.now(),
      };
      done(result);
      select(next);
      try {
        await save(next);
      } catch {
        warn("Storage unavailable. Download this run before leaving.");
      }
    } catch (e) {
      done(undefined);
      fail((e as Error).message);
      collapse(false);
    } finally {
      loading(false);
    }
  }
  function open(target: Saved) {
    const solver = solvers.find((v) => v.id === target.item.solver);
    if (
      !solver ||
      solver.version !== target.item.version ||
      target.item.schema_version !== "1"
    ) {
      warn("Incompatible case. Export it from the library to migrate.");
      show("");
      return;
    }
    remember([]);
    forward([]);
    select(target);
    set(form(solver, target.item.inputs));
    done(target.run);
    show("");
    toggle(false);
    fail("");
    warn("");
    if (!target.run) void solve(target);
  }
  useEffect(() => {
    if (!initial.run) void solve(initial);
  }, []);
  function rename(name: string) {
    const next = { ...current, name };
    select(next);
    if (next.run) void save(next).catch(() => warn("Could not save new name."));
  }
  const launch = { solvers, start: open };
  const heatedSolid = s.id === "layerheat" || s.id === "wedgeheat";
  const prismCase = s.id === "extrude" || heatedSolid;
  const assemblies = solvers.filter((t) => t.fields.parts);
  function build(next: Solver, keep: boolean) {
    if (
      keep &&
      !(document.getElementById("inputs") as HTMLFormElement).reportValidity()
    )
      return;
    const values = form(next);
    if (keep) {
      for (const key of ["parts", "width", "height", "resolution"])
        values[key] = data[key];
    }
    open(
      fresh(next.name, makeCase(next, values, keep ? current.item.inputs : {})),
    );
  }
  return (
    <div
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
        if (
          !modal &&
          (e.ctrlKey || e.metaKey) &&
          !(e.target as Element).closest(
            "input,textarea,select,dialog,[contenteditable]",
          )
        ) {
          const key = e.key.toLowerCase();
          if (key === "z" || key === "y") {
            e.preventDefault();
            moveEdit(key === "z" && !e.shiftKey);
          }
        }
      }}
      onClick={(e) => {
        if (!(e.target as Element).closest(".exports")) toggle(false);
      }}
    >
      <nav>
        <Brand />
        <button className="current" onClick={() => window.scrollTo(0, 0)}>
          <PanelsTopLeft />
          Workspace
        </button>
        <button disabled={busy} onClick={() => show("Case library")}>
          <FolderOpen />
          Case library
        </button>
        <button disabled={busy} onClick={() => show("Examples")}>
          <Grid2X2 />
          Examples
        </button>
        {assemblies.length > 0 && (
          <button
            className="builderNav"
            disabled={busy}
            onClick={() => build(assemblies[0], false)}
          >
            <Box />
            3D builder
          </button>
        )}
        <span className="push online">
          <i />
          Local engine
        </span>
        <button className="guide" onClick={() => show("Guide")}>
          <BookOpen />
          Guide
        </button>
      </nav>
      <div className="bar">
        <div className="tile">{iconFor(s.id)}</div>
        <h1>{current.name}</h1>
        <button
          className="icon"
          aria-label="Rename case"
          disabled={busy}
          onClick={() => {
            const name = prompt("Case name", current.name)?.trim();
            if (name && name.length <= 72) rename(name);
            else if (name) warn("Use at most 72 characters.");
          }}
        >
          <Pencil />
        </button>
        <span className="crumb">{s.discipline}</span>
        <button
          className="push outline"
          disabled={busy}
          onClick={() => show("New case")}
        >
          <Plus />
          New case
        </button>
        <div className="exports">
          <button
            className="outline"
            disabled={!run || busy || exporting}
            onClick={() => toggle(!menu)}
            aria-expanded={menu}
          >
            <Download />
            {exporting ? "Exporting…" : "Export"}
            <ChevronDown />
          </button>
          {menu && run && (
            <div className="menu" onClick={() => toggle(false)}>
              <button onClick={() => download("case.json", run.case)}>
                Case JSON
              </button>
              <button onClick={() => download("run.json", run)}>
                Run manifest
              </button>
              <button onClick={() => window.print()}>Print / Save PDF</button>
              <button onClick={() => download("results.csv", csv(run))}>
                Results CSV
              </button>
              {run.result.volume?.history && (
                <button
                  onClick={() => download("history.csv", historyCsv(run))}
                >
                  Cell history CSV
                </button>
              )}
              {run.result.mesh && (
                <button onClick={() => void exportFile(run, "dxf")}>
                  DXF outline
                </button>
              )}
              {(!!run.result.grids?.length ||
                run.result.mesh ||
                run.result.volume) && (
                <button
                  title="Recompute this case for ParaView"
                  onClick={() => void exportFile(run, "vtu")}
                >
                  ParaView VTU
                </button>
              )}
            </div>
          )}
        </div>
        <button className="primary" form="inputs" disabled={busy}>
          <Play fill="currentColor" />
          {busy
            ? "Running…"
            : s.id === "extrude"
              ? "Build solid"
              : s.id === "mesh"
                ? "Generate mesh"
                : "Run simulation"}
        </button>
      </div>
      {warning && (
        <p role="alert" className="warning">
          {warning}
        </p>
      )}
      <main>
        <form
          className="card setup"
          id="inputs"
          onInvalid={() => collapse(false)}
          onSubmit={(e) => {
            e.preventDefault();
            try {
              void solve({
                ...current,
                item: makeCase(s, data, current.item.inputs),
              });
            } catch (e) {
              fail((e as Error).message);
            }
          }}
        >
          <header>
            <SlidersHorizontal />
            <button
              type="button"
              aria-expanded={!collapsed}
              className="disclosure"
              onClick={() => collapse(!collapsed)}
            >
              Model setup <ChevronDown />
            </button>
            <button
              type="button"
              disabled={!past.length || busy}
              className="push icon"
              aria-label="Undo edit"
              title="Undo edit"
              onClick={() => moveEdit(true)}
            >
              <Undo2 />
            </button>
            <button
              type="button"
              disabled={!future.length || busy}
              className="icon"
              aria-label="Redo edit"
              title="Redo edit"
              onClick={() => moveEdit(false)}
            >
              <Redo2 />
            </button>
            <button
              type="button"
              disabled={busy}
              className="icon"
              aria-label="Reset defaults"
              onClick={() => edit(form(s))}
            >
              <RotateCcw />
            </button>
          </header>
          <fieldset disabled={busy} hidden={collapsed} className="params">
            <div className="solver">
              <Layers />
              {s.name}
            </div>
            {s.id === "wedgeheat" && (
              <HeatExamples
                start={(name, inputs) =>
                  open(
                    fresh(name, {
                      schema_version: "1",
                      version: s.version,
                      solver: s.id,
                      units: "SI",
                      inputs,
                    }),
                  )
                }
              />
            )}
            {s.id === "elastic" && (
              <label className="loads">
                Load preset
                <select
                  aria-label="Load preset"
                  value=""
                  onChange={(e) => {
                    const changes =
                      e.target.value === "tension"
                        ? {
                            support: "Guided",
                            axial: 2500,
                            shear: 0,
                            moment: 0,
                          }
                        : e.target.value === "bending"
                          ? {
                              support: "Guided",
                              axial: 0,
                              shear: 0,
                              moment: -100,
                            }
                          : {
                              support: "Clamped",
                              axial: 0,
                              shear: -1000,
                              moment: 0,
                            };
                    edit({ ...data, ...changes });
                  }}
                >
                  <option value="" disabled>
                    Apply to this panel…
                  </option>
                  <option value="shear">Cantilever · −1 kN</option>
                  <option value="tension">Tension · 2.5 kN</option>
                  <option value="bending">Pure bending · −100 N·m</option>
                </select>
              </label>
            )}
            <Inputs s={s} data={data} edit={edit} />
            {s.id === "forced" && run && (
              <button
                type="button"
                className="outline tune"
                onClick={() => {
                  const tuned = {
                    ...data,
                    frequency: run.result.metrics[0].value,
                  };
                  edit(tuned);
                  void solve({
                    ...current,
                    item: makeCase(s, tuned, current.item.inputs),
                  });
                }}
              >
                Run at natural frequency
              </button>
            )}
          </fieldset>
        </form>
        {isParts(data.parts) ? (
          <>
            <div className="center assemblyCenter">
              <div className="analysisTabs">
                {assemblies.map((t) => (
                  <button
                    key={t.id}
                    disabled={busy || t === s}
                    aria-pressed={s === t}
                    title="Run a new case with these sections and default end conditions"
                    onClick={() => build(t, true)}
                  >
                    {t.id === "thermal3d"
                      ? "Heat flow"
                      : t.id === "electric3d"
                        ? "DC current"
                        : "Mass properties"}
                  </button>
                ))}
                {s.id === "thermal3d" && (
                  <button
                    disabled={busy}
                    title="Start a separate time study with a copper and Nichrome bridge"
                    onClick={() =>
                      open(
                        fresh("Heating pulse", {
                          schema_version: "1",
                          solver: s.id,
                          version: s.version,
                          units: "SI",
                          inputs: bridgeDemo.inputs as Data,
                        }),
                      )
                    }
                  >
                    Pulse demo
                  </button>
                )}
                {s.id === "thermal3d" && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      open(
                        fresh("Restrained bridge", {
                          schema_version: "1",
                          solver: s.id,
                          version: s.version,
                          units: "SI",
                          inputs: stressDemo.inputs as Data,
                        }),
                      )
                    }
                  >
                    Stress demo
                  </button>
                )}
                <button
                  disabled={busy}
                  title="Start a separate geometry case from a sketch"
                  onClick={() => {
                    const target = solvers.find((t) => t.id === "extrude")!;
                    open(fresh(target.example, makeCase(target, form(target))));
                  }}
                >
                  Sketch extrusion
                </button>
              </div>
              <Space
                key={
                  current.id +
                  (run?.result.volume?.history || run?.result.volume?.structure
                    ? run.fingerprint
                    : "")
                }
                run={run}
                assembly={{ data, field: s.fields.parts }}
              />
              {run?.result.volume && (
                <Studies
                  key={"study-" + run.fingerprint}
                  run={run}
                  field={s.fields.parts}
                  open={(r) => open(fresh("Study · " + r.label, r.item))}
                />
              )}
              {run?.result.volume?.joule && !run.result.volume.history && (
                <JoulePanel
                  info={run.result.volume.joule}
                  parts={data.parts}
                  thermal={s.id === "thermal3d"}
                  busy={busy}
                  transfer={() => {
                    if (s.id === "electric3d") {
                      const thermal = assemblies.find(
                        (t) => t.id === "thermal3d",
                      )!;
                      open(fresh("DC heating", drivenHeat(run.case, thermal)));
                    } else if (run.result.volume?.joule) {
                      open(
                        fresh(
                          "Section averages",
                          averagedHeat(
                            run.case,
                            run.result.volume.joule.section_power,
                          ),
                        ),
                      );
                    }
                  }}
                />
              )}
              {!!run?.result.volume?.surfaces?.length && (
                <SurfaceResults
                  surfaces={run.result.volume.surfaces}
                  count={data.parts.length}
                />
              )}
              {run?.result.volume && (
                <Interfaces
                  key={"contacts-" + run.fingerprint}
                  volume={run.result.volume}
                  parts={data.parts}
                />
              )}
              {run && <Charts key={run.fingerprint} run={run} />}
            </div>
            {run ? (
              <Results s={s} run={run} />
            ) : (
              <aside className="card sketchNote" role="status">
                <header>
                  <Layers />
                  Assembly results
                </header>
                <p className={error ? "warning" : ""}>
                  {error ||
                    (busy
                      ? "Solving the volume…"
                      : "Run the assembly to update results. Choose another analysis to start a new case with these sections.")}
                </p>
              </aside>
            )}
          </>
        ) : isVertices(data.vertices) ? (
          <>
            <div className="center">
              {s.id === "extrude" && run && (
                <button
                  className="outline heatTransfer"
                  disabled={busy}
                  onClick={() => {
                    const thermal = solvers.find((t) => t.id === "wedgeheat")!;
                    const item = makeCase(
                      thermal,
                      { ...form(thermal), ...data },
                      run.case.inputs,
                    );
                    open(fresh("Heat · " + current.name, item));
                  }}
                >
                  <Thermometer />
                  Apply 3D heat
                </button>
              )}
              {s.id === "extrude" && run && (
                <button
                  className="outline heatTransfer"
                  disabled={busy}
                  onClick={() => {
                    const target = solvers.find((t) => t.id === "layerheat")!;
                    const layers = Math.max(2, Number(data.layers));
                    open(
                      fresh(
                        "Layered · " + current.name,
                        makeCase(
                          target,
                          {
                            ...form(target),
                            ...data,
                            layers,
                            split: Math.floor(layers / 2),
                          },
                          run.case.inputs,
                        ),
                      ),
                    );
                  }}
                >
                  <Layers />
                  Split into two materials
                </button>
              )}
              {prismCase && (
                <Dimensions
                  thermal={heatedSolid}
                  key={JSON.stringify(data.vertices)}
                  vertices={data.vertices}
                  busy={busy}
                  update={(vertices) => edit({ ...data, vertices })}
                />
              )}
              {s.id === "mesh" && run && (
                <button
                  className="outline heatTransfer"
                  disabled={busy}
                  onClick={() => {
                    const heat = solvers.find((t) => t.id === "thermal2d")!;
                    if (!isVertices(data.vertices)) return;
                    const values = {
                      ...form(heat),
                      ...data,
                      edges: defaults(data.vertices),
                    };
                    open(
                      fresh(
                        "Heat · " + current.name,
                        makeCase(heat, values, current.item.inputs),
                      ),
                    );
                  }}
                >
                  <Thermometer /> Apply heat flow
                </button>
              )}
              <Spatial
                run={run}
                key={
                  prismCase && run ? current.id + run.fingerprint : current.id
                }
                extrude={
                  prismCase || busy
                    ? undefined
                    : (previewDepth) => {
                        const target = solvers.find((t) => t.id === "extrude")!;
                        const values: Data = {
                          ...form(target),
                          vertices: data.vertices,
                          levels: data.levels,
                          depth:
                            s.id === "thermal2d"
                              ? data.thickness
                              : previewDepth,
                        };
                        open(
                          fresh(
                            "Solid · " + current.name,
                            makeCase(target, values, current.item.inputs),
                          ),
                        );
                      }
                }
              >
                <SketchView
                  edges={isEdges(data.edges) ? data.edges : undefined}
                  setEdges={(edges) => edit({ ...data, edges })}
                  vertices={data.vertices}
                  update={(vertices) => edit({ ...data, vertices })}
                  mesh={run?.result.mesh}
                  busy={busy}
                />
              </Spatial>
            </div>
            {run ? (
              <Results s={s} run={run} />
            ) : (
              <aside className="card sketchNote" role="status">
                <header>
                  <Layers />
                  {s.id === "extrude"
                    ? "Solid geometry"
                    : s.id === "thermal2d" || heatedSolid
                      ? "Heat flow"
                      : "Mesh results"}
                </header>
                <p className={error ? "warning" : ""}>
                  {error ||
                    (busy
                      ? "Checking the mesh…"
                      : s.id === "extrude"
                        ? "Build solid to update the 3D view, face measurements and wedge mesh."
                        : s.id === "thermal2d" || heatedSolid
                          ? "Run the simulation to update temperatures and heat flux."
                          : "Generate the mesh to check the outline and view element quality.")}
                </p>
              </aside>
            )}
          </>
        ) : run ? (
          <>
            <div className="center" key={run.fingerprint}>
              {isCircular(s.id) ? (
                <CircularWorkspace run={run} />
              ) : run.result.network && isLinks(run.case.inputs.links) ? (
                <Spatial run={run}>
                  <NetworkWorkspace
                    run={run}
                    links={run.case.inputs.links}
                    result={run.result.network}
                  />
                </Spatial>
              ) : (
                <>
                  <Spatial run={run}>
                    <Model run={run} />
                  </Spatial>
                  <Charts run={run} />
                </>
              )}
            </div>
            <Results s={s} run={run} />
          </>
        ) : (
          <section className="empty card" role="status">
            <Boxes />
            {error ||
              (busy
                ? "Running simulation…"
                : "Run simulation to view the updated model and results.")}
          </section>
        )}
      </main>
      {run && <Report s={s} name={current.name} run={run} />}
      {modal && (
        <Modal title={modal} close={() => show("")}>
          {modal === "Guide" ? (
            <Guide />
          ) : modal === "Examples" ? (
            <Examples {...launch} />
          ) : modal === "New case" ? (
            <Wizard {...launch} />
          ) : (
            <Library
              open={open}
              newCase={() => show("New case")}
              activeId={current.id}
              update={rename}
            />
          )}
        </Modal>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
api<Solver[]>("solvers")
  .then(async (s) => {
    const rows = await list().catch(() => []);
    const initial =
      rows.find(
        (r) =>
          r.item.schema_version === "1" &&
          s.some((v) => v.id === r.item.solver && v.version === r.item.version),
      ) ?? fresh(s[0].example, makeCase(s[0], form(s[0])));
    root.render(<App solvers={s} initial={initial} />);
  })
  .catch(() =>
    root.render(
      <p role="alert">
        Cannot connect to the local engine. Restart the server and reload.
      </p>,
    ),
  );
