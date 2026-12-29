import type { Fault, Run } from "./floor.ts";
import { INKS } from "./Floor.tsx";

type Props = { title: string; runs: Run[]; faults: Fault[]; machines: number; span: number; time: number };

export function Timeline({ title, runs, faults, machines, span, time }: Props) {
  const x = (t: number) => 40 + (t / span) * 950;
  return (
    <figure>
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 1000 ${machines * 24 + 4}`} aria-label={`${title} schedule by machine`}>
        {Array.from({ length: machines }, (_, m) => (
          <text key={m} className="row" x="0" y={m * 24 + 17}>M{m + 1}</text>
        ))}
        {runs.map((r) => (
          <rect key={`${r.job}-${r.step}`} x={x(r.start)} y={r.machine * 24 + 2} width={Math.max(x(r.end) - x(r.start) - 1, 1)} height="20" fill={INKS[r.job % INKS.length]}>
            <title>{`Job ${r.job + 1} on M${r.machine + 1}, minute ${r.start} to ${r.end}`}</title>
          </rect>
        ))}
        {faults.map((f) => (
          <rect key={`${f.machine}-${f.at}`} className="outage" x={x(f.at)} y={f.machine * 24 + 2} width={x(f.at + f.minutes) - x(f.at)} height="20" />
        ))}
        <line className="now" x1={x(Math.min(time, span))} x2={x(Math.min(time, span))} y1="0" y2={machines * 24 + 4} />
      </svg>
    </figure>
  );
}
