import os
from urllib.parse import urlsplit


def cors_origins() -> list[str]:
    configured = os.getenv(
        "WATHIQA_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    )
    allowed = []
    for value in configured.split(","):
        origin = value.strip()
        if not origin:
            continue
        try:
            parsed = urlsplit(origin)
            port = parsed.port
            if (
                not parsed.hostname or parsed.username is not None or
                parsed.path or "?" in origin or "#" in origin or
                "*" in origin or any(char.isspace() for char in origin) or
                (port is not None and port == 0) or
                not (parsed.scheme == "https" or (
                    parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1", "::1"}
                ))
            ):
                raise ValueError
        except ValueError:
            raise ValueError("WATHIQA_CORS_ORIGINS requires exact HTTPS or loopback HTTP origins.") from None
        allowed.append(origin)
    return list(dict.fromkeys(allowed))
