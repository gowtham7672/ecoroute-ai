from datetime import datetime, timedelta
import pandas as pd
from .features import features, HORIZONS, WINDOW


def samples(rows):
    frame = pd.DataFrame(rows).sort_values(["code", "at"])
    if not frame.source.eq("SIMULATED").all():
        raise ValueError("Expected simulated training input")
    examples = []
    for code, group in frame.groupby("code"):
        points = group.to_dict("records")
        for row in points:
            row["at"] = datetime.fromisoformat(row["at"])
            row["last"] = (
                datetime.fromisoformat(row["last"]) if pd.notna(row["last"]) else None
            )
        for i, row in enumerate(points):
            for h in HORIZONS:
                end = i + h // 6
                if end >= len(points):
                    continue
                if points[end]["at"] != row["at"] + timedelta(hours=h):
                    raise ValueError("Expected continuous six-hour readings")
                x = features(points[max(0, i + 1 - WINDOW) : i + 1], h)
                if x is None:
                    continue
                # Counterfactual: keep all future deposits, even across a pickup.
                target = min(
                    100, row["fill"] + sum(p["added"] for p in points[i + 1 : end + 1])
                )
                examples.append(
                    dict(
                        **x,
                        origin=row["at"],
                        end=points[end]["at"],
                        demo=code.startswith("DEMO-"),
                        target=target
                    )
                )
    return pd.DataFrame(examples)


def split(data):
    cutoff = data.origin.min().normalize() + pd.Timedelta(days=72)
    train = data[(data.end < cutoff) & ~data.demo]
    test = data[(data.origin >= cutoff) & data.demo]
    if test.empty or train.empty:
        raise ValueError("Insufficient chronological coverage")
    return train, test, cutoff
