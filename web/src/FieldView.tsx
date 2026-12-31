import { useEffect, useRef, useState } from "react";
import { Layers } from "lucide-react";
import { display, displayUnit, fmt, type ScalarGrid } from "./data";

const heat = [
  "#16347d",
  "#1665ba",
  "#14b2d0",
  "#69d6b2",
  "#ffe467",
  "#ff8c35",
  "#cd312c",
];
const flux = ["#173f9e", "#3492de", "#f7f9fe", "#ff9954", "#b11e39"];
function color(stops: string[], value: number) {
  const t = (stops.length - 1) * Math.max(0, Math.min(1, value));
  const left = Math.min(Math.floor(t), stops.length - 2);
  const channel = (i: number, k: number) =>
    parseInt(stops[i].slice(k, k + 2), 16);
  return (
    "rgb(" +
    [1, 3, 5]
      .map((k) =>
        Math.round(
          channel(left, k) +
            (t - left) * (channel(left + 1, k) - channel(left, k)),
        ),
      )
      .join(",") +
    ")"
  );
}

export function FieldView({
  fields,
  width,
  height,
}: {
  fields: ScalarGrid[];
  width: number;
  height: number;
}) {
  const [field, setField] = useState(0);
  const grid = fields[field];
  const canvas = useRef<HTMLCanvasElement>(null);
  const nx = grid.x.length,
    ny = grid.y.length;
  const [[i, j], probe] = useState([Math.floor(nx / 2), Math.floor(ny / 2)]);
  const [mesh, setMesh] = useState(false);
  const sequential = grid.unit === "K",
    palette = sequential ? heat : flux;
  const values = grid.values.flat();
  const limit = Math.max(...values.map(Math.abs));
  const min = sequential ? Math.min(...values) : -limit;
  const max = sequential ? Math.max(...values) : limit;
  const constant = max - min < 1e-9 * Math.max(1, limit);
  const unit = displayUnit(grid.unit);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    grid.values.forEach((line, row) =>
      line.forEach((v, column) => {
        ctx.fillStyle = color(
          palette,
          constant ? 0.5 : (v - min) / (max - min),
        );
        ctx.fillRect(column, ny - 1 - row, 1, 1);
      }),
    );
  }, [grid, ny, palette, constant, min, max]);
  const move = (x: number, y: number) =>
    probe([Math.max(0, Math.min(nx - 1, x)), Math.max(0, Math.min(ny - 1, y))]);
  const ratio = Math.max(0.8, Math.min(2.6, width / height));
  const label = (v: number) => fmt(display(v, grid.unit), 5);
  const readout = `x ${fmt(grid.x[i], 4)} m · y ${fmt(grid.y[j], 4)} m`;
  return (
    <section className="card field">
      <header>
        <Layers />
        Plate field
        <select
          aria-label="Field quantity"
          className="push"
          value={field}
          onChange={(e) => setField(Number(e.target.value))}
        >
          {fields.map((g, k) => (
            <option key={g.label} value={k}>
              {g.label}
            </option>
          ))}
        </select>
        <button
          className="outline"
          aria-pressed={mesh}
          onClick={() => setMesh(!mesh)}
        >
          Mesh
        </button>
      </header>
      <div className="fieldBody">
        <div
          className="map"
          style={{ aspectRatio: ratio, width: `min(100%, ${ratio * 270}px)` }}
        >
          <canvas
            ref={canvas}
            width={nx}
            height={ny}
            tabIndex={0}
            role="img"
            aria-label={`${grid.label} field. Use arrow keys to inspect cells. ${readout}, ${label(grid.values[j][i])} ${unit}`}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              move(
                Math.floor((nx * (e.clientX - box.x)) / box.width),
                ny - 1 - Math.floor((ny * (e.clientY - box.y)) / box.height),
              );
            }}
            onKeyDown={(e) => {
              const delta: Record<string, number[]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, 1],
                ArrowDown: [0, -1],
              };
              if (delta[e.key]) {
                e.preventDefault();
                move(i + delta[e.key][0], j + delta[e.key][1]);
              }
            }}
          />
          {mesh && (
            <div
              className="gridOverlay"
              style={{ backgroundSize: `${100 / nx}% ${100 / ny}%` }}
            />
          )}
          <span
            className="target"
            style={{
              left: (100 * (i + 0.5)) / nx + "%",
              top: 100 * (1 - (j + 0.5) / ny) + "%",
            }}
          />
          {[0, 0.5, 1].map((f) => (
            <span
              key={"x" + f}
              className="xtick"
              style={{ left: f * 100 + "%" }}
            >
              {fmt(width * f, 4)}
            </span>
          ))}
          {[0, 0.5, 1].map((f) => (
            <span
              key={"y" + f}
              className="ytick"
              style={{ bottom: f * 100 + "%" }}
            >
              {fmt(height * f, 4)}
            </span>
          ))}
          <b className="xaxis">X (m)</b>
          <b className="yaxis">Y (m)</b>
        </div>
      </div>
      <div className="legend">
        <span>
          {grid.label} ({unit}) · {nx} × {ny} cells
          {ratio !== width / height ? " · axes scaled" : ""}
        </span>
        <div
          className="gradient"
          style={{
            background: constant
              ? color(palette, 0.5)
              : "linear-gradient(90deg," + palette.join(",") + ")",
          }}
        />
        <div className="ticks">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <span key={f}>{label(min + (max - min) * f)}</span>
          ))}
        </div>
      </div>
      <div className="probe" aria-live="polite">
        <span>{readout}</span>
        <strong>
          {label(grid.values[j][i])} {unit}
        </strong>
      </div>
    </section>
  );
}
