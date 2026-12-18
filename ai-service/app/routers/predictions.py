from datetime import timezone, datetime
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, AwareDatetime, model_validator
from app.security import service_auth
from app.services.prediction import persistence
from app.services.prediction.predict import THRESHOLDS, predict

router = APIRouter(
    prefix="/api/v1/predictions",
    tags=["Overflow"],
    dependencies=[Depends(service_auth)],
)


class Reading(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    at: AwareDatetime
    fill: float = Field(ge=0, le=100, strict=True)
    capacity: float = Field(gt=0, le=999999999.999, strict=True)
    area: Literal["RESIDENTIAL", "COMMERCIAL", "MARKET", "PUBLIC", "OTHER"]
    collection: bool = Field(strict=True)
    last: AwareDatetime | None

    @model_validator(mode="after")
    def dates(self):
        self.at = self.at.astimezone(timezone.utc)
        if self.at > datetime.now(timezone.utc) or (self.last and self.last > self.at):
            raise ValueError("Invalid reading time")
        if self.collection and (self.fill != 0 or self.last != self.at):
            raise ValueError("Invalid collection reset")
        return self


class Bin(BaseModel):
    model_config = ConfigDict(extra="forbid")
    binId: int = Field(gt=0, strict=True)
    source: Literal["MANUAL", "SIMULATED"]
    history: list[Reading] = Field(max_length=12)

    @model_validator(mode="after")
    def order(self):
        if any(a.at >= b.at for a, b in zip(self.history, self.history[1:])):
            raise ValueError("Expected chronological history")
        return self


class Batch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    bins: list[Bin] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def unique(self):
        if len({b.binId for b in self.bins}) != len(self.bins):
            raise ValueError("Duplicate bin")
        return self


def bundle():
    try:
        return persistence.load()
    except Exception:
        raise HTTPException(503, "Overflow model unavailable") from None


@router.get("/health")
def health():
    return dict(ready=True, version=bundle()["metadata"]["version"])


@router.get("/model-info")
def info():
    return dict(
        **bundle()["metadata"],
        thresholds=THRESHOLDS,
        horizons=[24, 48],
        assumption="No collection after the last observation"
    )


@router.post("/overflow")
def single(item: Bin):
    return predict(bundle(), [item])


@router.post("/overflow/batch")
def batch(batch: Batch):
    return predict(bundle(), batch.bins)
