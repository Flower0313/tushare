FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY pyproject.toml requirements.lock.txt alembic.ini ./
COPY alembic ./alembic
COPY metadata ./metadata
COPY app ./app
RUN pip install --no-cache-dir --no-deps -r requirements.lock.txt \
    && pip install --no-cache-dir --no-deps .

EXPOSE 8000
# --proxy-headers：前端 nginx 反代后，request.client.host 需要取 X-Forwarded-For，
# 否则公开看板的按客户端限流会把所有访客算成同一个 nginx 容器 IP。
# 信任任意上游是有意的：本容器端口只在 127.0.0.1 暴露，唯一来源是同宿主上的 nginx。
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000 --no-access-log --proxy-headers --forwarded-allow-ips='*'"]
