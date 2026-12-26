"""En-têtes de sécurité, et contexte d'école de la base de données."""

from django.conf import settings
from django.db import transaction

from apps.core.rls import current_context, school_context, transaction_is_broken


class SecurityHeadersMiddleware:
    """Ajoute `Permissions-Policy` et un `Content-Security-Policy` restrictif.

    Cette API ne sert jamais de HTML interactif à un navigateur (hormis
    l'admin Django et le schéma OpenAPI en dev) : la CSP peut donc être
    maximalement restrictive, et les en-têtes d'autorisation de capteurs
    (caméra, micro, géolocalisation...) désactivés sans impact.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        # L'admin Django et le schéma OpenAPI (dev uniquement) ont besoin de
        # leurs propres styles/scripts : seules les routes API reçoivent la
        # CSP maximaliste (elles ne servent jamais de HTML interactif).
        if request.path.startswith("/api/"):
            response.setdefault(
                "Content-Security-Policy",
                "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
            )
        response.setdefault(
            "Permissions-Policy",
            "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
        )
        return response


class TenantIsolationMiddleware:
    """Une transaction par requête, qui porte le contexte d'école de PostgreSQL.

    L'école est posée plus tard, par l'authentification. La transaction la fait
    disparaître à coup sûr : une connexion réutilisée repart sans contexte.
    """

    # Doivent répondre proprement même quand la base est injoignable.
    exempt_paths = ("/api/health/", "/api/ready/")

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not settings.RLS_ENFORCED or request.path in self.exempt_paths:
            return self.get_response(request)
        with transaction.atomic():
            response = self.get_response(request)
            if response.status_code >= 500 or transaction_is_broken():
                transaction.set_rollback(True)
            elif response.streaming:
                # Envoyé après la fin de cette transaction : il lui faut la sienne.
                school_id, _ = current_context()
                response.streaming_content = _stream(school_id, response.streaming_content)
        return response


def _stream(school_id, content):
    with school_context(school_id):
        yield from content
