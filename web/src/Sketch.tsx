import { EdgeControls, edgeName } from "./Boundary";
import { panelRange, thermalPalette, triangleFields } from "./triangleFields";
import { memo, useMemo, useState } from "react";
import { Grid2X2, Plus, X, Triangle } from "lucide-react";
import { interpolateViridis } from "d3-scale-chromatic";
import {
  fmt,
  millimetres,
  display,
  displayUnit,
  type Boundary,
  type Mesh,
  type Vertex,
} from "./data";

type Editor = {
  vertices: Vertex[];
  update: (vertices: Vertex[], index?: number) => void;
};
const coords = (points: number[][]) => points.map(([x, y]) => ({ x, y }));
export function VertexInputs({
  vertices,
  example,
  update,
}: Editor & { example: Vertex[] }) {
  const templates: Record<string, Vertex[]> = {
    "L-bracket": example.map(millimetres),
    Rectangle: coords([
      [0, 0],
      [240, 0],
      [240, 160],
      [0, 160],
    ]),
    Taper: coords([
      [0, 0],
      [260, 50],
      [260, 110],
      [0, 160],
    ]),
    "U-channel": coords([
      [0, 0],
      [240, 0],
      [240, 180],
      [180, 180],
      [180, 60],
      [60, 60],
      [60, 180],
      [0, 180],
    ]),
  };
  const insert = (i: number) => {
    const a = vertices[i],
      b = vertices[(i + 1) % vertices.length];
    const middle = {
      x: (Number(a.x) + Number(b.x)) / 2,
      y: (Number(a.y) + Number(b.y)) / 2,
    };
    update([...vertices.slice(0, i + 1), middle, ...vertices.slice(i + 1)], i);
  };
  return (
    <div className="linkEditor vertices">
      <select
        aria-label="Outline preset"
        value=""
        onChange={(e) => update(templates[e.target.value])}
      >
        <option disabled value="">
          Replace outline…
        </option>
        {Object.keys(templates).map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <p>Enter vertices in order. The last edge closes automatically.</p>
      <div className="vertexRow linkNames">
        <span>#</span>
        <span>X (mm)</span>
        <span>Y (mm)</span>
      </div>
      {vertices.map((p, i) => (
        <div key={i} className="vertexRow">
          <b>{i + 1}</b>
          {(["x", "y"] as const).map((axis) => (
            <input
              key={axis}
              aria-label={"Vertex " + (i + 1) + " " + axis + " (mm)"}
              type="number"
              step="any"
              required
              min={-10000}
              max={10000}
              value={p[axis]}
              onChange={(e) =>
                update(
                  vertices.map((v, j) =>
                    i === j ? { ...v, [axis]: e.target.value } : v,
                  ),
                )
              }
            />
          ))}
          <button
            type="button"
            className="icon"
            aria-label={"Insert after vertex " + (i + 1)}
            title="Insert edge midpoint"
            disabled={vertices.length >= 24}
            onClick={() => insert(i)}
          >
            <Plus />
          </button>
          <button
            type="button"
            className="icon"
            aria-label={"Remove vertex " + (i + 1)}
            title="Remove vertex"
            disabled={vertices.length <= 3}
            onClick={() =>
              update(
                vertices.filter((_, j) => i !== j),
                i,
              )
            }
          >
            <X />
          </button>
        </div>
      ))}
    </div>
  );
}
type Point = { x: number; y: number };
const W = 660,
  H = 444;
function frame(points: Point[]) {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    ymin = Math.min(...ys),
    ymax = Math.max(...ys);
  const scale = Math.min(
    (W - 138) / Math.max(0.001, xmax - xmin),
    (H - 110) / Math.max(0.001, ymax - ymin),
  );
  return { scale, cx: (xmin + xmax) / 2, cy: (ymin + ymax) / 2 };
}
type Frame = ReturnType<typeof frame>;
function project({ scale, cx, cy }: Frame, { x, y }: Point) {
  return { x: W / 2 + 12 + (x - cx) * scale, y: H / 2 - 10 - (y - cy) * scale };
}
function gridValues(center: number, half: number, step: number) {
  const first = Math.ceil((center - half) / step),
    last = Math.floor((center + half) / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (i + first) * step);
}
function Rulers({ view }: { view: Frame }) {
  const { scale, cx, cy } = view;
  const base = 10 ** Math.floor(Math.log10(60 / scale));
  const step = base * ([1, 2, 5, 10].find((n) => n * base * scale >= 60) ?? 10);
  const xTicks = gridValues(cx, (W / 2 - 52) / scale, step);
  const yTicks = gridValues(cy, (H / 2 - 40) / scale, step);
  return (
    <g className="rulers" textAnchor="middle" aria-hidden="true">
      {xTicks.map((n) => {
        const x = project(view, { x: n, y: 0 }).x;
        return (
          <g key={n}>
            <line
              x1={x}
              x2={x}
              y1={13}
              y2={H - 33}
              className={n === 0 ? "origin" : ""}
            />
            <text x={x} y={H - 13}>
              {fmt(n, 10)}
            </text>
          </g>
        );
      })}
      {yTicks.map((n) => {
        const y = project(view, { x: 0, y: n }).y;
        return (
          <g key={n}>
            <line
              x1={51}
              x2={W - 17}
              y1={y}
              y2={y}
              className={n === 0 ? "origin" : ""}
            />
            <text x={44} y={y + 4} textAnchor="end">
              {fmt(n, 10)}
            </text>
          </g>
        );
      })}
      <text x={28} y={H - 13}>
        mm
      </text>
    </g>
  );
}
const color = (quality: number) => interpolateViridis(0.08 + 0.84 * quality);
const Elements = memo(function Elements({
  grid,
  view,
  select,
  colors,
}: {
  colors?: string[];
  grid: Mesh;
  view: Frame;
  select: (i: number) => void;
}) {
  const coordinates = grid.points.map(([x, y]) => {
    const p = project(view, { x: x * 1000, y: y * 1000 });
    return p.x + "," + p.y;
  });
  return (
    <g
      className="elements"
      stroke="#ffffff"
      strokeWidth={grid.triangles.length > 500 ? 0.55 : 1.35}
    >
      {grid.triangles.map((ids, i) => (
        <polygon
          key={i}
          points={ids.map((id) => coordinates[id]).join(" ")}
          fill={colors?.[i] ?? color(grid.quality[i])}
          onPointerEnter={() => select(i)}
          onClick={() => select(i)}
        />
      ))}
    </g>
  );
});
const FluxArrows = memo(function FluxArrows({
  grid,
  view,
  peak,
}: {
  grid: Mesh;
  view: Frame;
  peak: number;
}) {
  const centers: Point[] = [];
  return (
    <g className="fluxArrows" pointerEvents="none" aria-hidden="true">
      {grid.thermal?.flux.map(([qx, qy], i) => {
        if (Math.hypot(qx, qy) <= peak * 1e-9) return null;
        const [a, b, c] = grid.triangles[i].map((id) => grid.points[id]);
        const center = project(view, {
          x: (1000 * (a[0] + b[0] + c[0])) / 3,
          y: (1000 * (a[1] + b[1] + c[1])) / 3,
        });
        if (
          centers.some(
            (p) => (p.x - center.x) ** 2 + (p.y - center.y) ** 2 < 25 ** 2,
          )
        )
          return null;
        centers.push(center);
        const angle = (Math.atan2(-qy, qx) * 180) / Math.PI;
        return (
          <path
            key={i}
            transform={
              "translate(" +
              center.x +
              " " +
              center.y +
              ") rotate(" +
              angle +
              ")"
            }
            d="M-8 -1.7H1V-5L9 0 1 5V1.7H-8Z"
            fill="#132a46"
            stroke="#fff"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        );
      })}
    </g>
  );
});
function clamp(value: number) {
  return Math.min(10000, Math.max(-10000, value));
}
const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};
export function SketchView({
  vertices,
  update,
  mesh,
  busy,
  edges,
  setEdges,
}: Editor & {
  edges?: Boundary[];
  setEdges: (edges: Boundary[]) => void;
  mesh?: Mesh | null;
  busy: boolean;
}) {
  const [drag, hold] = useState<{
    index: number;
    view: Frame;
    pointer: number;
  } | null>(null);
  const [mode, show] = useState(edges ? "Temperature" : "Quality");
  const [selection, selectEdge] = useState(0);
  const selected = Math.min(selection, (edges?.length ?? 1) - 1);
  const fields = useMemo(() => (mesh ? triangleFields(mesh) : []), [mesh]);
  const field =
    mode === "Temperature"
      ? fields[0]
      : mode === "Flux"
        ? fields[1]
        : undefined;
  const range = useMemo(() => {
    if (!field) return undefined;
    const { min, max } = panelRange(field);
    return {
      min,
      max,
      colors: field.values.map((v) =>
        thermalPalette(max === min ? 0.5 : (v - min) / (max - min)),
      ),
    };
  }, [field]);
  const [probe, inspect] = useState(0);
  const points = useMemo(
    () =>
      vertices.map((p) => ({
        x: clamp(Number(p.x)),
        y: clamp(Number(p.y)),
      })),
    [vertices],
  );
  const view = useMemo(() => drag?.view ?? frame(points), [drag, points]);
  const projected = points.map((p) => project(view, p));
  const polygon = projected.map((p) => p.x + "," + p.y).join(" ");
  const grid = mode === "Outline" ? null : mesh;
  const index = grid ? Math.min(probe, grid.triangles.length - 1) : 0;
  function move(i: number, x: number, y: number) {
    update(
      vertices.map((p, j) => (i === j ? { x: clamp(x), y: clamp(y) } : p)),
    );
    inspect(0);
  }
  return (
    <section className="card sketch">
      <header>
        <Grid2X2 />
        {edges ? "Heat flow" : "Sketch & mesh"}
        <div className="push">
          {(edges
            ? ["Outline", "Temperature", "Flux", "Quality"]
            : ["Outline", "Quality"]
          ).map((name) => (
            <button
              key={name}
              aria-pressed={grid ? mode === name : name === "Outline"}
              disabled={name !== "Outline" && !mesh}
              onClick={() => show(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </header>
      {edges && (
        <EdgeControls
          edges={edges}
          selected={selected}
          choose={selectEdge}
          update={setEdges}
          busy={busy}
        />
      )}
      <svg
        className="canvas"
        viewBox={"0 0 " + W + " " + H}
        aria-label="Editable polygon in millimetres"
      >
        <Rulers view={view} />
        {grid && (
          <Elements
            grid={grid}
            view={view}
            select={inspect}
            colors={range?.colors}
          />
        )}
        {grid && (
          <polygon
            pointerEvents="none"
            points={grid.triangles[index]
              .map((id) => {
                const [x, y] = grid.points[id],
                  p = project(view, { x: x * 1000, y: y * 1000 });
                return p.x + "," + p.y;
              })
              .join(" ")}
            stroke="#172958"
            strokeWidth={2.5}
            fill="#ffffff45"
          />
        )}
        <polygon
          points={polygon}
          fill={grid ? "none" : "#2970e22b"}
          stroke="#15386a"
          strokeWidth={2.5}
          strokeLinejoin="round"
          pointerEvents="none"
        />
        {grid && mode === "Flux" && range && (
          <FluxArrows grid={grid} view={view} peak={range.max} />
        )}
        {edges?.map(({ kind, value, h }, i) => {
          const a = projected[i],
            b = projected[(i + 1) % edges.length];
          const label = edgeName(i, edges.length);
          const ink =
            kind === "Convection"
              ? "#00756f"
              : kind === "Temperature"
                ? "#c2410c"
                : kind === "Heat flux"
                  ? "#6d28d9"
                  : "#345277";
          const description =
            kind === "Insulated"
              ? kind
              : kind === "Convection"
                ? "Ambient " + value + " °C · h = " + h + " W/(m²·K)"
                : value + (kind === "Temperature" ? " °C" : " W/m²");
          const coords = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
          return (
            <g
              key={i}
              className="edgePick"
              role="button"
              tabIndex={0}
              aria-label={"Select " + label}
              aria-pressed={i === selected}
              onClick={() => selectEdge(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  selectEdge(i);
                }
              }}
            >
              <title>
                {label} · {description}
              </title>
              <line {...coords} stroke="transparent" strokeWidth={24} />
              <line
                {...coords}
                className="edgeHalo"
                stroke={i === selected ? "#3789ff" : "#fff"}
                strokeWidth={i === selected ? 11 : 6}
              />
              <line
                {...coords}
                stroke={ink}
                strokeWidth={4}
                strokeDasharray={kind === "Insulated" ? "7 4" : undefined}
              />
              {kind !== "Insulated" &&
                Math.hypot(b.x - a.x, b.y - a.y) > 75 && (
                  <g
                    transform={
                      "translate(" +
                      (a.x + b.x) / 2 +
                      " " +
                      (a.y + b.y) / 2 +
                      ")"
                    }
                  >
                    <rect
                      x={-39}
                      y={-12}
                      width={78}
                      height={24}
                      rx={6}
                      fill="white"
                      stroke={ink}
                    />
                    <text
                      y={4}
                      fontSize={12}
                      fontWeight={650}
                      textAnchor="middle"
                      fill={ink}
                    >
                      {kind === "Convection"
                        ? "Air " + fmt(Number(value), 3) + " °C"
                        : fmt(Number(value), 4) +
                          (kind === "Temperature" ? " °C" : " W/m²")}
                    </text>
                  </g>
                )}
            </g>
          );
        })}
        {projected.map(({ x, y }, i) => (
          <g key={i} transform={"translate(" + x + " " + y + ")"}>
            <circle
              className="handle"
              r={12}
              tabIndex={busy ? -1 : 0}
              aria-label={"Move vertex " + (i + 1)}
              role="button"
              onKeyDown={(e) => {
                if (busy || !arrows[e.key]) return;
                e.preventDefault();
                const [dx, dy] = arrows[e.key];
                move(i, points[i].x + dx, points[i].y + dy);
              }}
              onPointerDown={(e) => {
                if (busy || !e.isPrimary || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                hold({ index: i, view, pointer: e.pointerId });
              }}
              onPointerMove={(e) => {
                if (
                  busy ||
                  !drag ||
                  drag.index !== i ||
                  drag.pointer !== e.pointerId
                )
                  return;
                const transform =
                  e.currentTarget.ownerSVGElement?.getScreenCTM();
                if (!transform) return;
                const pos = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                  transform.inverse(),
                );
                move(
                  i,
                  Math.round(view.cx + (pos.x - W / 2 - 12) / view.scale),
                  Math.round(view.cy - (pos.y - H / 2 + 10) / view.scale),
                );
              }}
              onLostPointerCapture={() => hold(null)}
            >
              <title>
                Vertex {i + 1} · {points[i].x}, {points[i].y} mm
              </title>
            </circle>
            <text
              textAnchor="middle"
              y={4.6}
              pointerEvents="none"
              fontWeight={650}
              fontSize="13"
              fill="white"
            >
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
      <div className="meshSummary">
        {grid ? (
          <>
            {field && range ? (
              <div className="qualityScale">
                <span>
                  {field.label} ({displayUnit(field.unit)})
                </span>
                {fmt(display(range.min, field.unit), 4)}
                <i
                  style={{
                    background:
                      range.min === range.max
                        ? thermalPalette(0.5)
                        : "linear-gradient(90deg," +
                          Array.from({ length: 15 }, (_, i) =>
                            thermalPalette(i / 14),
                          ).join(",") +
                          ")",
                  }}
                />
                {fmt(display(range.max, field.unit), 4)}
              </div>
            ) : (
              <div className="qualityScale">
                <span>Quality</span>0{" "}
                <i
                  style={{
                    background:
                      "linear-gradient(90deg," +
                      Array.from({ length: 11 }, (_, i) => color(i / 10)).join(
                        ",",
                      ) +
                      ")",
                  }}
                />
                1
              </div>
            )}
            <div className="elementProbe">
              <Triangle />
              <label>
                Element{" "}
                <input
                  aria-label="Inspect element"
                  type="number"
                  min={1}
                  max={grid.triangles.length}
                  value={index + 1}
                  onChange={(e) =>
                    inspect(
                      Math.min(
                        grid.triangles.length - 1,
                        Math.max(0, Math.round(Number(e.target.value)) - 1),
                      ),
                    )
                  }
                />
              </label>
              <span>{fmt(grid.areas[index] * 1e6)} mm²</span>
              {field && grid.thermal ? (
                <>
                  <span>
                    {fmt(display(fields[0].values[index], "K"), 5)} °C
                  </span>
                  <span>
                    qₓ {fmt(grid.thermal.flux[index][0], 4)} · qᵧ{" "}
                    {fmt(grid.thermal.flux[index][1], 4)} W/m²
                  </span>
                </>
              ) : (
                <span>q = {fmt(grid.quality[index], 4)}</span>
              )}
            </div>
          </>
        ) : (
          <strong>{vertices.length} vertices · Closed outline</strong>
        )}
      </div>
      <p>
        Drag a numbered vertex or use the arrow keys for 1 mm steps. Enter
        precise coordinates in Model setup.
      </p>
      {grid && !edges && (
        <p>
          Point to a triangle to inspect it. Quality reaches 1 for an
          equilateral triangle. Refinement makes triangles smaller while
          preserving their shape.
        </p>
      )}
      {edges ? (
        <p className="meshFoot">
          {mode === "Flux"
            ? "Arrows show direction at sampled triangles. Color indicates flux magnitude."
            : mode === "Quality"
              ? "Quality approaches 1 for equilateral triangles."
              : "Temperature colors show triangle averages."}{" "}
          Point to a triangle for its values. Refine before interpreting peaks
          at corners.
        </p>
      ) : (
        <p className="meshFoot">Geometry only · DXF in mm · VTU in metres</p>
      )}
    </section>
  );
}
