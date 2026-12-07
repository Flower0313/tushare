.PHONY: dev backend frontend worker scheduler maintenance test lint verify metadata-import validation generate-api analyze

# Windows 的 venv 在 Scripts/，POSIX 在 bin/；自动探测，避免把路径写死。
PY := $(firstword $(wildcard backend/.venv/Scripts/python.exe) $(wildcard backend/.venv/bin/python) .venv/Scripts/python.exe .venv/bin/python)

dev:
	docker compose up --build

backend:
	cd backend && RUN_EMBEDDED_WORKER=false ../$(PY) -m uvicorn app.main:app --reload

frontend:
	npm --prefix frontend run dev

worker:
	cd backend && ../$(PY) -m app.worker

scheduler:
	cd backend && ../$(PY) -m app.scheduler

maintenance:
	cd backend && ../$(PY) -m app.maintenance

test:
	cd backend && ../$(PY) -m pytest -q

lint:
	cd backend && ../$(PY) -m ruff check app tests
	npm --prefix frontend run lint

# 一条命令跑完上线门禁。Windows 上没有 make 时用 scripts/verify.ps1。
verify: lint test
	npm --prefix frontend run test
	npm --prefix frontend run build
	npm --prefix frontend run test:e2e

metadata-import:
	cd backend && ../$(PY) tools/import_stock_metadata.py --refresh

validation:
	cd backend && ../$(PY) tools/validate_stock_apis.py

generate-api:
	npm --prefix frontend run generate:api

analyze:
	npm --prefix frontend run analyze
