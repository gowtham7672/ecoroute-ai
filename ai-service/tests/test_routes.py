from fastapi.testclient import TestClient
from app.main import app
from app.config import settings
from app.services.routing import osrm
import pytest

client = TestClient(app)
url = "/api/v1/routes"
auth = {"Authorization": "Bearer test"}


@pytest.fixture(autouse=True)
def config(monkeypatch):
    monkeypatch.setattr(settings, "ai_service_token", "test")
    monkeypatch.setattr(settings, "osrm_base_url", "")


def post(loads, capacities, **kw):
    start = dict(latitude=17.0, longitude=78.0)
    stops = [
        dict(
            key=f"C{i+1}",
            latitude=17.0,
            longitude=78 + x * 0.001,
            kg=w,
            priority="CRITICAL" if i == 1 else "LOW",
        )
        for i, (x, w) in enumerate(zip([1, 4, 2, 3, 5], loads))
    ]
    body = dict(
        start=start,
        end=start,
        vehicles=[dict(id=i + 1, capacity=c) for i, c in enumerate(capacities)],
        stops=stops,
    )
    return client.post(url + "/optimize", headers=auth, json={**body, **kw})


def test_auth_invalid():
    assert client.get(url + "/health").status_code == 401
    assert client.get(url + "/health", headers=auth).status_code == 200
    assert client.post(url + "/optimize", json={}).status_code == 401
    assert post([1], [10], start=dict(latitude=92, longitude=0)).status_code == 422
    assert post([0], [10]).status_code == 422
    assert post([], []).json()["status"] == "EMPTY"
    assert post([1], []).json()["unassigned"][0]["reason"] == "NO_ELIGIBLE_VEHICLE"


def test_single():
    r = post([10, 20, 30, 10], [100]).json()
    print(r)
    assert (
        r["kg"] == 70 and r["savedMetres"] > 0 and r["routes"][0]["utilization"] == 70
    )


def test_multiple():
    r = post([50, 40, 30, 20, 120], [70, 70]).json()
    print(r)
    assert len(r["routes"]) == 2 and all(a["kg"] <= 70 for a in r["routes"])
    assert r["unassigned"] == [dict(key="C5", reason="EXCEEDS_CAPACITY")]


def test_priority():
    r = post([60, 60], [60]).json()
    assert r["routes"][0]["keys"] == ["C2"] and r["baselineMetres"] is None


def test_osrm(monkeypatch):
    monkeypatch.setattr(settings, "osrm_base_url", "http://127.0.0.1:1")
    monkeypatch.setattr(osrm, "last", 0)
    assert post([1], [2]).json()["source"] == "HAVERSINE_ESTIMATE"
    m = [[0, 3, 5], [3, 0, 6], [5, 6, 0]]
    monkeypatch.setattr(
        osrm,
        "request",
        lambda service, *args: (
            dict(distances=m, durations=m)
            if service == "table"
            else {
                "routes": [
                    {"geometry": {"coordinates": [[78, 17], [78.001, 17], [78, 17]]}}
                ]
            }
        ),
    )
    r = post([1], [2]).json()
    assert r["routes"][0]["geometrySource"] == "ROAD_NETWORK" and r["metres"] == 8
    m[1][0] = None
    assert post([1], [2]).json()["unassigned"][0]["reason"] == "UNREACHABLE"


def test_vehicle_restrictions_and_distinct_end():
    points = [
        dict(key="B1", latitude=17, longitude=78.001, kg=0.125, allowed=[2]),
        dict(key="B2", latitude=17, longitude=78.002, kg=1, allowed=[]),
    ]
    r = post(
        [],
        [1, 1],
        stops=points,
        end=dict(latitude=17, longitude=78.003),
        serviceMinutes=0,
    ).json()
    assert r["routes"][0]["vehicleId"] == 2 and r["routes"][0]["utilization"] == 12.5
    assert r["routes"][0]["geometry"][-1] == [17, 78.003]
    assert r["unassigned"] == [dict(key="B2", reason="NO_ELIGIBLE_VEHICLE")]
    assert post([], [1], stops=points * 2).status_code == 422


def test_osrm_transport(monkeypatch):
    import httpx
    from contextlib import contextmanager

    calls = []

    @contextmanager
    def stream(method, url, params, **kwargs):
        calls.append(url)
        m = [[0, 300, 500], [300, 0, 600], [500, 600, 0]]
        payload = (
            {"code": "Ok", "distances": m, "durations": m}
            if "/table/" in url
            else {"code": "NoRoute"}
        )
        yield httpx.Response(200, request=httpx.Request(method, url), json=payload)

    monkeypatch.setattr(settings, "osrm_base_url", "http://fixture")
    monkeypatch.setattr(osrm, "last", 0)
    monkeypatch.setattr(httpx, "stream", stream)
    result = post([1], [2]).json()
    assert (
        len(calls) == 2
        and "78.0010000,17.0000000" in calls[0]
        and "/route/" in calls[1]
    )
    assert (
        result["source"] == "ROAD_NETWORK"
        and result["routes"][0]["geometrySource"] == "HAVERSINE_ESTIMATE"
    )
