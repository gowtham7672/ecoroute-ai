from app.schemas.vision import Box, Detection
from .waste_classifier import SUPPORTED, category


def normalize(rows, names, size, threshold):
    objects = []
    for x1, y1, x2, y2, score, index in rows:
        if score < threshold or not (0 <= x1 < x2 <= size[0] and 0 <= y1 < y2 <= size[1]):
            continue
        label = SUPPORTED.get(index)
        if label is None or names[int(index)] != label:
            continue
        objects.append(Detection(
            class_id=int(index), class_name=label, waste_category=category(label),
            confidence=score, bounding_box=Box(x1=x1, y1=y1, x2=x2, y2=y2)))
    return objects
