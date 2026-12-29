"""The same floor and breakdowns, run three ways."""

import random
from dataclasses import asdict
from functools import lru_cache

from .floor import Breakdown, follow, makespan, most_work_left, simulate
from .instances import OPTIMAL, Instance, load
from .optimizer import plan, solve


@lru_cache(maxsize=16)
def first_order(name: str):
    return solve(load(name), [], [], 0, 4.0)


@lru_cache(maxsize=64)
def race(name: str, breakdowns: tuple[Breakdown, ...] = ()) -> dict:
    instance = load(name)
    events = list(breakdowns)
    rule = simulate(instance, most_work_left(instance), events)
    replanned = plan(instance, events, first=first_order(name))
    stuck = simulate(instance, follow(first_order(name)[0]), events)
    return {
        "instance": name,
        "machines": instance.machines,
        "jobs": [list(map(list, job)) for job in instance.jobs],
        "best_known": OPTIMAL[name],
        "breakdowns": [asdict(b) for b in breakdowns],
        "rule": {"makespan": makespan(rule), "runs": [asdict(r) for r in rule]},
        "optimizer": {
            "makespan": makespan(replanned.runs),
            "proven_optimal": replanned.proven_optimal,
            "runs": [asdict(r) for r in replanned.runs],
        },
        "no_replan_makespan": makespan(stuck),
    }


def surprise(instance: Instance, seed: int, count: int = 3) -> list[Breakdown]:
    """Random breakdowns, the same ones every time for a given seed."""
    rng = random.Random(seed)
    span = sum(m for job in instance.jobs for _, m in job) // instance.machines
    machines = rng.sample(range(instance.machines), min(count, instance.machines))
    times = sorted(rng.randint(span // 10, span * 3 // 4) for _ in machines)
    return [
        Breakdown(m, t, max(rng.randint(span // 10, span // 4), 1))
        for m, t in zip(machines, times, strict=True)
    ]
