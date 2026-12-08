from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.errors import install_handlers
from app.routers.analytics import router as analytics_router
from app.routers.core import router

app = FastAPI(title="WASTE API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[s.strip() for s in get_settings().cors_origins.split(",") if s.strip()],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "Accept-Language", "X-Device-Token"],
)
install_handlers(app)
app.include_router(router)

app.include_router(analytics_router)
