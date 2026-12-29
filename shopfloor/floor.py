"""A SimPy model of the factory floor. Machines take jobs in the order a policy picks, and can break."""

from collections.abc import Callable
from dataclasses import dataclass

import simpy

from .instances import Instance


@dataclass(frozen=True)
class Breakdown:
    machine: int
    at: int
    minutes: int

    @property
    def until(self) -> int:
        return self.at + self.minutes


@dataclass
class Run:
    job: int
    step: int
    machine: int
    start: int
    end: int


# (job, step) pairs waiting at a machine -> the one to start now, or None to stay idle
Policy = Callable[[int, list[tuple[int, int]]], tuple[int, int] | None]


def most_work_left(instance: Instance) -> Policy:
    """A common shop floor rule: serve the job with the most processing still ahead of it."""

    def choose(_: int, waiting: list[tuple[int, int]]) -> tuple[int, int]:
        def left(item: tuple[int, int]) -> int:
            job, step = item
            return sum(minutes for _, minutes in instance.jobs[job][step:])

        return max(waiting, key=lambda item: (left(item), -item[0]))

    return choose


def follow(order: list[list[tuple[int, int]]]) -> Policy:
    """Run each machine in a planned sequence, waiting for the planned job even if another is ready."""
    position = [0] * len(order)

    def choose(machine: int, waiting: list[tuple[int, int]]) -> tuple[int, int] | None:
        planned = order[machine][position[machine]]
        if planned not in waiting:
            return None
        position[machine] += 1
        return planned

    return choose


def simulate(instance: Instance, policy: Policy, breakdowns: list[Breakdown]) -> list[Run]:
    env = simpy.Environment()
    waiting: list[list[tuple[int, int]]] = [[] for _ in range(instance.machines)]
    wake = [env.event() for _ in range(instance.machines)]
    runs: list[Run] = []

    def arrive(job: int, step: int) -> None:
        machine = instance.jobs[job][step][0]
        waiting[machine].append((job, step))
        if not wake[machine].triggered:
            wake[machine].succeed()

    def repaired_at(machine: int, now: float) -> float:
        return max(
            (b.until for b in breakdowns if b.machine == machine and b.at <= now < b.until), default=now
        )

    def work(machine: int, minutes: int):
        """Spend the processing time, pausing while the machine is broken."""
        left = minutes
        while left > 0:
            if repaired_at(machine, env.now) > env.now:
                yield env.timeout(repaired_at(machine, env.now) - env.now)
                continue
            upcoming = [b.at for b in breakdowns if b.machine == machine and b.at > env.now]
            step = min([left] + [at - env.now for at in upcoming])
            yield env.timeout(step)
            left -= step

    def machine_process(machine: int):
        while True:
            # Let every arrival at this instant land before choosing.
            yield env.timeout(0)
            if repaired_at(machine, env.now) > env.now:
                yield env.timeout(repaired_at(machine, env.now) - env.now)
                continue
            chosen = policy(machine, waiting[machine]) if waiting[machine] else None
            if chosen is None:
                wake[machine] = env.event()
                yield wake[machine]
                continue
            waiting[machine].remove(chosen)
            job, step = chosen
            start = int(env.now)
            yield from work(machine, instance.jobs[job][step][1])
            runs.append(Run(job, step, machine, start, int(env.now)))
            if step + 1 < len(instance.jobs[job]):
                arrive(job, step + 1)

    for job in range(len(instance.jobs)):
        arrive(job, 0)
    for machine in range(instance.machines):
        env.process(machine_process(machine))
    env.run()
    expected = sum(len(job) for job in instance.jobs)
    if len(runs) != expected:
        raise RuntimeError(f"the plan stalled after {len(runs)} of {expected} operations")
    return sorted(runs, key=lambda r: (r.start, r.machine))


def makespan(runs: list[Run]) -> int:
    return max(run.end for run in runs)
