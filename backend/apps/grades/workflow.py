"""État de la saisie d'une classe pour une séquence.

Seul point à brancher quand la soumission et la publication existeront (B4b) :
`workflow_status` lira alors l'état enregistré. Toutes les écritures de notes
et les indicateurs « modifiable » en dépendent déjà.
"""

from __future__ import annotations

from apps.academics.models import Classroom, Sequence

OPEN = "OPEN"


def workflow_status(classroom: Classroom, sequence: Sequence) -> str:
    return OPEN


def is_grading_open(classroom: Classroom, sequence: Sequence) -> bool:
    return workflow_status(classroom, sequence) == OPEN


def grading_lock(classroom: Classroom, sequence: Sequence) -> tuple[str, str] | None:
    """Pourquoi les notes ne sont pas modifiables : `(code, message)`, ou `None`."""
    year = classroom.academic_year
    if year.is_archived:
        return "year_archived", "Année scolaire archivée : la saisie des notes est bloquée."
    if not year.is_active:
        return (
            "year_not_active",
            "Les notes ne se saisissent que pour l'année scolaire en cours.",
        )
    if not is_grading_open(classroom, sequence):
        return "sequence_locked", "Cette séquence est déjà soumise, validée ou publiée."
    return None
