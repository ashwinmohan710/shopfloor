"""Plan each machine's job order with OR-Tools CP-SAT, and replan around breakdowns."""

from dataclasses import dataclass

from ortools.sat.python import cp_model

from .floor import Breakdown, Run, follow, makespan, simulate
from .instances import Instance


@dataclass
class Plan:
    runs: list[Run]
    proven_optimal: bool  # whether the last solve proved nothing shorter exists


def solve(instance: Instance, done: list[Run], known: list[Breakdown], now: int, seconds: float):
    """Best job order per machine, keeping what already started before `now`."""
    model = cp_model.CpModel()
    horizon = sum(m for job in instance.jobs for _, m in job) + sum(b.minutes for b in known) + now
    started = {(r.job, r.step): r for r in done if r.start < now}
    starts, intervals = {}, [[] for _ in range(instance.machines)]
    for job, steps in enumerate(instance.jobs):
        previous_end = None
        for step, (machine, minutes) in enumerate(steps):
            run = started.get((job, step))
            if run:
                # Already on a machine: fixed. A breakdown now pushes its finish back.
                length = run.end - run.start
                if run.end > now:
                    length += sum(b.minutes for b in known if b.machine == machine and b.at == now)
                start = model.new_constant(run.start)
                end = model.new_constant(run.start + length)
            else:
                length = minutes
                start = model.new_int_var(now, horizon, f"s{job}_{step}")
                end = model.new_int_var(now, horizon, f"e{job}_{step}")
            interval = model.new_interval_var(start, length, end, f"i{job}_{step}")
            intervals[machine].append(interval)
            starts[job, step] = start
            if previous_end is not None:
                model.add(start >= previous_end)
            previous_end = end
        model.add(previous_end <= horizon)
    for b in known:
        # A job caught on the machine already carries the downtime in its fixed length.
        busy = any(r.machine == b.machine and r.end > now for r in started.values())
        if b.until > now and not busy:
            intervals[b.machine].append(model.new_interval_var(now, b.until - now, b.until, "down"))
    for machine in intervals:
        model.add_no_overlap(machine)
    end = model.new_int_var(0, horizon, "makespan")
    for job, steps in enumerate(instance.jobs):
        model.add(end >= starts[job, len(steps) - 1] + steps[-1][1])
    model.minimize(end)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = seconds
    solver.parameters.num_workers = 8
    solver.parameters.random_seed = 1
    status = solver.solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise RuntimeError("no schedule found in time")
    order = [[] for _ in range(instance.machines)]
    for (job, step), _ in sorted(starts.items(), key=lambda item: (solver.value(item[1]), item[0])):
        order[instance.jobs[job][step][0]].append((job, step))
    return order, status == cp_model.OPTIMAL


def plan(instance: Instance, breakdowns: list[Breakdown], seconds: float = 4.0, first=None) -> Plan:
    """Plan at the start, then replan at each breakdown, knowing only what has happened so far."""
    order, optimal = first or solve(instance, [], [], 0, seconds)
    runs = simulate(instance, follow(order), [])
    known: list[Breakdown] = []
    for breakdown in sorted(breakdowns, key=lambda b: (b.at, b.machine)):
        known.append(breakdown)
        together = [b for b in breakdowns if b.at == breakdown.at]
        if breakdown is not together[-1] and len(together) > 1:
            continue
        fresh, optimal = solve(instance, runs, known, breakdown.at, seconds)
        revised = simulate(instance, follow(fresh), known)
        kept = simulate(instance, follow(order), known)
        # Under a time limit the new search can come out behind the plan already running.
        if makespan(revised) < makespan(kept):
            order, runs = fresh, revised
        else:
            runs = kept
    return Plan(runs, optimal)
