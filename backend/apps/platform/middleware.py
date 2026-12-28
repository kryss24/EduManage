"""Compte chaque demande utile à l'API, une fois la réponse prête."""

import time

from django.conf import settings

from apps.accounts.models import SCHOOL_ROLES
from apps.core.request_log import request_context

from .modules import Module
from .usage import module_of, record_usage


class UsageMiddleware:
    """À placer avant `TenantIsolationMiddleware`, pour écrire après sa transaction."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        start = time.perf_counter()
        response = self.get_response(request)
        if settings.USAGE_TRACKING:
            self._record(request, response.status_code, time.perf_counter() - start)
        return response

    @staticmethod
    def _record(request, status, seconds):
        match = request.resolver_match
        user = getattr(request, "user", None)
        school_id = request_context().get("school")
        # Un super administrateur aide une école : ce n'est pas elle qui s'en sert.
        if not match or not school_id or getattr(user, "role", None) not in SCHOOL_ROLES:
            return
        # Posé par la vue quand la route ne suffit pas (notes saisies sans réseau).
        module = getattr(request, "usage_module", None) or module_of(match.route)
        # Un lot sans réseau refusé est une saisie perdue ; ailleurs, un 4xx est un refus normal.
        failed_at = 400 if module == Module.OFFLINE_GRADES else 500
        record_usage(
            school_id=school_id,
            user=user,
            module=module,
            is_error=status >= failed_at,
            duration_ms=round(seconds * 1000),
        )
