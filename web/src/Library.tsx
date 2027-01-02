import { useEffect, useRef, useState, type ReactNode } from "react";
import { openDB } from "idb";
import {
  PanelsTopLeft,
  Search,
  Fan,
  Cylinder,
  CircleDot,
  Wind,
  RotateCw,
  Disc,
  Network,
  Pentagon,
  Box,
  Zap,
  Scale,
  Grid3X3,
  AudioWaveform,
  Waves,
  Timer,
  Activity,
  Copy,
  Download,
  Flame,
  FolderOpen,
  Orbit,
  Pencil,
  Plus,
  Ruler,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  api,
  download,
  form,
  makeCase,
  type Run,
  type Solver,
  type Case,
} from "./data";
import { Inputs } from "./Inputs";

export type Saved = {
  id: string;
  name: string;
  item: Case;
  run?: Run;
  updated: number;
};
export const iconFor = (id: string) =>
  ({
    heat: <Flame />,
    plate: <PanelsTopLeft />,
    elastic: <Grid3X3 />,
    beam: <Ruler />,
    transient: <Timer />,
    pipe: <Waves />,
    network: <Network />,
    mesh: <Pentagon />,
    extrude: <Box />,
    wedgeheat: <Flame />,
    layerheat: <Flame />,
    thermal2d: <Flame />,
    fin: <Fan />,
    insulation: <Cylinder />,
    torsion: <RotateCw />,
    cylinder: <CircleDot />,
    disk: <Disc />,
    annulus: <Wind />,
    thermal3d: <Box />,
    electric3d: <Zap />,
    mass3d: <Scale />,
    vibration: <Activity />,
    forced: <AudioWaveform />,
  })[id] ?? <Orbit />;
export const fresh = (name: string, item: Case): Saved => ({
  id: crypto.randomUUID(),
  name,
  item,
  updated: Date.now(),
});
const db = openDB("opensim-local", 1, {
  upgrade(storage) {
    storage.createObjectStore("cases", { keyPath: "id" });
  },
});
export async function save(c: Saved) {
  await (await db).put("cases", c);
}
export async function list(): Promise<Saved[]> {
  const cases: Saved[] = await (await db).getAll("cases");
  return cases.sort((a, b) => b.updated - a.updated);
}

