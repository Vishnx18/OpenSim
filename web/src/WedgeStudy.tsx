import { fmt, type Mesh } from "./data";

export function WedgeStudy({
  grid,
  plane,
  slice,
  cell,
}: {
  grid: Mesh;
  plane: number;
  slice: (p: number) => void;
  cell?: number;
}) {
  const solid = grid.extrusion!;
  const heat = solid.heat!;
  const steps = solid.layers;
  const t = heat.plane_mean;
  const low = Math.min(...t),
    high = Math.max(...t);
  const x = (i: number) => 5 + (290 * i) / steps;
  const y = (v: number) =>
    high - low < 1e-9 ? 29 : 53 - (48 * (v - low)) / (high - low);
  const line = t.map((v, i) => x(i) + "," + y(v)).join(" ");
  const degrees = (v: number) => fmt(v - 273.15, 5) + " °C";
  const dz = (solid.depth * 1000) / steps;
  const layer = cell == null ? 0 : Math.floor(cell / grid.triangles.length);
  const mean =
    cell == null
      ? null
      : grid.triangles[cell % grid.triangles.length].reduce((sum, i) => {
          const j = layer * grid.points.length + i;
          return (
            sum + heat.temperature[j] + heat.temperature[j + grid.points.length]
          );
        }, 0) / 6;
  return (
    <div className="wedgeStudy">
      <div className="sliceControls">
        <label htmlFor="cutDepth">
          Slice at Z <b>{fmt(plane * dz)} mm</b>
        </label>
        <input
          aria-label="Slice depth"
          id="cutDepth"
          type="range"
          min={1}
          max={steps}
          step={1}
          value={plane}
          disabled={steps === 1}
          onChange={(e) => slice(Number(e.target.value))}
        />
        <span>
          Layer {plane} / {steps}
        </span>
        {heat.split != null && (
          <button type="button" onClick={() => slice(heat.split!)}>
            Interface
          </button>
        )}
        {steps > 1 && (
          <button type="button" onClick={() => slice(Math.ceil(steps / 2))}>
            {steps % 2 ? "Middle layer" : "Midplane"}
          </button>
        )}
        <button type="button" onClick={() => slice(steps)}>
          Full depth
        </button>
      </div>
      <div className="depthPlot">
        <div>
          <svg
            viewBox="0 0 300 58"
            role="img"
            aria-label="Cross-section mean temperature from base to cap"
          >
            <polygon points={"5,58 " + line + " 295,58"} fill="#dcf3f0" />
            <polyline
              points={line}
              stroke="#097b77"
              strokeWidth="2.3"
              fill="none"
            />
            <line
              x1={x(plane)}
              x2={x(plane)}
              y1="0"
              y2="58"
              stroke="#0b5b62"
              strokeDasharray="3 3"
            />
            <circle cx={x(plane)} cy={y(t[plane])} r="4" fill="#0b5b62" />
          </svg>
          <div>
            <span>0 mm · {degrees(t[0])}</span>
            <span>
              {fmt(steps * dz)} mm · {degrees(t[steps])}
            </span>
          </div>
        </div>
        <span>
          Slice mean<b>{degrees(t[plane])}</b>
        </span>
        <span>
          Power along +Z<b>{fmt(heat.through[plane - 1])} W</b>at{" "}
          {fmt((plane - 0.5) * dz)} mm
        </span>
      </div>
      {cell != null && mean != null && (
        <div className="cellReadout" role="status">
          <b>
            Wedge {cell + 1} · layer {layer + 1}
          </b>
          <span>Mean {degrees(mean)}</span>
          <span>
            Flux XYZ · {heat.flux[cell].map((v) => fmt(v, 5)).join(", ")} W/m²
          </span>
        </div>
      )}
    </div>
  );
}
