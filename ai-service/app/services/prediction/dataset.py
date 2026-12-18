"""Seeded virtual bins. A delivery is measured before any collection reset."""

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
import numpy as np

DATA = Path("datasets/overflow.json")
AREAS = ("RESIDENTIAL", "MARKET", "COMMERCIAL", "PUBLIC", "OTHER")


def generate(seed=702, days=90, bins=40):
    rng = np.random.default_rng(seed)
    start = datetime(2025, 1, 6, tzinfo=timezone.utc)
    rows = []
    for i in range(bins):
        code = f"DEMO-{i // 2 + 1}-{i % 2 + 1}" if i < 10 else f"TRAIN-{i}"
        area = AREAS[i % len(AREAS)]
        capacity = 200 if i < 10 else int(rng.choice([100, 150, 200, 300, 400]))
        daily = [32, 78, 55, 42, 36][i % 5] * rng.uniform(0.75, 1.25)
        fill = float(rng.uniform(5, 60))
        last = None
        for step in range(days * 4):
            at = start + timedelta(hours=step * 6)
            weekend = at.weekday() >= 5
            factor = (0.55 if area == "COMMERCIAL" else 1.25) if weekend else 1
            # Relative kg delivered over the preceding six hours.
            share = [0.24, 0.07, 0.30, 0.39][step % 4]
            added = round(
                100 * daily * share * factor * rng.lognormal(-0.04, 0.28) / capacity, 4
            )
            fill = min(100, fill + added)
            collected = at.hour in (6, 18) and fill >= rng.uniform(72, 92)
            if collected:
                fill, last = 0, at
            rows.append(
                dict(
                    code=code,
                    area=area,
                    capacity=capacity,
                    at=at.isoformat(),
                    fill=round(fill, 2),
                    added=added,
                    collection=collected,
                    last=last.isoformat() if last else None,
                    source="SIMULATED",
                )
            )
    return rows


if __name__ == "__main__":
    DATA.parent.mkdir(exist_ok=True)
    rows = generate()
    DATA.write_text(json.dumps(rows))
    print(len(rows), "SIMULATED observations in", DATA)
