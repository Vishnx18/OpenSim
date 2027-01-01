import { isCircular, circularCurve } from "./circular";
import { FieldView } from "./FieldView";
import { useRef, useState, useEffect } from "react";
import { Box, ChartLine, Maximize2, Minimize2, Table2 } from "lucide-react";
import { display, displayUnit, fmt, type Run, type Curve } from "./data";

const colors = [
  "#2352d8",
  "#168dfa",
  "#17c9ed",
  "#21dba2",
  "#a9e653",
  "#ffe42c",
  "#ff9720",
  "#ff5021",
  "#dd2029",
];
function Rod({ c, mesh, scale }: { c: Curve; mesh: boolean; scale: Curve }) {
  const min = Math.min(...scale.y),
    max = Math.max(...scale.y);
  const color = (t: number) => {
    const z =
      ((t - min < 0 ? 0 : t - min) /
        (max - min < 1e-7 ? Infinity : max - min)) *
      8;
    const i = Math.min(Math.floor(z), 7),
      factor = z - i;
    const channel = (idx: number, offset: number) =>
      parseInt(colors[idx].slice(offset, offset + 2), 16);
    return (
      "rgb(" +
      [1, 3, 5]
        .map((pos) =>
          Math.round(
            channel(i, pos) * (1 - factor) + channel(i + 1, pos) * factor,
          ),
        )
        .join(",") +
      ")"
    );
  };
  const temp = (t: number) => fmt(display(t, "K"), 5);
  const stops = c.y.flatMap((v, i) =>
    Array.from({ length: i === 0 ? 1 : 8 }, (_, j) => {
      const a = i === 0 ? 0 : i - 1 + (j + 1) / 8;
      const f = i === 0 ? v : c.y[i - 1] + ((v - c.y[i - 1]) * (j + 1)) / 8;
      return [a / (c.y.length - 1), f];
    }),
  );
  return (
    <div className="rod">
      <svg
        viewBox="0 0 640 246"
        role="img"
        aria-label={`Rod, left ${temp(c.y[0])} and right ${temp(c.y.at(-1)!)} degrees Celsius. Length ${c.x.at(-1)} m`}
      >
        <defs>
          <linearGradient id="heat">
            {stops.map(([x, v], i) => (
              <stop key={i} offset={x} stopColor={color(v)} />
            ))}
          </linearGradient>
          <linearGradient id="light" x2="0" y2="1">
            <stop stopOpacity=".08" />
            <stop offset=".19" stopColor="white" stopOpacity=".34" />
            <stop offset=".45" stopColor="white" stopOpacity=".03" />
            <stop offset=".75" stopOpacity=".09" />
            <stop offset=".96" stopOpacity=".29" />
            <stop offset="1" stopColor="white" stopOpacity=".1" />
          </linearGradient>
          <path id="tube" d="M87 84 H553 A15 42 0 0 1 553 168 H87 Z" />
          <filter id="blur">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <ellipse
          cx="320"
          cy="175"
          rx="230"
          ry="6"
          fill="#2a4566"
          opacity=".18"
          filter="url(#blur)"
        />
        <use href="#tube" fill={mesh ? "#cee1f9" : "url(#heat)"} />
        <use href="#tube" fill="url(#light)" />
        {c.x.map((x, i) => (
          <path
            key={i}
            d={`M${87 + (466 * x) / c.x.at(-1)!} 84 a15 42 0 0 1 0 84`}
            stroke={mesh ? "#163d68" : "#fff"}
            strokeWidth={mesh ? 1 : 0.8}
            opacity={Math.min(mesh ? 0.74 : 0.4, 30 / c.x.length)}
            fill="none"
          />
        ))}
        <ellipse
          cx="87"
          cy="126"
          rx="15"
          ry="42"
          fill={mesh ? "#8db2d8" : color(c.y[0])}
          stroke="#fff"
          strokeOpacity=".55"
        />
        <ellipse
          cx="87"
          cy="126"
          rx="15"
          ry="42"
          fill="#1f2949"
          opacity=".13"
        />
        {[0, 1].map((i) => {
          const v = c.y[i ? c.y.length - 1 : 0],
            x = i ? 553 : 87;
          return (
            <g key={i}>
              <path
                d={`M${x} 94V47h${i ? -20 : 20}`}
                stroke="#62758d"
                fill="none"
              />
              <circle
                cx={x}
                cy="94"
                r="4"
                fill="#fff"
                stroke="#475773"
                strokeWidth="1.4"
              />
              <text
                x={i ? 525 : 115}
                y="52"
                textAnchor={i ? "end" : "start"}
                fontSize="17"
                fontWeight="650"
                fill="#22354c"
              >
                {temp(v)} °C
              </text>
              <text
                x={i ? 525 : 115}
                y="30"
                textAnchor={i ? "end" : "start"}
                fontSize="13"
                fill="#526882"
              >
                {i ? "Right end" : "Left end"}
              </text>
            </g>
          );
        })}
        <path
          d="M87 181v38m466-38v38M87 210h190m276 0H363"
          stroke="#74869c"
          fill="none"
        />
        <path d="M87 210l9 3v-6zM553 210l-9 3v-6z" fill="#74869c" />
        <text
          x="320"
          y="215"
          textAnchor="middle"
          fill="#41526b"
          fontWeight="550"
          fontSize="15"
        >
          {fmt(c.x.at(-1)!)} m
        </text>
      </svg>
      {mesh ? (
        <div className="meshtext">
          {c.x.length} nodes · Δx = {fmt(c.x[1])} m
        </div>
      ) : (
        <div className="legend">
          <span>Temperature (°C)</span>
          <div>
            <div
              className="gradient"
              style={{
                background:
                  max - min < 1e-7
                    ? colors[0]
                    : "linear-gradient(90deg," + colors.join(",") + ")",
              }}
            />
            <div className="ticks">
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i}>{temp(min + ((max - min) * i) / 4)}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function BeamView({ run }: { run: Run }) {
  const c = run.result.curves[0],
    params = run.case.inputs;
  const length = Number(params.length),
    peak = Math.max(...c.y);
  const limit = peak ? Math.max(1, Math.floor((0.15 * length) / peak)) : 1;
  const [scale, setScale] = useState(limit);
  const fixed = params.support === "Cantilever";
  const positions =
    params.load === "Uniform"
      ? Array.from({ length: 11 }, (_, i) => 70 + i * 50)
      : [fixed ? 570 : 320];
  return (
    <section className="card">
      <header>
        <Box />
        Beam deflection
      </header>
      <div className="rod beam">
        <svg
          viewBox="0 0 640 280"
          role="img"
          aria-label={"Downward deflection exaggerated by " + scale + " times"}
        >
          <path d="M70 126H570" stroke="#95aac5" strokeWidth="8" />
          {fixed ? (
            <path d="M63 92v75" stroke="#425371" strokeWidth="12" />
          ) : (
            <path d="M70 127l-16 26h32zM570 127l-16 26h32z" fill="#425371" />
          )}
          {Number(params.force) > 0 &&
            positions.map((x) => (
              <g key={x}>
                <path d={`M${x} 58v53`} stroke="#e96035" strokeWidth="3" />
                <path d={`M${x} 119l-7-13h14Z`} fill="#e96035" />
              </g>
            ))}
          <text
            x={positions.length === 1 ? positions[0] : 320}
            y="43"
            textAnchor="middle"
            fill="#bd4322"
          >
            {params.load === "Point"
              ? fmt(Number(params.force)) + " N"
              : fmt(Number(params.force) / length) + " N/m"}
          </text>
          <polyline
            points={c.x
              .map(
                (x, i) =>
                  70 +
                  (x / length) * 500 +
                  "," +
                  (126 + (c.y[i] / length) * scale * 500),
              )
              .join(" ")}
            fill="none"
            stroke="#226bf1"
            strokeWidth="5"
          />
          <path d="M70 223v14m0-7h500m0-7v14" stroke="#64748b" fill="none" />
          <text x="320" y="253" textAnchor="middle">
            {length} m
          </text>
        </svg>
        <label>
          Deformation ×{fmt(scale)}
          <input
            type="range"
            min="1"
            max={limit}
            value={scale}
            onChange={(e) => setScale(Number(e.target.value))}
          />
        </label>
      </div>
    </section>
  );
}
function States({ run }: { run: Run }) {
  return (
    <section className="card">
      <header>
        <Box />
        Cycle states
      </header>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {["State", "T (K)", "p (Pa)", "v (m³/kg)", "s (J/kg·K)"].map(
                (v) => (
                  <th key={v}>{v}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {run.result.states.map((r, i) => (
              <tr key={i}>
                <th>{i + 1}</th>
                {["T_K", "p_Pa", "v_m3_kg", "s_J_kgK"].map((k) => (
                  <td key={k}>{fmt(r[k])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>1 → 2 Compression · 2 → 3 Heating · 3 → 4 Expansion · 4 → 1 Cooling</p>
    </section>
  );
}
export function Model({ run }: { run: Run }) {
  if (run.result.grids?.length)
    return (
      <FieldView
        fields={run.result.grids}
        motion={run.result.displacement}
        width={Number(run.case.inputs.width)}
        height={Number(run.case.inputs.height)}
      />
    );
  switch (run.case.solver) {
    case "pipe":
      return <PipeView run={run} />;
    case "forced":
    case "vibration":
      return <MotionView run={run} />;
    case "transient":
    case "heat":
      return <HeatModel run={run} />;
    case "beam":
      return <BeamView run={run} />;
    case "brayton":
      return <States run={run} />;
    default:
      return (
        <section className="card">
          <header>{run.method}</header>
        </section>
      );
  }
}

function HeatModel({ run }: { run: Run }) {
  const frames =
    run.case.solver === "transient"
      ? run.result.curves.slice(2)
      : [run.result.curves[0]];
  const [frame, setFrame] = useState(frames.length - 1);
  const [mesh, setMesh] = useState(false),
    [full, setFull] = useState(false);
  return (
    <section
      className={"card model " + (full ? "full" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") setFull(false);
      }}
    >
      <header>
        <Box />
        Temperature field
        <div className="push segmented">
          {["Field", "Mesh"].map((v, i) => (
            <button
              key={v}
              aria-pressed={mesh === !!i}
              onClick={() => setMesh(!!i)}
            >
              {v}
            </button>
          ))}
        </div>
        <button
          className="icon"
          aria-label={full ? "Reduce view" : "Expand view"}
          onClick={() => setFull(!full)}
        >
          {full ? <Minimize2 /> : <Maximize2 />}
        </button>
      </header>
      <Rod c={frames[frame]} mesh={mesh} scale={frames[0]} />
      {frames.length > 1 && (
        <label className="scrub">
          <span>{frames[frame].title}</span>
          <input
            type="range"
            aria-label="Cooling snapshot"
            aria-valuetext={frames[frame].title}
            min="0"
            max={frames.length - 1}
            value={frame}
            onChange={(e) => setFrame(Number(e.target.value))}
          />
        </label>
      )}
    </section>
  );
}

function Plot({ c }: { c: Curve }) {
  const div = useRef<HTMLDivElement>(null);
  const [w, width] = useState(540);
  const [idx, setIdx] = useState<number | null>(null);
  useEffect(() => {
    const r = new ResizeObserver(([e]) =>
      width(Math.max(300, e.contentRect.width)),
    );
    r.observe(div.current!);
    return () => r.disconnect();
  }, []);
  const yUnit = c.title === "T–s diagram" ? "K" : displayUnit(c.y_unit);
  const ys = c.y.map((v) => (yUnit === "K" ? v : display(v, c.y_unit))),
    xs = c.x.map((v) => display(v, c.x_unit));
  const lo = Math.min(...ys),
    hi = Math.max(...ys),
    pad =
      hi - lo < 1e-8 * Math.max(1, Math.abs(lo))
        ? Math.max(1, Math.abs(lo) * 0.05)
        : 0;
  const min = lo - pad,
    max = hi + pad,
    start = Math.min(...xs),
    end = Math.max(...xs);
  const left = w < 410 ? 70 : 88,
    right = w - 30,
    top = 19,
    bottom = 192;
  const x = (v: number) =>
    left + ((right - left) * (v - start)) / (end - start || 1);
  const y = (v: number) => bottom - ((bottom - top) * (v - min)) / (max - min);
  const pts = xs.map((v, i) => x(v) + "," + y(ys[i])).join(" ");
  const count = w < 450 ? 4 : 5;
  const axis = (name: string, u: string) => name + " (" + displayUnit(u) + ")";
  const line = xs.every((v, i) => !i || v >= xs[i - 1]);
  return (
    <div className="plot" ref={div}>
      <svg
        viewBox={`0 0 ${w} 248`}
        role="img"
        aria-label={
          c.title + ". Use arrow keys for values or open the data table."
        }
        tabIndex={0}
        onKeyDown={(e) => {
          if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
            e.preventDefault();
            setIdx(
              Math.min(
                ys.length - 1,
                Math.max(0, (idx ?? -1) + (e.key === "ArrowRight" ? 1 : -1)),
              ),
            );
          }
        }}
        onBlur={() => setIdx(null)}
        onPointerLeave={() => setIdx(null)}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          const d = xs.map((v, i) =>
            Math.hypot(
              x(v) - ((e.clientX - b.x) * w) / b.width,
              y(ys[i]) - ((e.clientY - b.y) * 248) / b.height,
            ),
          );
          setIdx(d.indexOf(Math.min(...d)));
        }}
      >
        <defs>
          <linearGradient id="area" x2="0" y2="1">
            <stop stopColor="#3384ff" stopOpacity=".21" />
            <stop offset="1" stopColor="#3384ff" stopOpacity=".025" />
          </linearGradient>
        </defs>
        {Array.from({ length: count + 1 }, (_, i) => {
          const xx = start + ((end - start) * i) / count;
          return (
            <g key={i}>
              <path
                d={`M${x(xx)} ${top}V${bottom}`}
                stroke="#dce4ef"
                strokeDasharray="4 3"
              />
              <text x={x(xx)} y={bottom + 21} textAnchor="middle">
                {fmt(xx, 4)}
              </text>
            </g>
          );
        })}
        {[0, 1, 2, 3, 4].map((i) => {
          const yy = min + ((max - min) * i) / 4;
          return (
            <g key={i}>
              <path
                d={`M${left} ${y(yy)}H${right}`}
                stroke="#dce4ef"
                strokeDasharray="4 3"
              />
              <text x={left - 10} y={y(yy) + 4} textAnchor="end">
                {fmt(yy, 4)}
              </text>
            </g>
          );
        })}
        <path
          d={`M${left} ${top}V${bottom}H${right}`}
          stroke="#a5b3c8"
          fill="none"
        />
        {line && (
          <polygon
            points={
              left + "," + bottom + " " + pts + " " + right + "," + bottom
            }
            fill="url(#area)"
          />
        )}
        <polyline
          points={pts}
          fill="none"
          stroke="#226bf1"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {xs.map((v, i) =>
          i % Math.ceil(xs.length / 11) === 0 || i === xs.length - 1 ? (
            <circle
              key={i}
              cx={x(v)}
              cy={y(ys[i])}
              r="3.3"
              fill="white"
              stroke="#226bf1"
              strokeWidth="1.8"
            />
          ) : null,
        )}
        <g className="axis" textAnchor="middle">
          <text x={(left + right) / 2} y="239">
            {axis(c.x_label, c.x_unit)}
          </text>
          <text transform="translate(17 106) rotate(-90)">
            {c.y_label + " (" + yUnit + ")"}
          </text>
        </g>
        {idx !== null && (
          <circle cx={x(xs[idx])} cy={y(ys[idx])} r="5" fill="#163a99" />
        )}
      </svg>
      {idx !== null && (
        <output>
          {fmt(xs[idx])} {displayUnit(c.x_unit)} · {fmt(ys[idx])} {yUnit}
        </output>
      )}
    </div>
  );
}

export function Charts({
  run,
  selection,
}: {
  run: Run;
  selection?: [number, (i: number) => void];
}) {
  const local = useState(0);
  const [i, set] = selection ?? local,
    [table, show] = useState(false);
  const c = run.result.curves[i];
  const plot = isCircular(run.case.solver)
    ? circularCurve(run, c)
    : run.case.solver !== "elastic"
      ? c
      : {
          ...c,
          y_unit: c.y_unit === "m" ? "mm" : "MPa",
          y: c.y.map((v) => (c.y_unit === "m" ? v * 1000 : v / 1e6)),
        };
  return (
    <section className="card chart">
      <header>
        <ChartLine />
        Profile
        <select
          className="push"
          aria-label="Plot"
          value={i}
          onChange={(e) => set(Number(e.target.value))}
        >
          {run.result.curves.map((v, k) => (
            <option key={k} value={k}>
              {v.title}
            </option>
          ))}
        </select>
        <button
          aria-label={table ? "Show plot" : "Show table"}
          className="icon"
          onClick={() => show(!table)}
        >
          {table ? <ChartLine /> : <Table2 />}
        </button>
      </header>
      {table ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>
                  {c.x_label} ({c.x_unit})
                </th>
                <th>
                  {c.y_label} ({c.y_unit})
                </th>
              </tr>
            </thead>
            <tbody>
              {c.x.map((x, j) => (
                <tr key={j}>
                  <td>{x}</td>
                  <td>{c.y[j]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Plot key={i} c={plot} />
      )}
    </section>
  );
}

function MotionView({ run }: { run: Run }) {
  const x = run.result.curves[0];
  const [i, set] = useState(0);
  const peak = Math.max(...x.y.map(Math.abs));
  const force =
    run.case.solver === "forced" ? run.result.curves[3].y[i] : undefined;
  const pos = 365 + (peak ? (x.y[i] / peak) * 135 : 0);
  const spring = Array.from({ length: 21 }, (_, j) => {
    const dx = (pos - 145) / 20;
    return 74 + j * dx + "," + (j === 0 || j === 20 ? 92 : j % 2 ? 73 : 111);
  }).join(" ");
  const z = Number(run.case.inputs.damping);
  const regime =
    z === 0
      ? "Undamped"
      : z === 1
        ? "Critical"
        : z < 1
          ? "Underdamped"
          : "Overdamped";
  return (
    <section className="card">
      <header>
        <Box />
        {force === undefined ? "Mass and spring" : "Harmonic drive"}
        <span className="push modeTag">{regime}</span>
      </header>
      <div className="rod engineering">
        <svg
          viewBox="0 0 640 240"
          role="img"
          aria-label={`Spring displacement ${fmt(x.y[i])} m at ${fmt(x.x[i])} s, travel scaled for display`}
        >
          <path
            d="M50 40V190H580"
            stroke="#556b85"
            strokeWidth="7"
            fill="none"
          />
          <path d="M365 32V209" stroke="#667b95" strokeDasharray="4 4" />
          {force !== undefined && (
            <g fill="#b44317">
              <text x="56" y="23">
                F = {fmt(force, 4)} N
              </text>
              {force !== 0 && (
                <path
                  d={`M${pos} 47h${(75 * force) / Number(run.case.inputs.amplitude)}l${-Math.sign(force) * 6} -4m0 8l${Math.sign(force) * 6} -4`}
                  stroke="#de5920"
                  strokeWidth="3"
                  fill="none"
                />
              )}
            </g>
          )}
          <text x="365" y="23" textAnchor="middle">
            Equilibrium
          </text>
          <path
            d={`M50 92H74M${pos - 71} 92h22`}
            stroke="#306ace"
            strokeWidth="4"
          />
          <polyline
            points={spring}
            fill="none"
            stroke="#306ace"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          {z > 0 && (
            <g stroke="#516889" strokeWidth="4" fill="none">
              <path d={`M50 148H100m${pos - 166} -17H100v34H${pos - 66}`} />
              <path d={`M${pos - 90} 132v32m0-16h40`} />
            </g>
          )}
          <rect
            x={pos - 50}
            y="63"
            width="100"
            height="115"
            rx="9"
            fill="#235fce"
          />
          <text x={pos} y="124" textAnchor="middle" fill="white">
            {fmt(Number(run.case.inputs.mass), 4)} kg
          </text>
          <circle cx={pos - 33} cy="181" r="6" fill="#344866" />
          <circle cx={pos + 33} cy="181" r="6" fill="#344866" />
          <text x="320" y="227" textAnchor="middle">
            x = {fmt(x.y[i])} m · Travel scaled for display
          </text>
        </svg>
      </div>
      <label className="scrub">
        <span>Time {fmt(x.x[i])} s</span>
        <input
          type="range"
          aria-label="Motion time"
          aria-valuetext={fmt(x.x[i]) + " s"}
          min="0"
          max={x.x.length - 1}
          value={i}
          onChange={(e) => set(Number(e.target.value))}
        />
      </label>
    </section>
  );
}

function PipeView({ run }: { run: Run }) {
  const velocity = run.result.curves[1];
  const input = run.case.inputs;
  const loss = run.result.curves[0].y.at(-1)!;
  return (
    <section className="card">
      <header>
        <Box />
        Pipe flow
        <span className="push modeTag">
          {velocity ? "Laminar" : "Turbulent"}
        </span>
      </header>
      <div className="rod engineering">
        <svg
          viewBox="0 0 640 260"
          role="img"
          aria-label={`Pressure decreases by ${fmt(loss)} Pa over ${input.length} m`}
        >
          <defs>
            <linearGradient id="pressure">
              <stop stopColor="#2363c8" />
              <stop offset="1" stopColor="#a1dafa" />
            </linearGradient>
          </defs>
          <text x="62" y="42">
            Inlet · 0 Pa
          </text>
          <text x="578" y="42" textAnchor="end">
            Outlet · −{fmt(loss)} Pa
          </text>
          <rect x="60" y="68" width="520" height="118" fill="url(#pressure)" />
          <path d="M56 67H584M56 187H584" stroke="#455b74" strokeWidth="9" />
          {Array.from({ length: velocity ? 9 : 1 }, (_, i) => {
            const y = velocity ? 80 + i * 11.75 : 127;
            const len = velocity
              ? (132 * velocity.y[10 + i * 10]) / Number(input.velocity)
              : 220;
            return (
              <path
                key={i}
                d={`M180 ${y}h${len}m-8 -4l8 4-8 4`}
                fill="none"
                stroke="white"
                strokeWidth="2.4"
              />
            );
          })}
          <text x="320" y="218" textAnchor="middle">
            {fmt(Number(input.length))} m long · Ø {fmt(Number(input.diameter))}{" "}
            m
          </text>
          <text x="320" y="244" textAnchor="middle">
            Pressure relative to inlet ·{" "}
            {velocity ? "Scaled velocity profile" : "Flow direction"}
          </text>
        </svg>
      </div>
    </section>
  );
}
