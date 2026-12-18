"""Historical density analysis. No images, identities or addresses are needed."""

from datetime import timedelta
from typing import Literal
import numpy as np
from fastapi import APIRouter, Depends
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator
from sklearn.cluster import DBSCAN
from sklearn.neighbors import BallTree
from app.security import service_auth

router = APIRouter(
    prefix="/api/v1/hotspots", tags=["Hotspots"], dependencies=[Depends(service_auth)]
)
EARTH = 6371000
LIMIT = 2000
VERSION = "dbscan-haversine-v1"


class Point(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    id: int = Field(gt=0, strict=True)
    wardId: int = Field(gt=0, strict=True)
    latitude: float = Field(ge=-90, le=90, strict=True)
    longitude: float = Field(ge=-180, le=180, strict=True)
    at: AwareDatetime
    status: Literal[
        "OPEN",
        "VERIFIED",
        "ASSIGNED",
        "IN_PROGRESS",
        "RESOLVED",
        "REJECTED",
        "CANCELLED",
        "INVALID",
    ]
    duplicate: bool = Field(default=False, strict=True)
    kg: float | None = Field(default=None, gt=0, strict=True)
    estimated: bool = False


class Analysis(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    epsMetres: float = Field(default=250, ge=1, le=5000, strict=True)
    minSamples: int = Field(default=3, ge=2, le=100, strict=True)
    start: AwareDatetime
    end: AwareDatetime
    complaints: list[Point] = Field(max_length=LIMIT)

    @model_validator(mode="after")
    def validate_run(self):
        if not timedelta(0) < self.end - self.start <= timedelta(days=90):
            raise ValueError("Choose a positive interval up to 90 days")
        if len({p.id for p in self.complaints}) != len(self.complaints):
            raise ValueError("Repeated complaint")
        return self


def radians(points):
    return np.deg2rad([[p.latitude, p.longitude] for p in points])


def geometry(points):
    lat, lon = radians(points).T
    xyz = np.column_stack(
        [np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)]
    )
    centre = xyz.mean(axis=0)
    centre /= np.linalg.norm(centre)
    x, y, z = centre
    radius = (
        2
        * EARTH
        * np.arcsin(np.minimum(1, np.linalg.norm(xyz - centre, axis=1) / 2)).max()
    )
    return dict(
        latitude=float(np.rad2deg(np.arctan2(z, np.hypot(x, y)))),
        longitude=float(np.rad2deg(np.arctan2(y, x))),
        radius=round(float(radius), 3),
    )


def activity(points, end):
    ages = [(end - p.at).total_seconds() / 86400 for p in points]

    def count(days):
        return sum(a <= days for a in ages)

    recent = count(7)
    previous = count(14) - recent
    return dict(
        days7=recent,
        days30=count(30),
        days90=count(90),
        previous7=previous,
        recurring=len({int(np.ceil(a / 7)) - 1 for a in ages}) >= 2,
        trend=(
            "INCREASING"
            if recent > previous
            else "DECREASING" if recent < previous else "STABLE"
        ),
    )


@router.get("/health")
def health():
    return {"ready": True, "version": VERSION, "limit": LIMIT}


@router.post("/analyze")
def analyze(run: Analysis):
    eligible = sorted(
        (
            p
            for p in run.complaints
            if not p.duplicate
            and p.status not in ("REJECTED", "CANCELLED", "INVALID")
            and 0 < (run.end - p.at).total_seconds() <= 90 * 86400
        ),
        key=lambda p: p.id,
    )
    selected = [p for p in eligible if p.at >= run.start]
    result = dict(
        version=VERSION, analyzed=len(selected), noise=len(selected), clusters=[]
    )
    if len(selected) < run.minSamples:
        return result
    eps = run.epsMetres / EARTH
    coords = radians(selected)
    fit = DBSCAN(
        eps=eps,
        min_samples=run.minSamples,
        metric="haversine",
        algorithm="ball_tree",
        n_jobs=1,
    ).fit(coords)
    groups = {}
    for label, p in zip(fit.labels_, selected):
        if label >= 0:
            groups.setdefault(int(label), []).append(p)
    result["noise"] = int((fit.labels_ < 0).sum())
    # Older observations can provide temporal context but cannot form a cluster.
    older = [p for p in eligible if p.at < run.start]
    context = {key: list(group) for key, group in groups.items()}
    if groups and older:
        core = fit.core_sample_indices_
        distances, indices = BallTree(coords[core], metric="haversine").query(
            radians(older), k=1
        )
        for p, d, i in zip(older, distances[:, 0], indices[:, 0]):
            if d <= eps:
                context[fit.labels_[core[i]]].append(p)
    for label, members in groups.items():
        resolved = sum(p.status == "RESOLVED" for p in members)
        weights = [p for p in members if p.kg is not None]
        result["clusters"].append(
            dict(
                identifier=f"H{label+1}",
                **geometry(members),
                ids=[p.id for p in members],
                wards=sorted({p.wardId for p in members}),
                count=len(members),
                active=len(members) - resolved,
                resolved=resolved,
                last=max(p.at for p in members),
                knownKg=sum(p.kg for p in weights) if weights else None,
                weighted=len(weights),
                estimates=sum(p.estimated for p in weights),
                **activity(context[label], run.end),
            )
        )
    return result
