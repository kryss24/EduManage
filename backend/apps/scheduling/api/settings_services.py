"""Jours de cours, plages horaires et salles."""

from __future__ import annotations

from django.db import transaction
from django.db.models import Count

from apps.academics.api.services.enrollments import lock_school
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.scheduling.models import Period, Room, TimetableChange, TimetableEntry
from apps.scheduling.occupancy import DAYS
from apps.tenants.models import School, SchoolSettings


def audit(request, action: str, instance, metadata: dict) -> None:
    record_audit(
        request,
        action=action,
        entity_type=type(instance).__name__,
        entity_id=instance.pk,
        metadata=metadata,
        school=instance.school,
    )


def _current_entries(school: School):
    """Une année close garde ses cours sans bloquer les réglages de la nouvelle."""
    return TimetableEntry.objects.filter(school=school, academic_year__is_active=True)


def usual_classrooms(school: School) -> dict:
    """Salle : nom de la classe qui y a le plus de cours. Sans cours, la salle est absente."""
    rows = (
        _current_entries(school)
        .exclude(room=None)
        .values_list("room", "classroom__name")
        .annotate(lessons=Count("pk"))
        .order_by("lessons", "-classroom__name")
    )
    return {room: name for room, name, _lessons in rows}  # la dernière ligne l'emporte


@transaction.atomic
def set_school_days(school: School, days: list[int], request) -> None:
    lock_school(school)
    lost = _current_entries(school).exclude(day__in=days).order_by("day").first()
    if lost is not None:
        raise BusinessError(
            f"Des cours sont encore placés le {DAYS[lost.day - 1]} : retirez-les d'abord.",
            code="day_has_lessons",
        )
    row, _created = SchoolSettings.objects.get_or_create(school=school)
    old, row.school_days = row.school_days, "".join(str(day) for day in sorted(set(days)))
    row.save()
    audit(request, "update_school_days", row, {"old": old, "new": row.school_days})


def _is_used(period: Period) -> bool:
    return (
        TimetableEntry.objects.filter(period=period).exists()
        or TimetableChange.objects.filter(new_period=period).exists()
    )


@transaction.atomic
def save_period(period: Period, data: dict, request) -> Period:
    lock_school(period.school)
    is_new = period._state.adding
    if not is_new and data.get("is_break") and not period.is_break and _is_used(period):
        raise BusinessError(
            "Des cours sont placés sur cette plage : elle ne peut pas devenir une pause.",
            code="period_has_lessons",
        )
    for name, value in data.items():
        setattr(period, name, value)
    if period.end_time > period.start_time:  # sinon le modèle refuse, avec son message
        clash = (
            Period.objects.filter(
                school=period.school,
                start_time__lt=period.end_time,
                end_time__gt=period.start_time,
            )
            .exclude(pk=period.pk)
            .first()
        )
        if clash is not None:
            raise BusinessError(
                f"Ces heures chevauchent « {clash.name} » "
                f"({clash.start_time:%H:%M} - {clash.end_time:%H:%M}).",
                code="period_overlap",
            )
    period.save()
    hours = f"{period.start_time:%H:%M}-{period.end_time:%H:%M}"
    metadata = {"name": period.name, "hours": hours, "is_break": period.is_break}
    audit(request, "create_period" if is_new else "update_period", period, metadata)
    return period


@transaction.atomic
def delete_period(period: Period, request) -> None:
    lock_school(period.school)
    if _is_used(period):
        raise BusinessError(
            "Des cours sont placés sur cette plage : retirez-les d'abord.",
            code="period_has_lessons",
        )
    audit(request, "delete_period", period, {"name": period.name})
    period.delete()


@transaction.atomic
def save_room(room: Room, data: dict, request) -> Room:
    lock_school(room.school)
    is_new = room._state.adding
    if not is_new and data.get("is_active") is False and room.is_active:
        used = _current_entries(room.school).filter(room=room).count()
        if used:
            raise BusinessError(
                f"{room.name} sert encore à {used} cours : changez d'abord leur salle.",
                code="room_has_lessons",
            )
    for name, value in data.items():
        setattr(room, name, value)
    room.save()
    metadata = {"name": room.name, "capacity": room.capacity, "is_active": room.is_active}
    audit(request, "create_room" if is_new else "update_room", room, metadata)
    return room
