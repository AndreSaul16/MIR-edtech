"""Observabilidad Prometheus (diseño §6.4).

Expone métricas HTTP estándar para cada microservicio FastAPI:
  - Counter  http_requests_total          {method, path, status}
  - Histogram http_request_duration_seconds {method, path}

El registro de métricas es idempotente: los tests importan `app.main`
(y por tanto llaman a `instrument`) potencialmente varias veces en el mismo
proceso. Registrar dos veces la misma métrica en el REGISTRY global lanzaría
`Duplicated timeseries`, así que cacheamos las métricas a nivel de módulo y,
como red de seguridad adicional, reutilizamos las ya registradas si el
CollectorRegistry las reporta como duplicadas.
"""

from __future__ import annotations

import time
from typing import Any, Callable

from fastapi import FastAPI, Request, Response
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    REGISTRY,
    Counter,
    Histogram,
    generate_latest,
)

# Métricas cacheadas a nivel de módulo (una sola instancia por proceso).
_METRICS: tuple[Counter, Histogram] | None = None


def _existing_collector(name: str) -> Any:
    """Recupera un colector ya registrado en el REGISTRY global por su nombre."""
    collector = REGISTRY._names_to_collectors.get(name)  # noqa: SLF001
    if collector is not None:
        return collector
    # Los histogramas y counters registran nombres derivados (_bucket, _total…);
    # buscamos también por prefijo como último recurso.
    for registered_name, registered_collector in REGISTRY._names_to_collectors.items():  # noqa: SLF001
        if registered_name.startswith(name):
            return registered_collector
    return None


def _get_metrics() -> tuple[Counter, Histogram]:
    """Crea (o reutiliza) las métricas HTTP. Idempotente por proceso."""
    global _METRICS
    if _METRICS is not None:
        return _METRICS

    try:
        requests_total = Counter(
            "http_requests_total",
            "Total de peticiones HTTP procesadas.",
            ["method", "path", "status"],
        )
        request_duration = Histogram(
            "http_request_duration_seconds",
            "Duración de las peticiones HTTP en segundos.",
            ["method", "path"],
        )
    except ValueError:
        # Ya registradas en el REGISTRY global (doble import en tests).
        requests_total = _existing_collector("http_requests_total")
        request_duration = _existing_collector("http_request_duration_seconds")

    _METRICS = (requests_total, request_duration)
    return _METRICS


def _grouped_path(raw_path: str) -> str:
    """Agrupa una URL cruda en una etiqueta de baja cardinalidad.

    Se usa como fallback cuando no hay plantilla de ruta (p.ej. el proxy
    catch-all del gateway) para evitar explotar la cardinalidad con IDs.
    """
    parts = [p for p in raw_path.strip("/").split("/") if p]
    if not parts:
        return "/"
    if len(parts) >= 3 and parts[0] == "api" and parts[1] == "v1":
        return f"/api/v1/{parts[2]}"
    return "/" + parts[0]


def _route_template(request: Request) -> str:
    """Etiqueta de ruta estable: plantilla de ruta si existe, si no agrupada."""
    route = request.scope.get("route")
    template = getattr(route, "path", None) if route is not None else None
    # Ignora rutas catch-all (p.ej. gateway "/{path:path}") para agrupar por servicio.
    if template and "{path" not in template:
        return template
    return _grouped_path(request.url.path)


def instrument(app: FastAPI, service_name: str) -> None:
    """Instrumenta la app FastAPI con métricas Prometheus y expone /metrics."""
    requests_total, request_duration = _get_metrics()

    @app.middleware("http")
    async def _prometheus_middleware(request: Request, call_next: Callable):
        method = request.method
        start = time.perf_counter()
        response = await call_next(request)
        elapsed = time.perf_counter() - start

        path = _route_template(request)
        status = str(response.status_code)

        requests_total.labels(method=method, path=path, status=status).inc()
        request_duration.labels(method=method, path=path).observe(elapsed)
        return response

    @app.get("/metrics", include_in_schema=False)
    async def _metrics() -> Response:
        return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)
