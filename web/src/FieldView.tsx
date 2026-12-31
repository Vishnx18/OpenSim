import {
  interpolateViridis,
  interpolateCividis,
  interpolateTurbo,
  interpolateRdBu,
} from "d3-scale-chromatic";
import { Deformation } from "./Deformation";
import { useRef, useEffect, useState, type KeyboardEvent } from "react";
import { Layers } from "lucide-react";
import {
  display,
  displayUnit,
  fmt,
  type ScalarGrid,
  type Displacement,
} from "./data";

const palettes = {
  Viridis: interpolateViridis,
  Cividis: interpolateCividis,
  Turbo: interpolateTurbo,
};
const diverging = (t: number) => interpolateRdBu(1 - t);

export function FieldView({
  fields,
  motion,
  width,
  height,
}: {
  fields: ScalarGrid[];
  motion?: Displacement | null;
  width: number;
  height: number;
}) {
  const [field, setField] = useState(0);
  const grid = fields[field];
  const canvas = useRef<HTMLCanvasElement>(null);
  const nx = grid.x.length,
    ny = grid.y.length;
  const [[i, j], probe] = useState([Math.floor(nx / 2), Math.floor(ny / 2)]);
  const [mesh, setMesh] = useState(!!motion);
  const [paletteName, setPalette] = useState<keyof typeof palettes>(
    motion ? "Viridis" : "Turbo",
  );
  const sequential = grid.unit === "K" || grid.label === "Von Mises";
  const palette = sequential ? palettes[paletteName] : diverging;
  const values = grid.values.flat();
  const limit = Math.max(...values.map(Math.abs));
  const min = sequential ? Math.min(...values) : -limit;
  const max = sequential ? Math.max(...values) : limit;
  const constant = max - min < 1e-9 * Math.max(1, limit);
  const unit =
    grid.unit === "Pa"
      ? "MPa"
      : grid.unit === "1"
        ? "µε"
        : displayUnit(grid.unit);
  const fieldColor = (v: number) =>
    palette(constant ? 0.5 : (v - min) / (max - min));
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    grid.values.forEach((line, row) =>
      line.forEach((v, column) => {
        ctx.fillStyle = palette(constant ? 0.5 : (v - min) / (max - min));
        ctx.fillRect(column, ny - 1 - row, 1, 1);
      }),
    );
  }, [grid, ny, palette, constant, min, max]);
  const move = (x: number, y: number) =>
    probe([Math.max(0, Math.min(nx - 1, x)), Math.max(0, Math.min(ny - 1, y))]);
  const ratio = Math.max(0.8, Math.min(2.6, width / height));
  const label = (v: number) =>
    fmt(
      grid.unit === "Pa"
        ? v / 1e6
        : grid.unit === "1"
          ? v * 1e6
          : display(v, grid.unit),
      5,
    );
  const readout = `x ${fmt(grid.x[i], 4)} m · y ${fmt(grid.y[j], 4)} m`;
  const description = `${grid.label} field. Use arrow keys to inspect cells. ${readout}, ${label(grid.values[j][i])} ${unit}`;
  const onKeyDown = (e: KeyboardEvent) => {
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
  };
  return (
    <section className="card field">
      <header>
        <Layers />
        {motion ? "Plane stress" : "Plate field"}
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
      {motion ? (
        <Deformation
          motion={motion}
          values={grid.values}
          color={fieldColor}
          mesh={mesh}
          selected={[i, j]}
          probe={probe}
          onKeyDown={onKeyDown}
          description={description}
        />
      ) : (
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
              aria-label={description}
              onPointerMove={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                move(
                  Math.floor((nx * (e.clientX - box.x)) / box.width),
                  ny - 1 - Math.floor((ny * (e.clientY - box.y)) / box.height),
                );
              }}
              onKeyDown={onKeyDown}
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
      )}
      <div className="legend">
        <span>
          {grid.label} ({unit}) · {nx} × {ny} cells
          {!motion && ratio !== width / height ? " · axes scaled" : ""}
        </span>
        {sequential && (
          <select
            className="palette"
            aria-label="Color palette"
            value={paletteName}
            onChange={(e) =>
              setPalette(e.target.value as keyof typeof palettes)
            }
          >
            {Object.keys(palettes).map((key) => (
              <option key={key}>{key}</option>
            ))}
          </select>
        )}
        <div
          className="gradient"
          style={{
            background: constant
              ? palette(0.5)
              : "linear-gradient(90deg," +
                Array.from({ length: 33 }, (_, k) => palette(k / 32)).join(
                  ",",
                ) +
                ")",
          }}
        />
        <div className="ticks">
          {(constant ? [0.5] : [0, 0.25, 0.5, 0.75, 1]).map((f) => (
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
