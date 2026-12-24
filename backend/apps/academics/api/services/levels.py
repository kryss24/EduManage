"""Niveaux : création par défaut et suppression."""

from __future__ import annotations

from django.db import transaction
from django.db.models import Max

from apps.academics.models import Level
from apps.core.audit import record_audit
from apps.tenants.models import School

from .errors import AcademicConflictError

DEFAULT_LEVELS = [
    ("CP1", 1),
    ("CP2", 2),
    ("CE1", 3),
    ("CE2", 4),
    ("CM1", 5),
    ("CM2", 6),
]


def create_default_levels(school: School) -> list[Level]:
    """Crée les niveaux scolaires par défaut pour une école (CP1 à CM2).

    Fonction idempotente : si un niveau avec le même nom (insensible à la casse)
    ou le même ordre existe déjà, il n'est pas recréé.
    """
    levels = []
    with transaction.atomic():
        for name, order in DEFAULT_LEVELS:
            level = Level.objects.filter(school=school).filter(name__iexact=name).first()
            if level is None:
                # Vérifier si l'ordre est déjà pris
                if not Level.objects.filter(school=school, order=order).exists():
                    level = Level.objects.create(school=school, name=name, order=order)
                else:
                    max_order = (
                        Level.objects.filter(school=school).aggregate(Max("order"))["order__max"]
                        or 0
                    )
                    level = Level.objects.create(school=school, name=name, order=max_order + 1)
            levels.append(level)
    return levels


def delete_level(level: Level, request=None) -> None:
    """Supprime un niveau si aucune classe n'y est rattachée."""
    if level.classrooms.exists():
        raise AcademicConflictError(
            "Impossible de supprimer ce niveau car des classes y sont rattachées."
        )

    level_id = str(level.id)
    name = level.name
    school = level.school

    level.delete()

    record_audit(
        request,
        action="delete_level",
        entity_type="Level",
        entity_id=level_id,
        metadata={"name": name},
        school=school,
    )
