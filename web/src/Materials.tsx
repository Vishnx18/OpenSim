import { useState, useRef } from "react";
import { Search, X, Check } from "lucide-react";
import { elasticDefaults, fmt, type Field, type Part } from "./data";

export function MaterialBrowser({
  parts,
  field,
  update,
}: {
  parts: Part[];
  field: Field;
  update: (parts: Part[]) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [search, find] = useState("");
  const [selected, pick] = useState(0);
  const [order, sort] = useState("name");
  const target = Math.min(selected, parts.length - 1);
  const rows = Object.entries(field.materials!).map(([name, v]) => ({
    name,
    rho: Number(v.density),
    k: Number(v.k),
    cp: field.capacities![name],
    sigma: Number(v.sigma) / 1e6,
    diffusivity:
      (1e6 * Number(v.k)) / (Number(v.density) * field.capacities![name]),
  }));
  const visible = rows
    .filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) =>
      order === "name"
        ? a.name.localeCompare(b.name)
        : Number(b[order as keyof typeof b]) -
          Number(a[order as keyof typeof a]),
    );
  return (
    <>
      <button
        type="button"
        className="catalogOpen"
        onClick={() => ref.current?.showModal()}
      >
        <Search />
        Compare materials
      </button>
      <dialog ref={ref} className="alloys" aria-label="Material library">
        <header>
          Material library
          <button
            type="button"
            className="push icon"
            aria-label="Close materials"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </header>
        <div className="modalbody">
          <div className="materialTools">
            <input
              type="search"
              placeholder="Search metals…"
              aria-label="Search materials"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
            <select
              aria-label="Sort materials"
              value={order}
              onChange={(e) => sort(e.target.value)}
            >
              <option value="name">Name A–Z</option>
              <option value="rho">Highest density</option>
              <option value="k">Highest conductivity</option>
              <option value="cp">Highest specific heat</option>
              <option value="diffusivity">Highest diffusivity</option>
              <option value="sigma">Highest electrical σ</option>
            </select>
            <select
              aria-label="Apply to section"
              value={target}
              onChange={(e) => pick(Number(e.target.value))}
            >
              {parts.map((part, i) => (
                <option key={i} value={i}>
                  Section {i + 1} · {part.material}
                </option>
              ))}
            </select>
          </div>
          <p>
            Choose a metal to apply it to section {target + 1}. These are
            illustrative room-temperature values. The bars compare thermal
            conductivity.
          </p>
          <div className="materialScroll">
            <table>
              <thead>
                <tr>
                  <th>Material</th>
                  <th>
                    Density
                    <br />
                    kg/m³
                  </th>
                  <th>
                    k<br />
                    W/(m·K)
                  </th>
                  <th>
                    cₚ
                    <br />
                    J/(kg·K)
                  </th>
                  <th>
                    Diffusivity
                    <br />
                    mm²/s
                  </th>
                  <th>
                    σ<br />
                    MS/m
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map(({ name, rho, k, cp, sigma, diffusivity }) => (
                  <tr key={name}>
                    <td>
                      <button
                        type="button"
                        aria-label={"Apply " + name}
                        onClick={() => {
                          update(
                            parts.map((p, i) =>
                              i === target
                                ? {
                                    ...p,
                                    material: name,
                                    ...field.materials![name],
                                    ...elasticDefaults(field, name),
                                    cp: undefined,
                                  }
                                : p,
                            ),
                          );
                          ref.current?.close();
                        }}
                      >
                        {name}
                        {parts[target].material === name && <Check />}
                      </button>
                    </td>
                    <td>{fmt(rho)}</td>
                    <td>
                      {k}
                      <i style={{ width: (k / 429) * 100 + "%" }} />
                    </td>
                    <td>{cp}</td>
                    <td>{fmt(diffusivity, 4)}</td>
                    <td>{sigma}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && (
              <p>
                No matching material. Choose Custom in a section to enter your
                own values.
              </p>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
