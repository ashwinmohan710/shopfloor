import { down, partsAt, type Fault, type Part, type Run } from "./floor.ts";

export const INKS = ["#ffd23f", "#ff8c42", "#ff6b6b", "#7bdff2", "#9be564", "#f7f7f2", "#f4a6a6", "#2ec4b6", "#d9b47f", "#a9c6ff"];

const W = 640;
const CELL = 112;

/** Machines sit in two staggered rows so parts visibly travel across the floor. */
export function layout(machines: number) {
  const perRow = Math.ceil(machines / 2);
  const gap = (W - 120) / perRow;
  return Array.from({ length: machines }, (_, m) => {
    const column = Math.floor(m / 2);
    return { x: 60 + gap * column + gap / 2 - CELL / 2 + (m % 2 ? gap / 6 : -gap / 6), y: m % 2 ? 232 : 62 };
  });
}

function position(part: Part, spots: { x: number; y: number }[], total: number): [number, number] {
  if (part.where === "start") return [26, 200 - (total - 1) * 15 + part.place * 30];
  if (part.where === "done") return [W - 26, 200 - (total - 1) * 15 + part.place * 30];
  const spot = spots[part.machine];
  const width = Math.min(CELL, (W - 120) / Math.ceil(spots.length / 2) - 8);
  if (part.where === "work") return [spot.x + CELL / 2, spot.y + 45];
  const per = Math.floor(width / 24);
  return [spot.x + (CELL - width) / 2 + 13 + (part.place % per) * 24, spot.y + 108 + Math.floor(part.place / per) * 23];
}

type Props = {
  title: string;
  note: string;
  jobs: [number, number][][];
  runs: Run[];
  faults: Fault[];
  machines: number;
  time: number;
  finish: number;
  onBreak: (machine: number) => void;
};

export function Floor({ title, note, jobs, runs, faults, machines, time, finish, onBreak }: Props) {
  const spots = layout(machines);
  const width = Math.min(CELL, (W - 120) / Math.ceil(machines / 2) - 8);
  const parts = partsAt(jobs, runs, time);
  const finished = parts.filter((p) => p.where === "done").length;
  const over = time >= finish;
  return (
    <section className={over ? "floor over" : "floor"}>
      <header>
        <div>
          <h2>{title}</h2>
          <p>{note}</p>
        </div>
        <dl>
          <dt>{over ? "Finished at" : "Jobs out"}</dt>
          <dd>{over ? `${finish} min` : `${finished} / ${jobs.length}`}</dd>
        </dl>
      </header>
      <svg viewBox={`0 0 ${W} 400`} role="group" aria-label={`${title} floor plan`}>
        <rect className="wall" x="2" y="2" width={W - 4} height="396" />
        <path className="wall thin" d={`M52 2V150M52 250V398M${W - 52} 2V150M${W - 52} 250V398`} />
        <text className="zone" transform="translate(20 390) rotate(-90)">RAW STOCK</text>
        <text className="zone" transform={`translate(${W - 14} 390) rotate(-90)`}>SHIPPING</text>
        {spots.map((spot, m) => {
          const fault = down(faults, m, time);
          const run = runs.find((r) => r.machine === m && r.start <= time && time < r.end);
          const x = spot.x + (CELL - width) / 2;
          return (
            <g
              key={m}
              className={`machine ${fault ? "broken" : run ? "busy" : ""}`}
              tabIndex={0}
              role="button"
              aria-label={fault ? `Machine ${m + 1}, broken` : `Break machine ${m + 1}`}
              onClick={() => onBreak(m)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onBreak(m))}
            >
              <rect x={x} y={spot.y} width={width} height="88" />
              <rect className="bed" x={x + 8} y={spot.y + 22} width={width - 16} height="46" />
              <text x={x + 7} y={spot.y + 15}>M{m + 1}</text>
              {fault && <text className="alarm" x={x + width / 2} y={spot.y + 82}>DOWN {Math.ceil(fault.at + fault.minutes - time)}</text>}
              {!fault && run && (
                <rect className="progress" x={x + 8} y={spot.y + 74} height="6" width={((width - 16) * (time - run.start)) / (run.end - run.start)} />
              )}
            </g>
          );
        })}
        {parts.map((part) => {
          const [x, y] = position(part, spots, jobs.length);
          return (
            <g key={part.job} className="part" style={{ transform: `translate(${x}px, ${y}px)` }}>
              <circle r={part.where === "work" ? 15 : 11} fill={INKS[part.job % INKS.length]} />
              <text>{part.job + 1}</text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}
