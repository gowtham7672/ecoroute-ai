from io import BytesIO
from pathlib import Path
import pytest
from PIL import Image
from fastapi.testclient import TestClient
from app.main import app
from app.config import settings
from app.services.vision import model_loader

client = TestClient(app)
base = "/api/v1/vision"
headers = {"Authorization": "Bearer test"}


def sample(fmt="PNG", size=(64, 64)):
    buf = BytesIO()
    Image.new("RGB", size).save(buf, fmt)
    return buf.getvalue()


def post(data, auth=headers):
    return client.post(base+"/detect", files={"image": ("test", data)}, headers=auth)


def test_validation(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "ai_service_token", "test")
    monkeypatch.setattr(settings, "ai_model_path", str(tmp_path/"absent.pt"))
    monkeypatch.setattr(model_loader, "_model", None)
    assert post(sample(), {}).status_code == 401
    assert post(b"bad").status_code == post(sample("GIF")).status_code == 415
    assert post(b"x"*5242881).status_code == 413
    assert post(sample(size=(9001, 1))).status_code == 413
    assert not client.get(base+"/health").json()["ready"]
    assert post(sample()).status_code == 503


@pytest.mark.skipif(not Path(settings.ai_model_path).exists(), reason="Install verified weights")
def test_live_cpu(monkeypatch):
    monkeypatch.setattr(settings, "ai_service_token", "test")
    assert client.get(base+"/health").json()["ready"]
    assert model_loader.load() is model_loader.load()
    result = post(sample("WEBP")).json()
    assert result["success"] and len(result["detections"]) == result["detection_count"]
    print(result["processing_time_ms"])
