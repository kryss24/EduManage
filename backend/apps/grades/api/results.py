"""Avancement de la saisie, synthèse d'une classe et notes d'un élève."""

from __future__ import annotations

from collections import defaultdict

from django.db.models import Count, F, Sum

from apps.academics.models import AcademicYear, Classroom, Enrollment, Sequence, Student
from apps.accounts.scoping import classrooms_visible_to
from apps.grades.calculations import annual_average, mean, round_average, sequence_average
from apps.grades.models import Grade
from apps.grades.workflow import OPEN, grading_lock, workflow_status
from apps.tenants.models import School

from .access import default_sequence, get_classroom, get_sequence, teaches, visible_subjects
from .gradebook import class_roster, entry_status
from .services import school_policy


def _active_year(school: School) -> AcademicYear | None:
    return AcademicYear.objects.for_school(school).filter(is_active=True).first()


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


def _status_scope(user, school, classroom_id, sequence_id):
    """Classe, année et séquence demandées, ou celles du moment."""
    classroom = get_classroom(user, school, classroom_id) if classroom_id else None
    year = classroom.academic_year if classroom else None
    if sequence_id:
        sequence = get_sequence(school, sequence_id, year)
        return classroom, sequence.academic_year, sequence
    year = year or _active_year(school)
    return classroom, year, year and default_sequence(school, year)


def subject_statuses(user, school: School, classroom_id=None, sequence_id=None) -> dict:
    """Avancement de chaque matière que l'utilisateur peut noter."""
    classroom, year, sequence = _status_scope(user, school, classroom_id, sequence_id)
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
    states = {}
    if sequence is not None:
        for shown in {s.classroom_id: s.classroom for s in subjects}.values():
            states[shown.id] = (
                workflow_status(shown, sequence),
                grading_lock(shown, sequence) is None,
            )
    return {
        "sequence": sequence,
        "results": [_status_row(s, students, graded, states) for s in subjects],
    }


def _status_row(subject, students: dict, graded: dict, states: dict) -> dict:
    count, total = graded.get(subject.id, (0, None))
    enrolled = students.get(subject.classroom_id, 0)
    status, can_edit = states.get(subject.classroom_id, (OPEN, False))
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


def _class_averages(classroom: Classroom) -> tuple[dict, dict]:
    """Moyenne et nombre de matières notées, par (séquence, élève actif)."""
    rows = Grade.objects.filter(subject__classroom=classroom, student__is_active=True).values_list(
        "sequence_id", "student_id", "value", "subject__coefficient"
    )
    grades = defaultdict(list)
    for sequence_id, student_id, value, coefficient in rows:
        grades[sequence_id, student_id].append((value, coefficient))
    averages = {key: sequence_average(items) for key, items in grades.items()}
    return averages, {key: len(items) for key, items in grades.items()}


def classroom_summary(user, school: School, classroom_id, sequence_id=None) -> dict:
    """Moyenne de chaque élève et courbe de la classe."""
    classroom = get_classroom(user, school, classroom_id)
    year = classroom.academic_year
    if sequence_id:
        sequence = get_sequence(school, sequence_id, year)
    else:
        sequence = default_sequence(school, year)
    averages, counts = _class_averages(classroom)
    by_sequence = defaultdict(list)
    for (seq_id, _student), average in averages.items():
        by_sequence[seq_id].append(average)
    class_averages = {seq_id: mean(values) for seq_id, values in by_sequence.items()}
    total_subjects = classroom.subjects.count()
    current = sequence and sequence.id
    return {
        "classroom": classroom.id,
        "sequence": current,
        "workflow_status": workflow_status(classroom, sequence) if sequence else OPEN,
        "average_is_provisional": True,
        "students": [
            {
                "student_id": student.id,
                "matricule": student.matricule,
                "first_name": student.first_name,
                "last_name": student.last_name,
                "average": averages.get((current, student.id)),
                # Rangs et appréciations : à la publication (B4b).
                "rank": None,
                "appreciation": None,
                "graded_subjects_count": counts.get((current, student.id), 0),
                "total_subjects_count": total_subjects,
            }
            for student in class_roster(classroom)
        ],
        "evolution": _evolution(list(year.sequences.order_by("number")), class_averages),
    }


def _student_scope(school: School, params: dict):
    """Année et séquence demandées ; à défaut, l'année en cours entière."""
    year = params.get("academic_year")
    sequence = None
    if params.get("sequence"):
        sequence = get_sequence(school, params["sequence"], year)
        year = sequence.academic_year
    return year or _active_year(school), sequence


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
        grades.annotate(
            subject_name=F("subject__name"),
            coefficient=F("subject__coefficient"),
            sequence_number=F("sequence__number"),
        ).order_by("sequence_number", "subject_name")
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
    sequences = list(year.sequences.order_by("number")) if year else []
    return {
        "student": student.id,
        "academic_year": year and year.id,
        "academic_year_label": year and year.label,
        "average": average,
        "average_is_provisional": True,
        "pass_threshold": policy.pass_threshold,
        "pass_status": policy.pass_status(average),
        "grades": grades,
        "evolution": _evolution(sequences, averages),
    }
