"""Avancement de la saisie, synthèse d'une classe et notes d'un élève."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import replace

from django.db.models import Count, F, Sum

from apps.academics.models import Classroom, Enrollment, Sequence, Student
from apps.accounts.scoping import classrooms_visible_to
from apps.grades.calculations import annual_average, mean, round_average, sequence_average
from apps.grades.frozen import with_frozen_rules
from apps.grades.models import Grade, ReportCard, WorkflowStatus
from apps.grades.workflow import grading_lock, workflow_status, workflow_statuses
from apps.tenants.models import School

from .access import (
    active_year,
    default_sequence,
    get_classroom,
    get_sequence,
    status_scope,
    teaches,
    visible_subjects,
)
from .gradebook import entry_status
from .services import school_policy
from .standings import class_standings, published_subjects


def _evolution(sequences: list[Sequence], averages: dict) -> list[dict]:
    """Courbe des séquences qui ont une moyenne."""
    return [
        {
            "sequence_id": sequence.id,
            "sequence_number": sequence.number,
            "label": f"Séq. {sequence.number}",
            "average": averages[sequence.id],
        }
        for sequence in sequences
        if averages.get(sequence.id) is not None
    ]


def subject_statuses(user, school: School, classroom_id=None, sequence_id=None) -> dict:
    """Avancement de chaque matière que l'utilisateur peut noter."""
    classroom, year, sequence = status_scope(user, school, classroom_id, sequence_id)
    if year is None:
        return {"sequence": None, "results": []}
    subjects = visible_subjects(user, school).filter(classroom__academic_year=year)
    if classroom is not None:
        subjects = subjects.filter(classroom=classroom)
    subjects = [s for s in subjects.order_by("classroom__name", "name", "id") if teaches(user, s)]

    students = dict(
        Enrollment.objects.filter(
            classroom__in={s.classroom_id for s in subjects}, student__is_active=True
        )
        .order_by()
        .values_list("classroom")
        .annotate(Count("id"))
    )
    graded = {}
    if sequence is not None:
        rows = (
            Grade.objects.filter(subject__in=subjects, sequence=sequence, student__is_active=True)
            .order_by()
            .values_list("subject")
            .annotate(Count("id"), Sum("value"))
        )
        graded = {subject_id: (count, total) for subject_id, count, total in rows}
    states, published = {}, {}
    if sequence is not None:
        shown = {s.classroom_id: s.classroom for s in subjects}
        statuses = workflow_statuses(shown, sequence)
        for pk, item in shown.items():
            states[pk] = statuses[pk], grading_lock(item, sequence, statuses[pk]) is None
        published = published_subjects(shown, sequence)
    rows = [_status_row(subject, students, graded, states) for subject in subjects]
    for row in rows:
        if row["subject"] in published:
            _freeze_status_row(row, published[row["subject"]])
    return {"sequence": sequence, "results": rows}


def _freeze_status_row(row: dict, frozen: dict) -> None:
    """Séquence publiée : les valeurs du bulletin, quoi qu'il ait changé depuis."""
    for name in ("subject_name", "coefficient", "teacher_name", "graded_count", "class_average"):
        row[name] = frozen[name]
    row["total_students"] = frozen["graded_count"]
    row["entry_status"] = "COMPLETE"


def _status_row(subject, students: dict, graded: dict, states: dict) -> dict:
    count, total = graded.get(subject.id, (0, None))
    enrolled = students.get(subject.classroom_id, 0)
    status, can_edit = states.get(subject.classroom_id, (WorkflowStatus.OPEN.value, False))
    return {
        "subject": subject.id,
        "subject_name": subject.name,
        "classroom": subject.classroom_id,
        "classroom_name": subject.classroom.name,
        "coefficient": subject.coefficient,
        "teacher": subject.teacher_id,
        "teacher_name": str(subject.teacher),
        "teacher_section": subject.teacher.language_section,
        "graded_count": count,
        "total_students": enrolled,
        "entry_status": entry_status(count, enrolled),
        "class_average": round_average(total / count) if count else None,
        "workflow_status": status,
        "can_edit": can_edit,
    }


