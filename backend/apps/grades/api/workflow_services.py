"""Soumettre, valider, renvoyer et publier les notes d'une classe."""

from __future__ import annotations

import datetime

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from apps.academics.api.services.assignments import lock_open_year
from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import Classroom, Sequence, Subject
from apps.accounts.models import User
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.grades.honor_roll import open_honor_roll
from apps.grades.models import ClassroomSequence, GradeWorkflowEvent, WorkflowStatus
from apps.grades.publication import create_report_cards
from apps.grades.signals import grades_published, grades_submitted

from .gradebook import Gradebook
from .services import school_policy

Action = GradeWorkflowEvent.Action

# Action : (statuts de départ, statut d'arrivée, refus, nom dans l'audit)
_TRANSITIONS = {
    Action.SUBMITTED: (
        {WorkflowStatus.OPEN},
        WorkflowStatus.SUBMITTED,
        "Seule une séquence ouverte peut être soumise.",
        "submit_grades",
    ),
    Action.VALIDATED: (
        {WorkflowStatus.SUBMITTED},
        WorkflowStatus.VALIDATED,
        "Seule une séquence soumise peut être validée.",
        "validate_grades",
    ),
    Action.RETURNED: (
        {WorkflowStatus.SUBMITTED, WorkflowStatus.VALIDATED},
        WorkflowStatus.OPEN,
        "Seule une séquence soumise ou validée peut être renvoyée.",
        "return_grades",
    ),
    Action.PUBLISHED: (
        {WorkflowStatus.VALIDATED},
        WorkflowStatus.PUBLISHED,
        "Les notes doivent être validées avant leur publication.",
        "publish_grades",
    ),
}
_SIGNALS = {Action.SUBMITTED: grades_submitted, Action.PUBLISHED: grades_published}


def class_subjects(classroom: Classroom) -> list[Subject]:
    return list(classroom.subjects.select_related("teacher").order_by("name", "id"))


def missing_items(book: Gradebook, subjects: list[Subject]) -> list[dict]:
    """Élèves sans note, matière par matière."""
    items = []
    for subject in subjects:
        missing = [s for s in book.students if book.grade(s.id, subject) is None]
        if missing:
            items.append(
                {
                    "subject": subject.id,
                    "subject_name": subject.name,
                    "teacher_name": str(subject.teacher),
                    "missing_count": len(missing),
                    "total_students": len(book.students),
                    "missing_students": [
                        {
                            "student_id": student.id,
                            "matricule": student.matricule,
                            "full_name": f"{student.last_name} {student.first_name}".strip(),
                        }
                        for student in missing
                    ],
                }
            )
    return items


def _check_complete(book: Gradebook, subjects: list[Subject]) -> None:
    """Revérifié à chaque étape : un élève ou une matière a pu s'ajouter."""
    if not book.students or not subjects:
        raise BusinessError(
            "La classe doit avoir des élèves et des matières.",
            code="incomplete_grades",
            missing_items=[],
        )
    missing = missing_items(book, subjects)
    if missing:
        raise BusinessError(
            "Il manque des notes : toutes doivent être saisies.",
            code="incomplete_grades",
            missing_items=missing,
        )


def _check_transition(status: str, action: str) -> None:
    sources, _, refusal, _ = _TRANSITIONS[action]
    if status in sources:
        return
    if status == WorkflowStatus.PUBLISHED and action in (Action.RETURNED, Action.PUBLISHED):
        raise BusinessError(
            "Ces notes sont déjà publiées : la publication est définitive.",
            code="publication_irreversible",
        )
    raise BusinessError(refusal, code="invalid_workflow_transition")


def _stamp(state: ClassroomSequence, action: str, user, comment: str, now) -> None:
    state.status = _TRANSITIONS[action][1]
    if action == Action.RETURNED:
        state.submitted_by = state.submitted_at = None
        state.validated_by = state.validated_at = None
        state.last_return_comment = comment
    else:
        step = action.lower()
        setattr(state, f"{step}_by", user)
        setattr(state, f"{step}_at", now)
    state.save()


@transaction.atomic
def apply_transition(
    classroom: Classroom,
    sequence: Sequence,
    action: str,
    user: User,
    comment: str = "",
    now: datetime.datetime | None = None,
) -> tuple[ClassroomSequence, dict]:
    """Change l'état et l'historise ; publie les bulletins le cas échéant.

    Tout ou rien. Les verrous de l'école et de l'année mettent en file la saisie
    des notes, les inscriptions, les matières et les autres transitions.
    """
    school = lock_school(classroom.school)
    lock_open_year(classroom)
    state, _ = ClassroomSequence.objects.get_or_create(
        classroom=classroom, sequence=sequence, defaults={"school": school}
    )
    _check_transition(state.status, action)
    metadata = {
        "classroom": str(classroom.id),
        "sequence": str(sequence.id),
        "from": state.status,
        "to": _TRANSITIONS[action][1].value,
    }
    book = subjects = None
    if action != Action.RETURNED:
        book, subjects = Gradebook.load(classroom, sequence), class_subjects(classroom)
        _check_complete(book, subjects)
    own_grades = action == Action.VALIDATED and any(s.teacher.user_id == user.id for s in subjects)
    if action == Action.VALIDATED:
        metadata["own_grades"] = own_grades
    now = now or timezone.now()
    _stamp(state, action, user, comment, now)
    GradeWorkflowEvent.objects.create(
        school=school,
        classroom_sequence=state,
        action=action,
        from_status=metadata["from"],
        to_status=metadata["to"],
        actor=user,
        comment=comment,
        occurred_at=now,
        own_grades=own_grades,
    )
    if action == Action.PUBLISHED:
        policy = school_policy(school)
        metadata["report_cards"] = create_report_cards(state, book, subjects, policy)
        if roll := open_honor_roll(classroom, sequence):
            metadata["honor_roll"] = roll.period
    if action in _SIGNALS:
        # `robust` : un abonné en échec n'annule pas une étape déjà enregistrée.
        transaction.on_commit(
            lambda: _SIGNALS[action].send_robust(ClassroomSequence, classroom_sequence=state)
        )
    return state, metadata


def _check_teaches(user: User, classroom: Classroom) -> None:
    if user.role != User.Role.TEACHER:
        return
    if not classroom.subjects.filter(teacher__user=user).exists():
        raise PermissionDenied("Seul un enseignant d'une matière de la classe peut la soumettre.")


@transaction.atomic
def run_transition(
    classroom: Classroom, sequence: Sequence, action: str, request, comment: str = ""
) -> None:
    """Transition demandée par un utilisateur : droits, puis audit."""
    _check_teaches(request.user, classroom)
    state, metadata = apply_transition(classroom, sequence, action, request.user, comment)
    record_audit(
        request,
        action=_TRANSITIONS[action][3],
        entity_type="ClassroomSequence",
        entity_id=state.id,
        metadata=metadata,
        school=classroom.school,
    )
