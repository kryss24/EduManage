"""Avancement de la validation et vue de revue d'une classe."""

from __future__ import annotations

from collections import Counter
from collections.abc import Collection

from django.db.models import Count, F

from apps.academics.models import Classroom, Enrollment, Sequence, Subject
from apps.accounts.scoping import classrooms_visible_to
from apps.grades.models import ClassroomSequence, Grade, ReportCardLine, WorkflowStatus
from apps.tenants.models import School

from .access import status_scope
from .gradebook import Gradebook, entry_status
from .services import school_policy
from .standings import class_standings, published_subjects
from .workflow_services import class_subjects

_NO_STATE = ClassroomSequence()


def _count_by_classroom(queryset) -> dict:
    return dict(queryset.order_by().values_list("classroom").annotate(Count("id")))


def _live_progress(classrooms: list[Classroom], sequences: list[Sequence]) -> dict:
    """Matières complètes et notes saisies, par (classe, séquence)."""
    students = _count_by_classroom(
        Enrollment.objects.filter(classroom__in=classrooms, student__is_active=True)
    )
    subjects = _count_by_classroom(Subject.objects.filter(classroom__in=classrooms))
    graded = (
        Grade.objects.filter(
            subject__classroom__in=classrooms, sequence__in=sequences, student__is_active=True
        )
        .order_by()
        .values_list("subject__classroom", "sequence", "subject")
        .annotate(Count("id"))
    )
    entered, completed = Counter(), Counter()
    for classroom_id, sequence_id, _subject, count in graded:
        entered[classroom_id, sequence_id] += count
        completed[classroom_id, sequence_id] += count >= students.get(classroom_id, 0)
    return {
        (c.id, s.id): (
            subjects.get(c.id, 0),
            completed[c.id, s.id],
            entered[c.id, s.id],
            subjects.get(c.id, 0) * students.get(c.id, 0),
        )
        for c in classrooms
        for s in sequences
    }


def _published_progress(classrooms, sequences) -> dict:
    rows = (
        ReportCardLine.objects.filter(
            report_card__classroom__in=classrooms, report_card__sequence__in=sequences
        )
        .order_by()
        .values_list("report_card__classroom", "report_card__sequence")
        .annotate(Count("subject", distinct=True), Count("id"))
    )
    return {(c, s): (subjects, subjects, notes, notes) for c, s, subjects, notes in rows}


def _own_subjects(user, classrooms: list[Classroom]) -> dict:
    """`{matière: classe}` de celles que cette personne enseigne, quel que soit son poste."""
    subjects = Subject.objects.filter(classroom__in=classrooms, teacher__user=user)
    return dict(subjects.order_by().values_list("id", "classroom"))


def _graded_by_a_parent(classrooms: list[Classroom]) -> dict:
    """`{matière: classe}` de celles dont l'enseignant a un enfant dans la classe."""
    child_classroom = (
        "teacher__user__guardian_profiles__student_guardians__student__enrollments__classroom"
    )
    subjects = Subject.objects.filter(classroom__in=classrooms, **{child_classroom: F("classroom")})
    return dict(subjects.order_by().values_list("id", "classroom"))


def workflow_items(
    classrooms: list[Classroom],
    sequences: list[Sequence],
    own_classrooms: Collection,
    parent_classrooms: Collection,
) -> list[dict]:
    """Une ligne par classe et séquence, en cinq requêtes."""
    states = {
        (state.classroom_id, state.sequence_id): state
        for state in ClassroomSequence.objects.filter(
            classroom__in=classrooms, sequence__in=sequences
        ).select_related("submitted_by", "validated_by", "published_by")
    }
    progress = _live_progress(classrooms, sequences) | _published_progress(classrooms, sequences)
    items = []
    for sequence in sequences:
        for classroom in classrooms:
            key = classroom.id, sequence.id
            total, completed, entered, expected = progress[key]
            items.append(
                {
                    "classroom": classroom,
                    "sequence": sequence,
                    "state": states.get(key, _NO_STATE),
                    "total_subjects": total,
                    "completed_subjects": completed,
                    "entered_grades": entered,
                    "total_expected_grades": expected,
                    "missing_grades": expected - entered,
                    "own_grades": classroom.id in own_classrooms,
                    "own_child": classroom.id in parent_classrooms,
                }
            )
    return items


def workflow_list(user, school: School, query: dict) -> list[dict]:
    """Classes de l'utilisateur pour une séquence, ou pour toutes celles de l'année."""
    classroom, year, sequence = status_scope(
        user, school, query.get("classroom"), query.get("sequence")
    )
    if year is None:
        return []
    if query["all_sequences"]:
        sequences = list(year.sequences.select_related("academic_year").order_by("number"))
    else:
        sequences = [sequence] if sequence else []
    classrooms = classrooms_visible_to(user, school).filter(academic_year=year)
    if classroom is not None:
        classrooms = classrooms.filter(pk=classroom.pk)
    classrooms = list(
        classrooms.select_related("level", "academic_year").order_by("level__order", "name")
    )
    items = workflow_items(
        classrooms,
        sequences,
        _own_subjects(user, classrooms).values(),
        _graded_by_a_parent(classrooms).values(),
    )
    wanted = query.get("status")
    return [item for item in items if wanted in (None, item["state"].status)]


def _subject_rows(classroom: Classroom, sequence: Sequence, status: str) -> list[dict]:
    if status == WorkflowStatus.PUBLISHED:
        rows = published_subjects([classroom], sequence).values()
        rows = [{**row, "total_students": row["graded_count"]} for row in rows]
        rows.sort(key=lambda row: row["subject_name"])
    else:
        book = Gradebook.load(classroom, sequence)
        rows = [
            {
                "subject": subject.id,
                "subject_name": subject.name,
                "coefficient": subject.coefficient,
                "teacher_name": str(subject.teacher),
                **book.progress(subject),
            }
            for subject in class_subjects(classroom)
        ]
    for row in rows:
        row["entry_status"] = entry_status(row["graded_count"], row["total_students"])
    return rows


def workflow_detail(user, school: School, classroom: Classroom, sequence: Sequence) -> dict:
    """Tout ce qu'il faut pour relire une classe avant de décider."""
    own_subjects = _own_subjects(user, [classroom])
    parent_subjects = _graded_by_a_parent([classroom])
    item = workflow_items([classroom], [sequence], own_subjects.values(), parent_subjects.values())[
        0
    ]
    state = item["state"]
    subjects = _subject_rows(classroom, sequence, state.status)
    for row in subjects:
        row["own_grades"] = row["subject"] in own_subjects
        row["own_child"] = row["subject"] in parent_subjects
    students = class_standings(
        classroom, sequence, state.status, school_policy(school), len(subjects)
    )
    # Tri stable : les ex æquo restent par ordre alphabétique.
    students.sort(key=lambda row: (row["rank"] is None, row["rank"]))
    history = [] if state is _NO_STATE else state.events.select_related("actor")
    return {"summary": item, "subjects": subjects, "students": students, "history": history}
