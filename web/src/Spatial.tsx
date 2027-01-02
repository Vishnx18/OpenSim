import type { Selection } from "./circular";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { Box, PanelsTopLeft } from "lucide-react";
import type { Run } from "./data";
import type { StudioProps } from "./Studio";
const Studio = lazy(() => import("./Studio"));
export function Space(props: StudioProps) {
  return (
    <Suspense
      fallback={
        <section className="card">
          <header>Preparing 3D view…</header>
        </section>
      }
    >
      <Studio {...props} />
    </Suspense>
  );
}
export function Spatial({
  run,
  children,
  selection,
  extrude,
}: {
  run?: Run;
  children: ReactNode;
  selection?: Selection;
  extrude?: (depth: number) => void;
}) {
  const [tab, set] = useState<boolean | null>(null);
  const [depth, thicken] = useState(25);
  const active = tab ?? !!run?.result.mesh?.extrusion;
  return (
    <>
      {run && (
        <div className="spatialTabs">
          <button onClick={() => set(false)} aria-pressed={!active}>
            <PanelsTopLeft /> {run.result.mesh ? "Edit outline" : "Model"}
          </button>
          <button onClick={() => set(true)} aria-pressed={active}>
            <Box />
            3D view
          </button>
          {extrude && (
            <button onClick={() => extrude(depth)}>
              <Box /> Extrude sketch
            </button>
          )}
        </div>
      )}
      {run && active ? (
        <Space run={run} selection={selection} preview={{ depth, thicken }} />
      ) : (
        children
      )}
    </>
  );
}
