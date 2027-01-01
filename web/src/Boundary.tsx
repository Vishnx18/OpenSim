import { type Boundary, type Vertex, type Data, isEdges } from "./data";

export function defaults(points: Vertex[]): Boundary[] {
  // Keep different fixed temperatures on non-touching edges.
  const n = points.length;
  const result: Boundary[] = points.map(() => ({
    kind: "Insulated",
    value: 0,
  }));
  result[n - 1] = { kind: "Temperature", value: 100 };
  result[1] =
    n === 3
      ? { kind: "Heat flux", value: -10000 }
      : { kind: "Temperature", value: 20 };
  return result;
}
export function changeOutline(
  data: Data,
  vertices: Vertex[],
  index?: number,
): Data {
  const before = data.edges;
  if (!isEdges(before)) return { ...data, vertices };
  if (index === undefined)
    return { ...data, vertices, edges: defaults(vertices) };
  const edges = [...before];
  if (vertices.length > edges.length)
    edges.splice(index + 1, 0, { ...edges[index] });
  else if (vertices.length < edges.length) {
    // A merged edge retains the condition from its starting vertex.
    edges.splice(index, 1);
  }
  return { ...data, vertices, edges };
}

type Editor = { edges: Boundary[]; update: (edges: Boundary[]) => void };
export const edgeName = (i: number, n: number) =>
  "Edge " + (i + 1) + " → " + (((i + 1) % n) + 1);
export function Condition({
  edges,
  update,
  i,
  external = false,
}: Editor & { i: number; external?: boolean }) {
  const edge = edges[i];
  const set = (value: Boundary) =>
    update(edges.map((e, j) => (i === j ? value : e)));
  const film = edge.kind === "Convection";
  const temp = edge.kind === "Temperature" || film;
  return (
    <>
      <select
        aria-label={"Edge " + (i + 1) + " condition"}
        value={edge.kind}
        onChange={(e) => {
          const kind = e.target.value as Boundary["kind"];
          set(
            kind === "Convection"
              ? { kind, value: 20, h: 25 }
              : { kind, value: kind === "Temperature" ? 20 : 0 },
          );
        }}
      >
        <option>Insulated</option>
        <option>Temperature</option>
        <option>Heat flux</option>
        <option>Convection</option>
      </select>
      {edge.kind === "Insulated" ? (
        <span className="adiabatic">No heat flow</span>
      ) : (
        <div className="number">
          <input
            aria-label={
              "Edge " +
              (i + 1) +
              " " +
              (film
                ? "ambient (°C)"
                : temp
                  ? "temperature (°C)"
                  : "heat flux (W/m²)")
            }
            form={external ? "inputs" : undefined}
            type="number"
            required
            step="any"
            min={temp ? -273.15 : -1e8}
            max={temp ? 4726.85 : 1e8}
            value={edge.value}
            onChange={(e) => set({ ...edge, value: e.target.value })}
          />
          <span>{film ? "Air °C" : temp ? "°C" : "W/m²"}</span>
        </div>
      )}
      {film && (
        <label className="filmInput">
          Heat transfer coefficient
          <div className="number">
            <input
              aria-label={"Edge " + (i + 1) + " coefficient"}
              form={external ? "inputs" : undefined}
              type="number"
              step="any"
              min="0.01"
              max="1000000"
              required
              value={edge.h ?? ""}
              onChange={(e) => set({ ...edge, h: e.target.value })}
            />
            <span>W/(m²·K)</span>
          </div>
        </label>
      )}
    </>
  );
}
export function Conditions({ edges, update }: Editor) {
  return (
    <>
      <p>
        Each edge joins the numbered vertices. Positive flux enters the panel.
        Choose temperature or convection for at least one edge.
      </p>
      {edges.map((_, i) => (
        <div key={i} className="edgeRow">
          <b>{edgeName(i, edges.length)}</b>
          <Condition i={i} edges={edges} update={update} />
        </div>
      ))}
    </>
  );
}

export function EdgeControls({
  edges,
  update,
  selected,
  choose,
  busy,
}: Editor & { selected: number; choose: (i: number) => void; busy: boolean }) {
  return (
    <fieldset className="edgeTools" disabled={busy}>
      <div className="edgeRow">
        <select
          aria-label="Selected edge"
          value={selected}
          onChange={(e) => choose(Number(e.target.value))}
        >
          {edges.map((edge, i) => (
            <option key={i} value={i}>
              {edgeName(i, edges.length)} ·{" "}
              {edge.kind === "Insulated"
                ? "Insulated"
                : edge.kind === "Convection"
                  ? "Air " + edge.value + " °C"
                  : edge.value +
                    (edge.kind === "Temperature" ? " °C" : " W/m²")}
            </option>
          ))}
        </select>
        <Condition i={selected} edges={edges} update={update} external />
      </div>
      <p>
        Pick an edge on the outline. Positive flux enters the panel. Use a fixed
        temperature or convection on at least one edge.
      </p>
    </fieldset>
  );
}
