import os
import secrets

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from api.routers.videos import router as video_router
from api.routers import analysis

app = FastAPI(
    title="CampusSentinel AI Service",
    description="AI video analysis service for campus safety monitoring",
    version="1.0.0",
)


@app.middleware("http")
async def require_service_token(request: Request, call_next):
    """Keep expensive model endpoints private when the service is hosted publicly."""
    if request.url.path == "/health":
        return await call_next(request)

    expected = os.environ.get("AI_SERVICE_TOKEN", "").strip()
    if expected and not secrets.compare_digest(
        request.headers.get("X-AI-Service-Token", ""), expected
    ):
        return JSONResponse(status_code=401, content={"detail": "Unauthorized"})

    return await call_next(request)

app.include_router(video_router)
app.include_router(analysis.router)

# Load available AI models in the background during startup.
analysis.preload_in_background()


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "campussentinel-ai",
        "message": "AI service is running"
    }
