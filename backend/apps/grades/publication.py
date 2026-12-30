"""Création des bulletins d'une classe."""

from __future__ import annotations

from dataclasses import asdict

from apps.academics.models import Subject
from apps.attendance.summary import class_totals
from apps.grades.api.gradebook import Gradebook
from apps.grades.calculations import GradingPolicy, mean, rank_averages
from apps.grades.models import ClassroomSequence, ReportCard, ReportCardLine
from apps.reports.models import DocumentTemplate
from apps.reports.templates import used_version


def create_report_cards(
    state: ClassroomSequence, book: Gradebook, subjects: list[Subject], policy: GradingPolicy
) -> int:
    """Fige les résultats de toute la classe et renvoie le nombre de bulletins.

    À appeler sous le verrou de l'année, avec des notes complètes.
    """
    averages = {student.id: book.student_average(student.id) for student in book.students}
    ranks = rank_averages(averages)
    shared = {"school_id": state.school_id, "sequence_id": state.sequence_id}
    template = used_version(state.school_id, DocumentTemplate.Kind.REPORT_CARD)
    # Sans `full_clean()` : tout vient de lignes déjà contrôlées de la même
    # école, et la base vérifie les bornes et les doublons.
    sequence = state.sequence
    attendance = class_totals(state.classroom, sequence.start_date, sequence.end_date, averages)
    cards = ReportCard.objects.bulk_create(
        ReportCard(
            **shared,
            classroom_id=state.classroom_id,
            student=student,
            average=averages[student.id],
            class_average=mean(averages.values()),
            rank=ranks[student.id],
            class_size=len(book.students),
            appreciation=policy.appreciation(averages[student.id]),
            pass_threshold=policy.pass_threshold,
            published_at=state.published_at,
            template_version=template,
            **(asdict(attendance[student.id]) if attendance else {}),
        )
        for student in book.students
    )
    marks = {
        (student.id, subject.id): book.grade(student.id, subject).value
        for student in book.students
        for subject in subjects
    }
    class_averages = {subject.id: book.progress(subject)["class_average"] for subject in subjects}
    ReportCardLine.objects.bulk_create(
        ReportCardLine(
            school_id=state.school_id,
            report_card=card,
            subject=subject,
            subject_name=subject.name,
            teacher_name=str(subject.teacher),
            coefficient=subject.coefficient,
            value=marks[card.student_id, subject.id],
            class_average=class_averages[subject.id],
            appreciation=policy.appreciation(marks[card.student_id, subject.id]),
        )
        for card in cards
        for subject in subjects
    )
    return len(cards)
