import { useState } from "react";
import { Layers } from "lucide-react";
import {
  display,
  fmt,
  type Volume,
  type Part,
  type ThermalInterface,
} from "./data";
import { panelRange, thermalPalette } from "./triangleFields";

const fields = {
  flux: ["Heat flux X", "W/m²"],
  jump: ["Temperature jump", "K"],
  left: ["Left surface", "°C"],
  right: ["Right surface", "°C"],
} as const;
type Field = keyof typeof fields;

export function Interfaces({
  volume,
  parts,
}: {
  volume: Volume;
  parts: Part[];
}) {
  const [index, select] = useState(0);
  const [field, choose] = useState<Field>("flux");
  const joins = volume.interfaces;
  if (!joins?.length) return null;
  const joint = joins[index];
  return (
    <section className="card contactPanel" aria-label="Thermal interfaces">
      <header>
        <Layers /> Thermal contact
        <select
          className="push"
          aria-label="Inspect join"
          value={index}
          onChange={(e) => select(Number(e.target.value))}
        >
          {joins.map((_, i) => (
            <option key={i} value={i}>
              Join {i + 1} → {i + 2}
            </option>
          ))}
        </select>
        <select
          aria-label="Contact field"
          value={field}
          onChange={(e) => choose(e.target.value as Field)}
        >
          {Object.entries(fields).map(([id, [label]]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </header>
      <div className="contactBody">
        <Patch key={index} joint={joint} field={field} volume={volume} />
        <div className="contactStats">
          <div className="contactTitle">
            {parts[index].material} → {parts[index + 1].material}
          </div>
          <div>
            At x = {fmt(joint.x * 1000)} mm · {fmt(joint.area * 1e6)} mm² shared
          </div>
          <div>
            {joint.resistance === 0
              ? "Ideal contact"
              : fmt(joint.resistance) + " m²·K/W"}
          </div>
          <dl>
            <div>
              <dt>Heat flow</dt>
              <dd>{fmt(joint.power)} W</dd>
            </div>
            <div>
              <dt>Mean left surface</dt>
              <dd>{fmt(display(joint.left, "K"))} °C</dd>
            </div>
            <div>
              <dt>Mean right surface</dt>
              <dd>{fmt(display(joint.right, "K"))} °C</dd>
            </div>
            <div>
              <dt>Mean jump</dt>
              <dd>{fmt(joint.jump)} K</dd>
            </div>
          </dl>
          <div>Left minus right · positive flow toward +X</div>
          <div>Relative power imbalance {fmt(joint.relative_imbalance, 3)}</div>
        </div>
      </div>
    </section>
  );
}

function Patch({
  joint,
  field,
  volume,
}: {
  joint: ThermalInterface;
  field: Field;
  volume: Volume;
}) {
  const [index, select] = useState(0);
  const [label, unit] = fields[field];
  const values = joint.faces.map((f) =>
    unit === "°C" ? display(f[field], "K") : f[field],
  );
  const { min, max } = panelRange({ label, unit, values });
  const { y, z } = volume;
  const height = y[y.length - 1],
    width = z[z.length - 1];
  const face = joint.faces[index];
  const mid = (axis: number[], i: number) =>
    fmt((axis[i] + axis[i + 1]) * 500, 5);
  return (
    <div className="patch">
      <div>From left · Y ↑ · Z →</div>
      <svg
        role="img"
        aria-label={label + " on shared faces"}
        viewBox={`0 0 ${width} ${height}`}
      >
        {joint.faces.map((f, i) => (
          <rect
            key={i}
            x={z[f.z]}
            y={height - y[f.y + 1]}
            width={z[f.z + 1] - z[f.z]}
            height={y[f.y + 1] - y[f.y]}
            fill={thermalPalette(
              max === min ? 0.5 : (values[i] - min) / (max - min),
            )}
            vectorEffect="non-scaling-stroke"
            stroke="white"
            strokeWidth={0.7}
            onPointerEnter={() => select(i)}
            onClick={() => select(i)}
          />
        ))}
        <rect
          x={z[face.z]}
          y={height - y[face.y + 1]}
          width={z[face.z + 1] - z[face.z]}
          height={y[face.y + 1] - y[face.y]}
          pointerEvents="none"
          vectorEffect="non-scaling-stroke"
          fill="none"
          stroke="#102341"
          strokeWidth="2.5"
        />
      </svg>
      <div className="patchScale">
        {max === min ? (
          <>
            Uniform · {fmt(min)} {unit}
          </>
        ) : (
          <>
            {fmt(min, 4)}
            <i
              style={{
                background:
                  "linear-gradient(90deg," +
                  Array.from({ length: 15 }, (_, i) =>
                    thermalPalette(i / 14),
                  ).join(",") +
                  ")",
              }}
            />
            {fmt(max, 4)} {unit}
          </>
        )}
      </div>
      <label>
        Face {index + 1} of {values.length}
        <input
          type="range"
          aria-label="Contact face"
          min={1}
          max={values.length}
          value={index + 1}
          onChange={(e) => select(Number(e.target.value) - 1)}
        />
      </label>
      <output>
        Y {mid(y, face.y)} · Z {mid(z, face.z)} mm
        <b>
          {label} {fmt(values[index])} {unit}
        </b>
      </output>
    </div>
  );
}
