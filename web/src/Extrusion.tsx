import { useState } from "react";
import { Ruler, Scan } from "lucide-react";
import { fmt, type Extrusion, type Vertex } from "./data";

export function Dimensions({
  vertices,
  update,
  busy,
}: {
  vertices: Vertex[];
  update: (v: Vertex[]) => void;
  busy: boolean;
}) {
  const xs = vertices.map((p) => Number(p.x)),
    ys = vertices.map((p) => Number(p.y));
  const x = Math.min(...xs),
    y = Math.min(...ys);
  const width = Math.max(...xs) - x,
    height = Math.max(...ys) - y;
  const initialWidth = String(Number(width.toPrecision(13))),
    initialHeight = String(Number(height.toPrecision(13)));
  const [w, setWidth] = useState(initialWidth);
  const [h, setHeight] = useState(initialHeight);
  const valid =
    width > 0 && height > 0 && vertices.every((p) => p.x !== "" && p.y !== "");
  return (
    <form
      className="card dimensions"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || busy) return;
        update(
          vertices.map((p) => ({
            x:
              w === initialWidth
                ? p.x
                : x + ((Number(p.x) - x) * Number(w)) / width,
            y:
              h === initialHeight
                ? p.y
                : y + ((Number(p.y) - y) * Number(h)) / height,
          })),
        );
      }}
    >
      <strong>
        <Ruler /> Profile size
      </strong>
      <label>
        Width{" "}
        <div className="number">
          <input
            aria-label="Profile width"
            type="number"
            min={0.001}
            max={10000 - x}
            step="any"
            required
            disabled={busy || !valid}
            value={w}
            onChange={(e) => setWidth(e.target.value)}
          />
          <span>mm</span>
        </div>
      </label>
      <label>
        Height{" "}
        <div className="number">
          <input
            aria-label="Profile height"
            type="number"
            min={0.001}
            max={10000 - y}
            step="any"
            required
            disabled={busy || !valid}
            value={h}
            onChange={(e) => setHeight(e.target.value)}
          />
          <span>mm</span>
        </div>
      </label>
      <button type="submit" className="outline" disabled={busy || !valid}>
        Apply size
      </button>
      <small>
        {valid
          ? "Resizes about minimum X and Y. Choose Build solid to recompute."
          : "Enter a complete outline with positive width and height."}
      </small>
    </form>
  );
}

export function FaceInspector({
  solid,
  id,
  select,
}: {
  solid: Extrusion;
  id: number;
  select: (i: number) => void;
}) {
  const face = solid.faces[id];
  return (
    <div className="faceInspect">
      <label>
        <Scan /> Inspect face
        <select
          aria-label="Inspect face"
          value={id}
          onChange={(e) => select(Number(e.target.value))}
        >
          {solid.faces.map((f, i) => (
            <option key={i} value={i}>
              {f.name}
            </option>
          ))}
        </select>
      </label>
      <div aria-live="polite" className="faceFacts">
        <span>
          Area <b>{fmt(face.area * 1e6, 8)} mm²</b>
        </span>
        <span>
          Outward normal <b>{face.normal.map((v) => fmt(v, 5)).join(", ")}</b>
        </span>
        <span>
          Face centroid · XYZ{" "}
          <b>{face.center.map((v) => fmt(v * 1000, 6)).join(", ")} mm</b>
        </span>
      </div>
    </div>
  );
}
