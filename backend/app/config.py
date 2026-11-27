import os


def cors_origins() -> list[str]:
    configured = os.getenv(
        "WATHIQA_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    )
    return [value.strip() for value in configured.split(",") if value.strip()]
