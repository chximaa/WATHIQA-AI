import asyncio

from httpx import ASGITransport, AsyncClient
from pytest import MonkeyPatch

from app.main import create_app


def test_health_and_api_contract() -> None:
    async def check() -> None:
        async with AsyncClient(
            transport=ASGITransport(app=create_app()), base_url="http://test"
        ) as client:
            result = await client.get("/api/health")
            assert result.status_code == 200
            assert result.json() == {"status": "ok", "service": "wathiqa-api"}
            assert "/api/health" in (await client.get("/openapi.json")).json()["paths"]
            assert (await client.get("/docs")).status_code == 200

    asyncio.run(check())


def test_cors_accepts_only_the_configured_origins(monkeypatch: MonkeyPatch) -> None:
    monkeypatch.setenv("WATHIQA_CORS_ORIGINS", "https://workspace.example")

    async def check() -> None:
        async with AsyncClient(
            transport=ASGITransport(app=create_app()), base_url="http://test"
        ) as client:
            allowed = await client.get("/api/health", headers={"Origin": "https://workspace.example"})
            refused = await client.get("/api/health", headers={"Origin": "https://other.example"})
            assert allowed.headers["access-control-allow-origin"] == "https://workspace.example"
            assert "access-control-allow-origin" not in refused.headers

    asyncio.run(check())


def test_invalid_cors_configuration_fails_closed(monkeypatch: MonkeyPatch) -> None:
    import pytest

    for origin in ("*", "https://app.test/path", "https://user@app.test", "http://app.test"):
        monkeypatch.setenv("WATHIQA_CORS_ORIGINS", origin)
        with pytest.raises(ValueError, match="exact HTTPS or loopback HTTP origins"):
            create_app()


def test_document_validation_does_not_echo_input() -> None:
    async def check() -> None:
        async with AsyncClient(
            transport=ASGITransport(app=create_app()), base_url="http://test"
        ) as client:
            response = await client.post("/api/documents/clean", json={"text": {"document": "confidential"}})
            assert response.status_code == 422
            assert response.json() == {"detail": "Invalid request. Check the expected fields and limits."}
            assert response.headers["cache-control"] == "no-store"

    asyncio.run(check())
