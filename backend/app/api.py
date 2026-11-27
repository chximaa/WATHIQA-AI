import re
from threading import Lock
from typing import Annotated

from fastapi import APIRouter, File, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from .pdf_service import MAX_BYTES, DocumentError, compare, parse_pdf
from .schemas import CleanInput, Comparison, DocumentReport, Metadata, Overview, TextReport
from .text_service import analyze, clean

Pdf = Annotated[UploadFile, File(description="PDF up to 20 MiB")]


async def read_pdf(file: UploadFile) -> DocumentReport:
    name = (file.filename or "").replace("\\", "/").split("/")[-1]
    name = re.sub(r"[\x00-\x1f\x7f]", "", name)[:255]
    try:
        if not name.lower().endswith(".pdf") or file.content_type not in {
            "application/pdf", "application/octet-stream", None
        }:
            raise HTTPException(415, "Upload a PDF file.")
        if file.size is not None and file.size > MAX_BYTES:
            raise HTTPException(413, "PDF exceeds 20 MiB.")
        contents = await file.read(MAX_BYTES + 1)
        if len(contents) > MAX_BYTES:
            raise HTTPException(413, "PDF exceeds 20 MiB.")
        return await run_in_threadpool(parse_pdf, contents, name)
    except DocumentError as error:
        raise HTTPException(422, str(error)) from error
    finally:
        await file.close()


def document_router() -> APIRouter:
    router = APIRouter(prefix="/api")
    counts = {"extracted": 0, "compared": 0, "pages_processed": 0}
    lock = Lock()

    @router.post("/documents/extract", tags=["documents"])
    async def extract(file: Pdf) -> DocumentReport:
        report = await read_pdf(file)
        with lock:
            counts["extracted"] += 1
            counts["pages_processed"] += report.metadata.pages
        return report

    @router.post("/documents/metadata", tags=["documents"])
    async def metadata(file: Pdf) -> Metadata:
        return (await read_pdf(file)).metadata

    @router.post("/documents/compare", tags=["documents"])
    async def compare_documents(before: Pdf, after: Pdf) -> Comparison:
        first = await read_pdf(before)
        second = await read_pdf(after)
        try:
            result = await run_in_threadpool(compare, first, second)
        except DocumentError as error:
            raise HTTPException(422, str(error)) from error
        with lock:
            counts["compared"] += 1
            counts["pages_processed"] += first.metadata.pages + second.metadata.pages
        return result

    @router.post("/documents/clean", tags=["documents"])
    def clean_text(request: CleanInput) -> TextReport:
        return analyze([(None, clean(request.text))])

    @router.get("/analytics/overview", tags=["analytics"])
    def overview() -> Overview:
        with lock:
            return Overview(**counts)

    return router
