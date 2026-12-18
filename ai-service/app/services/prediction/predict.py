from datetime import datetime, timezone, timedelta
import pandas as pd
from app.config import settings
from .features import features, HORIZONS

THRESHOLDS = (
    settings.overflow_medium,
    settings.overflow_high,
    settings.overflow_critical,
)
if not THRESHOLDS[0] < THRESHOLDS[1] < THRESHOLDS[2]:
    raise ValueError("Overflow thresholds must increase")


def risk(fill):
    return ("LOW", "MEDIUM", "HIGH", "CRITICAL")[sum(fill >= t for t in THRESHOLDS)]


def predict(bundle, bins):
    now = datetime.now(timezone.utc)
    results, matrix, work = [], [], []
    for item in bins:
        history = [p.model_dump() for p in item.history]
        result = dict(
            binId=item.binId,
            source=item.source,
            predictions=[],
            status="INSUFFICIENT_HISTORY",
        )
        results.append(result)
        for horizon in HORIZONS:
            x = features(history, horizon)
            if x is not None:
                matrix.append(x)
                work.append((result, history[-1], horizon))
    if matrix:
        frame = pd.DataFrame(matrix)[bundle["metadata"]["features"]]
        values = bundle["model"].predict(frame)
        for (result, row, horizon), value in zip(work, values, strict=True):
            fill = round(max(row["fill"], min(100.0, float(value))), 2)
            result["status"] = "OK"
            result["predictions"].append(
                dict(
                    horizon=horizon,
                    fill=fill,
                    risk=risk(fill),
                    target=row["at"] + timedelta(hours=horizon),
                )
            )
    return dict(
        version=bundle["metadata"]["version"],
        generatedAt=now,
        trainingSource="SIMULATED",
        results=results,
    )
