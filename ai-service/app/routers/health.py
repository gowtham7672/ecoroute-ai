from fastapi import APIRouter
from app.config import settings

router = APIRouter()


@router.get("/health", tags=["Health"])
def health():
    return {"service": settings.service_name, "status": "ok"}
