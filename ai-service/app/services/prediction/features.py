from .dataset import AREAS

HORIZONS = (24, 48)
WINDOW = 12


def features(history, horizon):
    """Features use only snapshots available at the forecast origin."""
    points = history[-WINDOW:]
    if len(points) < 3 or (points[-1]["at"] - points[0]["at"]).total_seconds() < 7200:
        return None
    rates = []
    for prev, cur in zip(points, points[1:]):
        hours = (cur["at"] - prev["at"]).total_seconds() / 3600
        if hours <= 0 or cur["collection"] or cur["fill"] < prev["fill"]:
            continue
        rates.append((cur["fill"] - prev["fill"], hours))
    if not rates:
        return None
    row = points[-1]
    at, last = row["at"], row["last"]
    return dict(
        fill=row["fill"],
        capacity=row["capacity"],
        hour=at.hour,
        weekday=at.weekday(),
        weekend=int(at.weekday() >= 5),
        since_collection=(at - last).total_seconds() / 3600 if last else -1,
        rate=sum(v for v, _ in rates) / sum(h for _, h in rates),
        trend=rates[-1][0] / rates[-1][1],
        horizon=horizon,
        **{area: int(row["area"] == area) for area in AREAS}
    )
