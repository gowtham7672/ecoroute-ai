from .waste_classifier import SUPPORTED
from app.config import settings
from .postprocessing import normalize


def detect(model, image):
    threshold = settings.ai_confidence_threshold
    result = model.predict(image, device=settings.ai_device, imgsz=settings.ai_image_size,
                           conf=threshold, classes=list(SUPPORTED), max_det=100, verbose=False, save=False)[0]
    return normalize(result.boxes.data.cpu().tolist(), result.names, image.size, threshold)
