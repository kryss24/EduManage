"""Modification des réglages d'une école."""

from datetime import time
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.db import transaction
from django.utils import timezone

from apps.core.audit import mask_email, record_audit
from apps.tenants.models import School, SchoolSettings
from apps.tenants.plans import ensure_feature
from apps.tenants.school_settings import get_school_settings


def _audit_value(field: str, value):
    """Valeur enregistrable en JSON ; une adresse e-mail est toujours masquée."""
    if field == "email" and value:
        return mask_email(value)
    if isinstance(value, time):
        return f"{value:%H:%M}"
    return float(value) if isinstance(value, Decimal) else value


@transaction.atomic
def update_school_settings(school: School, data: dict, request) -> SchoolSettings:
    """Applique les réglages reçus et journalise l'ancienne et la nouvelle valeur."""
    # Verrou sur l'école, et non sur la ligne, qui peut ne pas encore exister.
    school = School.objects.select_for_update(no_key=True).get(pk=school.pk)
    settings = get_school_settings(school)
    changes = {
        field: {
            "old": _audit_value(field, getattr(settings, field)),
            "new": _audit_value(field, value),
        }
        for field, value in data.items()
        if getattr(settings, field) != value
    }
    if not changes:
        return settings

    for field in changes:
        setattr(settings, field, data[field])
    if "check_in_enabled" in changes and settings.check_in_enabled:
        ensure_feature(school, "teacher_check_in")
        settings.check_in_since = timezone.now().astimezone(ZoneInfo(school.timezone)).date()
    settings.save()
    record_audit(
        request,
        action="update_school_settings",
        entity_type="SchoolSettings",
        entity_id=settings.id,
        metadata={"changes": changes},
        school=school,
    )
    return settings