def _class_averages(classroom: Classroom) -> dict:
    """Moyenne de la classe par séquence ; celle des bulletins une fois publiée."""
    rows = Grade.objects.filter(subject__classroom=classroom, student__is_active=True).values_list(
        "sequence_id", "student_id", "value", "subject__coefficient"
    )
    grades = defaultdict(list)
    for sequence_id, student_id, value, coefficient in rows:
        grades[sequence_id, student_id].append((value, coefficient))
    by_sequence = defaultdict(list)
    for (sequence_id, _student), items in grades.items():
        by_sequence[sequence_id].append(sequence_average(items))
    published = ReportCard.objects.filter(classroom=classroom).order_by()
    return {seq_id: mean(values) for seq_id, values in by_sequence.items()} | dict(
        published.values_list("sequence_id", "class_average").distinct()
    )


def classroom_summary(user, school: School, classroom_id, sequence_id=None) -> dict:
    """Classement des élèves et courbe de la classe."""
    classroom = get_classroom(user, school, classroom_id)
    year = classroom.academic_year
    if sequence_id:
        sequence = get_sequence(school, sequence_id, year)
    else:
        sequence = default_sequence(school, year)
    status = workflow_status(classroom, sequence) if sequence else WorkflowStatus.OPEN.value
    return {
        "classroom": classroom.id,
        "sequence": sequence and sequence.id,
        "workflow_status": status,
        "average_is_provisional": status != WorkflowStatus.PUBLISHED,
        "students": class_standings(
            classroom, sequence, status, school_policy(school), classroom.subjects.count()
        ),
        "evolution": _evolution(
            list(year.sequences.order_by("number")), _class_averages(classroom)
        ),
    }


def _student_scope(school: School, params: dict):
    """Année et séquence demandées ; à défaut, l'année en cours entière."""
    year = params.get("academic_year")
    sequence = None
    if params.get("sequence"):
        sequence = get_sequence(school, params["sequence"], year)
        year = sequence.academic_year
    return year or active_year(school), sequence


def student_grades(user, school: School, student: Student, params: dict) -> dict:
    """Notes d'un élève dans l'année.

    `average` est la moyenne de la séquence demandée ou, sans ce filtre, la
    moyenne annuelle. Un enseignant ne reçoit que les notes de ses classes.
    """
    year, sequence = _student_scope(school, params)
    grades = Grade.objects.filter(
        student=student,
        subject__classroom__in=classrooms_visible_to(user, school),
        sequence__academic_year=year,
    )
    if params.get("subject"):
        grades = grades.filter(subject=params["subject"])
    grades = list(
        with_frozen_rules(grades)
        .annotate(sequence_number=F("sequence__number"))
        .order_by("sequence_number", "subject_name")
    )
    by_sequence = defaultdict(list)
    for grade in grades:
        by_sequence[grade.sequence_id].append((grade.value, grade.coefficient))
    averages = {seq_id: sequence_average(items) for seq_id, items in by_sequence.items()}
    if sequence is None:
        average = annual_average(averages.values())
    else:
        average = averages.get(sequence.id)
        grades = [grade for grade in grades if grade.sequence_id == sequence.id]
    policy = school_policy(school)
    published = sequence and ReportCard.objects.filter(student=student, sequence=sequence).first()
    if published:
        policy = replace(policy, pass_threshold=published.pass_threshold)
    sequences = list(year.sequences.order_by("number")) if year else []
    return {
        "student": student.id,
        "academic_year": year and year.id,
        "academic_year_label": year and year.label,
        "average": average,
        "average_is_provisional": not published,
        "pass_threshold": policy.pass_threshold,
        "pass_status": policy.pass_status(average),
        "grades": grades,
        "evolution": _evolution(sequences, averages),
    }
