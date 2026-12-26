"""État des notes d'une classe pour une séquence.

Toutes les écritures de notes et les indicateurs « modifiable » en dépendent.
"""

from __future__ import annotations

from collections import defaultdict

from apps.academics.models import Classroom, Sequence
from apps.grades.models import ClassroomSequence, WorkflowStatus

SEQUENCE_LOCKED = "sequence_locked"


def workflow_statuses(classrooms, sequence: Sequence) -> dict:
    """`{id de classe: statut}` en une requête ; `OPEN` par défaut."""
    states = ClassroomSequence.objects.filter(classroom__in=classrooms, sequence=sequence)
    found = dict(states.values_list("classroom_id", "status"))
    return defaultdict(lambda: WorkflowStatus.OPEN.value, found)


def workflow_status(classroom: Classroom, sequence: Sequence) -> str:
    return workflow_statuses([classroom], sequence)[classroom.id]


def grading_lock(
    classroom: Classroom, sequence: Sequence, status: str | None = None
) -> tuple[str, str] | None:
    """Pourquoi les notes ne sont pas modifiables : `(code, message)`, ou `None`.

    `status` évite une requête quand l'état est déjà connu.
    """
    year = classroom.academic_year
    if year.is_archived:
        return "year_archived", "Année scolaire archivée : la saisie des notes est bloquée."
    if not year.is_active:
        return (
            "year_not_active",
            "Les notes ne se saisissent que pour l'année scolaire en cours.",
        )
    if (status or workflow_status(classroom, sequence)) != WorkflowStatus.OPEN:
        return SEQUENCE_LOCKED, "Cette séquence est déjà soumise, validée ou publiée."
    return None
