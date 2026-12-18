"""COCO container detections carry no material or disposal information."""

SUPPORTED = {39: "bottle", 41: "cup"}
LABELS = list(SUPPORTED.values())


def category(label):
    # Neither class identifies a material. Keep the nullable API field.
    return None
