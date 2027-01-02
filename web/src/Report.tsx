import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { fmt, type Run, type Solver } from "./data";

export function Report({
  s,
  name,
  run,
}: {
  s: Solver;
  name: string;
  run: Run;
}) {
  const [printing, setPrinting] = useState(
    () => window.matchMedia("print").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("print");
    const toggle = () => setPrinting(media.matches);
    const prepare = () => flushSync(() => setPrinting(true));
    window.addEventListener("beforeprint", prepare);
    window.addEventListener("afterprint", toggle);
    media.addEventListener("change", toggle);
    return () => {
      window.removeEventListener("beforeprint", prepare);
      window.removeEventListener("afterprint", toggle);
      media.removeEventListener("change", toggle);
    };
  }, []);
  if (!printing) return null;
  const wedge = run.result.mesh?.extrusion?.heat;
  return (
    <article className="paper">
      <h2>OpenSim · {name}</h2>
      <p>
        {s.name} · {run.method} · {run.case.version}
      </p>
      <h3>Results in SI</h3>
      <table>
        <tbody>
          {[...run.result.metrics, ...run.result.diagnostics].map((v, i) => (
            <tr key={i}>
              <th>{v.label}</th>
              <td>{fmt(v.value, 8)}</td>
              <td>{v.unit}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {run.result.warnings.map((w) => (
        <p key={w}>{w}</p>
      ))}
      {run.result.mesh?.extrusion && (
        <>
          <h3>Exterior faces</h3>
          <table>
            <thead>
              <tr>
                <th>Face</th>
                <th>Area (m²)</th>
                <th>Centroid (m)</th>
                <th>Outward normal</th>
                {wedge && (
                  <>
                    <th>Mean (K)</th>
                    <th>Outward (W)</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {run.result.mesh.extrusion.faces.map((f, i) => (
                <tr key={f.name}>
                  <th>{f.name}</th>
                  <td>{fmt(f.area, 8)}</td>
                  <td>{f.center.map((v) => fmt(v)).join(", ")}</td>
                  <td>{f.normal.map((v) => fmt(v)).join(", ")}</td>
                  {wedge && (
                    <>
                      <td>{fmt(wedge.face_mean[i], 8)}</td>
                      <td>{fmt(wedge.outward[i], 8)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <h3>Assumptions</h3>
      <p>{run.theory.equations}</p>
      <p>
        {run.theory.assumptions} {run.theory.conventions}
      </p>
      <h3>Numerical verification</h3>
      <table>
        <thead>
          <tr>
            <th>Reference</th>
            <th>Error</th>
            <th>Tolerance</th>
            <th>Unit</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {run.verification.map((v) => (
            <tr key={v.reference}>
              <td>{v.reference}</td>
              <td>{fmt(v.error)}</td>
              <td>{fmt(v.tolerance)}</td>
              <td>{v.unit}</td>
              <td>{v.error <= v.tolerance ? "Pass" : "Fail"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Inputs in SI</h3>
      <pre>{JSON.stringify(run.case.inputs, null, 2)}</pre>
      <p>
        Input SHA-256 · {run.fingerprint}
        <br />
        Source SHA-256 · {run.source_digest}
        <br />
        Build {run.build} · {JSON.stringify(run.environment)}
      </p>
      <p>
        Educational model. Check material properties and validate the result
        independently before engineering use.
      </p>
    </article>
  );
}
