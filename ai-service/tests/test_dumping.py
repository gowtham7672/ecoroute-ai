from app.services.vision.dumping_analyzer import assess
from app.services.vision.postprocessing import normalize


def test_context_and_review():
    items = normalize([[i, 0, i+1, 2, .7, 39] for i in range(3)], {39: "bottle"}, (4, 4), .35)
    assert not assess(items[:1], "STREET")["suspected_dumping"]
    assert assess(items, "OTHER")["suspicion_level"] == "UNCERTAIN"
    assert assess(items, "STREET")["requires_admin_review"]
