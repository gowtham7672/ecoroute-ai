from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import settings
from app.routers.health import router

app = FastAPI(title=settings.service_name, version="0.1.0",
              description="Municipal intelligence service. Phase 1 provides connectivity checks.")
app.include_router(router)


@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception):
    return JSONResponse({"detail": "Internal service error"}, status_code=500)


@app.get("/")
def info():
    return {"service": app.title, "version": app.version, "docs": app.docs_url}
