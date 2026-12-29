"""Créer une liste, retirer ou remettre un élève, régler les conditions."""

from __future__ import annotations

from django.db import transaction

from apps.academics.api.services.assignments import lock_open_year
from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import Classroom
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.grades.honor_roll import (
    class_standings,
    current_minimum,
    honored,
    missing_sequences,
    published_numbers,
)
from apps.grades.models import HonorPeriod, HonorRoll, HonorRollRemoval
from apps.tenants.models import School
from apps.tenants.school_settings import get_school_settings


def _audit(request, action: str, roll: HonorRoll, **metadata) -> None:
    record_audit(
        request,
        action=action,
        entity_type="HonorRoll",
        entity_id=roll.pk,
        metadata={"classroom": str(roll.classroom_id), "period": roll.period, **metadata},
        school=roll.school,
    )


def get_honor_roll(classroom: Classroom, period: str) -> HonorRoll:
    roll = HonorRoll.objects.filter(classroom=classroom, period=period).first()
    if roll is None:
        raise BusinessError(
            "Le tableau d'honneur de cette période n'est pas encore prêt.",
            code="honor_roll_not_ready",
        )
    return roll


@transaction.atomic
def apply_conditions(classroom: Classroom, period: str, request) -> None:
    """Crée la liste, ou lui applique la moyenne minimale d'aujourd'hui.

    Les retraits restent : ils ne dépendent pas de la moyenne minimale.
    """
    school = lock_school(classroom.school)
    lock_open_year(classroom)
    classroom.refresh_from_db(fields=["honor_roll_min_average"])
    if missing := missing_sequences(HonorPeriod(period), published_numbers(classroom)):
        raise BusinessError(
            "Toutes les notes de la période doivent être publiées.",
            code="honor_roll_not_ready",
            missing_sequences=missing,
        )
    minimum = current_minimum(classroom, get_school_settings(school))
    roll, _ = HonorRoll.objects.update_or_create(
        classroom=classroom,
        period=period,
        defaults={"min_average": minimum},
        create_defaults={"min_average": minimum, "school": school},
    )
    _audit(request, "apply_honor_roll_conditions", roll, min_average=float(minimum))


@transaction.atomic
def remove_pupil(classroom: Classroom, period: str, student_id, reason: str, request) -> None:
    lock_school(classroom.school)
    lock_open_year(classroom)
    roll = get_honor_roll(classroom, period)
    pupils = honored(class_standings(classroom, HonorPeriod(period)), roll.min_average)
    if student_id not in {standing.student.pk for standing in pupils}:
        raise BusinessError("Cet élève n'est pas au tableau d'honneur.", code="not_on_honor_roll")
    _, created = HonorRollRemoval.objects.get_or_create(
        honor_roll=roll,
        student_id=student_id,
        defaults={"school": roll.school, "reason": reason, "removed_by": request.user},
    )
    if not created:
        raise BusinessError("Cet élève est déjà retiré.", code="already_removed")
    _audit(request, "remove_from_honor_roll", roll, student=str(student_id), reason=reason)


@transaction.atomic
def restore_pupil(classroom: Classroom, period: str, student_id, request) -> None:
    lock_school(classroom.school)
    lock_open_year(classroom)
    roll = get_honor_roll(classroom, period)
    deleted, _ = roll.removals.filter(student=student_id).delete()
    if not deleted:
        raise BusinessError("Cet élève n'est pas retiré.", code="not_removed")
    _audit(request, "restore_to_honor_roll", roll, student=str(student_id))


def conditions(school: School) -> dict:
    settings = get_school_settings(school)
    classrooms = Classroom.objects.for_school(school).filter(academic_year__is_active=True)
    return {
        "frequency": settings.honor_roll_frequency,
        "min_average": settings.honor_roll_min_average,
        "classrooms": [
            {"id": room.pk, "name": room.name, "min_average": room.honor_roll_min_average}
            for room in classrooms.order_by("level__order", "name")
        ],
    }


@transaction.atomic
def update_conditions(school: School, data: dict, request) -> None:
    """Vaut pour les prochaines listes : celles qui existent gardent leur moyenne minimale."""
    school = lock_school(school)
    settings = get_school_settings(school)
    changes = {}
    for name in ("frequency", "min_average"):
        field = f"honor_roll_{name}"
        if name in data and data[name] != getattr(settings, field):
            setattr(settings, field, data[name])
            changes[name] = str(data[name])
    if changes:
        settings.save()
    for row in data.get("classrooms", []):
        room = Classroom.objects.for_school(school).get(pk=row["id"])
        if room.honor_roll_min_average != row["min_average"]:
            room.honor_roll_min_average = row["min_average"]
            room.save(update_fields=["honor_roll_min_average", "updated_at"])
            average = row["min_average"]
            changes[room.name] = None if average is None else str(average)
    if changes:
        record_audit(
            request,
            action="update_honor_roll_conditions",
            entity_type="School",
            entity_id=school.pk,
            metadata={"changes": changes},
            school=school,
        )
