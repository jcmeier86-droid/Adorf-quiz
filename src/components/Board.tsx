import { CountUp, places, reduced, useFlip, type Row } from "../util";
import { titleFor } from "../quiz";

export function Board({ rows, animate, final }: { rows: Row[]; animate: boolean; final?: boolean }) {
  const oldOrder = [...rows].sort((a, b) => b.prev - a.prev || a.name.localeCompare(b.name, "de")).map((r) => r.id);
  const order = rows.map((r) => r.id);
  const ref = useFlip(order, animate ? oldOrder : order, [rows.map((r) => `${r.id}${r.total}`).join()]);
  const pl = places(rows);
  const max = Math.max(1, ...rows.map((r) => r.total));
  const anim = animate && !reduced();
  return (
    <div className="board">
      {rows.map((r, i) => (
        <div key={r.id} ref={ref(r.id)} className={`row${pl[i] === 1 ? " first" : ""}`}>
          <span className="fill" style={{ width: `${(r.total / max) * 100}%`, transition: anim ? "width 1.1s cubic-bezier(.22,1,.36,1)" : "none" }} />
          <span className="pl">{pl[i]}.</span>
          <span className="nm">
            {r.name}
            {final && <small>{titleFor(r.total)}</small>}
          </span>
          {!final && r.round > 0 && <span className="rd">+{r.round}</span>}
          <span className="tot">{anim ? <CountUp from={r.prev} to={r.total} delay={500} /> : r.total}</span>
        </div>
      ))}
    </div>
  );
}
