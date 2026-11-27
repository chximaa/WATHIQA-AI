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
