.PHONY: install dev api web test build sync-catalog seed docker
install:            ## install backend + frontend dependencies
	cd backend && pip install -r requirements.txt -r requirements-dev.txt
	cd frontend && npm install
api:                ## run API on :8000 (docs at /docs)
	cd backend && uvicorn app.main:app --reload --port 8000
web:                ## run web console on :5173
	cd frontend && npm run dev
test:               ## backend tests + frontend type-check
	cd backend && python -m pytest -q
	cd frontend && npm run typecheck
build:
	cd frontend && npm run build
seed:               ## wipe and reseed demo data
	cd backend && python -m app.seed
sync-catalog:       ## copy the catalog (single source of truth) to the frontend
	cp backend/app/data/catalog.json frontend/src/data/catalog.json
docker:
	docker compose up --build
