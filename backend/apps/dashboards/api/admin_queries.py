"""Tableau de bord de la direction : chaque chiffre vient du module concerné."""

from __future__ import annotations

import datetime
from collections import Counter, defaultdict

from django.db.models import Count, Q

from apps.academics.models import AcademicYear, Classroom, Enrollment, Sequence, Teacher
from apps.finance.api.payment_queries import (
    collected_today,
    school_years,
    select_year,
    student_accounts,
    year_classrooms,
)
from apps.finance.api.report_queries import balance_report
from apps.finance.dues import TUITION_STATUSES
from apps.finance.months import add_months
from apps.finance.recovery import compute_recovery
from apps.grades.models import ClassroomSequence, Grade, WorkflowStatus
from apps.tenants.models import School

from .activities import recent_activities
from .published_results import average_distribution, class_results, pooled_average

RECENT_ACTIVITIES = 8
EMPTY = "EMPTY"  # séquence ouverte, sans aucune note
PROGRESS_STATUSES = [EMPTY, *WorkflowStatus.values]


def _headcounts(year: AcademicYear) -> dict:
    """`{classe: (élèves, filles)}`, élèves actifs seulement."""
    rows = (
        Enrollment.objects.filter(academic_year=year, student__is_active=True)
        .order_by()
        .values_list("classroom")
        .annotate(students=Count("id"), girls=Count("id", filter=Q(student__gender="F")))
    )
    return {classroom_id: (total, girls) for classroom_id, total, girls in rows}


def _classroom_rows(classrooms: list[Classroom], headcounts: dict, results) -> list[dict]:
    by_classroom = defaultdict(list)
    for result in results:
        by_classroom[result.classroom_id].append(result)
    rows = []
    for classroom in classrooms:
        students, girls = headcounts.get(classroom.id, (0, 0))
        rows.append(
            {
                "classroom": classroom.id,
                "classroom_name": classroom.name,
                "students_count": students,
                "girls_count": girls,
                "boys_count": students - girls,
                "average": pooled_average(by_classroom[classroom.id]),
            }
        )
    return rows


def _level_rows(classrooms: list[Classroom], headcounts: dict, results) -> list[dict]:
    levels = {classroom.id: classroom.level for classroom in classrooms}
    students, by_level = Counter(), defaultdict(list)
    for classroom in classrooms:
        students[classroom.level_id] += headcounts.get(classroom.id, (0, 0))[0]
    for result in results:
        by_level[levels[result.classroom_id].id].append(result)
    return [
        {
            "level": level.id,
            "level_name": level.name,
            "students_count": students[level.id],
            "average": pooled_average(by_level[level.id]),
        }
        for level in dict.fromkeys(levels.values())
    ]


def _evolution(sequences: list[Sequence], results) -> list[dict]:
    by_sequence = defaultdict(list)
    for result in results:
        by_sequence[result.sequence_id].append(result)
    return [
        {
            "sequence_id": sequence.id,
            "sequence_number": sequence.number,
            "label": f"Séq. {sequence.number}",
            "average": pooled_average(by_sequence[sequence.id]),
            "published_classrooms_count": len(by_sequence[sequence.id]),
        }
        for sequence in sequences
        if sequence.id in by_sequence
    ]


def _grade_progress(year: AcademicYear, classrooms, sequences) -> list[dict]:
    """Statut de chaque séquence, pour les classes données."""
    states = {
        (classroom_id, sequence_id): status
        for classroom_id, sequence_id, status in ClassroomSequence.objects.filter(
            classroom__academic_year=year
        ).values_list("classroom_id", "sequence_id", "status")
    }
    # Une séquence soumise ou publiée partout est forcément commencée : inutile de
    # parcourir ses notes, de loin les plus nombreuses.
    open_sequences = [
        sequence
        for sequence in sequences
        if any(
            states.get((classroom.id, sequence.id), WorkflowStatus.OPEN) == WorkflowStatus.OPEN
            for classroom in classrooms
        )
    ]
    started = set(
        Grade.objects.filter(sequence__in=open_sequences, student__is_active=True)
        .order_by()
        .values_list("subject__classroom", "sequence")
        .distinct()
    )

    def status(key):
        found = states.get(key, WorkflowStatus.OPEN.value)
        return EMPTY if found == WorkflowStatus.OPEN and key not in started else found

    return [
        {
            "classroom": classroom.id,
            "classroom_name": classroom.name,
            "sequences": [
                {
                    "sequence": sequence.id,
                    "sequence_number": sequence.number,
                    "status": status((classroom.id, sequence.id)),
                }
                for sequence in sequences
            ],
        }
        for classroom in classrooms
    ]


def _tuition(school: School, year: AcademicYear | None) -> dict:
    """Mêmes calculs que `/api/reports/recovery/`."""
    accounts = student_accounts(school, year)
    counts = Counter(a.overall_status for a in accounts if a.student.is_active)
    return {
        "recovery": compute_recovery(accounts),
        "today_collected": collected_today(school),
        "statuses": [
            {"status": status, "students_count": counts[status]}
            for status in TUITION_STATUSES
            if counts[status]
        ],
    }


def _cash_flow(school: School, year: AcademicYear) -> list[dict]:
    """Mois entiers, du premier au dernier de l'année scolaire."""
    after = add_months(year.end_date.replace(day=1), 1)
    last_day = after - datetime.timedelta(days=1)
    return balance_report(school, year.start_date.replace(day=1), last_day)["months"]


def _year_figures(school: School, year: AcademicYear) -> dict:
    classrooms = year_classrooms(year)
    sequences = list(year.sequences.order_by("number"))
    headcounts, results = _headcounts(year), class_results(year)
    return {
        "headcounts": _classroom_rows(classrooms, headcounts, results),
        "level_averages": _level_rows(classrooms, headcounts, results),
        "school_average": pooled_average(results),
        "evolution": _evolution(sequences, results),
        "average_distribution": average_distribution(year),
        "grade_progress": _grade_progress(
            year, [c for c in classrooms if c.id in headcounts], sequences
        ),
        "cash_flow": _cash_flow(school, year),
    }


_NO_YEAR = {
    "headcounts": [],
    "level_averages": [],
    "school_average": None,
    "evolution": [],
    "average_distribution": [],
    "grade_progress": [],
    "cash_flow": [],
}


def admin_dashboard(school: School, year_id=None) -> dict:
    """Synthèse d'une année ; tout est vide tant que l'école n'en a aucune."""
    years = school_years(school)
    year = select_year(years, year_id)
    figures = _year_figures(school, year) if year else _NO_YEAR
    rows = figures["headcounts"]
    return {
        "academic_year": year and year.id,
        "academic_year_label": year and year.label,
        "available_years": years,
        "students_count": sum(row["students_count"] for row in rows),
        "girls_count": sum(row["girls_count"] for row in rows),
        "boys_count": sum(row["boys_count"] for row in rows),
        "teachers_count": Teacher.objects.for_school(school).filter(is_active=True).count(),
        "classrooms_count": len(rows),
        "tuition": _tuition(school, year),
        "recent_activities": recent_activities(school, RECENT_ACTIVITIES),
        **figures,
    }
