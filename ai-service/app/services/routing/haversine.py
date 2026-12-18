from math import radians, sin, cos, sqrt, asin


def metres(a, b):
    x, y = map(radians, (a.latitude, b.latitude))
    h = (
        sin((x - y) / 2) ** 2
        + cos(x) * cos(y) * sin(radians(a.longitude - b.longitude) / 2) ** 2
    )
    return round(12742000 * asin(sqrt(min(1, h))))
