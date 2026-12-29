from fastapi.testclient import TestClient

from shopfloor.server import app

client = TestClient(app)


def race(*faults, instance="ft06"):
    return client.post("/api/race", json={"instance": instance, "breakdowns": list(faults)})


def test_race_returns_both_floors():
    body = race({"machine": 2, "at": 10, "minutes": 8}).json()
    assert body["rule"]["makespan"] >= body["best_known"]
    assert len(body["optimizer"]["runs"]) == 36


def test_bad_requests_are_refused():
    assert race(instance="nope").status_code == 404
    assert race({"machine": 9, "at": 1, "minutes": 1}).status_code == 422
    assert (
        race({"machine": 0, "at": 1, "minutes": 9}, {"machine": 0, "at": 4, "minutes": 2}).status_code == 422
    )


def test_random_breakdowns_repeat_for_a_seed():
    assert client.get("/api/surprise/la01?seed=7").json() == client.get("/api/surprise/la01?seed=7").json()
