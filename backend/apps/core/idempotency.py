"""Rejeu sans effet d'une requête d'écriture (en-tête `Idempotency-Key`).

La clé est liée à l'utilisateur et à l'école. La trace et l'écriture sont
dans la même transaction : soit les deux existent, soit aucune. Une requête
refusée ne laisse donc pas de trace et peut être corrigée avec la même clé.
"""

from __future__ import annotations

import hashlib
import json
import uuid
from collections.abc import Callable
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response

from apps.core.exceptions import BusinessError
from apps.core.models import IdempotencyRecord

HEADER = "Idempotency-Key"
RETENTION = timedelta(hours=48)


def key_reused() -> BusinessError:
    return BusinessError(
        "Cette clé d'idempotence a déjà servi pour une autre requête.",
        code="idempotency_key_reused",
    )


def get_idempotency_key(request) -> uuid.UUID:
    """Clé obligatoire, au format UUID (400 sinon)."""
    value = request.headers.get(HEADER, "").strip()
    if not value:
        raise ValidationError({"detail": f"L'en-tête {HEADER} est obligatoire."})
    try:
        return uuid.UUID(value)
    except ValueError as exc:
        raise ValidationError({"detail": f"L'en-tête {HEADER} doit être un UUID."}) from exc


def _fingerprint(request, ignored: tuple[str, ...]) -> str:
    data = request.data
    if ignored and isinstance(data, dict):
        data = {name: value for name, value in data.items() if name not in ignored}
    body = json.dumps(data, sort_keys=True, default=str)
    return hashlib.sha256(f"{request.method} {request.path}\n{body}".encode()).hexdigest()


@transaction.atomic
def run_idempotent(
    request, school, key: uuid.UUID, operation: Callable, ignored: tuple[str, ...] = ()
) -> Response:
    """Exécute `operation() -> (code, données)` une seule fois par clé.

    Un rejeu renvoie la première réponse, avec le code 200. Si la même clé
    arrive deux fois en même temps, la seconde attend la fin de la première.
    `ignored` : champs qui changent à chaque essai sans changer la demande.
    """
    now = timezone.now()
    owned = IdempotencyRecord.objects.filter(school=school, user=request.user)
    owned.filter(expires_at__lte=now).delete()
    fingerprint = _fingerprint(request, ignored)
    record, created = owned.get_or_create(
        key=key,
        defaults={
            "school": school,
            "user": request.user,
            "fingerprint": fingerprint,
            "expires_at": now + RETENTION,
        },
    )
    if not created:
        if record.fingerprint != fingerprint:
            raise key_reused()
        return Response(record.response, status=200)
    status_code, data = operation()
    # Tel qu'envoyé au client : le rejeu est identique à la première réponse.
    record.response = json.loads(JSONRenderer().render(data))
    record.status_code = status_code
    record.save(update_fields=["response", "status_code"])
    return Response(record.response, status=status_code)
