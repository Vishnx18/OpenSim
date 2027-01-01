import { Zap, ArrowRight } from "lucide-react";
import { fmt, type Part, type JouleHeating } from "./data";
import { swatches } from "./Parts";

export function JoulePanel({
  info,
  parts,
  thermal,
  busy,
  transfer,
}: {
  info: JouleHeating;
  parts: Part[];
  thermal: boolean;
  busy: boolean;
  transfer: () => void;
}) {
  const terminal = info.voltage * info.current;
  const total = info.section_power.reduce((a, b) => a + b, 0);
  const limited = info.section_power.some((w) => w > 1e6);
  return (
    <section className="card joulePanel">
      <header>
        <Zap /> Joule heating
        <button
          type="button"
          className="primary push"
          onClick={transfer}
          disabled={busy || limited}
        >
          {thermal ? "Use section averages" : "Use DC losses"} <ArrowRight />
        </button>
      </header>
      <div className="jouleSummary">
        <b>{fmt(total)} W generated</b>
        <span>
          {fmt(info.current)} A × {fmt(info.voltage)} V = {fmt(terminal)} W
        </span>
      </div>
      <ol>
        {info.section_power.map((watts, i) => {
          const percent = total ? (watts * 100) / total : 0;
          const name = parts[i].material;
          return (
            <li key={i}>
              <span>
                {i + 1} · {name}
              </span>
              <div aria-hidden="true">
                <i
                  style={{ width: percent + "%", background: swatches[name] }}
                />
              </div>
              <b>{fmt(watts)} W</b>
              <span>{fmt(percent, 4)}%</span>
            </li>
          );
        })}
      </ol>
      {limited ? (
        <p className="warning" role="alert">
          A section exceeds 1 MW. Lower the voltage before transferring heat.
        </p>
      ) : (
        <p>
          {thermal
            ? "DC losses are recalculated cell by cell. Section averages create a separate copy with editable uniform heating."
            : "Use DC losses to open a separate heat case with both ends at 20 °C. Change cooling or voltage there."}
        </p>
      )}
    </section>
  );
}
