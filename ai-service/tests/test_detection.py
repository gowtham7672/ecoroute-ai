from app.services.vision.postprocessing import normalize
from app.services.vision import model_loader
from app.config import settings


def test_filter():
    rows = [[0, 0, 4, 5, .5, 39], [2, 1, 5, 5, .9, 41],
            [0, 0, 5, 5, .2, 41], [0, 0, 6, 5, .8, 41]]
    a, b = normalize(rows, {39: "bottle", 41: "cup"}, (5, 5), .35)
    assert a.waste_category is None and b.waste_category is None
    assert (a.class_name, b.class_name) == ("bottle", "cup")
    assert normalize([[0, 0, 4, 5, .9, 0]], {0: "person"}, (5, 5), .35) == []
    assert b.bounding_box.x1 == 2


def test_unavailable(tmp_path, monkeypatch):
    monkeypatch.setattr(model_loader, "_model", None)
    path = tmp_path / "bad.pt"
    monkeypatch.setattr(settings, "ai_model_path", str(path))
    assert model_loader.load() is None
    path.write_bytes(b"bad")
    assert model_loader.load() is None
