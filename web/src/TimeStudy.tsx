import { useEffect, useState } from "react";
import { Play, Pause, Plus, Trash2, Timer } from "lucide-react";
import {
  fmt,
  isSchedule,
  type Data,
  type Field,
  type Stage,
  type Volume,
  type HeatHistory,
  type Run,
} from "./data";

export function ScheduleEditor({
  data,
  field,
  edit,
}: {
  data: Data;
  field: Field;
  edit: (data: Data) => void;
}) {
  const stages = data.schedule;
  const driven = data.dc_voltage !== undefined;
  const timed = isSchedule(stages);
  const update = (schedule: Stage[]) => edit({ ...data, schedule });
  return (
    <div className="timeSetup">
      <div className="studyMode">
        <button
          type="button"
          aria-pressed={!timed}
          onClick={() => {
            const next = { ...data };
            delete next.initial;
            delete next.schedule;
            edit(next);
          }}
        >
          Steady
        </button>
        <button
          type="button"
          aria-pressed={timed}
          onClick={() => {
            if (!timed) {
              const next = { ...data };
              for (const name of [
                "support3d",
                "stress_free",
                "axial_force",
                "side_force",
              ])
                delete next[name];
              edit({ ...next, schedule: field.example, initial: 20 });
            }
          }}
        >
          <Timer />
          Transient
        </button>
      </div>
      {timed && (
        <>
          <p>
            {driven
              ? "Scale the DC voltage. Negative values reverse current."
              : "Scale all internal heat sources."}{" "}
            Use 1 for full {driven ? "voltage" : "power"} and 0 to switch off.
          </p>
          <div className="stageGrid">
            <b>Seconds</b>
            <b>{driven ? "V factor" : "W factor"}</b>
            <b>Steps</b>
            <span />
            {stages.map((stage, i) => (
              <div className="stageRow" key={i}>
                {(["duration", "factor", "steps"] as const).map((k) => (
                  <input
                    key={k}
                    type="number"
                    aria-label={"Stage " + (i + 1) + " " + k}
                    min={
                      k === "duration"
                        ? 0.001
                        : k === "steps"
                          ? 1
                          : driven
                            ? -1
                            : 0
                    }
                    max={k === "duration" ? 86400 : k === "steps" ? 160 : 1}
                    step={k === "steps" ? 1 : "any"}
                    required
                    value={stage[k]}
                    onChange={(e) =>
                      update(
                        stages.map((old, j) =>
                          j === i ? { ...old, [k]: e.target.value } : old,
                        ),
                      )
                    }
                  />
                ))}
                <button
                  type="button"
                  aria-label={"Remove stage " + (i + 1)}
                  className="icon"
                  disabled={stages.length === 1}
                  onClick={() => update(stages.filter((_, j) => j !== i))}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
          <div className="stageFoot">
            <button
              type="button"
              disabled={stages.length >= 8}
              onClick={() =>
                update([...stages, { duration: 60, steps: 6, factor: 1 }])
              }
            >
              <Plus />
              Add stage
            </button>
            <span>
              {fmt(stages.reduce((n, s) => n + Number(s.duration), 0))} s ·{" "}
              {stages.reduce((n, s) => n + Number(s.steps), 0)}/160 steps
            </span>
          </div>
        </>
      )}
    </div>
  );
}

export function atStep(v: Volume, i: number): Volume {
  const h = v.history;
  if (!h) return v;
  const f = h.frames[i];
  const factor = v.joule ? f.factor ** 2 : f.factor;
  return {
    ...v,
    fields: v.fields.map((field) => {
      if (field.label === "Temperature")
        return { ...field, values: f.temperature };
      if (field.label === "Heat generation")
        return {
          ...field,
          values: h.nominal_generation.map((n) => n * factor),
        };
      return field;
    }),
  };
}

export function historyCsv(run: Run) {
  const v = run.result.volume;
  if (!v?.history) throw Error("Run a time study first.");
  const coordinates = v.cells.map((cell, i) =>
    [
      i + 1,
      v.parts[i] + 1,
      ...cell.map((j, axis) => {
        const pos = [v.x, v.y, v.z][axis];
        return (pos[j] + pos[j + 1]) / 2;
      }),
    ].join(","),
  );
  const lines = [
    "time_s,stage,cell_id,section_id,x_m,y_m,z_m,temperature_K,generation_W_m3",
  ];
  for (const frame of v.history.frames) {
    const factor = v.joule ? frame.factor ** 2 : frame.factor;
    const rates = v.history.nominal_generation;
    frame.temperature.forEach((t, i) =>
      lines.push(
        [frame.time, frame.stage, coordinates[i], t, rates[i] * factor].join(
          ",",
        ),
      ),
    );
  }
  return lines.join("\r\n");
}

export function Timeline({
  history,
  step,
  seek,
  voltage,
}: {
  history: HeatHistory;
  step: number;
  seek: (i: number) => void;
  voltage?: number;
}) {
  const [playing, play] = useState(false);
  const [rate, speed] = useState(1);
  const frames = history.frames,
    last = frames.length - 1,
    frame = frames[step];
  const end = frames[last].time;
  const peak = frames.reduce(
    (best, f, i) => (f.peak > frames[best].peak ? i : best),
    0,
  );
  useEffect(() => {
    if (!playing) return;
    if (step >= last) {
      play(false);
      return;
    }
    const delay = Math.max(
      35,
      ((frames[step + 1].time - frame.time) * 7200) / end / rate,
    );
    const id = window.setTimeout(() => seek(step + 1), delay);
    return () => window.clearTimeout(id);
  }, [playing, step, rate, frames, seek, last, frame, end]);
  const jump = (i: number) => {
    play(false);
    seek(i);
  };
  const pick = (t: number) =>
    frames.reduce(
      (best, f, i) =>
        Math.abs(f.time - t) < Math.abs(frames[best].time - t) ? i : best,
      0,
    );
  const x = (time: number) => (1000 * time) / end;
  const y = (temp: number) =>
    51 -
    (46 * (temp - history.minimum)) / (history.maximum - history.minimum || 1);
  const points = frames.map((f) => x(f.time) + "," + y(f.peak)).join(" ");
  return (
    <section className="timeline" aria-label="Thermal history">
      <div className="transport">
        <button
          className="primary"
          aria-label={playing ? "Pause heating" : "Play heating"}
          onClick={() => {
            if (step === last) seek(0);
            play(!playing);
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? "Pause" : "Play"}
        </button>
        <b>
          {fmt(frame.time)} / {fmt(end)} s
        </b>
        <span>{step === 0 ? "Initial" : "Stage " + frame.stage}</span>
        <button className="push" onClick={() => jump(peak)}>
          Go to peak
        </button>
        <select
          aria-label="Playback speed"
          value={rate}
          onChange={(e) => speed(Number(e.target.value))}
        >
          {[0.5, 1, 2, 4].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
      </div>
      <div className="spark">
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 56"
          preserveAspectRatio="none"
        >
          <polygon points={"0,56 " + points + " 1000,56"} fill="#e6efff" />
          <polyline
            points={points}
            fill="none"
            stroke="#2470e7"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={x(frame.time)}
            x2={x(frame.time)}
            y1="0"
            y2="56"
            stroke="#e77c22"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <input
          type="range"
          aria-label="Study time in seconds"
          min="0"
          max={end}
          step="any"
          value={frame.time}
          onKeyDown={(e) => {
            if (
              ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                e.key,
              )
            ) {
              e.preventDefault();
              jump(
                Math.max(
                  0,
                  Math.min(last, step + (/Right|Up/.test(e.key) ? 1 : -1)),
                ),
              );
            }
          }}
          onChange={(e) => jump(pick(Number(e.target.value)))}
        />
      </div>
      <div className="frameReadout">
        <span>
          Hottest <b>{fmt(frame.peak - 273.15, 5)} °C</b>
        </span>
        {voltage !== undefined && (
          <span>
            Drive <b>{fmt(frame.factor * voltage)} V</b>
          </span>
        )}
        <span>
          Source <b>{fmt(frame.generated, 5)} W</b>
        </span>
        <span>
          Out <b>{fmt(frame.outward, 5)} W</b>
        </span>
        <span>
          Stored <b>{fmt(frame.stored, 5)} J</b>
        </span>
      </div>
    </section>
  );
}
