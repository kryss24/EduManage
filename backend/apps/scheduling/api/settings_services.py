"""Jours de cours, plages horaires et salles."""

from __future__ import annotations

from collections import Counter
from datetime import time
from itertools import pairwise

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
def save_settings(school: School, data: dict, request) -> None:
    """Tout est enregistré, ou rien. Ce qui n'est pas envoyé ne change pas."""
    lock_school(school)
    for period in data.get("deleted_periods", []):
        _delete_period(period, request)
    _save_periods(school, data.get("periods", []), request)
    _save_rooms(school, data.get("rooms", []), request)
    if "school_days" in data:
        _set_school_days(school, data["school_days"], request)


def _set_school_days(school: School, days: list[int], request) -> None:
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


def _delete_period(period: Period, request) -> None:
    if _is_used(period):
        raise BusinessError(
            f"Des cours sont placés sur « {period.name} » : retirez-les d'abord.",
            code="period_has_lessons",
        )
    audit(request, "delete_period", period, {"name": period.name})
    period.delete()


def _apply(model, school: School, row: dict):
    """Objet existant ou nouveau, avec ses nouvelles valeurs, pas encore enregistré."""
    instance = row.get("id") or model(school=school)
    for name, value in row.items():
        if name != "id":
            setattr(instance, name, value)
    return instance


def _hours(period: Period) -> str:
    return f"{period.start_time:%H:%M} - {period.end_time:%H:%M}"


def _check_day(periods: list[Period]) -> None:
    """La journée entière, une fois tous les changements faits."""
    for period in periods:
        if period.end_time <= period.start_time:
            raise BusinessError(
                f"« {period.name} » : la fin doit venir après le début.",
                code="period_end_before_start",
                status_code=400,
            )
    for before, after in pairwise(sorted(periods, key=lambda period: period.start_time)):
        if after.start_time < before.end_time:
            raise BusinessError(
                f"« {after.name} » ({_hours(after)}) chevauche "
                f"« {before.name} » ({_hours(before)}).",
                code="period_overlap",
            )


def _save_periods(school: School, rows: list[dict], request) -> None:
    changed = {period.pk: period for period in (_apply(Period, school, row) for row in rows)}
    current = {period.pk: period for period in Period.objects.filter(school=school)}
    for pk in changed.keys() & current.keys():
        if changed[pk].is_break and not current[pk].is_break and _is_used(current[pk]):
            raise BusinessError(
                f"Des cours sont placés sur « {current[pk].name} » : "
                "elle ne peut pas devenir une pause.",
                code="period_has_lessons",
            )
    _check_day([*(current | changed).values()])
    # Heures d'attente, toutes différentes : sinon décaler la journée heurterait l'unicité
    for rank, pk in enumerate(changed.keys() & current.keys(), start=1):
        waiting = {"start_time": time(microsecond=rank), "end_time": time.max}
        Period.objects.filter(pk=pk).update(**waiting)
    for period in changed.values():
        period.save()
        metadata = {"name": period.name, "hours": _hours(period), "is_break": period.is_break}
        action = "update_period" if period.pk in current else "create_period"
        audit(request, action, period, metadata)


def _save_rooms(school: School, rows: list[dict], request) -> None:
    changed = {room.pk: room for room in (_apply(Room, school, row) for row in rows)}
    current = {room.pk: room for room in Room.objects.filter(school=school)}
    names = Counter(room.name.lower() for room in (current | changed).values())
    for pk, room in changed.items():
        if names[room.name.lower()] > 1:
            raise BusinessError(
                f"Deux salles ne peuvent pas s'appeler « {room.name} ».",
                code="room_name_taken",
                status_code=400,
            )
        used = 0 if room.is_active else _current_entries(school).filter(room=pk).count()
        if used and current[pk].is_active:
            raise BusinessError(
                f"{room.name} sert encore à {used} cours : changez d'abord leur salle.",
                code="room_has_lessons",
            )
        Room.objects.filter(pk=pk).update(name=str(pk))  # deux salles peuvent échanger leur nom
    for pk, room in changed.items():
        room.save()
        metadata = {"name": room.name, "capacity": room.capacity, "is_active": room.is_active}
        audit(request, "update_room" if pk in current else "create_room", room, metadata)
