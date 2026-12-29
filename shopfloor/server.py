"""Web API and the built factory view."""

import threading
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .floor import Breakdown
from .instances import OPTIMAL, load
from .race import race, surprise

app = FastAPI(title="ShopFloor")
solving = threading.Lock()  # one solve at a time: CP-SAT already uses every core


class Fault(BaseModel):
    machine: int = Field(ge=0, lt=20)
    at: int = Field(ge=0, le=20000)
    minutes: int = Field(ge=1, le=1000)


class Request(BaseModel):
    instance: str
    breakdowns: list[Fault] = Field(default_factory=list, max_length=8)


@app.get("/api/instances")
def instances() -> list[dict]:
    return [{"name": n, "machines": load(n).machines, "jobs": len(load(n).jobs)} for n in OPTIMAL]


def checked(name: str):
    if name not in OPTIMAL:
        raise HTTPException(404, "unknown problem")
    return load(name)


@app.post("/api/race")
def run_race(body: Request) -> dict:
    instance = checked(body.instance)
    faults = sorted((Breakdown(f.machine, f.at, f.minutes) for f in body.breakdowns), key=lambda b: b.at)
    for n, fault in enumerate(faults):
        if fault.machine >= instance.machines:
            raise HTTPException(422, "no such machine")
        if any(f.machine == fault.machine and f.until > fault.at for f in faults[:n]):
            raise HTTPException(422, "that machine is already down at that time")
    with solving:
        return race(body.instance, tuple(faults))


@app.get("/api/surprise/{name}")
def surprise_faults(name: str, seed: int = 1) -> list[Fault]:
    return [Fault(machine=b.machine, at=b.at, minutes=b.minutes) for b in surprise(checked(name), seed)]


WEB = Path(__file__).resolve().parent.parent / "web" / "dist"
if WEB.exists():
    app.mount("/", StaticFiles(directory=WEB, html=True), name="web")
