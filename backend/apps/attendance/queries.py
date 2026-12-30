"""Listes prêtes à afficher : une feuille d'appel, les absences, celles d'un enfant."""

from __future__ import annotations

from dataclasses import asdict
from datetime import date

from django.db.models import Exists, OuterRef

from apps.academics.models import Sequence, Student

from .models import Absence, Justification, JustificationProof, Mark, RollCall
from .summary import AttendanceTotals, totals_of, with_reason, with_state


def absence_rows(absences):
    return with_reason(with_state(absences)).select_related("student", "roll_call__classroom")


def justification_rows():
    return Justification.objects.select_related("student", "created_by", "school").annotate(
        has_proof=Exists(JustificationProof.objects.filter(justification=OuterRef("pk")))
    )


def pupil_marks(pupils: list[Student], roll_call: RollCall | None) -> list[dict]:
    absences = {row.student_id: row for row in roll_call.absences.all()} if roll_call else {}
    return [
        {
            "id": pupil.pk,
            "first_name": pupil.first_name,
            "last_name": pupil.last_name,
            "status": absences[pupil.pk].status if pupil.pk in absences else Mark.PRESENT,
            "late_minutes": absences[pupil.pk].late_minutes if pupil.pk in absences else 0,
        }
        for pupil in pupils
    ]


def child_attendance(child, today: date) -> dict:
    """Totaux de la séquence en cours (sinon la dernière commencée), absences de l'année."""
    empty = {"sequence": None, "tracked": False, **asdict(AttendanceTotals())}
    if child.year is None:
        return {**empty, "absences": [], "reasons": []}
    period = (child.year.start_date, child.year.end_date)
    absences = Absence.objects.filter(student=child.student, roll_call__date__range=period)
    sequence = (
        Sequence.objects.filter(academic_year=child.year, start_date__lte=today)
        .order_by("-start_date")
        .first()
    )
    if sequence:
        dates = (sequence.start_date, sequence.end_date)
        calls = RollCall.objects.filter(classroom=child.classroom, date__range=dates)
        totals = totals_of(absences.filter(roll_call__date__range=dates))
        empty = {"sequence": sequence.number, "tracked": calls.exists(), **asdict(totals)}
    reasons = justification_rows().filter(
        student=child.student, start_date__lte=period[1], end_date__gte=period[0]
    )
    return {**empty, "absences": absence_rows(absences), "reasons": reasons}
