# Build from the repository root so shared/content.seed.json is included:
#   docker build -f backend/Dockerfile -t portfolio-api .
#   docker run -p 8000:8000 --env-file backend/.env portfolio-api
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY backend/requirements.txt ./requirements.txt
RUN pip install -r requirements.txt
# Optional server-side voice (large): uncomment, then set WHISPER_MODEL / PIPER_MODEL_PATH.
# COPY backend/requirements-voice.txt ./requirements-voice.txt
# RUN pip install -r requirements-voice.txt

COPY backend/app ./app
COPY backend/scripts ./scripts
COPY shared ./shared

RUN useradd --create-home --uid 10001 appuser && mkdir -p /app/data && chown -R appuser /app
USER appuser

ENV ENVIRONMENT=production \
    TRUST_PROXY=true \
    PORT=8000
EXPOSE 8000

# PORT is provided by most hosts (Render, Railway, Fly, Cloud Run).
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
