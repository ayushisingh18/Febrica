from collections import defaultdict
from contextlib import asynccontextmanager
import logging
import time
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import (
    auth,
    benchmark,
    dashboard,
    datasets,
    evaluation,
    history,
    privacy,
    profiling,
    reports,
    synthetic,
)
from app.core.config import settings
from app.database.base import Base
from app.database.session import engine
import app.models  # noqa: F401
from app.services.jobs import recover_stale_jobs
from app.services.samples import ensure_sample_datasets

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("synthforge")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting %s (%s)", settings.APP_NAME, settings.ENVIRONMENT)
    _ = settings.storage_root
    Base.metadata.create_all(bind=engine)
    ensure_sample_datasets()
    recover_stale_jobs()
    yield
    logger.info("Shutting down %s", settings.APP_NAME)


app = FastAPI(
    title=f"{settings.APP_NAME} API",
    description="AI-Powered Synthetic Data Generation, Statistical Evaluation & Privacy Analysis Platform",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Simple in-memory sliding-window rate limiter per client IP
_request_buckets: dict[str, list[float]] = defaultdict(list)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        window_start = now - 60.0
        hits = [t for t in _request_buckets[ip] if t >= window_start]
        if len(hits) >= settings.RATE_LIMIT_PER_MINUTE:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={"detail": "Rate limit exceeded. Please slow down and retry shortly."},
            )
        hits.append(now)
        _request_buckets[ip] = hits
    return await call_next(request)


@app.exception_handler(Exception)
async def safe_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An internal server error occurred. Please check server logs."},
    )


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "environment": settings.ENVIRONMENT,
        "database_dialect": engine.dialect.name,
    }


prefix = settings.API_V1_STR
app.include_router(auth.router, prefix=prefix)
app.include_router(dashboard.router, prefix=prefix)
app.include_router(datasets.router, prefix=prefix)
app.include_router(profiling.router, prefix=prefix)
app.include_router(synthetic.router, prefix=prefix)
app.include_router(evaluation.router, prefix=prefix)
app.include_router(privacy.router, prefix=prefix)
app.include_router(benchmark.router, prefix=prefix)
app.include_router(history.router, prefix=prefix)
app.include_router(reports.router, prefix=prefix)
