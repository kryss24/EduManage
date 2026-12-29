"""Tableau d'honneur d'une classe, vu par la direction."""

from __future__ import annotations

from rest_framework.exceptions import ValidationError

from apps.academics.models import Classroom, StudentPhoto
from apps.grades.honor_roll import (
    PERIODS,
    class_standings,
    current_minimum,
    honored,
    missing_sequences,
    published_numbers,
)
from apps.grades.models import HonorPeriod, HonorRoll
from apps.tenants.school_settings import get_school_settings


def _periods(classroom: Classroom, frequency: str) -> list[HonorPeriod]:
    """Celles du réglage, et celles déjà créées avec un réglage précédent."""
    created = {HonorPeriod(p) for p in classroom.honor_rolls.values_list("period", flat=True)}
    listed = PERIODS[frequency]
    others = [p for p in HonorPeriod if p in created and p not in listed]
    return [*listed, *others]


def _default(periods: list[HonorPeriod], published: set[int]) -> HonorPeriod:
    """La dernière période complète, sinon la première."""
    ready = [period for period in periods if not missing_sequences(period, published)]
    return max(ready, key=lambda p: p.sequence_numbers[-1]) if ready else periods[0]


def _pupils(standings, removals: dict) -> tuple[list[dict], list[dict]]:
    ids = [standing.student.pk for standing in standings]
    photos = dict(StudentPhoto.objects.filter(student__in=ids).values_list("student", "sha256"))
    entries, removed = [], []
    for standing in standings:
        student, sha256 = standing.student, photos.get(standing.student.pk)
        pupil = {
            "student": student.pk,
            "first_name": student.first_name,
            "last_name": student.last_name,
            "matricule": student.matricule,
            "photo_url": sha256 and f"/api/students/{student.pk}/photo/?v={sha256[:12]}",
            "average": standing.average,
            "rank": standing.rank,
        }
        if removal := removals.get(student.pk):
            pupil |= {
                "reason": removal.reason,
                "removed_at": removal.created_at,
                "removed_by_name": removal.removed_by.get_full_name(),
            }
        (removed if removal else entries).append(pupil)
    return entries, removed


def honor_roll_detail(classroom: Classroom, wanted: str | None = None) -> dict:
    settings = get_school_settings(classroom.school)
    published = published_numbers(classroom)
    periods = _periods(classroom, settings.honor_roll_frequency)
    if wanted and wanted not in periods:
        raise ValidationError({"period": ["Cette période n'est pas utilisée par l'école."]})
    period = HonorPeriod(wanted) if wanted else _default(periods, published)
    missing = missing_sequences(period, published)
    roll = HonorRoll.objects.filter(classroom=classroom, period=period).first()
    current = current_minimum(classroom, settings)
    standings = [] if missing else class_standings(classroom, period)
    entries, removed = [], []
    if roll:
        removals = {r.student_id: r for r in roll.removals.select_related("removed_by")}
        entries, removed = _pupils(honored(standings, roll.min_average), removals)
    return {
        "classroom": classroom.pk,
        "classroom_name": classroom.name,
        "academic_year_label": classroom.academic_year.label,
        "periods": [
            {"key": p, "label": p.label, "is_complete": not missing_sequences(p, published)}
            for p in periods
        ],
        "period": period,
        "period_label": period.label,
        "status": "WAITING" if missing else "READY" if roll else "NOT_CREATED",
        "missing_sequences": missing,
        "min_average": roll.min_average if roll else current,
        "current_min_average": current,
        "class_size": len(standings),
        "entries": entries,
        "removed": removed,
    }