export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const el = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    el.current?.showModal();
  }, []);
  return (
    <dialog ref={el} onCancel={close} aria-label={title}>
      <header>
        {title}
        <button className="push icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      <div className="modalbody">{children}</div>
    </dialog>
  );
}
export function Guide() {
  return (
    <>
      <h3>Run a simulation</h3>
      <p>
        Open an example or use New case. Edit the model setup and run again to
        update the plots. Focus a field for limits and defaults. The supplied
        material values are illustrative.
      </p>
      <h3>Build a 3D assembly</h3>
      <p>
        Choose 3D builder. Split a section in half, pick a shape and material
        for each part or set lengths in mm. All sections share width and height.
        Select Custom to enter properties. Each analysis tab starts a separate
        case with the same assembly and default end conditions.
      </p>
      <p>
        In DC current, run the assembly and select Joule heating in the 3D field
        menu. Use DC losses opens a separate heat case with both ends at 20 °C.
        Each run recalculates local heating at the chosen voltage. Use section
        averages creates an editable copy with uniform watts per section.
        Electrical contacts are ideal and the current is independent of
        temperature.
      </p>
      <p>
        Choose Examples → Extruded bracket or open a polygon and choose Extrude
        sketch. Resize the profile in millimetres or edit its vertices. Set
        depth, layers and end names in Model setup, then choose Build solid.
        Click a face or use Inspect face. DXF saves the planar outline, STL
        saves the exterior and VTU saves the layered wedge mesh.
      </p>
      <p>
        On a solid, choose Apply 3D heat to start a separate case. Enter the two
        fixed temperatures and the conductivity. Set the side film coefficient
        to zero for insulated edges. Use Slice depth to see the interior and
        Inspect face for full boundary powers. Positive means heat leaves the
        part.
      </p>
      <p>
        For heat flow, set a contact resistance between sections. Zero means
        ideal contact. Each split creates a new ideal join. Reordering keeps the
        settings at their numbered positions. Removing a middle section creates
        an ideal join between its neighbours. Inspect the contact map below the
        3D view to compare the two surfaces.
      </p>
      <p>
        To cool a part, choose a section and face direction in Surface cooling.
        Set its ambient temperature and heat transfer coefficient. Adding a film
        to an end replaces its fixed temperature. Side settings follow the part
        when you split or reorder it. Ledge settings apply only while the same
        neighbours touch. Remove any condition flagged as covered after a
        profile change. Positive convection power leaves the part.
      </p>
      <p>
        Run to inspect the volume fields. Drag to orbit, scroll to zoom and
        click faces to sample cells. Cutaway and Explode affect the view only.
        Choose the entire assembly or one section for STL in mm. If two profiles
        meet along a problematic edge, export the sections individually. VTU
        includes all volume cells in metres. Use 3D view on earlier examples for
        a spatial representation of their original equations.
      </p>
      <h3>Inspect and reproduce</h3>
      <p>
        Use the plot menu to change quantities. Hover or use arrow keys on a
        plot. JSON and CSV use SI, including absolute K. Run details include
        equations, sign conventions and live reference errors.
      </p>
      <h3>Inspect a field</h3>
      <p>
        Use the arrow keys on a map to probe cell centers. The structural view
        scales nodal motion for visibility. Select True scale for physical
        displacement. ParaView VTU recomputes your case and saves fields in SI.
        In ParaView, select Warp By Vector and displacement_m to deform the
        structural mesh.
      </p>
      <h3>Sketch an outline</h3>
      <p>
        Open the L-bracket, drag its vertices or enter coordinates in mm. Use +
        to insert a midpoint. Choose Generate mesh to test the polygon and
        inspect triangle quality. Export DXF for the outline in mm or ParaView
        VTU for triangles in metres. Use Apply heat flow to copy the outline
        into a new thermal case. Choose an edge to set its temperature,
        convection, insulation or inward heat flux. Run again to see the field.
        Splitting an edge copies its condition to both halves. Removing a vertex
        keeps the condition from the preceding edge. Replacing the outline
        resets all edges.
      </p>
      <h3>Cooling a sketched part</h3>
      <p>
        Choose Convection on a side. Set the ambient air temperature in °C and
        the heat transfer coefficient in W/(m²·K). Positive film power leaves
        the panel. A convection edge can anchor the temperature even without a
        fixed edge.
      </p>
      <h3>Circular sections</h3>
      <p>
        Search Examples for a shaft, cylinder, rotor, fin, insulation or annular
        flow. Change the section field to update the chart, then drag the
        station slider or point at the field. Select 3D view to inspect a
        cutaway. STL exports the whole part at actual size.
      </p>
      <h3>Local storage</h3>
      <p>
        Each successful run replaces the latest result in that browser case.
        Duplicate a saved case to compare alternatives. Unsaved edits are lost
        on switching. Export case JSON to reopen elsewhere. Run manifests are
        separate archival records.
      </p>
      <p>
        Educational models only. Check assumptions and units before drawing
        conclusions. No safety certification.
      </p>
    </>
  );
}
export function Library({
  open,
  newCase,
  activeId,
  update,
}: {
  open: (s: Saved) => void;
  newCase: () => void;
  activeId: string;
  update: (name: string) => void;
}) {
  const [rows, set] = useState<Saved[]>([]),
    [error, fail] = useState("");
  const refresh = () =>
    list()
      .then(set)
      .catch(() => fail("Cannot access browser storage."));
  useEffect(() => {
    void refresh();
  }, []);
  async function change(row: Saved, action: string) {
    try {
      if (action === "Delete") {
        if (!confirm("Delete " + row.name + " and its saved result?")) return;
        await (await db).delete("cases", row.id);
      } else if (action === "Rename") {
        const name = prompt("Case name", row.name)?.trim();
        if (!name) return;
        if (name.length > 72) throw Error("Use at most 72 characters.");
        await save({ ...row, name });
        if (activeId === row.id) update(name);
      } else
        await save({
          ...row,
          id: crypto.randomUUID(),
          name: row.name.slice(0, 65) + " copy",
          updated: Date.now(),
        });
      await refresh();
    } catch (e) {
      fail((e as Error).message);
    }
  }
  async function importFile(file: File) {
    try {
      if (file.size > 16384 || !file.name.toLowerCase().endsWith(".json"))
        throw Error("Choose a case .json up to 16 KiB.");
      const res = await fetch("/api/v1/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: file,
      });
      const value = await res.json();
      if (!res.ok) throw Error(value.detail);
      const item = fresh(
        file.name.slice(0, -5).slice(0, 72) || "Imported case",
        value,
      );
      await save(item);
      open(item);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className="actions">
        <button className="primary" onClick={newCase}>
          <Plus />
          New case
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept=".json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importFile(file);
            e.target.value = "";
          }}
        />
        <button className="outline" onClick={() => input.current?.click()}>
          <Upload />
          Import case
        </button>
      </div>
      <p>Saved in this browser. Open a case to replace any unsaved edits.</p>
      {error && <p role="alert">{error}</p>}
      {!rows.length && <p>No saved cases yet.</p>}
      {rows.map((r) => (
        <div className="row" key={r.id}>
          <button className="caseName" onClick={() => open(r)}>
            <FolderOpen />
            {r.name}
          </button>
          <button
            className="icon"
            aria-label={"Export " + r.name}
            onClick={() => download("case.json", r.item)}
          >
            <Download />
          </button>
          {["Rename", "Duplicate", "Delete"].map((a, i) => (
            <button
              className="icon"
              disabled={i === 2 && r.id === activeId}
              key={a}
              aria-label={a + " " + r.name}
              onClick={() => void change(r, a)}
            >
              {[<Pencil />, <Copy />, <Trash2 />][i]}
            </button>
          ))}
        </div>
      ))}
      <p>Switch to another case before deleting the current one.</p>
    </>
  );
}

