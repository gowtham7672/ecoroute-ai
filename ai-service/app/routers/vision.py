from secrets import compare_digest
from threading import Semaphore
from time import perf_counter
from fastapi import APIRouter, Form, Header, HTTPException, UploadFile
from app.config import settings
from app.services.vision import detector, dumping_analyzer, model_loader, preprocessing, waste_classifier

router = APIRouter(prefix="/api/v1/vision")
slot = Semaphore(1)


def metadata():
    return dict(name=settings.ai_model_name, version=settings.ai_model_version,
                device=settings.ai_device, sha256=model_loader.SHA)


@router.get("/health")
def health():
    model = model_loader.load()
    return dict(status="ok" if model else "unavailable", ready=model is not None,
                model=metadata(), classes=waste_classifier.LABELS if model else [])


@router.get("/model-info")
def info():
    return dict(model=metadata(), source="https://huggingface.co/Ultralytics/YOLO11",
                model_type="YOLO11n COCO object detection", classes=waste_classifier.LABELS,
                waste_categories=[], threshold=settings.ai_confidence_threshold,
                limitations="Bottles and cups only. Cannot identify material, waste status or illegality.")


@router.post("/detect")
@router.post("/analyze-dumping")
def analyze(image: UploadFile, authorization: str = Header(""),
            location_type: str = Form("", max_length=120),
            complaint_description: str = Form("", max_length=5000)):
    token = settings.ai_service_token
    if not token or not compare_digest(authorization.encode(), ("Bearer " + token).encode()):
        raise HTTPException(401, "Unauthorized")
    if not slot.acquire(timeout=5):
        raise HTTPException(503, "Detector busy")
    try:
        start = perf_counter()
        photo = preprocessing.decode(image.file)
        model = model_loader.load()
        if model is None:
            raise HTTPException(503, "Detector unavailable")
        objects = detector.detect(model, photo)
        return dict(success=True, model=metadata(), detections=objects, detection_count=len(objects),
                    processing_time_ms=round((perf_counter() - start)*1000),
                    assessment=dumping_analyzer.assess(objects, location_type))
    finally:
        slot.release()
