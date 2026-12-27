"""Composition des licences. Rien n'est appliqué aux écoles."""

from __future__ import annotations

import uuid

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError

from .models import Licence


def _lock_all() -> dict[uuid.UUID, Licence]:
    """Deux modifications simultanées pourraient former une boucle à elles deux."""
    return {licence.pk: licence for licence in Licence.objects.select_for_update().order_by("pk")}


def _check_name(name: str, licence: Licence | None) -> None:
    taken = Licence.objects.filter(name__iexact=name)
    if licence is not None:
        taken = taken.exclude(pk=licence.pk)
    if taken.exists():
        raise ValidationError({"name": ["Une licence porte déjà ce nom."]})


def _check_includes(licence_id, wanted: list[uuid.UUID], known: dict) -> None:
    if any(pk not in known for pk in wanted):
        raise ValidationError({"includes": ["Licence introuvable."]})
    links = {}
    for source, target in Licence.includes.through.objects.values_list(
        "from_licence", "to_licence"
    ):
        links.setdefault(source, set()).add(target)
    waiting, seen = list(wanted), set()
    while waiting:
        current = waiting.pop()
        if current == licence_id:
            raise BusinessError(
                "Ces deux licences se contiendraient l'une l'autre.", code="licence_cycle"
            )
        if current not in seen:
            seen.add(current)
            waiting.extend(links.get(current, ()))


@transaction.atomic
def save_licence(licence: Licence | None, data: dict, request) -> Licence:
    known = _lock_all()
    created = licence is None
    licence = Licence() if created else known[licence.pk]
    includes = data.get("includes")
    if "name" in data:
        _check_name(data["name"], None if created else licence)
        licence.name = data["name"]
    if "modules" in data:
        licence.modules = data["modules"]
    if includes is not None:
        _check_includes(licence.pk, includes, known)
    licence.save()
    if includes is not None:
        licence.includes.set(includes)
    record_audit(
        request,
        "create_licence" if created else "update_licence",
        "Licence",
        licence.pk,
        {"fields": sorted(data)},
    )
    return licence


@transaction.atomic
def delete_licence(licence: Licence, request) -> None:
    _lock_all()
    if licence.included_in.exists():
        raise BusinessError(
            "Une autre licence contient celle-ci : retirez-la d'abord.", code="licence_included"
        )
    licence_id, name = licence.pk, licence.name
    licence.delete()
    record_audit(request, "delete_licence", "Licence", licence_id, {"name": name})
