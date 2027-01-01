import { changeOutline, Conditions } from "./Boundary";
import { PartInputs } from "./Parts";
import { VertexInputs } from "./Sketch";
import { LinkInputs } from "./Network";
import {
  inputScale,
  active,
  isParts,
  isContacts,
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
  return [...new Set(fields.map(([, f]) => f.group))]
    .filter((g) => (only ? g === only : g !== "Edge conditions"))
    .map((group) => (
      <fieldset key={group}>
        <legend>{group}</legend>
        {fields
          .filter(([, f]) => f.group === group && active(f, data))
          .map(([k, f]) => {
            const value = data[k];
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
                  field={f}
                  contacts={
                    isContacts(data.contacts) ? data.contacts : undefined
                  }
                  update={(parts, contacts) =>
                    edit({
                      ...data,
                      [k]: parts,
                      ...(contacts ? { contacts } : {}),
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
              <label key={k} title={help}>
                <span>{title}</span>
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
              </label>
            );
          })}
      </fieldset>
    ));
}
