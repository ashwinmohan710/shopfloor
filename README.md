# ShopFloor

Job shop scheduling you can break. Two copies of the same factory run side by side: one picks the next job with a common rule of thumb (most work remaining first), the other follows a plan from the OR-Tools CP-SAT solver and replans when something fails. Click any machine to take it offline and watch both floors cope.

![Two factory floors with two machines down](docs/floors.png)

## Run it

Python 3.10 or newer and Node 22.

```
pip install -r requirements.txt
cd web && npm ci && npm run build && cd ..
uvicorn shopfloor.server:app
```

Open http://localhost:8000.

## How it works

- The problems are ft06, ft10, la01, la16 and abz5 from Beasley's [OR-Library](https://people.brunel.ac.uk/~mastjjb/jeb/orlib/jobshopinfo.html) (`data/jobshop1.txt`). Their best possible finish times without breakdowns are published, so the solver has a known target.
- A SimPy model runs both floors. A job caught on a failed machine pauses and resumes after the repair.
- The solver only learns about a breakdown when it happens. At that minute it keeps everything already started, plans the rest again, and keeps the old order if the new search did not beat it.
- "Solver if it never replanned" runs the first plan unchanged through the same breakdowns, to show what replanning was worth.

![Finished race with the schedule for each machine](docs/result.png)

## Limits

- Replans get 4 seconds. On the 10 by 10 problems the answer is sometimes the best found and not proven shortest, and the page says which.
- A plan that is best for the moment can still lose once a later, unknown breakdown arrives. Now and then the rule of thumb or the old plan comes out ahead.
- There is no travel time between machines and no setup time. Moving parts on screen are for reading the schedule.
- Times are the benchmark's abstract units, shown as minutes.

## Tests

```
pip install -r requirements-dev.txt
pytest
cd web && npm test
```

The tests check every schedule for double booked machines and out of order steps, and that the solver reaches the published optimum on ft06 and la01.
