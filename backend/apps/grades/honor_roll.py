"""Tableaux d'honneur : périodes, moyennes et élèves retenus.

Tout vient des bulletins publiés, jamais des notes en cours.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal

from apps.academics.models import Classroom, Sequence, Student
from apps.tenants.models import HonorRollFrequency
from apps.tenants.school_settings import get_school_settings

from .calculations import annual_average, rank_averages, trimester_average
from .models import ClassroomSequence, HonorPeriod, HonorRoll, ReportCard, WorkflowStatus

_P = HonorPeriod
PERIODS = {
    HonorRollFrequency.SEQUENCE: [_P.S1, _P.S2, _P.S3, _P.S4, _P.S5, _P.S6],
    HonorRollFrequency.TRIMESTER: [_P.T1, _P.T2, _P.T3],
    HonorRollFrequency.YEAR: [_P.YEAR],
}


@dataclass(frozen=True)
class Standing:
    student: Student
    average: Decimal
    rank: int


def published_numbers(classroom: Classroom) -> set[int]:
    states = ClassroomSequence.objects.filter(classroom=classroom, status=WorkflowStatus.PUBLISHED)
    return set(states.values_list("sequence__number", flat=True))


def missing_sequences(period: HonorPeriod, published: set[int]) -> list[int]:
    return [number for number in period.sequence_numbers if number not in published]


def current_minimum(classroom: Classroom, settings) -> Decimal:
    """Celle de la classe, sinon celle de l'école."""
    own = classroom.honor_roll_min_average
    return settings.honor_roll_min_average if own is None else own


def open_honor_roll(classroom: Classroom, sequence: Sequence) -> HonorRoll | None:
    """Crée la liste si cette publication termine une période de l'école.

    À appeler sous le verrou de l'école, une fois la séquence publiée.
    """
    settings = get_school_settings(classroom.school)
    published = published_numbers(classroom)
    for period in PERIODS[settings.honor_roll_frequency]:
        if sequence.number in period.sequence_numbers and not missing_sequences(period, published):
            roll, _ = HonorRoll.objects.get_or_create(
                classroom=classroom,
                period=period,
                defaults={
                    "school": classroom.school,
                    "min_average": current_minimum(classroom, settings),
                },
            )
            return roll
    return None


def _period_average(period: HonorPeriod, averages: dict[int, Decimal]) -> Decimal | None:
    """Mêmes règles que les moyennes de l'application (`calculations`)."""
    values = [averages.get(number) for number in period.sequence_numbers]
    if len(values) == 1:
        return values[0]
    return trimester_average(*values) if len(values) == 2 else annual_average(values)


def class_standings(classroom: Classroom, period: HonorPeriod) -> list[Standing]:
    """Toute la classe, du premier au dernier.

    Un élève compte dans la classe où il a fini la période ; ses bulletins d'une autre
    classe de la même année entrent dans sa moyenne.
    """
    last = period.sequence_numbers[-1]
    finished = ReportCard.objects.filter(classroom=classroom, sequence__number=last)
    cards = ReportCard.objects.filter(
        student__in=finished.values("student"),
        sequence__academic_year=classroom.academic_year_id,
        sequence__number__in=period.sequence_numbers,
    ).select_related("student", "sequence")
    students, averages = {}, defaultdict(dict)
    for card in cards:
        students[card.student_id] = card.student
        averages[card.student_id][card.sequence.number] = card.average
    results = {pk: _period_average(period, averages[pk]) for pk in students}
    ranks = rank_averages(results)
    standings = [
        Standing(students[pk], average, ranks[pk])
        for pk, average in results.items()
        if average is not None
    ]
    return sorted(standings, key=lambda s: (s.rank, s.student.last_name, s.student.first_name))


def honored(standings: Iterable[Standing], minimum: Decimal) -> list[Standing]:
    return [standing for standing in standings if standing.average >= minimum]


def honor_rolls_of(student: Student) -> list[dict]:
    """Tableaux d'honneur obtenus par un élève, du plus récent au plus ancien.

    Un retrait ne laisse aucune trace ici : le parent n'en connaît ni le fait ni le motif.
    """
    averages, classes = defaultdict(dict), {}
    cards = ReportCard.objects.filter(student=student).select_related("sequence")
    for card in cards:
        year, number = card.sequence.academic_year_id, card.sequence.number
        averages[year][number] = card.average
        classes[year, number] = card.classroom_id
    rolls = (
        HonorRoll.objects.filter(classroom__in=set(classes.values()))
        .exclude(removals__student=student)
        .select_related("classroom__academic_year")
    )
    found = []
    for roll in rolls:
        period, year = HonorPeriod(roll.period), roll.classroom.academic_year
        if classes.get((year.pk, period.sequence_numbers[-1])) != roll.classroom_id:
            continue
        average = _period_average(period, averages[year.pk])
        if average is not None and average >= roll.min_average:
            found.append(
                {
                    "period": period.value,
                    "period_label": period.label,
                    "sequence_numbers": period.sequence_numbers,
                    "academic_year": year.pk,
                    "academic_year_label": year.label,
                    "classroom_name": roll.classroom.name,
                    "average": average,
                    "order": (year.start_date, period.sequence_numbers[-1]),
                }
            )
    return sorted(found, key=lambda item: item["order"], reverse=True)
