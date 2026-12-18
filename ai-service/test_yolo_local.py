"""Run against the local FastAPI process with the private service token."""
import sys
import httpx
from app.config import settings
from app.services.vision.model_loader import SHA


def main(port):
    url = f"http://127.0.0.1:{port}/api/v1/vision"
    health = httpx.get(url + "/health", timeout=120).raise_for_status().json()
    if not health["ready"] or health["model"]["sha256"] != SHA:
        raise SystemExit("YOLO11n unavailable or stale. Check weights and restart FastAPI.")
    with open("garbage.png", "rb") as image:
        response = httpx.post(
            url + "/detect",
            headers={"Authorization": f"Bearer {settings.ai_service_token}"},
            files={"image": image},
            data={"location_type": "STREET"},
            timeout=120,
        )
    print("Status Code:", response.status_code)
    response.raise_for_status()
    print(response.json())


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 8000)
