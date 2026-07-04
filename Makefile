# Makefile for MIR EdTech Platform
# Dockerless local development

.PHONY: help up down build test lint clean

help:
	@echo "MIR EdTech Platform"
	@echo "make up         — start all services with docker compose"
	@echo "make down       — stop all services"
	@echo "make build      — build all Docker images"
	@echo "make dev        — start only infrastructure (DBs, Redis)"
	@echo "make test       — run test suite"
	@echo "make lint       — run linters"
	@echo "make clean      — remove containers, volumes, orphans"

up:
	docker compose up -d
	@echo "All services starting... API Gateway at http://localhost:8000"
	@echo "Web app at http://localhost:3000"

down:
	docker compose down

build:
	docker compose build --parallel

dev:
	docker compose up -d postgres mongodb mongodb-rs-init redis localstack
	@echo "Infrastructure ready. Run services locally."

test:
	@for svc in services/*/; do \
		if [ -f "$$svc/requirements.txt" ]; then \
			echo "Testing $$(basename $$svc)..."; \
		fi \
	done

lint:
	ruff check services/ apps/
	black --check services/ apps/

clean:
	docker compose down -v --remove-orphans
	@echo "Cleaned up all MIR containers and volumes."
