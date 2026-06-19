# ElectroSim Python backend — FastAPI + uvicorn + numpy + scipy
# Railway deploys this Dockerfile. Listens on $PORT (Railway injects it).

FROM python:3.12-slim

# Python unbuffered + no .pyc
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Install system deps (curl for healthcheck)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python deps first (better layer caching)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy the app
COPY electrosim/ ./electrosim/
COPY python_api/ ./python_api/

# Expose the port Railway injects
ENV PORT=8000
EXPOSE $PORT

# Healthcheck hits the FastAPI /health endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS "http://localhost:${PORT}/health" || exit 1

# Run uvicorn. Railway injects PORT; bind 0.0.0.0.
CMD ["sh", "-c", "uvicorn python_api.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
