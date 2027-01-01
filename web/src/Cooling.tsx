import { Trash2, Wind } from "lucide-react";
import { exposed, faceName } from "./filmGroups";
import {
  display,
  fmt,
  type Field,
  type Film,
  type FilmSurface,
  type Part,
} from "./data";

export function CoolingEditor({
  parts,
  field,
  films,
  update,
}: {
  parts: Part[];
  field: Field;
  films: Film[];
  update: (films: Film[]) => void;
}) {
  const groups = exposed(parts, field);
  const unassigned = groups.filter(
    (g) => !films.some((f) => g.section === f.section && g.face === f.face),
  );
  return (
    <div className="films">
      <p>
        Choose a section and an outward direction. A cooled end replaces its
        fixed temperature. Side groups include cavity walls.
      </p>
      <select
        aria-label="Add cooling surface"
        disabled={!unassigned.length}
        value=""
        onChange={(e) => {
          const group = unassigned[Number(e.target.value)];
          update([...films, { ...group, h: 50, ambient: 20 }]);
        }}
      >
        <option value="" disabled>
          {unassigned.length ? "Add cooling surface…" : "All groups assigned"}
        </option>
        {unassigned.map((g, i) => (
          <option key={i} value={i}>
            {faceName(g.section, g.face, parts.length)}
          </option>
        ))}
      </select>
      {films.map((film, i) => {
        const title = faceName(film.section, film.face, parts.length);
        return (
          <div className="filmRow" key={title}>
            <div>
              <b>{title}</b>
              <button
                type="button"
                aria-label={"Remove cooling " + title}
                onClick={() => update(films.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </button>
            </div>
            {!groups.some(
              (g) => g.section === film.section && g.face === film.face,
            ) && (
              <p role="alert">
                This surface is covered. Remove this condition or edit the
                profile.
              </p>
            )}
            {(["ambient", "h"] as const).map((key) => {
              const ambient = key === "ambient";
              const name = ambient ? "Ambient" : "Coefficient";
              return (
                <label key={key}>
                  {name}
                  <div className="number">
                    <input
                      type="number"
                      aria-label={name + " " + title}
                      required
                      min={ambient ? -272.15 : 0.1}
                      max={ambient ? 2726.85 : 100000}
                      step="any"
                      value={film[key]}
                      onChange={(e) =>
                        update(
                          films.map((f, j) =>
                            i === j ? { ...f, [key]: e.target.value } : f,
                          ),
                        )
                      }
                    />
                    <span>{ambient ? "°C" : "W/(m²·K)"}</span>
                  </div>
                </label>
              );
            })}
          </div>
        );
      })}
      {films.length > 0 && (
        <button type="button" className="outline" onClick={() => update([])}>
          Clear surface cooling
        </button>
      )}
    </div>
  );
}

export function SurfaceResults({
  surfaces,
  count,
}: {
  surfaces: FilmSurface[];
  count: number;
}) {
  return (
    <section className="card surfaceResults">
      <header>
        <Wind />
        Surface cooling
      </header>
      <div className="scroll">
        <table aria-label="Surface heat transfer">
          <thead>
            <tr>
              <th>Surface</th>
              <th>Area (mm²)</th>
              <th>Mean (°C)</th>
              <th>Out (W)</th>
            </tr>
          </thead>
          <tbody>
            {surfaces.map((s) => (
              <tr key={s.section + s.face}>
                <td>{faceName(s.section, s.face, count)}</td>
                <td>{fmt(s.area * 1e6)}</td>
                <td>{fmt(display(s.mean_temperature, "K"))}</td>
                <td>{fmt(s.power)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Positive power leaves the solid. Negative power heats it. Select Surface
        flux or Surface temperature in the 3D view to inspect faces.
      </p>
    </section>
  );
}
