import { useState } from "react";
import { Network, Plus, X } from "lucide-react";
import { fmt, type Link, type Hydraulics, type Run } from "./data";
import { Charts } from "./Views";

const labels = ["S", "A", "B", "C", "D", "T"];
function samePair(a: Link, b: Link) {
  return (
    (a.start === b.start && a.end === b.end) ||
    (a.start === b.end && a.end === b.start)
  );
}

export function LinkInputs({
  links,
  example,
  update,
}: {
  links: Link[];
  example: Link[];
  update: (next: Link[]) => void;
}) {
  const pipe = (start: string, end: string, length: number): Link => ({
    start,
    end,
    length,
    diameter: 20,
  });
  const templates: Record<string, Link[]> = {
    "Water bridge": example.map((e) => ({
      ...e,
      diameter: Number(e.diameter) * 1000,
    })),
    Series: [pipe("S", "A", 10), pipe("A", "T", 20)],
    Parallel: [pipe("S", "T", 10), pipe("S", "T", 20)],
    "Split flow": [pipe("S", "A", 10), pipe("A", "T", 10), pipe("A", "T", 20)],
  };
  return (
    <div className="linkEditor">
      <select
        aria-label="Network layout"
        value=""
        onChange={(e) => update(templates[e.target.value])}
      >
        <option value="" disabled>
          Replace pipe layout…
        </option>
        {Object.keys(templates).map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <p>
        S supplies pressure. T is the outlet at 0 Pa. Use A–D for junctions.
      </p>
      <div className="linkLine linkNames">
        <span>#</span>
        <span>From</span>
        <span>To</span>
        <span>m</span>
        <span>Ø mm</span>
      </div>
      {links.map((link, i) => {
        const change = (patch: Partial<Link>) =>
          update(
            links.map((item, j) => (j === i ? { ...item, ...patch } : item)),
          );
        return (
          <div className="linkLine" key={i}>
            <b>{i + 1}</b>
            {(["start", "end"] as const).map((key) => (
              <select
                key={key}
                aria-label={`Pipe ${i + 1} ${key}`}
                value={link[key]}
                onChange={(e) => change({ [key]: e.target.value })}
              >
                {labels.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            ))}
            {(["length", "diameter"] as const).map((key) => {
              const length = key === "length";
              const hint = length
                ? "Length · 0.5–5,000 m"
                : "Inner diameter · 5–500 mm";
              return (
                <input
                  key={key}
                  type="number"
                  step="any"
                  required
                  min={length ? 0.5 : 5}
                  max={length ? 5000 : 500}
                  aria-label={`Pipe ${i + 1} ${key} (${length ? "m" : "mm"})`}
                  title={hint}
                  value={link[key]}
                  onChange={(e) => change({ [key]: e.target.value })}
                />
              );
            })}
            <button
              type="button"
              aria-label={"Remove pipe " + (i + 1)}
              disabled={links.length === 1}
              onClick={() => update(links.filter((_, j) => j !== i))}
            >
              <X />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="outline"
        disabled={links.length >= 10}
        onClick={() => update([...links, pipe("S", "T", 10)])}
      >
        <Plus />
        Add pipe · {links.length}/10
      </button>
    </div>
  );
}

type Point = [number, number];
function diagram(links: Link[], pressures: Record<string, number>) {
  const inner = Object.keys(pressures)
    .filter((n) => n !== "S" && n !== "T")
    .sort((a, b) => pressures[b] - pressures[a]);
  const pos: Record<string, Point> = { S: [68, 165], T: [612, 165] };
  const slots: Point[][] = [
    [],
    [[340, 165]],
    [
      [340, 53],
      [340, 277],
    ],
    [
      [224, 74],
      [340, 266],
      [456, 74],
    ],
    [
      [230, 67],
      [230, 263],
      [450, 67],
      [450, 263],
    ],
  ];
  inner.forEach((id, i) => (pos[id] = slots[inner.length][i]));
  const occupied: Point[] = [];
  const edges = links.map((link, i) => {
    const [x, y] = pos[link.start],
      [a, b] = pos[link.end];
    const siblings = links.flatMap((other, j) =>
      samePair(link, other) ? [j] : [],
    );
    const dx = a - x,
      dy = b - y;
    const length = Math.hypot(dx, dy);
    const offset = siblings.indexOf(i) - (siblings.length - 1) / 2;
    const gap = Math.max(
      34,
      Math.min(84, 240 / Math.max(1, siblings.length - 1)),
    );
    const sign = dx > 0 || (dx === 0 && dy > 0) ? 1 : -1;
    // Bend paths around nodes and previously placed pipe numbers, including reversed duplicates.
    const mid = (bend: number): Point => [
      (x + a) / 2 - (bend * dy) / length,
      (y + b) / 2 + (bend * dx) / length,
    ];
    let bend = offset * gap * sign;
    for (let k = 0; k <= 24; k++) {
      bend = (offset * gap + (k % 2 ? 1 : -1) * 34 * Math.ceil(k / 2)) * sign;
      const [px, py] = mid(bend);
      if (
        Object.values(pos).some(
          ([u, v]) => Math.abs(px - u) < 66 && Math.abs(py - v) < 48,
        )
      )
        continue;
      if (occupied.every(([u, v]) => Math.hypot(px - u, py - v) >= 33)) break;
    }
    occupied.push(mid(bend));
    const cx = (x + a) / 2 - (2 * bend * dy) / length,
      cy = (y + b) / 2 + (2 * bend * dx) / length;
    const point = (t: number): Point => [
      (1 - t) ** 2 * x + 2 * t * (1 - t) * cx + t * t * a,
      (1 - t) ** 2 * y + 2 * t * (1 - t) * cy + t * t * b,
    ];
    return { path: `M${x} ${y}Q${cx} ${cy} ${a} ${b}`, point };
  });
  const samples = edges.flatMap(({ point }) =>
    Array.from({ length: 21 }, (_, k) => point(k / 20)),
  );
  const xs = samples.map(([x]) => x),
    ys = samples.map(([, y]) => y);
  const left = Math.min(0, Math.min(...xs) - 22),
    top = Math.min(0, Math.min(...ys) - 22);
  const viewBox = [
    left,
    top,
    Math.max(680, Math.max(...xs) + 22) - left,
    Math.max(330, Math.max(...ys) + 22) - top,
  ].join(" ");
  return { edges, pos, viewBox };
}

export function NetworkWorkspace({
  run,
  links,
  result,
}: {
  run: Run;
  links: Link[];
  result: Hydraulics;
}) {
  const [selected, select] = useState(0);
  const { pressures, branches } = result;
  const { edges, pos, viewBox } = diagram(links, pressures);
  const peak = Math.max(...branches.map((b) => Math.abs(b.flow)));
  const active = branches[selected];
  return (
    <>
      <section className="card hydraulic">
        <header>
          <Network />
          Flow network{" "}
          <span className="push modeTag">
            {Object.keys(pressures).length} nodes · {links.length} pipes
          </span>
        </header>
        <div className="flowMap">
          <svg
            viewBox={viewBox}
            aria-label="Total pressure at nodes and calculated flow direction. Select a numbered pipe to inspect it."
          >
            {edges.map(({ path, point }, i) => {
              const q = branches[i].flow;
              const t = q >= 0 ? 0.72 : 0.28;
              const [x, y] = point(t),
                [u, v] = point(t + (q >= 0 ? 0.001 : -0.001));
              const angle = (180 * Math.atan2(v - y, u - x)) / Math.PI;
              const color =
                i === selected ? "#215fe4" : q ? "#188890" : "#8496af";
              return (
                <g key={i} onClick={() => select(i)} className="pipePath">
                  <title>
                    Pipe {i + 1} · {fmt(q * 60000, 4)} L/min
                  </title>
                  <path
                    d={path}
                    stroke={color}
                    strokeWidth={4 + (7 * Math.abs(q)) / peak}
                    strokeDasharray={q ? undefined : "6 5"}
                    fill="none"
                    opacity={i === selected ? 1 : 0.73}
                  />
                  <path
                    d={path}
                    stroke="transparent"
                    strokeWidth="22"
                    fill="none"
                  />
                  {q !== 0 && (
                    <path
                      d="M-9 -9 L10 0 L-9 9 Z"
                      fill={color}
                      stroke="#fff"
                      strokeWidth="1.5"
                      transform={`translate(${x} ${y}) rotate(${angle})`}
                    />
                  )}
                </g>
              );
            })}
            {edges.map(({ point }, i) => {
              const [x, y] = point(0.5);
              return (
                <g
                  key={i}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect pipe ${i + 1}`}
                  aria-pressed={selected === i}
                  className="pipePath"
                  transform={`translate(${x} ${y})`}
                  onClick={() => select(i)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      select(i);
                    }
                  }}
                >
                  <circle
                    r="14"
                    fill={i === selected ? "#215fe4" : "white"}
                    stroke={i === selected ? "white" : "#188890"}
                    strokeWidth="2"
                  />
                  <text y="5" fill={i === selected ? "white" : "#155257"}>
                    {i + 1}
                  </text>
                </g>
              );
            })}
            {Object.entries(pressures).map(([node, pressure]) => {
              const [x, y] = pos[node];
              return (
                <g key={node} transform={`translate(${x} ${y})`}>
                  <rect
                    x="-47"
                    y="-28"
                    width="94"
                    height="56"
                    rx="11"
                    stroke="#cad5e4"
                    fill={node === "S" || node === "T" ? "#152b4d" : "#fff"}
                  />
                  <g fill={node === "S" || node === "T" ? "white" : "#20395f"}>
                    <text y="-5">
                      {node === "S"
                        ? "S · Inlet"
                        : node === "T"
                          ? "T · Outlet"
                          : node}
                    </text>
                    <text y="16" fontWeight="500">
                      {fmt(pressure, 4)} Pa
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="probe">
          <span>
            {run.result.curves[selected].title} ·{" "}
            {active.flow === 0
              ? "No flow"
              : active.reynolds < 3000
                ? "Laminar"
                : "Turbulent"}
          </span>
          <strong>{fmt(active.flow * 60000, 5)} L/min</strong>
        </div>
        <div className="scroll">
          <table aria-label="Pipe results">
            <thead>
              <tr>
                <th>Pipe</th>
                <th>Flow (L/min)</th>
                <th>Δp (Pa)</th>
                <th>Speed (m/s)</th>
                <th>Re</th>
                <th>Darcy f</th>
              </tr>
            </thead>
            <tbody>
              {branches.map((b, i) => (
                <tr
                  key={i}
                  className={i === selected ? "highlight" : ""}
                  onClick={() => select(i)}
                >
                  <td>
                    <button
                      aria-pressed={i === selected}
                      onClick={() => select(i)}
                    >
                      {i + 1} · {links[i].start} → {links[i].end}
                    </button>
                  </td>
                  <td>{fmt(b.flow * 60000, 5)}</td>
                  <td>{fmt(b.loss, 5)}</td>
                  <td>{fmt(b.speed, 5)}</td>
                  <td>{fmt(b.reynolds, 5)}</td>
                  <td>{b.factor === null ? "—" : fmt(b.factor, 5)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Arrows show actual flow. A negative value means flow runs against the
          entered direction.
        </p>
      </section>
      <Charts run={run} selection={[selected, select]} />
    </>
  );
}
