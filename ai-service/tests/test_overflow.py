from fastapi.testclient import TestClient
import pytest
from app.main import app
from app.config import settings
from app.services.prediction import persistence
from app.services.prediction.dataset import generate
from app.services.prediction.preprocessing import samples, split
from app.services.prediction.train import train
from app.services.prediction.predict import risk

base = "/api/v1/predictions"
client = TestClient(app)
auth = {"Authorization": "Bearer testing"}


def test_data_split_and_targets():
    rows = generate(bins=12)
    assert rows == generate(bins=12)
    assert len(rows) == 12 * 90 * 4 and all(p["source"] == "SIMULATED" for p in rows)
    data = samples(rows)
    a, b, cutoff = split(data)
    assert a.end.max() < cutoff <= b.origin.min()
    assert not a.demo.any() and b.demo.all()
    # Explicitly test a target straddling a collection.
    i = next(i for i in range(5, 300) if rows[i + 1]["collection"])
    x = data[(data.origin == rows[i]["at"]) & (data.horizon == 24)].iloc[0]
    assert x.target == min(
        100, rows[i]["fill"] + sum(p["added"] for p in rows[i + 1 : i + 5])
    )
    assert x.hour == x.origin.hour and x.fill == rows[i]["fill"]
    assert x.trend >= 0 and x.rate >= 0


def test_risks():
    assert [risk(x) for x in (0, 59.99, 60, 79.99, 80, 94.99, 95, 100)] == [
        "LOW",
        "LOW",
        "MEDIUM",
        "MEDIUM",
        "HIGH",
        "HIGH",
        "CRITICAL",
        "CRITICAL",
    ]


def test_training_and_endpoints(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "ai_service_token", "testing")
    monkeypatch.setattr(persistence, "ARTIFACT", tmp_path / "test.joblib")
    monkeypatch.setattr(persistence, "_cached", None)
    assert client.get(base + "/health").status_code == 401
    assert client.get(base + "/health", headers=auth).status_code == 503
    rows = generate(bins=12)
    persistence.save(train(rows))
    assert persistence.load() is persistence.load()
    assert client.get(base + "/health", headers=auth).json()["ready"]
    assert (
        client.get(base + "/model-info", headers=auth).json()["metrics"]["24"]["mae"]
        >= 0
    )
    points = [
        {k: p[k] for k in ("at", "fill", "capacity", "area", "collection", "last")}
        for p in rows[:5]
    ]
    item = dict(binId=1, source="SIMULATED", history=points)
    url = base + "/overflow"
    assert client.post(url, json=item).status_code == 401

    def post(data):
        return client.post(url, json=data, headers=auth)

    assert (
        post(dict(item, history=points[:2])).json()["results"][0]["status"]
        == "INSUFFICIENT_HISTORY"
    )
    assert post(dict(item, history=points[::-1])).status_code == 422
    assert post(dict(item, history=[dict(points[0], fill=101)])).status_code == 422
    out = post(item).json()["results"][0]
    assert [p["horizon"] for p in out["predictions"]] == [24, 48]
    assert all(points[-1]["fill"] <= p["fill"] <= 100 for p in out["predictions"])
    batch = client.post(
        url + "/batch", json={"bins": [item, dict(item, binId=2)]}, headers=auth
    )
    assert batch.json()["results"][0] == out
    full = [dict(p, fill=100, collection=False) for p in points]
    assert [
        p["fill"]
        for p in post(dict(item, history=full)).json()["results"][0]["predictions"]
    ] == [100, 100]
    assert (
        client.post(
            url + "/batch", headers=auth, json={"bins": [item, item]}
        ).status_code
        == 422
    )


def test_exact_features_and_missing_collection():
    from datetime import datetime, timezone, timedelta
    from app.services.prediction.features import features

    at = datetime(2025, 1, 11, 12, tzinfo=timezone.utc)
    points = [
        dict(
            fill=value,
            at=at + timedelta(hours=i * 2),
            last=None,
            capacity=200,
            collection=False,
            area="MARKET",
        )
        for i, value in enumerate([20, 22, 28])
    ]
    x = features(points, 48)
    assert (
        x["trend"],
        x["rate"],
        x["weekend"],
        x["MARKET"],
        x["since_collection"],
    ) == (3, 2, 1, 1, -1)
    points[2].update(fill=0, collection=True, last=points[2]["at"])
    y = features(points, 24)
    assert y["rate"] == 1 and y["since_collection"] == 0
