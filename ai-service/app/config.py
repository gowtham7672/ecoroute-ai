from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")
    service_name: str = Field("EcoRoute AI Service", min_length=1)
    ai_model_path: str = "models/yolo11n.pt"
    ai_model_name: str = "Ultralytics/YOLO11n-COCO"
    ai_model_version: str = "8b8ac7d1fae7468f85dbf89670dd66f41f485aab"
    ai_device: str = Field("cpu", pattern=r"^(cpu|cuda:[0-9]+)$")
    ai_confidence_threshold: float = Field(.35, gt=0, le=1)
    ai_image_size: int = Field(896, ge=160, le=1024, multiple_of=32)
    ai_service_token: str = ""
    osrm_base_url: str = ""
    osrm_timeout: float = Field(2,gt=0,le=5)
    route_solver_seconds: int = Field(2,ge=1,le=10)
    overflow_medium: float = Field(60, gt=0, lt=100)
    overflow_high: float = Field(80, gt=0, lt=100)
    overflow_critical: float = Field(95, gt=0, le=100)


settings = Settings()
