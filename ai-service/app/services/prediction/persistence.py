from pathlib import Path
from threading import Lock
import joblib

ARTIFACT = Path("models/overflow.joblib")
_lock = Lock()
_cached = None


def save(bundle):
    ARTIFACT.parent.mkdir(exist_ok=True)
    temp = ARTIFACT.with_suffix(".joblib.tmp")
    joblib.dump(bundle, temp, compress=3)
    temp.replace(ARTIFACT)


def load():
    global _cached
    with _lock:
        if _cached is None:
            # Only the local training CLI writes this private file.
            bundle = joblib.load(ARTIFACT)
            if bundle["metadata"]["trainingSource"] != "SIMULATED" or not hasattr(
                bundle["model"], "predict"
            ):
                raise ValueError("Invalid artifact")
            _cached = bundle
        return _cached
