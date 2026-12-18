from . import osrm
from .haversine import metres


def matrix(points):
    data = osrm.request("table", points, {"annotations": "distance,duration"})
    if data:
        try:

            def parse(rows):
                if len(rows) != len(points) or any(
                    len(row) != len(points) for row in rows
                ):
                    raise ValueError
                return [[None if v is None else round(v) for v in row] for row in rows]

            d, t = parse(data["distances"]), parse(data["durations"])
            if all(
                (a is None and b is None)
                or (0 <= a <= 100000000 and 0 <= b <= 100000000)
                for x, y in zip(d, t)
                for a, b in zip(x, y)
            ):
                return d, t, "ROAD_NETWORK"
        except (KeyError, TypeError, ValueError, OverflowError):
            pass
    d = [[metres(a, b) for b in points] for a in points]
    return d, [[round(m * 3.6 / 30) for m in row] for row in d], "HAVERSINE_ESTIMATE"
