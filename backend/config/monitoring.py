"""Suivi des erreurs par Sentry, sans aucune donnée personnelle."""

import sentry_sdk
from sentry_sdk.integrations.django import DjangoIntegration
from sentry_sdk.integrations.logging import ignore_logger

from apps.core.redaction import redact, redact_data
from apps.core.request_log import request_context

HIDDEN = "[masqué]"


def clean_event(event, hint=None):
    """Retire tout ce qui peut nommer une personne, puis masque le reste.

    Restent le type de l'erreur, la pile d'appels, la route, et les
    identifiants techniques de l'école, de l'utilisateur et de la requête.
    """
    request = event.pop("request", None)
    if request:
        url = str(request.get("url", "")).split("?")[0]
        event["request"] = {"method": request.get("method"), "url": redact(url)}
    event.pop("user", None)
    for error in (event.get("exception") or {}).get("values") or []:
        # Un message d'erreur recopie souvent la valeur refusée, donc un nom.
        error["value"] = HIDDEN
        for frame in (error.get("stacktrace") or {}).get("frames") or []:
            frame.pop("vars", None)
    event = redact_data(event)
    event["tags"] = {**(event.get("tags") or {}), **request_context()}
    return event


def sentry_options(env) -> dict:
    return {
        "dsn": env("SENTRY_DSN"),
        "release": env("RELEASE", default="") or None,
        "environment": env("SENTRY_ENVIRONMENT", default="production"),
        "traces_sample_rate": env.float("SENTRY_TRACES_SAMPLE_RATE", default=0.01),
        "send_default_pii": False,
        "include_local_variables": False,
        "max_request_body_size": "never",
        "before_send": clean_event,
        "before_send_transaction": clean_event,
        "integrations": [DjangoIntegration()],
    }


def init_sentry(env) -> bool:
    """Sans `SENTRY_DSN`, rien n'est chargé ni envoyé."""
    if not env("SENTRY_DSN", default=""):
        return False
    sentry_sdk.init(**sentry_options(env))
    # Déjà signalées par le gestionnaire d'exceptions, avec leur pile d'appels.
    ignore_logger("django.request")
    return True
