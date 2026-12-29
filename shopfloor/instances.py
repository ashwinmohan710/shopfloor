"""The classic job shop problems from Beasley's OR-Library."""

import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

LIBRARY = Path(__file__).resolve().parent.parent / "data" / "jobshop1.txt"
# Best makespans proven for these instances in the scheduling literature.
OPTIMAL = {"ft06": 55, "ft10": 930, "la01": 666, "la16": 945, "abz5": 1234}


@dataclass(frozen=True)
class Instance:
    name: str
    machines: int
    jobs: tuple[tuple[tuple[int, int], ...], ...]  # each job: (machine, minutes) in order


def parse(text: str, name: str) -> Instance:
    block = text.split(f"instance {name}\n", 1)
    if len(block) != 2:
        block = re.split(rf"instance {name}\s*?\n", text, maxsplit=1)
    lines = block[1].splitlines()
    start = next(i for i, line in enumerate(lines) if re.fullmatch(r"\s*\d+\s+\d+\s*", line))
    count, machines = map(int, lines[start].split())
    jobs = []
    for line in lines[start + 1 : start + 1 + count]:
        numbers = list(map(int, line.split()))
        jobs.append(tuple(zip(numbers[0::2], numbers[1::2], strict=True)))
    return Instance(name, machines, tuple(jobs))


@lru_cache
def load(name: str) -> Instance:
    if name not in OPTIMAL:
        raise KeyError(name)
    return parse(LIBRARY.read_text().replace("\r", ""), name)
