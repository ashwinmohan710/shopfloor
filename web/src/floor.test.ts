import assert from "node:assert/strict";
import { test } from "node:test";
import { down, partsAt, type Run } from "./floor.ts";

const jobs: [number, number][][] = [
  [[0, 3], [1, 2]],
  [[0, 2], [1, 4]],
];
const runs: Run[] = [
  { job: 0, step: 0, machine: 0, start: 0, end: 3 },
  { job: 1, step: 0, machine: 0, start: 3, end: 5 },
  { job: 0, step: 1, machine: 1, start: 3, end: 5 },
  { job: 1, step: 1, machine: 1, start: 5, end: 9 },
];

test("a job waits at the machine it needs next", () => {
  assert.deepEqual(partsAt(jobs, runs, 1)[1], { where: "queue", job: 1, machine: 0, place: 0 });
});

test("finished jobs line up in the order they ended", () => {
  assert.deepEqual(
    partsAt(jobs, runs, 9).map((p) => p.where === "done" && p.place),
    [0, 1],
  );
});

test("a fault covers its minutes only", () => {
  const faults = [{ machine: 1, at: 2, minutes: 3 }];
  assert.ok(down(faults, 1, 4));
  assert.equal(down(faults, 1, 5), undefined);
});