type Launch = { solvers: Solver[]; start: (c: Saved) => void };
export function Examples({ solvers, start }: Launch) {
  const [term, search] = useState("");
  const [category, filter] = useState("");
  const visible = solvers.filter(
    (s) =>
      (!category || s.discipline === category) &&
      [s.id, s.name, s.example, s.method, s.discipline]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  return (
    <>
      <div className="catalogTools">
        <label>
          <Search />
          <input
            type="search"
            aria-label="Search examples"
            placeholder="Search examples or solvers"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter discipline"
          value={category}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All disciplines</option>
          {[...new Set(solvers.map((s) => s.discipline))].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>
      <p aria-live="polite">
        {visible.length} of {solvers.length} examples · Select a model to run it
        locally.
      </p>
      {!visible.length && (
        <button
          className="outline"
          onClick={() => {
            search("");
            filter("");
          }}
        >
          Clear filters
        </button>
      )}
      {visible.map((s) => (
        <button
          className="example"
          key={s.id}
          onClick={() => start(fresh(s.example, makeCase(s, form(s))))}
        >
          <div className="tile">{iconFor(s.id)}</div>
          <div>
            {s.example}
            <p>
              {s.name} · {s.method}
            </p>
          </div>
        </button>
      ))}
    </>
  );
}

export function Wizard({ solvers, start }: Launch) {
  const [s, pick] = useState(solvers[0]),
    [step, go] = useState(0),
    [data, edit] = useState(form(s)),
    [name, rename] = useState("New simulation");
  const [error, fail] = useState("");
  const groups = [...new Set(Object.values(s.fields).map((f) => f.group))].sort(
    (a, b) => Number(b === "Time study") - Number(a === "Time study"),
  );
  const pages = [
    "Discipline",
    "Solver",
    ...groups,
    ...(groups.includes("Solver settings") ? [] : ["Solver settings"]),
    "Review",
  ];
  const current = pages[step];
  const choose = (solver: Solver) => {
    pick(solver);
    edit(form(solver));
  };
  const options = solvers.filter((x) => x.discipline === s.discipline);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        fail("");
        if (step < pages.length - 1) {
          try {
            if (pages[step + 1] === "Review") makeCase(s, data);
          } catch (e) {
            fail((e as Error).message);
            return;
          }
          go(step + 1);
          return;
        }
        try {
          const item = await api<Case>("validate", makeCase(s, data));
          start(fresh(name.trim(), item));
        } catch (e) {
          fail((e as Error).message);
        }
      }}
    >
      <p>
        Step {step + 1} of {pages.length}
      </p>
      {step === 0 && (
        <>
          <label>
            Case name
            <input
              className="text"
              required
              pattern=".*\S.*"
              maxLength={72}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <label>
            Discipline
            <select
              value={s.discipline}
              onChange={(e) =>
                choose(solvers.find((x) => x.discipline === e.target.value)!)
              }
            >
              {[...new Set(solvers.map((x) => x.discipline))].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {step === 1 && (
        <>
          <label>
            Solver
            <select
              value={s.id}
              onChange={(e) =>
                choose(options.find((x) => x.id === e.target.value)!)
              }
            >
              {options.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <p>{s.assumptions}</p>
        </>
      )}
      {groups.includes(current) && (
        <Inputs s={s} data={data} edit={edit} group={current} />
      )}
      {current === "Solver settings" && (
        <p>
          {s.method} · v{s.version}. {s.conventions}
        </p>
      )}
      {current === "Review" && (
        <>
          <h3>Review · {name}</h3>
          <p>{s.name}</p>
          <pre>{JSON.stringify(makeCase(s, data), null, 2)}</pre>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button
          type="button"
          disabled={!step}
          onClick={() => {
            fail("");
            go(step - 1);
          }}
        >
          Back
        </button>
        <button className="primary push">
          {current === "Review" ? "Run case" : "Next"}
        </button>
      </div>
    </form>
  );
}
