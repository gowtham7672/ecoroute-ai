from pydantic import BaseModel, Field


class Box(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float


class Detection(BaseModel):
    class_id: int
    class_name: str
    waste_category: str | None
    confidence: float = Field(ge=0, le=1)
    bounding_box: Box
