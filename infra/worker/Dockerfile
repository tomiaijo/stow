FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN pip install --no-cache-dir uv==0.9.7

COPY services/worker/pyproject.toml services/worker/uv.lock /app/services/worker/
RUN cd /app/services/worker && uv sync --frozen --no-dev

COPY services/worker /app/services/worker
COPY examples /app/examples

WORKDIR /app/services/worker

CMD ["uv", "run", "--frozen", "--no-dev", "python", "-m", "stow_worker.main", "poll", "--interval-seconds", "5"]
