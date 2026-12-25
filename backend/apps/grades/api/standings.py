"""Classement d'une classe : calculé à la lecture, ou lu dans les bulletins."""

from __future__ import annotations

from django.db.models import Count, Max

from apps.academics.models import Classroom, Sequence, Student
from apps.grades.calculations import GradingPolicy, rank_averages
from apps.grades.models import ReportCard, ReportCardLine, WorkflowStatus

from .gradebook import Gradebook


def _row(student: Student, average, rank, appreciation, graded: int, total: int) -> dict:
    return {
        "student_id": student.id,
        "matricule": student.matricule,
        "first_name": student.first_name,
        "last_name": student.last_name,
        "average": average,
        "rank": rank,
        "appreciation": appreciation,
        "graded_subjects_count": graded,
        "total_subjects_count": total,
    }


def _preview(book: Gradebook, policy: GradingPolicy, total_subjects: int) -> list[dict]:
    averages = {student.id: book.student_average(student.id) for student in book.students}
    ranks = rank_averages(averages)
    return [
        _row(
            student,
            averages[student.id],
            ranks[student.id],
            policy.appreciation(averages[student.id]),
            len(book.grades[student.id]),
            total_subjects,
        )
        for student in book.students
    ]


def _published(classroom: Classroom, sequence: Sequence, book: Gradebook) -> list[dict]:
    """Un élève parti depuis garde sa ligne ; un nouveau n'a pas de résultat."""
    cards = (
        ReportCard.objects.filter(classroom=classroom, sequence=sequence)
        .select_related("student")
        .annotate(subjects=Count("lines"))
        .order_by("student__last_name", "student__first_name", "student_id")
    )
    rows = [
        _row(
            card.student,
            card.average,
            card.rank,
            card.appreciation,
            card.subjects,
            card.subjects,
        )
        for card in cards
    ]
    known = {row["student_id"] for row in rows}
    total = rows[0]["total_subjects_count"] if rows else 0
    newcomers = [student for student in book.students if student.id not in known]
    return rows + [_row(student, None, None, None, 0, total) for student in newcomers]


def class_standings(
    classroom: Classroom,
    sequence: Sequence | None,
    status: str,
    policy: GradingPolicy,
    total_subjects: int,
) -> list[dict]:
    """Une ligne par élève, par ordre alphabétique."""
    if sequence is None:
        return _preview(Gradebook.empty(classroom), policy, total_subjects)
    book = Gradebook.load(classroom, sequence)
    if status == WorkflowStatus.PUBLISHED:
        return _published(classroom, sequence, book)
    return _preview(book, policy, total_subjects)


def published_subjects(classrooms, sequence: Sequence) -> dict:
    """`{matière: résultats figés}` des classes données pour la séquence."""
    rows = (
        ReportCardLine.objects.filter(
            report_card__classroom__in=classrooms, report_card__sequence=sequence
        )
        .order_by()
        .values("subject", "subject_name", "teacher_name", "coefficient")
        .annotate(graded_count=Count("id"), class_average=Max("class_average"))
    )
    return {row["subject"]: row for row in rows}
