import asyncio

import pymupdf
from httpx import ASGITransport, AsyncClient

from app.main import create_app
from app.pdf_service import parse_pdf


def pdf(*pages: str) -> bytes:
    with pymupdf.open() as document:
        for text in pages:
            page = document.new_page()
            if text:
                page.insert_text((60, 80), text)
        document.set_metadata({"title": "WATHIQA test"})
        return document.tobytes()


def test_scan_is_flagged_and_blank_page_is_empty() -> None:
    with pymupdf.open() as document:
        scan = document.new_page()
        pixmap = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.IRect(0, 0, 60, 60), False)
        pixmap.clear_with(40)
        scan.insert_image(pymupdf.Rect(40, 40, 100, 100), pixmap=pixmap)
        document.new_page()
        report = parse_pdf(document.tobytes(), "scan.pdf")
    assert report.metadata.ocr_required
    assert report.metadata.empty_pages == [2]
    assert report.metadata.words == 0
    assert report.pages[0].ocr_required


def test_document_api_round_trip() -> None:
    async def check() -> None:
        async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://test") as client:
            old = ("old.pdf", pdf("Deadline: 2026-12-12", "Contact us: user@example.org"), "application/pdf")
            new = ("new.pdf", pdf("Deadline: 2026-12-16", "Contact us: user@example.org"), "application/pdf")
            extracted = await client.post("/api/documents/extract", files={"file": old})
            assert extracted.status_code == 200
            report = extracted.json()
            assert report["metadata"]["words"] > 0
            assert report["pages"][1]["number"] == 2
            assert {"kind": "deadline", "value": "2026-12-12", "page": 1} in report["analysis"]["facts"]

            metadata = await client.post("/api/documents/metadata", files={"file": old})
            assert metadata.json()["properties"]["title"] == "WATHIQA test"
            comparison = await client.post("/api/documents/compare", files={"before": old, "after": new})
            assert comparison.status_code == 200
            assert comparison.json()["modified"] == 1
            assert 0 < comparison.json()["similarity"] < 1
            assert {"kind": "deadline", "value": "2026-12-16", "page": 1} in comparison.json()["added_facts"]
            assert {"kind": "deadline", "value": "2026-12-12", "page": 1} in comparison.json()["removed_facts"]
            assert comparison.json()["pages"][1]["similarity"] == 1

            cleaned = await client.post("/api/documents/clean", json={"text": "  alpha\u200b\t beta\r\n\r\nalpha beta"})
            assert cleaned.json()["text"] == "alpha beta\n\nalpha beta"
            assert cleaned.json()["duplicate_paragraphs"] == 1
            assert (await client.get("/api/analytics/overview")).json() == {
                "extracted": 1, "compared": 1, "pages_processed": 6
            }

    asyncio.run(check())


def test_invalid_empty_oversize_and_unsupported_uploads(monkeypatch) -> None:
    monkeypatch.setattr("app.api.MAX_BYTES", 2_000)
    async def check() -> None:
        async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://test") as client:
            for filename, data, media, expected in [
                ("blank.pdf", b"", "application/pdf", 422),
                ("bad.pdf", b"%PDF-corrupt", "application/pdf", 422),
                ("big.pdf", b"%PDF-" + b"x" * 2_000, "application/pdf", 413),
                ("notes.txt", b"notes", "text/plain", 415),
            ]:
                response = await client.post("/api/documents/extract", files={"file": (filename, data, media)})
                assert response.status_code == expected
            blank = ("blank.pdf", pdf(""), "application/pdf")
            assert (await client.post("/api/documents/compare", files={"before": blank, "after": blank})).status_code == 422
    asyncio.run(check())


def test_request_limit_catches_chunked_and_fixed_requests(monkeypatch) -> None:
    monkeypatch.setattr("app.limits.MAX_CLEAN_REQUEST_BYTES", 20)

    async def fragments():
        yield b'{"text":"123456789'
        yield b'abcdefghijk"}'

    async def check() -> None:
        async with AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://test") as client:
            fixed = await client.post("/api/documents/clean", json={"text": "longer than the request limit"})
            chunked = await client.post("/api/documents/clean", content=fragments(), headers={"Content-Type": "application/json"})
            assert fixed.status_code == chunked.status_code == 413
            assert fixed.headers["cache-control"] == chunked.headers["cache-control"] == "no-store"

    asyncio.run(check())
