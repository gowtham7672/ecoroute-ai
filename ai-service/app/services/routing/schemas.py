from typing import Annotated, Literal
from pydantic import BaseModel, Field, ConfigDict, model_validator
from app.config import settings


class Input(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)


class Point(Input):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


Kg = Annotated[float, Field(gt=0, le=999999999.999, multiple_of=0.001)]


class Vehicle(Input):
    id: int = Field(gt=0)
    capacity: Kg


class Stop(Point):
    key: str = Field(pattern=r"^[CB][1-9]\d{0,9}$")
    kg: Kg
    priority: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL", "URGENT"] = "MEDIUM"
    score: float | None = Field(None, ge=0, le=100)
    allowed: list[int] | None = None


class Plan(Input):
    start: Point
    end: Point
    vehicles: list[Vehicle] = Field(max_length=6)
    stops: list[Stop] = Field(max_length=60)
    serviceMinutes: int = Field(5, ge=0, le=120)
    seconds: int = Field(
        default_factory=lambda: settings.route_solver_seconds, ge=1, le=10
    )

    @model_validator(mode="after")
    def unique(self):
        if len({v.id for v in self.vehicles}) != len(self.vehicles) or len(
            {s.key for s in self.stops}
        ) != len(self.stops):
            raise ValueError("Repeated vehicle or stop")
        return self
