from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")
    service_name: str = Field("EcoRoute AI Service", min_length=1)


settings = Settings()
