from . import osrm
from time import sleep, monotonic


def geometry(points, road):
    if road:
        sleep(max(0, 1.01 + osrm.last - monotonic()))
        data = osrm.request(
            "route",
            points,
            {"overview": "simplified", "geometries": "geojson", "steps": "false"},
        )
        try:
            coords = data["routes"][0]["geometry"]["coordinates"]
            if 2 <= len(coords) <= 10000 and all(
                -180 <= x <= 180 and -90 <= y <= 90 for x, y in coords
            ):
                return [[y, x] for x, y in coords], "ROAD_NETWORK"
        except (IndexError, KeyError, TypeError, ValueError):
            pass
    return [[p.latitude, p.longitude] for p in points], "HAVERSINE_ESTIMATE"
