import { MaterialBrowser } from "./Materials";
import { useId, useState } from "react";
import { moveFilms } from "./filmGroups";
import { ArrowUp, ArrowDown, Copy, Plus, Split, Trash2 } from "lucide-react";
import {
  elasticDefaults,
  fmt,
  type Contact,
  type Film,
  type Field,
  type Part,
} from "./data";

export const swatches: Record<string, string> = {
  Copper: "#ce7042",
  Aluminium: "#8aabc9",
  Brass: "#d9a538",
  Titanium: "#8876be",
  Steel: "#536c8b",
  Nichrome: "#b44462",
  "Stainless 304": "#677f9c",
  Nickel: "#548c82",
  Zinc: "#7396c7",
  Tungsten: "#60598f",
  Silver: "#91a4b6",
  Bronze: "#986037",
  Iron: "#655f68",
  Magnesium: "#5699b0",
  Custom: "#149983",
};

export function PartInputs({
  parts,
  contacts,
  films,
  driven,
  timed,
  mechanical,
  field,
  update,
}: {
  parts: Part[];
  contacts?: Contact[];
  films?: Film[];
  driven: boolean;
  timed: boolean;
  mechanical: boolean;
  field: Field;
  update: (v: Part[], contacts?: Contact[], films?: Film[]) => void;
}) {
  const materials = field.materials!,
    profiles = field.profiles!;
  const total = parts.reduce((s, p) => s + Number(p.length), 0);
  const splitId = useId();
  const [splitAt, setSplitAt] = useState(50);
  const heat = parts.reduce((n, p) => n + Number(p.power ?? 0), 0);
  const order = parts.map((_, i) => i + 1);
  const remap = (sources: number[]) =>
    films && moveFilms(films, parts.length, sources);
  const limit = parts.length >= 8;
  const joints = parts
    .slice(1)
    .map((_, i) => contacts?.[i] ?? { resistance: 0 });
  const item = (material: string, profile: string, length = 120): Part => ({
    profile,
    material,
    length,
    ...materials[material],
  });
  const layouts: Record<string, Part[]> = {
    "Half copper · half steel": [
      item("Copper", "Block"),
      item("Steel", "Block"),
    ],
    "Open channel": [item("Copper", "Block"), item("Aluminium", "Channel")],
    "Nichrome bridge": [
      item("Copper", "Block", 80),
      item("Nichrome", "Step", 80),
      item("Copper", "Block", 80),
    ],
    "Hollow join": [item("Brass", "Tube"), item("Copper", "Block")],
    "Three-part beam": [
      item("Steel", "Block", 60),
      item("Titanium", "I-beam"),
      item("Brass", "Step", 60),
    ],
    "Single block": [item("Aluminium", "Block", 240)],
  };
  const example = "Copper · steel with contact";
  if (contacts) layouts[example] = layouts["Half copper · half steel"];
  const cooled = "Steel block · cooled end";
  const stepped = "Cooled copper · aluminium channel";
  const heater = "60 W · Nichrome heater";
  const dual = "100 W · Dual heater";
  const presetContacts: Record<string, Contact[]> = {
    [heater]: [{ resistance: 0.0002 }, { resistance: 0.0004 }],
    [dual]: [{ resistance: 0.0003 }, { resistance: 0.00015 }],
    [example]: [{ resistance: 0.0005 }],
    [stepped]: [{ resistance: 0.00025 }],
  };
  const presetFilms: Record<string, Film[]> = {
    [heater]: [
      { section: 1, face: "-X", h: 500, ambient: 20 },
      { section: 3, face: "+X", h: 500, ambient: 20 },
      { section: 3, face: "+Y", h: 180, ambient: 20 },
    ],
    [dual]: [
      { section: 1, face: "-X", h: 180, ambient: 20 },
      { section: 2, face: "+Y", h: 400, ambient: 20 },
      { section: 3, face: "+X", h: 250, ambient: 20 },
    ],
    [cooled]: [{ section: 1, face: "+X", h: 500, ambient: 20 }],
    [stepped]: [
      { section: 1, face: "+X", h: 250, ambient: 25 },
      { section: 2, face: "+Y", h: 180, ambient: 20 },
      { section: 2, face: "+Z", h: 75, ambient: 30 },
      { section: 2, face: "+X", h: 500, ambient: 20 },
    ],
  };
  if (films && !driven) {
    layouts[heater] = [
      item("Copper", "Block", 60),
      { ...item("Nichrome", "Block", 40), power: 60 },
      item("Aluminium", "Channel", 140),
    ];
    layouts[dual] = [
      { ...item("Brass", "Tube", 80), power: 30 },
      item("Copper", "Block", 60),
      { ...item("Steel", "Channel", 100), power: 70 },
    ];
  }
  if (films) {
    layouts[cooled] = [item("Steel", "Block", 100)];
    layouts[stepped] = layouts["Open channel"];
  }
  return (
    <div className="assemblyInputs">
      <select
        aria-label="Assembly preset"
        value=""
        onChange={(e) =>
          update(
            layouts[e.target.value],
            contacts && (presetContacts[e.target.value] ?? []),
            films && (presetFilms[e.target.value] ?? []),
          )
        }
      >
        <option value="" disabled>
          Replace assembly…
        </option>
        {Object.keys(layouts).map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <MaterialBrowser parts={parts} field={field} update={update} />
      <div className="partSizes" aria-label="Relative section lengths">
        {parts.map((p, i) => (
          <span
            key={i}
            style={{
              flex: Math.max(Number(p.length), 0),
              background: swatches[p.material],
            }}
            title={p.material + " · " + p.length + " mm"}
          />
        ))}
      </div>
      <div className="partCaption">
        <span>Left → right</span>
        {films && <b>{driven ? "DC" : fmt(heat) + " W"}</b>}
        <b>{fmt(total)} mm</b>
      </div>
      <div className="splitRatio">
        <label htmlFor={splitId}>Split ratio</label>
        <select
          id={splitId}
          value={splitAt}
          onChange={(e) => setSplitAt(Number(e.target.value))}
        >
          {[10, 25, 40, 50, 60, 75, 90].map((n) => (
            <option key={n} value={n}>
              {n}% / {100 - n}%
            </option>
          ))}
        </select>
      </div>
      {parts.map((p, i) => {
        const label = "Section " + (i + 1);
        const mask = p.mask ?? profiles[p.profile].join("");
        const patch = (change: Partial<Part>) =>
          update(parts.map((a, j) => (i === j ? { ...a, ...change } : a)));
        const reorder = (j: number) => {
          const next = parts.slice();
          [next[j], next[i]] = [next[i], next[j]];
          [order[j], order[i]] = [order[i], order[j]];
          update(next, undefined, remap(order));
        };
        function duplicate(split: boolean) {
          const piece = (percent: number): Part =>
            split
              ? {
                  ...p,
                  length: (Number(p.length) * percent) / 100,
                  ...(p.power !== undefined
                    ? { power: (Number(p.power) * percent) / 100 }
                    : {}),
                }
              : { ...p };
          update(
            [
              ...parts.slice(0, i),
              piece(splitAt),
              piece(100 - splitAt),
              ...parts.slice(i + 1),
            ],
            contacts && [
              ...joints.slice(0, i),
              { resistance: 0 },
              ...joints.slice(i),
            ],
            remap([...order.slice(0, i), i + 1, ...order.slice(i)]),
          );
        }
        function remove() {
          // A new pair exposed by a removal starts with ideal contact.
          const next = joints.slice();
          if (i === 0) next.shift();
          else if (i === parts.length - 1) next.pop();
          else next.splice(i - 1, 2, { resistance: 0 });
          update(
            parts.filter((_, j) => j !== i),
            contacts && next,
            remap(order.filter((_, j) => j !== i)),
          );
        }
        return (
          <div className="partBox" key={i}>
            <div className="partTitle">
              <i style={{ background: swatches[p.material] }} />
              {label}
              <span className="push">
                {total ? fmt((Number(p.length) / total) * 100, 3) : 0}%
              </span>
              <button
                type="button"
                className="icon"
                aria-label={"Move section " + (i + 1) + " left"}
                disabled={!i}
                onClick={() => reorder(i - 1)}
              >
                <ArrowUp />
              </button>
              <button
                type="button"
                className="icon"
                aria-label={"Move section " + (i + 1) + " right"}
                disabled={i === parts.length - 1}
                onClick={() => reorder(i + 1)}
              >
                <ArrowDown />
              </button>
            </div>
            <div className="partOptions">
              <select
                aria-label={label + " material"}
                value={p.material}
                onChange={(e) =>
                  patch({
                    material: e.target.value,
                    ...elasticDefaults(
                      field,
                      e.target.value === "Custom" ? p.material : e.target.value,
                    ),
                    cp:
                      e.target.value === "Custom"
                        ? (p.cp ?? field.capacities?.[p.material])
                        : undefined,
                    ...materials[e.target.value],
                  })
                }
              >
                {[...Object.keys(materials), "Custom"].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <select
                aria-label={label + " shape"}
                value={p.profile}
                onChange={(e) =>
                  patch({
                    profile: e.target.value,
                    mask: e.target.value === "Custom" ? mask : undefined,
                  })
                }
              >
                {[...Object.keys(profiles), "Custom"].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
            {p.profile === "Custom" && (
              <div className="profileGrid">
                <p>Looking from the left end. Select adjoining squares.</p>
                <div>
                  {Array.from({ length: 16 }, (_, k) => {
                    const row = 3 - Math.floor(k / 4),
                      column = k % 4,
                      bit = 4 * row + column;
                    return (
                      <button
                        type="button"
                        key={bit}
                        aria-label={
                          label +
                          " row " +
                          (row + 1) +
                          " column " +
                          (column + 1)
                        }
                        aria-pressed={mask[bit] === "1"}
                        disabled={
                          mask[bit] === "1" &&
                          mask.indexOf("1") === mask.lastIndexOf("1")
                        }
                        onClick={() =>
                          patch({
                            mask:
                              mask.slice(0, bit) +
                              (mask[bit] === "1" ? "0" : "1") +
                              mask.slice(bit + 1),
                          })
                        }
                      />
                    );
                  })}
                </div>
              </div>
            )}
            <label>
              Length
              <div className="number">
                <input
                  aria-label={label + " length (mm)"}
                  type="number"
                  required
                  min={5}
                  max={1000}
                  step="any"
                  value={p.length}
                  onChange={(e) => patch({ length: e.target.value })}
                />
                <span>mm</span>
              </div>
            </label>
            {films && !driven && (
              <label>
                Internal heat
                <div className="number">
                  <input
                    aria-label={label + " heat (W)"}
                    type="number"
                    min={0}
                    max={1e6}
                    required
                    step="any"
                    value={p.power ?? 0}
                    onChange={(e) => patch({ power: e.target.value })}
                  />
                  <span>W</span>
                </div>
              </label>
            )}
            {mechanical && (
              <details open={p.material === "Custom"}>
                <summary>Elastic properties</summary>
                {(
                  [
                    ["young", "Young’s modulus", 1e9, "GPa", 0.01, 1000],
                    ["poisson", "Poisson ratio", 1, "", 0, 0.45],
                    ["expansion", "Expansion", 1e-6, "µm/m/K", 0, 1000],
                    ["strength", "Yield strength", 1e6, "MPa", 0.01, 10000],
                  ] as const
                ).map(([k, title, scale, unit, min, max]) => {
                  const val = p[k] ?? elasticDefaults(field, p.material)[k];
                  return (
                    <label key={k}>
                      {title}
                      <div className="number">
                        <input
                          type="number"
                          required
                          step="any"
                          min={min}
                          max={max}
                          aria-label={label + " " + title}
                          value={
                            val === "" || val === undefined
                              ? ""
                              : Number((Number(val) / scale).toPrecision(12))
                          }
                          onChange={(e) =>
                            patch({
                              [k]:
                                e.target.value === ""
                                  ? ""
                                  : Number(e.target.value) * scale,
                            })
                          }
                        />
                        <span>{unit}</span>
                      </div>
                    </label>
                  );
                })}
              </details>
            )}
            {timed && (
              <label>
                Specific heat
                <div className="number">
                  <input
                    type="number"
                    step="any"
                    required
                    min="1"
                    max="20000"
                    aria-label={label + " specific heat"}
                    value={p.cp ?? field.capacities?.[p.material] ?? ""}
                    onChange={(e) => patch({ cp: e.target.value })}
                  />
                  <span>J/(kg·K)</span>
                </div>
              </label>
            )}
            {p.material === "Custom" ? (
              (
                [
                  ["density", "Density · kg/m³", 1, 30000],
                  ["k", "Thermal · W/(m·K)", 0.1, 1000],
                  ["sigma", "Electrical · S/m", 10000, 1e8],
                ] as const
              ).map(([key, name, min, max]) => (
                <label key={key}>
                  {name}
                  <div className="number">
                    <input
                      type="number"
                      aria-label={label + " " + key}
                      value={p[key]}
                      min={min}
                      max={max}
                      required
                      step="any"
                      onChange={(e) => patch({ [key]: e.target.value })}
                    />
                  </div>
                </label>
              ))
            ) : (
              <details>
                <summary>Material properties</summary>
                <p>
                  Density {p.density} kg/m³
                  <br />
                  Thermal {p.k} W/(m·K)
                  <br />
                  Electrical {p.sigma} S/m
                </p>
              </details>
            )}
            <div className="partTools">
              <button
                aria-label={"Split section " + (i + 1)}
                title={
                  (driven
                    ? "Split length and recompute DC losses "
                    : "Split length and heat ") +
                  splitAt +
                  "% / " +
                  (100 - splitAt) +
                  "%. Each piece needs at least 5 mm."
                }
                type="button"
                disabled={
                  limit ||
                  (!driven && p.power === "") ||
                  Number(p.length) * Math.min(splitAt, 100 - splitAt) < 500
                }
                onClick={() => duplicate(true)}
              >
                <Split /> Split
              </button>
              <button
                aria-label={"Duplicate section " + (i + 1)}
                title="Duplicate"
                type="button"
                disabled={limit}
                onClick={() => duplicate(false)}
              >
                <Copy /> Copy
              </button>
              <button
                aria-label={"Remove section " + (i + 1)}
                className="push"
                type="button"
                disabled={parts.length <= 1}
                onClick={remove}
              >
                <Trash2 />
              </button>
            </div>
            {contacts && i < joints.length && (
              <label className="joinInput">
                <span>
                  Contact resistance · {i + 1} → {i + 2}
                </span>
                <div className="number">
                  <input
                    type="number"
                    required
                    min={0}
                    max={1}
                    step="any"
                    aria-label={`Contact resistance ${i + 1} to ${i + 2}`}
                    value={joints[i].resistance}
                    onChange={(e) =>
                      update(
                        parts,
                        joints.map((joint, j) =>
                          j === i ? { resistance: e.target.value } : joint,
                        ),
                      )
                    }
                  />
                  <span>m²·K/W</span>
                </div>
                <small>0 for ideal contact · up to 1 m²·K/W</small>
              </label>
            )}
          </div>
        );
      })}
      <button
        type="button"
        className="outline"
        disabled={limit}
        onClick={() =>
          update(
            [...parts, item("Steel", "Block", 60)],
            contacts && [...joints, { resistance: 0 }],
            remap([...order, 0]),
          )
        }
      >
        <Plus /> Add section
      </button>
      <button
        type="button"
        disabled={parts.length === 1}
        onClick={() =>
          update(parts.map((p) => ({ ...p, length: total / parts.length })))
        }
      >
        Equal lengths
      </button>
    </div>
  );
}
