FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=secret,id=package_ca \
    if [ -f /run/secrets/package_ca ]; then export PIP_CERT=/run/secrets/package_ca; fi; \
    python -m pip install --upgrade pip==26.3 && python -m pip install -r requirements.txt
COPY --chown=10001:10001 app ./app
USER 10001:10001
EXPOSE 8080
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
