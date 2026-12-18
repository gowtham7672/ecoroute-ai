from app.config import settings
import httpx
from threading import Lock
from time import monotonic

gate = Lock()
last = 0.0


def request(service, points, params):
    global last
    base = settings.osrm_base_url.rstrip("/")
    if not base or not gate.acquire(False):
        return None
    try:
        if monotonic() - last < 1:
            return None
        last = monotonic()
        coords = ";".join(f"{p.longitude:.7f},{p.latitude:.7f}" for p in points)
        with httpx.stream(
            "GET",
            f"{base}/{service}/v1/driving/{coords}",
            params=params,
            timeout=settings.osrm_timeout,
            headers={"User-Agent": "EcoRouteAI/1.0"},
        ) as response:
            response.raise_for_status()
            data = bytearray()
            for chunk in response.iter_bytes():
                data.extend(chunk)
                if len(data) > 2000000:
                    return None
            import json

            body = json.loads(data)
            if isinstance(body, dict) and body.get("code") == "Ok":
                return body
    except (httpx.HTTPError, ValueError):
        pass
    finally:
        gate.release()
