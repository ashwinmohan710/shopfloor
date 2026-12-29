import pytest

from shopfloor.floor import Breakdown, makespan, most_work_left, simulate
from shopfloor.instances import Instance, load
from shopfloor.optimizer import plan
from shopfloor.race import race, surprise

TINY = Instance("tiny", 2, (((0, 3), (1, 2)), ((0, 2), (1, 4))))


def valid(instance, runs, breakdowns=()):
    """No machine does two things at once, job steps stay in order, and broken time is not worked."""
    for m in range(instance.machines):
        busy = sorted((r.start, r.end) for r in runs if r.machine == m)
        assert all(a[1] <= b[0] for a, b in zip(busy, busy[1:], strict=False))
    by_step = {(r.job, r.step): r for r in runs}
    for (job, step), run in by_step.items():
        minutes = instance.jobs[job][step][1]
        down = sum(
            max(0, min(run.end, b.until) - max(run.start, b.at))
            for b in breakdowns
            if b.machine == run.machine
        )
        assert run.end - run.start - down == minutes
        if step:
            assert run.start >= by_step[job, step - 1].end


def test_parses_the_library():
    ft06 = load("ft06")
    assert ft06.machines == 6 and len(ft06.jobs) == 6
    assert ft06.jobs[0][0] == (2, 1)


@pytest.mark.parametrize("name,best", [("ft06", 55), ("la01", 666)])
def test_optimizer_reaches_the_published_optimum(name, best):
    result = plan(load(name), [])
    valid(load(name), result.runs)
    assert makespan(result.runs) == best and result.proven_optimal


def test_a_broken_machine_pauses_its_job():
    fault = Breakdown(0, 1, 5)
    runs = simulate(TINY, most_work_left(TINY), [fault])
    valid(TINY, runs, [fault])
    assert makespan(runs) > makespan(simulate(TINY, most_work_left(TINY), []))


def test_replanning_stays_valid_and_never_rewrites_the_past():
    instance = load("ft06")
    faults = surprise(instance, seed=4)
    before = plan(instance, []).runs
    after = plan(instance, faults).runs
    valid(instance, after, faults)
    first = faults[0].at
    past = {(r.job, r.step, r.start) for r in before if r.start < first}
    assert past <= {(r.job, r.step, r.start) for r in after}


def test_replanning_is_no_worse_than_keeping_the_old_order():
    for seed in range(6):
        result = race("ft06", tuple(surprise(load("ft06"), seed)))
        assert result["optimizer"]["makespan"] <= result["no_replan_makespan"]
