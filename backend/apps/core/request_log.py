"""Une ligne de journal par requête, et son identifiant dans toutes les autres."""

import logging
import re
import time
import uuid
from contextvars import ContextVar

HEADER = "X-Request-ID"
# Recopié dans les journaux : rien qui puisse y forger une ligne.
_VALID_ID = re.compile(r"[A-Za-z0-9._-]{8,64}")
# Interrogées toutes les quelques secondes : seuls leurs échecs sont notés.
_PROBES = ("/api/health/", "/api/ready/")

logger = logging.getLogger("request")
_context: ContextVar[dict | None] = ContextVar("request_context", default=None)


def request_context() -> dict:
    """`request_id`, puis `user` et `school` une fois connus. Vide hors requête."""
    return dict(_context.get() or {})


def bind_request_context(**ids) -> None:
    """Complète le contexte ; sans effet hors d'une requête HTTP."""
    context = _context.get()
    if context is not None:
        context.update({name: str(value) for name, value in ids.items() if value})


class RequestContextFilter(logging.Filter):
    def filter(self, record):
        for name, value in request_context().items():
            if not hasattr(record, name):
                setattr(record, name, value)
        return True


class RequestLogMiddleware:
    """À placer en premier : la durée comprend ainsi tous les autres middlewares.

    Ni corps, ni paramètres d'URL, ni en-têtes : ils contiennent des noms, des
    adresses et des jetons.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        received = request.headers.get(HEADER, "")
        request_id = received if _VALID_ID.fullmatch(received) else uuid.uuid4().hex
        token = _context.set({"request_id": request_id})
        start = time.perf_counter()
        try:
            response = self.get_response(request)
            response[HEADER] = request_id
            self._log(request, response.status_code, time.perf_counter() - start)
            return response
        finally:
            _context.reset(token)

    @staticmethod
    def _log(request, status, seconds):
        if request.path in _PROBES and status < 400:
            return
        duration = round(seconds * 1000)
        match = request.resolver_match
        logger.log(
            logging.WARNING if status >= 500 else logging.INFO,
            "%s %s %s %s ms",
            request.method,
            request.path,
            status,
            duration,
            extra={
                "event": "request",
                "method": request.method,
                "route": match.route if match else None,
                "status": status,
                "duration_ms": duration,
            },
        )
