from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.errors import install_handlers, payload
from app.routers.advisor import router as advisor_router
from app.routers.analytics import router as analytics_router
from app.routers.core import router
from app.routers.intelligence import router as intelligence_router
from app.routers.iot import router as iot_router
from app.routers.release import router as release_router
from app.routers.specials import router as specials_router

app = FastAPI(title="WASTE API", version="0.1.0")


@app.middleware("http")
async def single_branch_scope(request, call_next):
    # The frontend already offers branches. Do not silently label this single-
    # restaurant backend's figures as another branch's financial results.
    branch = request.query_params.get("branch_id")
    if request.url.path.startswith("/api/v1/") and branch not in (None, "1"):
        return JSONResponse(
            payload(
                "validation_error",
                "Only the main branch is supported",
                "هذه النسخة تدعم الفرع الرئيسي فقط",
            ),
            status_code=422,
        )
    return await call_next(request)


install_handlers(app)
app.include_router(router)
app.include_router(analytics_router)
app.include_router(intelligence_router)
app.include_router(advisor_router)
app.include_router(release_router)
app.include_router(iot_router)
app.include_router(specials_router)

# CORS wraps scope errors as well as successful API responses.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[s.strip() for s in get_settings().cors_origins.split(",") if s.strip()],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "Accept-Language", "X-Device-Token", "Authorization"],
)
