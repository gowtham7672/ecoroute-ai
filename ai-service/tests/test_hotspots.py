from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from app.main import app
from app.config import settings
import pytest

client = TestClient(app)
end = datetime(2026, 1, 1, tzinfo=timezone.utc)
base = "/api/v1/hotspots"
auth = {"Authorization": "Bearer test"}


@pytest.fixture(autouse=True)
def token(monkeypatch):
    monkeypatch.setattr(settings, "ai_service_token", "test")


def point(i, lon=78, days=1, **kw):
    return dict(
        {
            "id": i,
            "latitude": 17,
            "longitude": lon,
            "wardId": 1,
            "status": "OPEN",
            "at": (end - timedelta(days=days)).isoformat(),
        },
        **kw
    )


def post(points, headers=auth, **options):
    body = dict(
        start=(end - timedelta(days=30)).isoformat(),
        end=end.isoformat(),
        complaints=points,
    )
    return client.post(base + "/analyze", headers=headers, json={**body, **options})


def test_auth_and_input():
    assert client.get(base + "/health").status_code == 401
    assert client.get(base + "/health", headers=auth).json()["ready"]
    assert post([], {}).status_code == 401
    for bad in [
        [point(1, latitude=91)],
        [point(1, -181)],
        [point(1)] * 2,
        [point(1)] * 2001,
    ]:
        assert post(bad).status_code == 422
    assert post([], minSamples=1).status_code == 422
    assert post([], start=end.isoformat()).status_code == 422


def test_empty_and_exclusions():
    assert post([]).json()["clusters"] == []
    rows = [
        point(1),
        point(2),
        point(3, duplicate=True),
        point(4, status="CANCELLED"),
        point(5, status="REJECTED"),
        point(6, days=31),
        point(7, days=0),
    ]
    assert post(rows).json()["noise"] == 2
    assert post(rows, minSamples=2).json()["clusters"][0]["ids"] == [1, 2]


def test_distance_noise_trends_and_context():
    rows = [
        point(1, kg=20, estimated=True),
        point(2, 78.001, status="RESOLVED"),
        point(3, 78.002, wardId=2),
        point(4, 79, 9),
        point(5, 79, 10),
        point(6, 79, 14),
        point(7, 80),
        point(8, 78, 45),
        point(9, 78, 91),
    ]
    data = post(rows).json()
    a, b = data["clusters"]
    assert data["noise"] == 1 and data["analyzed"] == 7
    assert a["active"] == 2 and a["wards"] == [1, 2] and a["knownKg"] == 20
    assert 105 < a["radius"] < 108 and a["days7"] == a["days30"] == 3
    assert a["recurring"] and a["days90"] == 4 and a["trend"] == "INCREASING"
    assert b["trend"] == "DECREASING" and b["previous7"] == 3
    assert post(rows, epsMetres=50).json()["noise"] == 4


def test_antimeridian():
    c = post([point(1, 179.999), point(2, -179.999), point(3, 180)]).json()["clusters"][
        0
    ]
    assert abs(c["longitude"]) > 179.999 and c["radius"] < 110
