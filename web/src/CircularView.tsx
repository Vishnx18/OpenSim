import { useState } from "react";
import { CircleDot, Ruler } from "lucide-react";
import { type Run, fmt, display, displayUnit } from "./data";
import { thermalPalette } from "./triangleFields";
import { type Selection, circularCurve, dimensions } from "./circular";
import { Spatial } from "./Spatial";
import { Charts } from "./Views";

export function CircularWorkspace({ run }: { run: Run }) {
  const selection = useState(0);
  return (
    <>
      <Spatial run={run} selection={selection}>
        <CircularView run={run} selection={selection} />
      </Spatial>
      <Charts run={run} selection={selection} />
    </>
  );
}
function CircularView({
  run,
  selection: [field, setField],
}: {
  run: Run;
  selection: Selection;
}) {
  const [sample, probe] = useState(50);
  const { a, b, length } = dimensions(run);
  const c = circularCurve(run, run.result.curves[field]);
  const radial = c.x_label === "Radius";
  const lo = Math.min(...c.y),
    hi = Math.max(...c.y);
  const ink = (v: number) =>
    thermalPalette(hi === lo ? 0.5 : (v - lo) / (hi - lo));
  const radius = 123,
    bore = (radius * a) / b;
  const unit = displayUnit(c.y_unit);
  const n = c.y.length - 1;
  const yValue = (y: number) => fmt(display(y, c.y_unit), 5) + " " + unit;
  const mark = radial ? bore + ((radius - bore) * sample) / n : 0;
  const u = 48 + (sample / n) * 504;
  const h = Math.min(90, Math.max(26, (504 * b) / length));
  const caption =
    run.case.solver === "annulus"
      ? "Fluid cross-section"
      : radial
        ? "Radial section"
        : "Axial section";
  return (
    <section className="card circular">
      <header>
        <CircleDot />
        {caption}
        <select
          className="push"
          aria-label="Section field"
          value={field}
          onChange={(e) => setField(Number(e.target.value))}
        >
          {run.result.curves.map((v, i) => (
            <option key={i} value={i}>
              {v.title}
            </option>
          ))}
        </select>
      </header>
      <svg
        viewBox="0 0 600 304"
        aria-label={c.title + " section"}
        onPointerMove={(e) => {
          const matrix = e.currentTarget.getScreenCTM();
          if (!matrix) return;
          const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            matrix.inverse(),
          );
          const position = radial
            ? (Math.hypot(x - 300, y - 148) - bore) / (radius - bore)
            : (x - 48) / 504;
          if (position >= 0 && position <= 1) probe(Math.round(position * n));
        }}
      >
        <defs>
          <pattern
            id="section-grid"
            width={20}
            height={20}
            patternUnits="userSpaceOnUse"
          >
            <circle cx={2} cy={2} r={1} fill="#cfdcec" />
          </pattern>
          <linearGradient id="axial-band">
            {c.y.map((v, i) => (
              <stop offset={i / n} stopColor={ink(v)} key={i} />
            ))}
          </linearGradient>
        </defs>
        <rect width={600} height={304} fill="url(#section-grid)" />
        {radial ? (
          <g transform="translate(300 148)">
            {c.y
              .slice()
              .reverse()
              .map((v, i) => (
                <circle
                  key={i}
                  r={radius - (i * (radius - bore)) / n}
                  fill={ink(v)}
                />
              ))}
            <circle r={radius} fill="none" stroke="#162f50" />
            {a > 0 && <circle r={bore} fill="#f7faff" stroke="#162f50" />}
            <path d="M-8 0H8M0 -8V8" stroke="#263e5f" />
            <circle
              r={mark}
              fill="none"
              stroke="white"
              strokeWidth={2}
              strokeDasharray="4 4"
            />
            <path d={"M0 0H" + mark} stroke="#0c2442" strokeWidth={1.6} />
            <circle
              cx={mark}
              cy={0}
              r={5}
              fill="#122546"
              stroke="white"
              strokeWidth={2}
            />
            <g stroke="#547194" fill="none">
              <path d="M-87 -87L-127 -119H-245" />
              {a > 0 && (
                <path
                  d={
                    "M" + -bore * 0.707 + " " + bore * 0.707 + "L-137 103H-245"
                  }
                />
              )}
            </g>
            <g fill="#314b69" fontSize="14" fontWeight={600}>
              <text x={-245} y={-128}>
                Outer {fmt(b * 1000, 4)} mm
              </text>
              {a > 0 && (
                <text x={-245} y={123}>
                  Inner {fmt(a * 1000, 4)} mm
                </text>
              )}
            </g>
          </g>
        ) : (
          <>
            <rect
              x={48}
              y={148 - h}
              width={504}
              height={2 * h}
              fill="url(#axial-band)"
              stroke="#243c5e"
            />
            {a > 0 && (
              <rect
                x={48}
                y={148 - (h * a) / b}
                width={504}
                height={(2 * h * a) / b}
                fill="#f7faff"
                stroke="#526987"
              />
            )}
            <path d="M32 148H568" stroke="#1e355d" strokeDasharray="5 4" />
            <path
              d={"M" + u + " " + (148 - h - 12) + "v" + (2 * h + 24)}
              stroke="white"
              strokeWidth={4}
            />
            <path
              d={"M" + u + " " + (148 - h - 12) + "v" + (2 * h + 24)}
              stroke="#122546"
              strokeWidth={1.6}
            />
            <circle
              cx={u}
              cy={148 - h}
              r={5}
              fill="#122546"
              stroke="white"
              strokeWidth={2}
            />
            <g fill="#314b69" fontSize="15" fontWeight={600}>
              <text x={48} y={41}>
                {run.case.solver === "fin" ? "Base" : "Fixed end"}
              </text>
              <text x={552} y={41} textAnchor="end">
                {run.case.solver === "fin" ? "Tip" : "Torque end"}
              </text>
              <text x={300} y={282} textAnchor="middle">
                {fmt(length * 1000)} mm span · schematic
              </text>
            </g>
          </>
        )}
      </svg>
      <div className="viewLegend">
        {c.title} ({unit})<b>{fmt(display(lo, c.y_unit), 4)}</b>
        <i
          style={{
            background:
              hi === lo
                ? ink(lo)
                : "linear-gradient(90deg," +
                  Array.from({ length: 15 }, (_, i) =>
                    thermalPalette(i / 14),
                  ).join(",") +
                  ")",
          }}
        />
        <b>{fmt(display(hi, c.y_unit), 4)}</b>
      </div>
      <div className="roundProbe">
        <span>
          <Ruler /> {c.x_label} {fmt(c.x[sample], 5)} mm
        </span>
        <input
          type="range"
          min="0"
          max={n}
          value={sample}
          aria-label="Probe station"
          onChange={(e) => probe(Number(e.target.value))}
        />
        <strong>{yValue(c.y[sample])}</strong>
      </div>
    </section>
  );
}
