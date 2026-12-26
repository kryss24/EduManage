"""Tableau de bord de l'enseignant : ses classes, ses matières, rien d'autre."""

from __future__ import annotations

from collections import defaultdict

from django.db.models import Count, Max, Sum

from apps.academics.models import Enrollment
from apps.accounts.scoping import classrooms_visible_to
from apps.grades.api.access import active_year
from apps.grades.api.results import subject_statuses
from apps.grades.calculations import round_average
from apps.grades.models import Grade, ReportCardLine, WorkflowStatus
from apps.grades.workflow import workflow_statuses
from apps.tenants.models import School


def _subject_averages(subject_ids: list, students: dict) -> dict:
    """`{(matière, séquence): moyenne}` des séquences entièrement notées.

    `students` : effectif de la classe de chaque matière. Une séquence publiée
    garde la moyenne de ses bulletins.
    """
    graded = (
        Grade.objects.filter(subject__in=subject_ids, student__is_active=True)
        .order_by()
        .values_list("subject", "sequence")
        .annotate(Count("id"), Sum("value"))
    )
    published = (
        ReportCardLine.objects.filter(subject__in=subject_ids)
        .order_by()
        .values_list("subject", "report_card__sequence")
        .annotate(Max("class_average"))
    )
    live = {
        (subject, sequence): round_average(total / count)
        for subject, sequence, count, total in graded
        if count >= students[subject]
    }
    return live | {(subject, sequence): average for subject, sequence, average in published}


def _subject_rows(rows: list[dict], headcounts: dict, sequences: list) -> dict:
    """`{classe: matières de l'enseignant}`."""
    students = {row["subject"]: headcounts.get(row["classroom"], 0) for row in rows}
    averages = _subject_averages(list(students), students)
    by_classroom = defaultdict(list)
    for row in rows:
        by_classroom[row["classroom"]].append(
            {
                "subject": row["subject"],
                "subject_name": row["subject_name"],
                "entered_count": row["graded_count"],
                "expected_count": row["total_students"],
                "entry_status": row["entry_status"],
                "evolution": [
                    {
                        "sequence_id": sequence.id,
                        "sequence_number": sequence.number,
                        "label": f"Séq. {sequence.number}",
                        "average": averages[row["subject"], sequence.id],
                    }
                    for sequence in sequences
                    if (row["subject"], sequence.id) in averages
                ],
            }
        )
    return by_classroom


def teacher_dashboard(user, school: School) -> dict:
    """Année active et séquence en cours, avec l'avancement de `subject-statuses`."""
    year = active_year(school)
    progress = subject_statuses(user, school)
    sequence = progress["sequence"]
    classrooms = classrooms_visible_to(user, school).filter(academic_year=year)
    classrooms = list(classrooms.order_by("level__order", "name")) if year else []
    headcounts = dict(
        Enrollment.objects.filter(classroom__in=classrooms, student__is_active=True)
        .order_by()
        .values_list("classroom")
        .annotate(Count("id"))
    )
    statuses = workflow_statuses(classrooms, sequence) if sequence else {}
    sequences = list(year.sequences.order_by("number")) if year else []
    subjects = _subject_rows(progress["results"], headcounts, sequences)
    return {
        "academic_year": year and year.id,
        "academic_year_label": year and year.label,
        "sequence": sequence,
        "classrooms_count": len(classrooms),
        "students_count": sum(headcounts.values()),
        "entered_count": sum(row["graded_count"] for row in progress["results"]),
        "expected_count": sum(row["total_students"] for row in progress["results"]),
        "classrooms": [
            {
                "classroom": classroom.id,
                "classroom_name": classroom.name,
                "students_count": headcounts.get(classroom.id, 0),
                "workflow_status": statuses[classroom.id] if sequence else WorkflowStatus.OPEN,
                "subjects": subjects[classroom.id],
            }
            for classroom in classrooms
        ],
    }
