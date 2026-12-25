"""Matières et séquences accessibles pour les notes."""

from __future__ import annotations

from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from apps.academics.api.services.context import school_today
from apps.academics.models import AcademicYear, Classroom, Sequence, Subject
from apps.accounts.models import User
from apps.accounts.scoping import classrooms_visible_to
from apps.tenants.models import School


def teaches(user: User, subject: Subject) -> bool:
    """La direction agit sur toutes les matières, l'enseignant sur les siennes."""
    return user.role != User.Role.TEACHER or subject.teacher.user_id == user.id


def visible_subjects(user: User, school: School):
    return Subject.objects.filter(classroom__in=classrooms_visible_to(user, school)).select_related(
        "classroom__academic_year", "teacher"
    )


def get_gradable_subject(user: User, school: School, subject_id) -> Subject:
    """404 hors des classes de l'utilisateur, 403 pour la matière d'un collègue."""
    subject = visible_subjects(user, school).filter(pk=subject_id).first()
    if subject is None:
        raise NotFound("Matière introuvable.")
    if not teaches(user, subject):
        raise PermissionDenied("Vous n'avez accès qu'aux notes de vos propres matières.")
    return subject


def get_classroom(user: User, school: School, classroom_id) -> Classroom:
    classrooms = classrooms_visible_to(user, school).select_related("academic_year")
    classroom = classrooms.filter(pk=classroom_id).first()
    if classroom is None:
        raise NotFound("Classe introuvable.")
    return classroom


def get_sequence(school: School, sequence_id, year: AcademicYear | None = None) -> Sequence:
    """404 si elle est inconnue, 400 si elle n'est pas de l'année attendue."""
    sequence = (
        Sequence.objects.for_school(school)
        .select_related("academic_year")
        .filter(pk=sequence_id)
        .first()
    )
    if sequence is None:
        raise NotFound("Séquence introuvable.")
    if year is not None and sequence.academic_year_id != year.id:
        raise ValidationError(
            {"sequence": ["Cette séquence n'appartient pas à l'année scolaire demandée."]}
        )
    return sequence


def default_sequence(school: School, year: AcademicYear) -> Sequence | None:
    """Dernière séquence commencée ; avant la rentrée, la première.

    Entre deux séquences, c'est donc celle qui vient de finir : ses notes
    sont celles que l'on saisit à ce moment-là.
    """
    sequences = list(year.sequences.order_by("number"))
    today = school_today(school)
    started = [sequence for sequence in sequences if sequence.start_date <= today]
    return started[-1] if started else next(iter(sequences), None)


def active_year(school: School) -> AcademicYear | None:
    return AcademicYear.objects.for_school(school).filter(is_active=True).first()


def status_scope(user, school, classroom_id, sequence_id):
    """Classe, année et séquence demandées, ou celles du moment."""
    classroom = get_classroom(user, school, classroom_id) if classroom_id else None
    year = classroom.academic_year if classroom else None
    if sequence_id:
        sequence = get_sequence(school, sequence_id, year)
        return classroom, sequence.academic_year, sequence
    year = year or active_year(school)
    return classroom, year, year and default_sequence(school, year)
