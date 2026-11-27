from fastapi import HTTPException
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from .pdf_service import MAX_BYTES

MAX_DOCUMENT_REQUEST_BYTES = 2 * MAX_BYTES + 256 * 1024
MAX_CLEAN_REQUEST_BYTES = 3_100_000


class DocumentRequestLimits:
    """Bound buffered request bodies before the multipart parser can spool them."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or not scope["path"].startswith("/api/documents/"):
            await self.app(scope, receive, send)
            return
        limit = MAX_CLEAN_REQUEST_BYTES if scope["path"] == "/api/documents/clean" else MAX_DOCUMENT_REQUEST_BYTES

        async def private(response: Message) -> None:
            if response["type"] == "http.response.start":
                MutableHeaders(scope=response)["cache-control"] = "no-store"
            await send(response)

        received = 0

        async def bounded_receive() -> Message:
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > limit:
                raise HTTPException(413, "Document request exceeds the maximum size.")
            return message

        length = Headers(scope=scope).get("content-length", "")
        if length.isdecimal() and (len(length) > 12 or int(length) > limit):
            response = JSONResponse({"detail": "Document request exceeds the maximum size."}, status_code=413)
            await response(scope, receive, private)
            return
        await self.app(scope, bounded_receive, private)
