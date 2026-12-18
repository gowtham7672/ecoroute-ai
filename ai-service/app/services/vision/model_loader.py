import os
from pathlib import Path
from threading import Lock
from hashlib import file_digest
from app.config import settings
from .waste_classifier import SUPPORTED

SHA = "0ebbc80d4a7680d14987a577cd21342b65ecfd94632bd9a8da63ae6417644ee1"
_lock = Lock()
_model = None


def load():
    global _model
    with _lock:
        if _model is None:
            try:
                path = Path(settings.ai_model_path).resolve(strict=True)
                with path.open("rb") as f:
                    if file_digest(f, "sha256").hexdigest() != SHA:
                        return None
                os.environ["ULTRALYTICS_SAFE_LOAD"] = "1"
                os.environ["YOLO_AUTOINSTALL"] = "false"
                os.environ["YOLO_OFFLINE"] = "true"
                from ultralytics import YOLO
                candidate = YOLO(str(path))
                if candidate.task != "detect" or any(
                    candidate.names.get(i) != label for i, label in SUPPORTED.items()
                ):
                    return None
                candidate.to(settings.ai_device)
                _model = candidate
            except Exception:
                return None
        return _model
