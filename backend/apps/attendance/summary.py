"""Heures d'absence et retards : seule source du bulletin, de la direction et du parent."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from django.db.models import (
    Case,
    CharField,
    Count,
    Exists,
    F,
    OuterRef,
    Q,
    Subquery,
    Sum,
    Value,
    When,
)
from django.db.models.functions import Coalesce

from apps.academics.models import Classroom

from .models import Absence, Justification, Mark, RollCall

TO_JUSTIFY = "TO_JUSTIFY"
Status = Justification.Status
STATES = [TO_JUSTIFY, Status.PENDING.value, Status.ACCEPTED.value, Status.REFUSED.value]


@dataclass(frozen=True)
class AttendanceTotals:
    absent_minutes: int = 0
    unjustified_minutes: int = 0
    late_count: int = 0


def _covering(status):
    return Justification.objects.filter(
        student=OuterRef("student"),
        status=status,
        start_date__lte=OuterRef("roll_call__date"),
        end_date__gte=OuterRef("roll_call__date"),
    )


def with_reason(absences):
    """Ajoute `reason`, le motif accepté."""
    return absences.annotate(
        reason=Subquery(_covering(Status.ACCEPTED).order_by("-decided_at").values("reason")[:1])
    )


def with_state(absences):
    """Ajoute `state` : un motif accepté l'emporte sur un motif en attente, puis refusé."""

    def covered(status):
        return Exists(_covering(status))

    order = (Status.ACCEPTED, Status.PENDING, Status.REFUSED)
    return absences.annotate(
        state=Case(
            *(When(covered(status), then=Value(status.value)) for status in order),
            default=Value(TO_JUSTIFY),
            output_field=CharField(),
        )
    )


def _sums() -> dict:
    absent = Q(status=Mark.ABSENT)
    minutes = F("roll_call__minutes")
    return {
        "absent_minutes": Coalesce(Sum(minutes, filter=absent), 0),
        "unjustified_minutes": Coalesce(Sum(minutes, filter=absent & ~Q(state=Status.ACCEPTED)), 0),
        "late_count": Count("pk", filter=Q(status=Mark.LATE)),
    }


def totals_of(absences) -> AttendanceTotals:
    return AttendanceTotals(**with_state(absences).aggregate(**_sums()))


def class_totals(
    classroom: Classroom, start: date, end: date, student_ids
) -> dict[object, AttendanceTotals]:
    """Élève → totaux de la période ; vide si aucun appel n'a été fait dans la classe.

    Écrire « 0 heure » sans avoir fait l'appel serait faux. Les absences d'un élève arrivé
    d'une autre classe de l'école le suivent.
    """
    period = {"date__range": (start, end)}
    if not RollCall.objects.filter(classroom=classroom, **period).exists():
        return {}
    rows = (
        with_state(
            Absence.objects.filter(
                student__in=student_ids, roll_call__date__range=(start, end)
            ).order_by()
        )
        .values("student")
        .annotate(**_sums())
    )
    found = {row.pop("student"): AttendanceTotals(**row) for row in rows}
    return {pk: found.get(pk, AttendanceTotals()) for pk in student_ids}


def hours_label(minutes: int) -> str:
    """« 5 h », « 1 h 30 », « 45 min »."""
    hours, rest = divmod(minutes, 60)
    if not hours:
        return f"{rest} min" if rest else "0 h"
    return f"{hours} h {rest:02}" if rest else f"{hours} h"
