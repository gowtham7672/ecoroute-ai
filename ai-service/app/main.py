from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import settings
from app.routers.health import router
from app.routers.routes import router as routes
from app.routers.hotspots import router as hotspots
from app.routers.duplicates import router as duplicates
from app.routers.predictions import router as predictions
from app.routers.vision import router as vision

app = FastAPI(title=settings.service_name, version="0.1.0",
              description="Municipal intelligence service. Waste photo analysis.")
app.include_router(router)
app.include_router(vision)
app.include_router(duplicates)
app.include_router(predictions)
app.include_router(hotspots)
app.include_router(routes)


@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception):
    return JSONResponse({"detail": "Internal service error"}, status_code=500)


@app.get("/")
def info():
    return {"service": app.title, "version": app.version, "docs": app.docs_url}
