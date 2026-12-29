export type Run = { job: number; step: number; machine: number; start: number; end: number };
export type Fault = { machine: number; at: number; minutes: number };
export type Side = { makespan: number; runs: Run[]; proven_optimal?: boolean };
export type Race = {
  instance: string;
  machines: number;
  jobs: [number, number][][];
  best_known: number;
  breakdowns: Fault[];
  rule: Side;
  optimizer: Side;
  no_replan_makespan: number;
};

export type Part =
  | { where: "work"; job: number; machine: number; progress: number }
  | { where: "queue"; job: number; machine: number; place: number }
  | { where: "start"; job: number; place: number }
  | { where: "done"; job: number; place: number };

export function down(faults: Fault[], machine: number, t: number): Fault | undefined {
  return faults.find((f) => f.machine === machine && f.at <= t && t < f.at + f.minutes);
}

/** Where every job is at minute t. A job between operations queues at its next machine. */
export function partsAt(jobs: [number, number][][], runs: Run[], t: number): Part[] {
  const byJob = jobs.map((_, job) => runs.filter((r) => r.job === job).sort((a, b) => a.step - b.step));
  const queues: { job: number; machine: number; since: number }[] = [];
  const parts: Part[] = [];
  const starting: number[] = [];
  const finished: { job: number; end: number }[] = [];
  byJob.forEach((list, job) => {
    const active = list.find((r) => r.start <= t && t < r.end);
    if (active) {
      const progress = (t - active.start) / (active.end - active.start);
      parts.push({ where: "work", job, machine: active.machine, progress });
      return;
    }
    const next = list.find((r) => r.start > t);
    if (!next) finished.push({ job, end: list[list.length - 1].end });
    else if (next.step === 0 && t <= 0) starting.push(job);
    else queues.push({ job, machine: next.machine, since: next.step ? list[next.step - 1].end : 0 });
  });
  queues.sort((a, b) => a.since - b.since || a.job - b.job);
  const places = new Map<number, number>();
  for (const q of queues) {
    const place = places.get(q.machine) ?? 0;
    places.set(q.machine, place + 1);
    parts.push({ where: "queue", job: q.job, machine: q.machine, place });
  }
  starting.forEach((job, place) => parts.push({ where: "start", job, place }));
  finished.sort((a, b) => a.end - b.end).forEach((f, place) => parts.push({ where: "done", job: f.job, place }));
  return parts.sort((a, b) => a.job - b.job);
}
