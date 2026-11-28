from typing import Literal

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .api import document_router
from .config import cors_origins
from .limits import DocumentRequestLimits


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: Literal["wathiqa-api"] = "wathiqa-api"


def create_app() -> FastAPI:
    app = FastAPI(
        title="WATHIQA AI API",
        version="0.1.0",
        description="Transient PDF extraction, text analysis and comparison.",
    )
    app.add_middleware(DocumentRequestLimits)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins(),
        allow_methods=["GET", "POST"],
        allow_headers=["Accept", "Content-Type"],
    )

    @app.get("/api/health", tags=["system"])
    def health() -> HealthResponse:
        return HealthResponse()

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request: Request, _error: RequestValidationError) -> JSONResponse:
        return JSONResponse({"detail": "Invalid request. Check the expected fields and limits."}, status_code=422)

    app.include_router(document_router())
    return app


app = create_app()
