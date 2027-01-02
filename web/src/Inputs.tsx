import { Fragment } from "react";
import { ScheduleEditor } from "./TimeStudy";
import { CoolingEditor } from "./Cooling";
import { changeOutline, Conditions } from "./Boundary";
import { PartInputs } from "./Parts";
import { VertexInputs } from "./Sketch";
import { LinkInputs } from "./Network";
import {
  inputScale,
  active,
  isParts,
  isSchedule,
  isContacts,
  isFilms,
  cooledEnd,
  isEdges,
  isVertices,
  isLinks,
  display,
  displayUnit,
  type Solver,
  type Data,
} from "./data";
export function Inputs({
  s,
  data,
  edit,
  group: only,
}: {
  s: Solver;
  data: Data;
  group?: string;
  edit: (v: Data) => void;
}) {
  const fields = Object.entries(s.fields);
  const priority =
    s.id === "wedgeheat"
      ? ["Fixed temperatures", "Thermal material", "Side cooling"]
      : s.id === "layerheat"
        ? ["Section materials", "Fixed temperatures"]
        : ["Time study"];
  const order = (group: string) =>
    priority.includes(group) ? priority.indexOf(group) : priority.length;
  return [...new Set(fields.map(([, f]) => f.group))]
    .filter((g) => (only ? g === only : g !== "Edge conditions"))
    .sort((a, b) => order(a) - order(b))
    .map((group) => (
      <fieldset key={group}>
        <legend>{group}</legend>
        {fields
          .filter(([, f]) => f.group === group && active(f, data))
          .map(([k, f]) => {
            const value = data[k];
            if (k === "support3d") {
              const timed = isSchedule(data.schedule);
              return (
                <div key={k} className="support">
                  <label>
                    3D stress
                    <select
                      aria-label="3D stress"
                      disabled={timed}
                      value={String(value ?? "")}
                      onChange={(e) => {
                        const support = e.target.value;
                        const next = { ...data };
                        if (!support) {
                          for (const name of [
                            "support3d",
                            "stress_free",
                            "axial_force",
                            "side_force",
                          ])
                            delete next[name];
                        } else {
                          next.support3d = support;
                          next.stress_free = data.stress_free ?? 20;
                          next.axial_force =
                            support === "Restrained"
                              ? 0
                              : (data.axial_force ?? 0);
                          next.side_force =
                            support === "Clamped" ? (data.side_force ?? 0) : 0;
                        }
                        edit(next);
                      }}
                    >
                      <option value="">Off</option>
                      <option value="Sliding">Sliding · left X fixed</option>
                      <option value="Clamped">Clamped · left face fixed</option>
                      <option value="Restrained">
                        Restrained · both ends X fixed
                      </option>
                    </select>
                  </label>
                  {timed ? (
                    <p>Choose Steady for stress and expansion.</p>
                  ) : value ? (
                    <p>
                      Bonded hexahedra · 1,600 cells maximum. Forces act on the
                      right face. Set elastic properties in each section.
                    </p>
                  ) : null}
                </div>
              );
            }
            if (
              f.group === "Solid mechanics" &&
              (!data.support3d ||
                (k === "side_force" && data.support3d !== "Clamped") ||
                (k === "axial_force" && data.support3d === "Restrained"))
            )
              return null;
            if (k === "schedule")
              return (
                <ScheduleEditor key={k} data={data} edit={edit} field={f} />
              );
            if (k === "initial" && !isSchedule(data.schedule)) return null;
            if (k === "dc_voltage") {
              const driven = value !== undefined;
              return (
                <div key={k} className="sourceChoice">
                  <label>
                    Heating source
                    <select
                      aria-label="Heating source"
                      value={driven ? "dc" : "manual"}
                      onChange={(e) => {
                        const next = { ...data };
                        if (e.target.value === "dc")
                          next.dc_voltage = f.example;
                        else delete next.dc_voltage;
                        edit(next);
                      }}
                    >
                      <option value="manual">Manual watts by section</option>
                      <option value="dc">DC Joule heating</option>
                    </select>
                  </label>
                  {driven && (
                    <>
                      <label>
                        DC voltage
                        <div className="number">
                          <input
                            type="number"
                            required
                            aria-label="DC voltage"
                            min={f.anyOf?.[0].minimum}
                            max={f.anyOf?.[0].maximum}
                            step="any"
                            value={String(value)}
                            onChange={(e) =>
                              edit({ ...data, dc_voltage: e.target.value })
                            }
                          />
                          <span>V</span>
                        </div>
                      </label>
                      <p>
                        Right end grounded. Recalculate local losses on each
                        run. Manual watts are inactive.
                      </p>
                    </>
                  )}
                </div>
              );
            }
            if (cooledEnd(data, k))
              return (
                <p className="filmEnd" key={k}>
                  {k === "left" ? "Left" : "Right"} end uses surface cooling.
                </p>
              );
            if (k === "films" && isFilms(value) && isParts(data.parts))
              return (
                <CoolingEditor
                  key={k}
                  parts={data.parts}
                  field={s.fields.parts}
                  films={value}
                  update={(films) => edit({ ...data, films })}
                />
              );
            if (isEdges(value))
              return (
                <Conditions
                  key={k}
                  edges={value}
                  update={(edges) => edit({ ...data, edges })}
                />
              );
            if (isParts(value))
              return (
                <PartInputs
                  key={k}
                  parts={value}
                  driven={data.dc_voltage !== undefined}
                  timed={isSchedule(data.schedule)}
                  mechanical={!!data.support3d}
                  field={f}
                  contacts={
                    isContacts(data.contacts) ? data.contacts : undefined
                  }
                  films={isFilms(data.films) ? data.films : undefined}
                  update={(parts, contacts, films) =>
                    edit({
                      ...data,
                      [k]: parts,
                      ...(contacts ? { contacts } : {}),
                      ...(films ? { films } : {}),
                    })
                  }
                />
              );
            if (isVertices(value) && isVertices(f.example))
              return (
                <VertexInputs
                  key={k}
                  vertices={value}
                  example={f.example}
                  update={(vertices, index) =>
                    edit(changeOutline(data, vertices, index))
                  }
                />
              );
            if (isLinks(value) && isLinks(f.example))
              return (
                <LinkInputs
                  key={k}
                  links={value}
                  example={f.example}
                  update={(links) => edit({ ...data, [k]: links })}
                />
              );
            if (Array.isArray(value)) return null;
            const title =
              k === "right" && data.boundary === "Convection"
                ? "Ambient temperature"
                : f.title;
            const update = (v: string) => edit({ ...data, [k]: v });
            if (k === "base_name" || k === "cap_name")
              return (
                <label key={k}>
                  {title}
                  <input
                    className="text"
                    type="text"
                    aria-label={title}
                    value={value}
                    required
                    maxLength={24}
                    pattern="[A-Za-z][A-Za-z0-9 _\-]{0,23}"
                    onChange={(e) => update(e.target.value)}
                  />
                  <small>
                    {k === "base_name" ? "Z = 0" : "Z = depth"} · Start with a
                    letter. Use letters, numbers, spaces, _ or -.
                  </small>
                </label>
              );
            const scale = inputScale(k, f);
            const unit =
              scale === 1e9
                ? "GPa"
                : scale === 1e6
                  ? "MPa"
                  : scale === 0.001
                    ? "mm"
                    : displayUnit(f.unit);
            const bounds = f.anyOf?.[0] ?? f;
            const low = display(bounds.minimum!, f.unit) / scale,
              high = display(bounds.maximum!, f.unit) / scale;
            const help = f.enum
              ? "Default " + f.example
              : `Required · ${low} to ${high} · Default ${display(Number(f.example), f.unit) / scale} ${unit}`;
            return (
              <Fragment key={k}>
                {f.metals && (
                  <label>
                    {k === "base_k" ? "Base material" : "Cap material"}
                    <select
                      aria-label={
                        k === "base_k" ? "Base material" : "Cap material"
                      }
                      value={
                        Object.values(f.metals).includes(Number(value))
                          ? String(Number(value))
                          : ""
                      }
                      onChange={(e) => update(e.target.value)}
                    >
                      <option value="">Custom</option>
                      {Object.entries(f.metals).map(([name, k]) => (
                        <option key={name} value={k}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label title={help}>
                  <span>
                    {title}
                    {k === "base_temperature"
                      ? " · " + String(data.base_name)
                      : k === "cap_temperature"
                        ? " · " + String(data.cap_name)
                        : ""}
                  </span>
                  {f.enum ? (
                    <select
                      aria-label={title}
                      value={value}
                      onChange={(e) => update(e.target.value)}
                    >
                      {f.enum.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  ) : (
                    <div className="number">
                      <input
                        aria-label={title}
                        required
                        type="number"
                        step={f.type === "integer" ? 1 : "any"}
                        min={low}
                        max={high}
                        value={value}
                        onChange={(e) => update(e.target.value)}
                      />
                      <span>{unit}</span>
                    </div>
                  )}
                  <small>{help}</small>
                  {k === "side_h" && (
                    <small>
                      0 insulates every side. A positive film coefficient
                      exchanges heat with the ambient air.
                    </small>
                  )}
                  {s.id === "wedgeheat" && k === "generation" && (
                    <small>
                      Uniform heat per unit volume. Use at least two layers for
                      internal heating or side cooling.
                    </small>
                  )}
                </label>
                {k === "split" &&
                  Number(value) > 0 &&
                  Number(value) < Number(data.layers) && (
                    <p>
                      Base{" "}
                      {Math.round(
                        (1000 * Number(value)) / Number(data.layers),
                      ) / 10}
                      % · Cap{" "}
                      {Math.round(
                        1000 * (1 - Number(value) / Number(data.layers)),
                      ) / 10}
                      %
                    </p>
                  )}
              </Fragment>
            );
          })}
      </fieldset>
    ));
}
