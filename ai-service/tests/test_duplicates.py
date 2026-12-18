from io import BytesIO
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from app.main import app
from app.config import settings
from app.services.vision import model_loader

client = TestClient(app)
base = "/api/v1/duplicates/"
auth = {"Authorization": "Bearer test"}


@pytest.fixture(autouse=True)
def isolate(monkeypatch):
    monkeypatch.setattr(settings, "ai_service_token", "test")
    monkeypatch.setattr(model_loader, "load", lambda: pytest.fail("YOLO requested"))


def digest(image):
    buf = BytesIO()
    image.save(buf, "PNG")
    result = client.post(base+"hash", headers=auth, files={"image": buf.getvalue()})
    assert result.status_code == 200
    value = result.json()["hash"]
    assert len(value) == 16
    return value


def distance(a, b):
    return client.post(base+"compare", headers=auth, json={"hash1": a, "hash2": b}).json()["distance"]


def test_phash():
    photo = Image.new("RGB", (300, 250), "white")
    ImageDraw.Draw(photo).ellipse((15, 20, 106, 140), fill="black")
    a = digest(photo)
    assert distance(a, digest(photo)) == 0
    assert distance(a, digest(photo.resize((150, 125)))) <= 8
    unrelated = Image.new("RGB", (300, 250), "black")
    ImageDraw.Draw(unrelated).rectangle((140, 80, 250, 235), fill="white")
    assert distance(a, digest(unrelated)) > 8
    assert distance(a, digest(photo.rotate(180))) > 8
    assert distance("0"*16, "F"*16) == 64


def test_auth_and_validation():
    for headers in [{}, {"Authorization": "Bearer wrong"}]:
        assert client.post(base+"hash", headers=headers, files={"image": b"x"}).status_code == 401
        assert client.post(base+"compare", headers=headers, json={}).status_code == 401
    assert client.post(base+"hash", headers=auth, files={"image": b"x"}).status_code == 415
    assert client.post(base+"compare", headers=auth, json={"hash1": "xyz", "hash2": "0"*16}).status_code == 422
    assert client.get("/openapi.json").json()["paths"][base+"hash"]["post"]["security"]
