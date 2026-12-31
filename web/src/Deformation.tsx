import { useState, type KeyboardEvent } from "react";
import { fmt, type Displacement } from "./data";

export function Deformation({
  motion,
  values,
  color,
  mesh,
  selected,
  probe,
  onKeyDown,
  description,
}: {
  motion: Displacement;
  values: number[][];
  color: (value: number) => string;
  mesh: boolean;
  selected: [number, number];
  probe: (indices: [number, number]) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  description: string;
}) {
  const { x, y, ux, uy } = motion;
  const w = x.at(-1)!,
    h = y.at(-1)!;
  const peak = Math.max(...ux.flat().map(Math.abs), ...uy.flat().map(Math.abs));
  const span = Math.max(w, h);
  // Bound the magnification by the element slopes to avoid folding cells.
  let slope = 0;
  for (const field of [ux, uy]) {
    field.forEach((line, j) =>
      line.forEach((v, i) => {
        if (i)
          slope = Math.max(
            slope,
            Math.abs(v - line[i - 1]) / (x[i] - x[i - 1]),
          );
        if (j)
          slope = Math.max(
            slope,
            Math.abs(v - field[j - 1][i]) / (y[j] - y[j - 1]),
          );
      }),
    );
  }
  const max = peak
    ? Math.max(1, Math.floor(Math.min((0.14 * span) / peak, 0.45 / slope)))
    : 1;
  const [scale, setScale] = useState(max);
  const px = (i: number, j: number) => x[i] + scale * ux[j][i];
  const py = (i: number, j: number) => h - y[j] - scale * uy[j][i];
  const point = (i: number, j: number) => [px(i, j), py(i, j)].join(",");
  const [column, row] = selected;
  const center = (coord: typeof px) =>
    (coord(column, row) +
      coord(column + 1, row) +
      coord(column + 1, row + 1) +
      coord(column, row + 1)) /
    4;
  const margin = span * 0.17;
  return (
    <>
      <div className="deformation">
        <svg
          viewBox={[-margin, -margin, w + 2 * margin, h + 2 * margin].join(" ")}
          tabIndex={0}
          role="img"
          aria-label={
            description + " Displacement scaled " + fmt(scale) + " times."
          }
          onKeyDown={onKeyDown}
        >
          {values.map((line, j) => (
            <g key={j}>
              {line.map((v, i) => {
                const fill = color(v);
                return (
                  <polygon
                    key={i}
                    points={[
                      point(i, j),
                      point(i + 1, j),
                      point(i + 1, j + 1),
                      point(i, j + 1),
                    ].join(" ")}
                    fill={fill}
                    stroke={mesh ? "#14294c" : fill}
                    strokeOpacity={mesh ? 0.5 : 1}
                    strokeWidth={mesh ? 0.7 : 0.6}
                    vectorEffect="non-scaling-stroke"
                    onPointerMove={() => probe([i, j])}
                    onPointerDown={() => probe([i, j])}
                  />
                );
              })}
            </g>
          ))}
          <g pointerEvents="none">
            <rect
              width={w}
              height={h}
              stroke="#344b67"
              strokeWidth={span * 0.003}
              strokeDasharray={span * 0.012}
              fill="none"
            />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2={h}
              stroke="#223654"
              strokeWidth={span * 0.009}
            />
            <circle
              cx={center(px)}
              cy={center(py)}
              r={span * 0.011}
              fill="#14294c"
              stroke="#fff"
              strokeWidth={span * 0.004}
            />
          </g>
        </svg>
        <div className="shapeNote">
          Dashed outline · original {fmt(w)} × {fmt(h)} m
        </div>
      </div>
      <div className="deformControls">
        <label htmlFor="defScale">Deformation ×{fmt(scale, 4)}</label>
        <input
          aria-label="Deformation scale"
          id="defScale"
          type="range"
          min="0"
          max={max}
          step="any"
          value={scale}
          disabled={!peak}
          onChange={(e) => setScale(Number(e.target.value))}
        />
        <button className="outline" onClick={() => setScale(1)}>
          True scale
        </button>
      </div>
    </>
  );
}
