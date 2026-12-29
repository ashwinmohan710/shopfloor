import { useCallback, useEffect, useRef, useState } from "react";
import { Floor } from "./Floor.tsx";
import { down, type Fault, type Race } from "./floor.ts";
import { Timeline } from "./Timeline.tsx";

const PROBLEMS = [
  ["ft06", "6 jobs, 6 machines"],
  ["la01", "10 jobs, 5 machines"],
  ["ft10", "10 jobs, 10 machines"],
  ["la16", "10 jobs, 10 machines"],
  ["abz5", "10 jobs, 10 machines"],
];

async function getRace(instance: string, breakdowns: Fault[]): Promise<Race> {
  const response = await fetch("/api/race", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ instance, breakdowns }),
  });
  if (!response.ok) throw new Error((await response.json()).detail ?? "The server could not run that.");
  return response.json();
}

export function App() {
  const [problem, setProblem] = useState("ft06");
  const [race, setRace] = useState<Race | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [pace, setPace] = useState(1);
  const [repair, setRepair] = useState(0.15);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [charts, setCharts] = useState(false);
  const seed = useRef(0);
  const request = useRef(0);

  const load = useCallback(async (name: string, faults: Fault[], restart: boolean) => {
    const mine = ++request.current;
    setBusy(true);
    setMessage("");
    try {
      const result = await getRace(name, faults);
      if (mine !== request.current) return;
      setRace(result);
      if (restart) {
        setTime(0);
        setPlaying(true);
      }
    } catch (error) {
      if (mine === request.current) setMessage((error as Error).message);
    } finally {
      if (mine === request.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    load(problem, [], true);
  }, [problem, load]);

  const span = race ? Math.max(race.rule.makespan, race.optimizer.makespan) : 1;
  // A full race takes about 30 seconds at normal pace, whatever the problem's size.
  useEffect(() => {
    if (!playing || busy) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const step = Math.min(now - last, 100);
      last = now;
      setTime((t) => Math.min(t + (step / 30000) * span * pace, span));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, busy, pace, span]);

  useEffect(() => {
    if (time >= span && race) {
      setPlaying(false);
      setMessage("");
    }
  }, [time, span, race]);

  const breakMachine = (machine: number) => {
    if (!race || busy) return;
    const at = Math.floor(time);
    const total = race.jobs.flat().reduce((sum, [, minutes]) => sum + minutes, 0) / race.machines;
    const minutes = Math.min(Math.max(Math.round(total * repair), 1), 1000);
    if (time >= span) return setMessage("The race is over. Rewind, then break a machine.");
    if (down(race.breakdowns, machine, at) || race.breakdowns.some((f) => f.machine === machine && f.at >= at && f.at < at + minutes))
      return setMessage(`M${machine + 1} already has an outage in that window.`);
    if (race.breakdowns.length >= 8) return setMessage("Eight breakdowns is the limit. Clear the floor to start again.");
    setTime(at);
    load(race.instance, [...race.breakdowns, { machine, at, minutes }], false);
  };

  const surpriseMe = async () => {
    seed.current += 1;
    const faults = await (await fetch(`/api/surprise/${problem}?seed=${seed.current}`)).json();
    load(problem, faults, true);
  };

  const clock = Math.floor(time);
  const over = race && time >= span;
  const lead = race ? race.rule.makespan - race.optimizer.makespan : 0;

  return (
    <main>
      <div className="title">
        <h1>ShopFloor</h1>
        <p>Two copies of one factory. One follows a shop rule of thumb, one replans with a solver. Click any machine to break it.</p>
      </div>
      <nav aria-label="Controls">
        <label>
          Problem
          <select value={problem} onChange={(e) => setProblem(e.target.value)}>
            {PROBLEMS.map(([name, size]) => (
              <option key={name} value={name}>{`${name.toUpperCase()}: ${size}`}</option>
            ))}
          </select>
        </label>
        <label>
          Repairs take
          <select value={repair} onChange={(e) => setRepair(Number(e.target.value))}>
            <option value={0.07}>a little while</option>
            <option value={0.15}>a while</option>
            <option value={0.35}>a long time</option>
          </select>
        </label>
        <label>
          Speed
          <select value={pace} onChange={(e) => setPace(Number(e.target.value))}>
            <option value={0.5}>Slow</option>
            <option value={1}>Normal</option>
            <option value={3}>Fast</option>
          </select>
        </label>
        <button onClick={surpriseMe} disabled={busy}>Random breakdowns</button>
        <button onClick={() => load(problem, [], true)} disabled={busy}>Clear and restart</button>
      </nav>
      <div className="clock">
        <button
          className="play"
          onClick={() => {
            if (over) setTime(0);
            setPlaying(over ? true : !playing);
          }}
        >
          {over ? "Replay" : playing ? "Pause" : "Run"}
        </button>
        <output>{String(clock).padStart(4, "0")}<small>min</small></output>
        <input type="range" aria-label="Clock" min="0" max={span} value={clock} onChange={(e) => { setPlaying(false); setTime(Number(e.target.value)); }} />
      </div>
      <p className="status" role="status">
        {message ||
          (busy
            ? "Replanning the optimizer floor..."
            : over
              ? lead > 0
                ? `Solver floor finished ${lead} minutes sooner (${race.optimizer.makespan} against ${race.rule.makespan}).`
                : lead < 0
                  ? `The rule of thumb won this one by ${-lead} minutes.`
                  : `Dead heat at ${race.rule.makespan} minutes.`
              : "")}
      </p>
      {race && (
        <>
          <div className="floors">
            <Floor title="Rule of thumb" note="Most work remaining goes first" jobs={race.jobs} runs={race.rule.runs} faults={race.breakdowns} machines={race.machines} time={time} finish={race.rule.makespan} onBreak={breakMachine} />
            <Floor title="Solver" note="OR-Tools CP-SAT, replans at each breakdown" jobs={race.jobs} runs={race.optimizer.runs} faults={race.breakdowns} machines={race.machines} time={time} finish={race.optimizer.makespan} onBreak={breakMachine} />
          </div>
          <dl className="facts">
            <div>
              <dt>Published optimum, no breakdowns</dt>
              <dd>{race.best_known} min</dd>
            </div>
            <div>
              <dt>Solver if it never replanned</dt>
              <dd>{race.breakdowns.length ? `${race.no_replan_makespan} min` : "no breakdowns yet"}</dd>
            </div>
            <div>
              <dt>Last solve</dt>
              <dd>{race.optimizer.proven_optimal ? "proven shortest from here" : "best found in 4 seconds"}</dd>
            </div>
          </dl>
          {race.breakdowns.length > 0 && (
            <ul className="log">
              {race.breakdowns.map((f) => (
                <li key={`${f.machine}-${f.at}`}>{`Minute ${f.at}: M${f.machine + 1} down for ${f.minutes}`}</li>
              ))}
            </ul>
          )}
          <button className="toggle" aria-expanded={charts} onClick={() => setCharts(!charts)}>
            {charts ? "Hide schedules" : "Show schedules"}
          </button>
          {charts && (
            <div className="charts">
              <Timeline title="Rule of thumb" runs={race.rule.runs} faults={race.breakdowns} machines={race.machines} span={span} time={time} />
              <Timeline title="Solver" runs={race.optimizer.runs} faults={race.breakdowns} machines={race.machines} span={span} time={time} />
            </div>
          )}
        </>
      )}
    </main>
  );
}
